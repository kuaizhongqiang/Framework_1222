// 数据服务公共模型与契约：WebConfig/SchemaHeader 配置契约、DataResult<T>、用户数据存储抽象及实现、IDataService。
// 实现见 FoundationDataService.cs；路径与 JSON 校验工具见 Common/ITextDataSource.cs。
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    /// <summary>框架 Web 配置（framework-config.json 的绑定模型）。</summary>
    [Serializable]
    public sealed class WebConfig
    {
        // 公开参数
        /// <summary>是否启用 CLI 连接；默认 false（缺少该字段或配置无效时保持禁用）。</summary>
        public bool cliEnabled;
    }

    /// <summary>数据文件顶层头部的 schemaVersion 字段模型。</summary>
    [Serializable]
    public sealed class SchemaHeader
    {
        // 公开参数
        public int schemaVersion;
    }

    /// <summary>数据加载结果：成功时包含绑定后的值，失败时由基类携带错误列表。</summary>
    public sealed class DataResult<T> : FoundationResult where T : class
    {
        // 公开参数
        /// <summary>反序列化得到的值；失败时通常为 null（个别兜底场景为默认值）。</summary>
        public T Value { get; }

        /// <summary>构造成功结果。</summary>
        public DataResult(T value)
            : base(true)
        {
            Value = value;
        }

        /// <summary>构造失败结果并携带可读的兜底值。</summary>
        public DataResult(T value, params FoundationError[] errors)
            : base(false, errors)
        {
            Value = value;
        }

        /// <summary>构造失败结果（Value 为 null）。</summary>
        public DataResult(params FoundationError[] errors)
            : base(false, errors)
        {
            Value = null;
        }
    }

    /// <summary>用户数据存储抽象：字符串键值读写（运行期可写数据与只读数据分离）。</summary>
    public interface IUserDataStore
    {
        /// <summary>读取键对应值；键不存在返回 false。</summary>
        bool TryGet(string key, out string value);

        /// <summary>写入键值并落盘。</summary>
        void Set(string key, string value);

        /// <summary>删除键；键不存在返回 false。</summary>
        bool Remove(string key);
    }

    /// <summary>基于 PlayerPrefs 的用户数据存储：为所有键加 "framework.user." 前缀以避免命名空间冲突。</summary>
    public sealed class PlayerPrefsUserDataStore : IUserDataStore
    {
        // 常量
        private const string Prefix = "framework.user.";

        // 公开方法
        public bool TryGet(string key, out string value)
        {
            if (string.IsNullOrEmpty(key) || !PlayerPrefs.HasKey(Prefix + key))
            {
                value = null;
                return false;
            }

            value = PlayerPrefs.GetString(Prefix + key);
            return true;
        }

        public void Set(string key, string value)
        {
            PlayerPrefs.SetString(Prefix + key, value ?? string.Empty);
            PlayerPrefs.Save();
        }

        public bool Remove(string key)
        {
            if (string.IsNullOrEmpty(key) || !PlayerPrefs.HasKey(Prefix + key))
            {
                return false;
            }

            PlayerPrefs.DeleteKey(Prefix + key);
            PlayerPrefs.Save();
            return true;
        }
    }

    /// <summary>数据服务契约：按相对路径异步加载并缓存 JSON 数据，提供框架配置读取与用户数据存储。</summary>
    public interface IDataService : IFoundationService
    {
        /// <summary>加载并反序列化相对路径对应的 JSON（校验 schemaVersion 后绑定为 T）。</summary>
        CoroutineOperation<DataResult<T>> LoadAsync<T>(string relativePath) where T : class;

        /// <summary>使指定相对路径的文本缓存与已解析缓存失效。</summary>
        void Invalidate(string relativePath);

        /// <summary>读取 framework-config.json；失败或取消时返回 cliEnabled=false 的兜底配置。</summary>
        CoroutineOperation<DataResult<WebConfig>> GetWebConfigAsync();

        /// <summary>用户数据存储（运行期可写小数据）。</summary>
        IUserDataStore UserData { get; }
    }
}
