// 协程操作封装：把 IEnumerator 工作协程包装为可取消、结果可读取、可重复等待的 CoroutineOperation<T>。
// CoroutinePump 提供无 MonoBehaviour 环境下的同步泵送能力（测试/编辑器工具使用）。
using System;
using System.Collections;
using System.Collections.Generic;

namespace Framework.Runtime.Foundation
{
    /// <summary>
    /// 协程操作：调用方写 <c>var op = xxxAsync(); yield return op.Routine;</c> 后读取 <see cref="Result"/>；
    /// 也可 StartCoroutine(op.Routine) 后按 IsDone/结果驱动。取消通过 <see cref="Cancel"/> 请求。
    /// </summary>
    public sealed class CoroutineOperation<T>
    {
        // 公开参数
        /// <summary>可交给 StartCoroutine 或 yield return 的协程入口；同一操作被多次等待时后到者等待其结果完成。</summary>
        public IEnumerator Routine
        {
            get { return Run(); }
        }

        /// <summary>操作是否已结束（成功、失败或取消都会置为 true）。</summary>
        public bool IsDone
        {
            get { return _isDone; }
        }

        /// <summary>是否已经有消费者开始执行该操作。</summary>
        public bool HasRun
        {
            get { return _hasRun; }
        }

        /// <summary>是否已请求取消。</summary>
        public bool IsCancellationRequested
        {
            get { return _cancelRequested; }
        }

        /// <summary>操作结果；在 IsDone 为 true 后读取，取消或失败由结果类型内的错误承载。</summary>
        public T Result
        {
            get { return _result; }
        }

        // 私有参数
        private readonly IEnumerator _worker;
        private readonly Func<T> _resultProvider;
        private readonly Func<T> _cancelResultProvider;
        private readonly Action _onCancel;
        private bool _isDone;
        private bool _hasRun;
        private bool _cancelRequested;
        private T _result;

        /// <summary>
        /// 创建协程操作。
        /// </summary>
        /// <param name="worker">实际工作协程，可为 null（此时只取结果）。</param>
        /// <param name="resultProvider">工作协程完成后调用，生成最终结果。</param>
        /// <param name="cancelResultProvider">被取消时生成取消结果；为 null 时复用 resultProvider。</param>
        /// <param name="onCancel">取消请求首次发起时的回调（如清理登记资源）。</param>
        public CoroutineOperation(IEnumerator worker, Func<T> resultProvider,
            Func<T> cancelResultProvider = null, Action onCancel = null)
        {
            _worker = worker;
            _resultProvider = resultProvider ?? throw new ArgumentNullException(nameof(resultProvider));
            _cancelResultProvider = cancelResultProvider ?? resultProvider;
            _onCancel = onCancel;
        }

        /// <summary>直接创建一个已完成且结果固定的操作。</summary>
        private CoroutineOperation(T immediateResult)
        {
            _result = immediateResult;
            _isDone = true;
        }

        // 静态方法
        /// <summary>构造一个已完成的协程操作（用于同步返回结果或错误）。</summary>
        public static CoroutineOperation<T> Completed(T result)
        {
            return new CoroutineOperation<T>(result);
        }

        // 私有方法
        /// <summary>
        /// 消费入口：首次执行时按“已取消 -> 直接返回取消结果；否则运行 worker 再取结果”的流程；
        /// 后续重复等待同一操作时轮询等待其完成（带步数上限，避免永久阻塞）。
        /// </summary>
        private IEnumerator Run()
        {
            if (_isDone)
            {
                yield break;
            }

            if (_hasRun)
            {
                var waitSteps = 0;
                while (!_isDone && waitSteps++ < 100000)
                {
                    yield return null;
                }

                yield break;
            }

            _hasRun = true;
            if (_cancelRequested)
            {
                _result = _cancelResultProvider();
                _isDone = true;
                yield break;
            }

            if (_worker != null)
            {
                yield return _worker;
            }

            _result = _resultProvider();
            _isDone = true;
        }

        // 公开方法
        /// <summary>请求取消操作；幂等，已完成或已请求过取消时无操作。取消回调仅在首次请求时执行。</summary>
        public void Cancel()
        {
            if (_isDone || _cancelRequested)
            {
                return;
            }

            _cancelRequested = true;
            if (_onCancel != null)
            {
                _onCancel();
            }
        }
    }

    /// <summary>同步泵送协程直至结束的工具：逐层压栈执行嵌套 IEnumerator，适用于无 Unity 运行时的测试。</summary>
    public static class CoroutinePump
    {
        // 静态方法
        /// <summary>
        /// 同步驱动协程至完成；嵌套 IEnumerator 作为子步骤压栈执行。
        /// 步数超过 1,000,000 视为死循环并抛出 InvalidOperationException。
        /// </summary>
        public static void Run(IEnumerator routine)
        {
            if (routine == null)
            {
                return;
            }

            var stack = new Stack<IEnumerator>();
            stack.Push(routine);
            var steps = 0;
            while (stack.Count > 0)
            {
                if (++steps > 1000000)
                {
                    throw new InvalidOperationException("coroutine pump exceeded step limit");
                }

                var current = stack.Peek();
                if (!current.MoveNext())
                {
                    stack.Pop();
                    continue;
                }

                var nested = current.Current as IEnumerator;
                if (nested != null)
                {
                    stack.Push(nested);
                }
            }
        }
    }
}
