using System;
using System.Collections.Generic;

namespace Framework.Runtime.Foundation
{
    public sealed class ObjectPool<T> where T : class
    {
        // 公开参数
        public int ActiveCount
        {
            get { return _active.Count; }
        }

        public int AvailableCount
        {
            get { return _available.Count; }
        }

        // 私有参数
        private readonly Func<T> _factory;
        private readonly Action<T> _onSpawn;
        private readonly Action<T> _onDespawn;
        private readonly int _maxCapacity;
        private readonly Stack<T> _available = new Stack<T>();
        private readonly HashSet<T> _active = new HashSet<T>();
        private readonly HashSet<T> _despawned = new HashSet<T>();

        public ObjectPool(Func<T> factory, int maxCapacity, int prewarm = 0,
            Action<T> onSpawn = null, Action<T> onDespawn = null)
        {
            _factory = factory ?? throw new ArgumentNullException(nameof(factory));
            if (maxCapacity <= 0)
            {
                throw new ArgumentOutOfRangeException(nameof(maxCapacity));
            }

            _maxCapacity = maxCapacity;
            _onSpawn = onSpawn;
            _onDespawn = onDespawn;
            for (var i = 0; i < prewarm && i < maxCapacity; i++)
            {
                _available.Push(_factory());
            }
        }

        // 公开方法
        public bool TrySpawn(out T item, out FoundationError error)
        {
            if (_active.Count >= _maxCapacity)
            {
                item = null;
                error = new FoundationError(FoundationErrors.PoolExhausted, "pool capacity reached");
                return false;
            }

            item = _available.Count > 0 ? _available.Pop() : _factory();
            _despawned.Remove(item);
            _active.Add(item);
            if (_onSpawn != null)
            {
                _onSpawn(item);
            }

            error = default(FoundationError);
            return true;
        }

        public bool TryDespawn(T item, out FoundationError error)
        {
            if (item == null || !_active.Contains(item))
            {
                var code = _despawned.Contains(item)
                    ? FoundationErrors.PoolDoubleDespawn
                    : FoundationErrors.PoolOwnership;
                error = new FoundationError(code, "item cannot be returned to this pool");
                return false;
            }

            _active.Remove(item);
            _despawned.Add(item);
            if (_onDespawn != null)
            {
                _onDespawn(item);
            }

            if (_available.Count < _maxCapacity)
            {
                _available.Push(item);
            }

            error = default(FoundationError);
            return true;
        }

        public bool IsActive(T item)
        {
            return item != null && _active.Contains(item);
        }
    }
}
