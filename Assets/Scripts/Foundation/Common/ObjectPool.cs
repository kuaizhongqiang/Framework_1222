// 通用对象池：限制最大容量，记录活动/已归还集合以校验所有权并检测重复归还。
// 支持预热、取出/归还回调；不依赖 Unity 类型，可被测试与后续玩法复用。
using System;
using System.Collections.Generic;

namespace Framework.Runtime.Foundation
{
    /// <summary>对象池：通过工厂创建对象，经 TrySpawn/TryDespawn 借出与归还。</summary>
    public sealed class ObjectPool<T> where T : class
    {
        // 公开参数
        /// <summary>当前已借出（活动）的对象数量。</summary>
        public int ActiveCount
        {
            get { return _active.Count; }
        }

        /// <summary>当前池内可用（已归还或预热）的对象数量。</summary>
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
        // 记录曾经归还过的对象，用于区分“重复归还”与“非本池对象”。
        private readonly HashSet<T> _despawned = new HashSet<T>();

        /// <summary>
        /// 创建对象池。
        /// </summary>
        /// <param name="factory">对象工厂，不能为 null。</param>
        /// <param name="maxCapacity">最大容量，必须大于 0；同时限制活动数上限与缓存数。</param>
        /// <param name="prewarm">预热数量，最多不超过 maxCapacity。</param>
        /// <param name="onSpawn">对象借出时回调（可重置状态）。</param>
        /// <param name="onDespawn">对象归还时回调（可清理状态）。</param>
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
        /// <summary>
        /// 借出对象：活动数已达上限时失败并返回 ERR_POOL_EXHAUSTED；
        /// 否则优先复用可用对象，没有则调用工厂新建。
        /// </summary>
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

        /// <summary>
        /// 归还对象：对象必须处于活动状态，否则按情况返回 ERR_POOL_DOUBLE_DESPAWN（重复归还）
        /// 或 ERR_POOL_OWNERSHIP（非本池/空对象）。成功归还后加入可用栈（达到容量上限则丢弃引用）。
        /// </summary>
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

        /// <summary>判断对象当前是否由本池借出（活动状态）。</summary>
        public bool IsActive(T item)
        {
            return item != null && _active.Contains(item);
        }
    }
}
