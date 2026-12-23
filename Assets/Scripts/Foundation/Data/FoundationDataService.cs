using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public sealed class FoundationDataService : MonoBehaviour, IDataService
    {
        // 常量
        public const int SupportedSchemaVersion = 1;
        public const string ConfigRelativePath = "framework-config.json";

        // 序列化参数
        [SerializeField] private string dataRootOverride = "";

        // 公开参数
        public string ServiceName
        {
            get { return "Data"; }
        }

        public IUserDataStore UserData
        {
            get { return _userData; }
        }

        // 私有参数
        private readonly Dictionary<string, string> _textCache = new Dictionary<string, string>();
        private readonly Dictionary<string, object> _parsedCache = new Dictionary<string, object>();
        private readonly Dictionary<string, CoroutineOperation<TextLoadResult>> _inflight =
            new Dictionary<string, CoroutineOperation<TextLoadResult>>();
        private ITextDataSource _textSource;
        private IUserDataStore _userData;
        private IFoundationLogger _logger;
        private bool _initialized;

        // 生命周期
        private void OnDestroy()
        {
            Shutdown();
        }

        // 公开方法
        public void SetDependencies(ITextDataSource textSource, IUserDataStore userData, IFoundationLogger logger)
        {
            if (_initialized)
            {
                throw new InvalidOperationException("dependencies must be injected before Initialize");
            }

            _textSource = textSource;
            _userData = userData;
            _logger = logger;
        }

        public void Initialize()
        {
            if (_initialized)
            {
                return;
            }

            if (_textSource == null)
            {
                var root = string.IsNullOrEmpty(dataRootOverride)
                    ? Application.streamingAssetsPath + "/Data"
                    : dataRootOverride;
                _textSource = new FileTextDataSource(root, _logger);
            }

            if (_userData == null)
            {
                _userData = new PlayerPrefsUserDataStore();
            }

            if (_logger == null)
            {
                _logger = new UnityFoundationLogger();
            }

            _initialized = true;
        }

        public void Shutdown()
        {
            _textCache.Clear();
            _parsedCache.Clear();
            _inflight.Clear();
            _initialized = false;
        }

        public CoroutineOperation<DataResult<T>> LoadAsync<T>(string relativePath) where T : class
        {
            if (!_initialized)
            {
                return CoroutineOperation<DataResult<T>>.Completed(
                    new DataResult<T>(new FoundationError(FoundationErrors.InvalidArgument, "service not initialized")));
            }

            if (!DataPathValidator.IsValidRelativePath(relativePath))
            {
                return CoroutineOperation<DataResult<T>>.Completed(
                    new DataResult<T>(new FoundationError(FoundationErrors.DataPathInvalid, relativePath)));
            }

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

            // 工具方法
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
                    _logger.Error("Data", schemaError.Message);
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
                    _logger.Error("Data", "json bind failed: " + ex.Message);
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

            // 工具方法
            IEnumerator ConfigRoutine()
            {
                yield return op.Routine;
                var loaded = op.Result;
                if (!loaded.Ok)
                {
                    if (_logger != null)
                    {
                        _logger.Warn("Data", "config fallback to cliEnabled=false: " +
                            (loaded.Errors.Count > 0 ? loaded.Errors[0].ToString() : "unknown error"));
                    }

                    result = new DataResult<WebConfig>(new WebConfig { cliEnabled = false },
                        CopyErrors(loaded.Errors));
                    yield break;
                }

                result = new DataResult<WebConfig>(loaded.Value);
            }
        }

        // 私有方法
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

            // 工具方法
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
