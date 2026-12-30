// 场景对象层日志门面：把 Objects 目录下的组件日志统一转发到底座日志实现。
// 文件内容：ObjectLog。
using Framework.Runtime.Foundation;
using UnityEngine;

namespace Framework.Runtime.Objects
{
    /// <summary>场景对象层日志门面：供 Objects 目录下的组件复用底座 <see cref="IFoundationLogger"/> 实现。</summary>
    public static class ObjectLog
    {
        // 私有参数
        static readonly IFoundationLogger s_Logger = new UnityFoundationLogger();

        // 公开方法
        /// <summary>输出普通日志。</summary>
        public static void Info(object message)
        {
            s_Logger.Info("Objects", message != null ? message.ToString() : "null");
        }

        /// <summary>输出告警日志；context 仅用于 Unity Console 点击定位。</summary>
        public static void Warning(object message, Object context = null)
        {
            var text = message != null ? message.ToString() : "null";
            if (context != null) Debug.LogWarning("[Objects] " + text, context);
            else s_Logger.Warn("Objects", text);
        }

        /// <summary>输出错误日志；context 仅用于 Unity Console 点击定位。</summary>
        public static void Error(object message, Object context = null)
        {
            var text = message != null ? message.ToString() : "null";
            if (context != null) Debug.LogError("[Objects] " + text, context);
            else s_Logger.Error("Objects", text);
        }
    }
}
