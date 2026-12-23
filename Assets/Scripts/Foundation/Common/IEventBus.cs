// 进程内类型化事件总线：按事件类型订阅/发布，发布时使用快照遍历以容忍分发中的增删订阅。
// 订阅返回 IDisposable 句柄用于退订；单个处理器异常被隔离记录，不中断其余处理器。
using System;
using System.Collections.Generic;

namespace Framework.Runtime.Foundation
{
    /// <summary>类型化事件总线契约：订阅返回退订句柄，Publish 按事件运行时分发。</summary>
    public interface IEventBus
    {
        /// <summary>订阅类型为 T 的事件；同一处理器重复订阅只保留一份。返回的对象 Dispose 即退订。</summary>
        IDisposable Subscribe<T>(Action<T> handler);

        /// <summary>向所有订阅了 T 的处理器发布事件；处理器异常被捕获并记录，不影响后续处理器。</summary>
        void Publish<T>(T evt);

        /// <summary>清除全部订阅。</summary>
        void Clear();
    }

    /// <summary>事件总线默认实现：以事件类型为键维护处理器列表。</summary>
    public sealed class EventBus : IEventBus
    {
        // 私有参数
        private readonly Dictionary<Type, List<Delegate>> _handlers = new Dictionary<Type, List<Delegate>>();
        private readonly IFoundationLogger _logger;

        public EventBus(IFoundationLogger logger = null)
        {
            _logger = logger;
        }

        // 公开方法
        public IDisposable Subscribe<T>(Action<T> handler)
        {
            if (handler == null)
            {
                throw new ArgumentNullException(nameof(handler));
            }

            var key = typeof(T);
            List<Delegate> list;
            if (!_handlers.TryGetValue(key, out list))
            {
                list = new List<Delegate>();
                _handlers.Add(key, list);
            }

            if (!list.Contains(handler))
            {
                list.Add(handler);
            }

            return new Subscription(this, key, handler);
        }

        public void Publish<T>(T evt)
        {
            List<Delegate> list;
            if (!_handlers.TryGetValue(typeof(T), out list) || list.Count == 0)
            {
                return;
            }

            // 先复制快照，允许处理器在回调中订阅或退订而不影响本次分发。
            var snapshot = list.ToArray();
            foreach (var entry in snapshot)
            {
                var handler = entry as Action<T>;
                if (handler == null)
                {
                    continue;
                }

                try
                {
                    handler(evt);
                }
                catch (Exception ex)
                {
                    if (_logger != null)
                    {
                        _logger.Error("EventBus", "handler failed: " + ex.Message);
                    }
                }
            }
        }

        public void Clear()
        {
            _handlers.Clear();
        }

        /// <summary>单次订阅的退订句柄；Dispose 幂等，移除后该类型列表为空时同时删除键。</summary>
        private sealed class Subscription : IDisposable
        {
            // 私有参数
            private readonly EventBus _owner;
            private readonly Type _key;
            private readonly Delegate _handler;
            private bool _disposed;

            public Subscription(EventBus owner, Type key, Delegate handler)
            {
                _owner = owner;
                _key = key;
                _handler = handler;
            }

            // 公开方法
            public void Dispose()
            {
                if (_disposed)
                {
                    return;
                }

                _disposed = true;
                List<Delegate> list;
                if (_owner._handlers.TryGetValue(_key, out list))
                {
                    list.Remove(_handler);
                    if (list.Count == 0)
                    {
                        _owner._handlers.Remove(_key);
                    }
                }
            }
        }
    }
}
