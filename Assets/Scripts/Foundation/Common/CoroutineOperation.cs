using System;
using System.Collections;
using System.Collections.Generic;

namespace Framework.Runtime.Foundation
{
    public sealed class CoroutineOperation<T>
    {
        // 公开参数
        public IEnumerator Routine
        {
            get { return Run(); }
        }

        public bool IsDone
        {
            get { return _isDone; }
        }

        public bool HasRun
        {
            get { return _hasRun; }
        }

        public bool IsCancellationRequested
        {
            get { return _cancelRequested; }
        }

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

        public CoroutineOperation(IEnumerator worker, Func<T> resultProvider,
            Func<T> cancelResultProvider = null, Action onCancel = null)
        {
            _worker = worker;
            _resultProvider = resultProvider ?? throw new ArgumentNullException(nameof(resultProvider));
            _cancelResultProvider = cancelResultProvider ?? resultProvider;
            _onCancel = onCancel;
        }

        private CoroutineOperation(T immediateResult)
        {
            _result = immediateResult;
            _isDone = true;
        }

        // 静态方法
        public static CoroutineOperation<T> Completed(T result)
        {
            return new CoroutineOperation<T>(result);
        }

        // 私有方法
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

    public static class CoroutinePump
    {
        // 静态方法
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
