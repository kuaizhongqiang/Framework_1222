using System;
using System.Collections.Generic;
using UnityEngine;

namespace Framework.Runtime.Foundation
{
    public interface IFoundationService
    {
        string ServiceName { get; }
        void Initialize();
        void Shutdown();
    }

    public readonly struct FoundationError
    {
        // 公开参数
        public string Code { get; }
        public string Message { get; }

        public FoundationError(string code, string message)
        {
            Code = code;
            Message = message;
        }

        // 公开方法
        public override string ToString()
        {
            return Code + ": " + Message;
        }
    }

    public static class FoundationErrors
    {
        // 常量
        public const string OperationCancelled = "ERR_OPERATION_CANCELLED";
        public const string InvalidArgument = "ERR_INVALID_ARGUMENT";
        public const string DataSchemaUnsupported = "ERR_DATA_SCHEMA_UNSUPPORTED";
        public const string DataPathInvalid = "ERR_DATA_PATH_INVALID";
        public const string DataInvalidJson = "ERR_DATA_INVALID_JSON";
        public const string DataNotFound = "ERR_DATA_NOT_FOUND";
        public const string DataIo = "ERR_DATA_IO";
        public const string PoolExhausted = "ERR_POOL_EXHAUSTED";
        public const string PoolOwnership = "ERR_POOL_OWNERSHIP";
        public const string PoolDoubleDespawn = "ERR_POOL_DOUBLE_DESPAWN";
        public const string SceneBusy = "ERR_SCENE_BUSY";
        public const string SceneUnknownKey = "ERR_SCENE_UNKNOWN_KEY";
        public const string SceneDuplicateKey = "ERR_SCENE_DUPLICATE_KEY";
        public const string SceneLoadFailed = "ERR_SCENE_LOAD_FAILED";
        public const string AssetNotFound = "ERR_ASSET_NOT_FOUND";
        public const string AssetLoadFailed = "ERR_ASSET_LOAD_FAILED";
        public const string AssetInvalidHandle = "ERR_ASSET_INVALID_HANDLE";
        public const string CliNotEnabled = "ERR_CLI_NOT_ENABLED";
        public const string CliProtocolPending = "ERR_CLI_PROTOCOL_PENDING";
        public const string BridgeDuplicateHandler = "ERR_BRIDGE_DUPLICATE_HANDLER";
        public const string BridgeUnknownType = "ERR_BRIDGE_UNKNOWN_TYPE";
        public const string BridgeInvalidMessage = "ERR_BRIDGE_INVALID_MESSAGE";
    }

    public interface IFoundationLogger
    {
        void Info(string tag, string message);
        void Warn(string tag, string message);
        void Error(string tag, string message);
    }

    public sealed class DiagnosticLogger : IFoundationLogger
    {
        // 公开参数
        public IReadOnlyList<string> Entries
        {
            get { return _entries; }
        }

        // 私有参数
        private readonly List<string> _entries = new List<string>();

        // 公开方法
        public void Info(string tag, string message)
        {
            _entries.Add("INFO " + tag + " " + message);
        }

        public void Warn(string tag, string message)
        {
            _entries.Add("WARN " + tag + " " + message);
        }

        public void Error(string tag, string message)
        {
            _entries.Add("ERROR " + tag + " " + message);
        }

        public void Clear()
        {
            _entries.Clear();
        }
    }

    public sealed class UnityFoundationLogger : IFoundationLogger
    {
        // 公开方法
        public void Info(string tag, string message)
        {
            Debug.Log("[" + tag + "] " + message);
        }

        public void Warn(string tag, string message)
        {
            Debug.LogWarning("[" + tag + "] " + message);
        }

        public void Error(string tag, string message)
        {
            Debug.LogError("[" + tag + "] " + message);
        }
    }

    public abstract class FoundationResult
    {
        // 公开参数
        public bool Ok { get; }
        public IReadOnlyList<FoundationError> Errors { get; }

        protected FoundationResult(bool ok, params FoundationError[] errors)
        {
            Ok = ok;
            Errors = errors ?? new FoundationError[0];
        }

        // 静态方法
        public static FoundationError CancelledError()
        {
            return new FoundationError(FoundationErrors.OperationCancelled, "operation cancelled");
        }
    }
}
