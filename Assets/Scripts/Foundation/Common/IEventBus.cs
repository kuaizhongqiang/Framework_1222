using System;
using System.Collections.Generic;

namespace Framework.Runtime.Foundation
{
    public interface IEventBus
    {
        IDisposable Subscribe<T>(Action<T> handler);
        void Publish<T>(T evt);
        void Clear();
    }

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
