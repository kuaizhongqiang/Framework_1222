using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    [Serializable]
    public sealed class WebConfig
    {
        // 公开参数
        public bool cliEnabled;
    }

    [Serializable]
    public sealed class SchemaHeader
    {
        // 公开参数
        public int schemaVersion;
    }

    public sealed class DataResult<T> : FoundationResult where T : class
    {
        // 公开参数
        public T Value { get; }

        public DataResult(T value)
            : base(true)
        {
            Value = value;
        }

        public DataResult(T value, params FoundationError[] errors)
            : base(false, errors)
        {
            Value = value;
        }

        public DataResult(params FoundationError[] errors)
            : base(false, errors)
        {
            Value = null;
        }
    }

    public interface IUserDataStore
    {
        bool TryGet(string key, out string value);
        void Set(string key, string value);
        bool Remove(string key);
    }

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

    public interface IDataService : IFoundationService
    {
        CoroutineOperation<DataResult<T>> LoadAsync<T>(string relativePath) where T : class;
        void Invalidate(string relativePath);
        CoroutineOperation<DataResult<WebConfig>> GetWebConfigAsync();
        IUserDataStore UserData { get; }
    }
}
