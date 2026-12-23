// 数据服务实现：文本缓存 + 解析结果缓存 + 同一文件单飞（single-flight）读取，
// 加载前校验 schemaVersion，绑定失败/IO 失败以 DataResult 错误承载，并提供 WebConfig 兜底读取。
using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>
    /// 数据服务。默认从 StreamingAssets/Data 读取数据文件（可用 dataRootOverride 覆盖），
    /// 用户数据默认落在 PlayerPrefs（可注入 IUserDataStore）。
    /// 同一 relativePath 的文本只读取一次并在内存缓存；并发请求同一文件共享同一次读取。
    /// </summary>
    public sealed class FoundationDataService : FoundationServiceBase<IDataService>, IDataService
    {
        // 常量
        /// <summary>当前支持的数据文件 schemaVersion。</summary>
        public const int SupportedSchemaVersion = 1;

        /// <summary>框架 Web 配置文件的相对路径。</summary>
        public const string ConfigRelativePath = "framework-config.json";

        // 序列化参数
        [SerializeField] private string dataRootOverride = "";

        // 公开参数
        /// <summary>初始化顺序 10，是第一个初始化的底座服务。</summary>
        public override int InitializationOrder
        {
            get { return 10; }
        }

        public IUserDataStore UserData
        {
            get { return _userData; }
        }

        // 私有参数
        private readonly Dictionary<string, string> _textCache = new Dictionary<string, string>();
        private readonly Dictionary<string, object> _parsedCache = new Dictionary<string, object>();
        // 记录正在读取中的文本操作，避免同一文件被并发读取多次。
        private readonly Dictionary<string, CoroutineOperation<TextLoadResult>> _inflight =
            new Dictionary<string, CoroutineOperation<TextLoadResult>>();
        private ITextDataSource _textSource;
        private IUserDataStore _userData;

        // 公开方法
        /// <summary>注入数据源、用户数据存储与日志；必须在 Initialize 之前（Created 状态）调用。</summary>
        public void SetDependencies(ITextDataSource textSource, IUserDataStore userData, IFoundationLogger logger)
        {
            if (LifecycleState != FoundationServiceState.Created)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _textSource = textSource;
            _userData = userData;
            SetLogger(logger);
        }

        /// <summary>初始化：缺省使用 StreamingAssets/Data（或覆盖路径）文件数据源与 PlayerPrefs 用户数据存储。</summary>
        protected override void OnInitialize()
        {
            if (_textSource == null)
            {
                var root = string.IsNullOrEmpty(dataRootOverride)
                    ? Application.streamingAssetsPath + "/Data"
                    : dataRootOverride;
                _textSource = new FileTextDataSource(root, Logger);
            }

            if (_userData == null)
            {
                _userData = new PlayerPrefsUserDataStore();
            }
        }

        /// <summary>关闭：清空文本/解析/单飞缓存并释放数据源引用。</summary>
        protected override void OnShutdown()
        {
            _textCache.Clear();
            _parsedCache.Clear();
            _inflight.Clear();
            _textSource = null;
            _userData = null;
        }

        public CoroutineOperation<DataResult<T>> LoadAsync<T>(string relativePath) where T : class
        {
            if (LifecycleState != FoundationServiceState.Ready)
            {
                return CoroutineOperation<DataResult<T>>.Completed(
                    new DataResult<T>(new FoundationError(FoundationErrors.InvalidArgument, "service not initialized")));
            }

            if (!DataPathValidator.IsValidRelativePath(relativePath))
            {
                return CoroutineOperation<DataResult<T>>.Completed(
                    new DataResult<T>(new FoundationError(FoundationErrors.DataPathInvalid, relativePath)));
            }

            // 缓存键同时包含路径与目标类型；同一路径可按不同类型分别缓存。
            var cacheKey = relativePath + "|" + typeof(T).FullName;
            object cached;
            if (_parsedCache.TryGetValue(cacheKey, out cached))
            {
                return CoroutineOperation<DataResult<T>>.Completed(new DataResult<T>((T)cached));
            }

            DataResult<T> result = null;
            var textOp = LoadTextSingleFlight(relativePath);
            return new CoroutineOperation<DataResult<T>>(BindRoutine(), () => result,
                () => new DataResult<T>(FoundationResult.CancelledError()));

            // 工具方法：等待文本读取，依次做取消检查、错误复制、schemaVersion 校验、反序列化与缓存。
            IEnumerator BindRoutine()
            {
                yield return textOp.Routine;
                if (textOp.IsCancellationRequested)
                {
                    result = new DataResult<T>(FoundationResult.CancelledError());
                    yield break;
                }

                var loaded = textOp.Result;
                if (!loaded.Ok)
                {
                    result = new DataResult<T>(CopyErrors(loaded.Errors));
                    yield break;
                }

                FoundationError schemaError;
                if (!JsonHeaderValidator.TryValidateSchemaVersion(
                    loaded.Text, SupportedSchemaVersion, out schemaError))
                {
                    Logger.Error("Data", schemaError.Message);
                    result = new DataResult<T>(schemaError);
                    yield break;
                }

                T bound;
                try
                {
                    bound = JsonUtility.FromJson<T>(loaded.Text);
                }
                catch (Exception ex)
                {
                    Logger.Error("Data", "json bind failed: " + ex.Message);
                    result = new DataResult<T>(new FoundationError(
                        FoundationErrors.DataInvalidJson, ex.Message));
                    yield break;
                }

                if (bound == null)
                {
                    result = new DataResult<T>(new FoundationError(
                        FoundationErrors.DataInvalidJson, "json binds to null"));
                    yield break;
                }

                _parsedCache[cacheKey] = bound;
                result = new DataResult<T>(bound);
            }
        }

        public void Invalidate(string relativePath)
        {
            _textCache.Remove(relativePath);
            // 解析缓存键格式为 "路径|类型全名"，按前缀移除该路径下所有类型缓存。
            var prefix = relativePath + "|";
            var keys = new List<string>();
            foreach (var key in _parsedCache.Keys)
            {
                if (key.StartsWith(prefix, StringComparison.Ordinal))
                {
                    keys.Add(key);
                }
            }

            for (var i = 0; i < keys.Count; i++)
            {
                _parsedCache.Remove(keys[i]);
            }
        }

        public CoroutineOperation<DataResult<WebConfig>> GetWebConfigAsync()
        {
            var op = LoadAsync<WebConfig>(ConfigRelativePath);
            DataResult<WebConfig> result = null;
            return new CoroutineOperation<DataResult<WebConfig>>(ConfigRoutine(), () => result,
                () => new DataResult<WebConfig>(new WebConfig { cliEnabled = false },
                    FoundationResult.CancelledError()));

            // 工具方法：读取失败时返回 cliEnabled=false 的兜底配置并附带原因。
            IEnumerator ConfigRoutine()
            {
                yield return op.Routine;
                var loaded = op.Result;
                if (!loaded.Ok)
                {
                    Logger.Warn("Data", "config fallback to cliEnabled=false: " +
                        (loaded.Errors.Count > 0 ? loaded.Errors[0].ToString() : "unknown error"));

                    result = new DataResult<WebConfig>(new WebConfig { cliEnabled = false },
                        CopyErrors(loaded.Errors));
                    yield break;
                }

                result = new DataResult<WebConfig>(loaded.Value);
            }
        }

        // 私有方法
        /// <summary>
        /// 文本单飞读取：文本缓存命中直接返回；已在读取中则复用同一操作；
        /// 否则发起数据源读取，成功后写入文本缓存，结束时从单飞表移除。
        /// </summary>
        private CoroutineOperation<TextLoadResult> LoadTextSingleFlight(string relativePath)
        {
            string cached;
            if (_textCache.TryGetValue(relativePath, out cached))
            {
                return CoroutineOperation<TextLoadResult>.Completed(new TextLoadResult(cached));
            }

            CoroutineOperation<TextLoadResult> existing;
            if (_inflight.TryGetValue(relativePath, out existing))
            {
                return existing;
            }

            TextLoadResult primaryResult = null;
            var sourceOp = _textSource.ReadAllText(relativePath);
            var primary = new CoroutineOperation<TextLoadResult>(LoadRoutine(), () => primaryResult);
            _inflight.Add(relativePath, primary);
            return primary;

            // 工具方法：等待数据源读取，成功后缓存文本，并移除登记。
            IEnumerator LoadRoutine()
            {
                yield return sourceOp.Routine;
                primaryResult = sourceOp.Result;
                if (primaryResult.Ok)
                {
                    _textCache[relativePath] = primaryResult.Text;
                }

                _inflight.Remove(relativePath);
            }
        }

        // 工具方法
        private static FoundationError[] CopyErrors(IReadOnlyList<FoundationError> errors)
        {
            var result = new FoundationError[errors.Count];
            for (var i = 0; i < errors.Count; i++)
            {
                result[i] = errors[i];
            }

            return result;
        }
    }
}
