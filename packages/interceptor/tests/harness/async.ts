/**
 * A FIFO of items that arrive asynchronously. Each `next()` takes one item, waiting for it
 * if necessary. After `end()`, `next()` still drains what's left, then rejects.
 */
export type AsyncQueue<T> = {
  push: (item: T) => void;
  /** No more items will arrive. Pending and future `next()` calls on an empty queue reject. */
  end: (reason: string) => void;
  next: () => Promise<T>;
  /** Items that arrived but no `next()` has taken yet. */
  unread: () => readonly T[];
};

export function createAsyncQueue<T>(): AsyncQueue<T> {
  const items: T[] = [];
  const waiters: Waiter<T>[] = [];
  let endReason: string | undefined;

  return {
    push(item) {
      const waiter = waiters.shift();
      if (waiter) {
        waiter.resolve(item);
      } else {
        items.push(item);
      }
    },
    end(reason) {
      endReason = reason;
      for (const waiter of waiters.splice(0)) {
        waiter.reject(reason);
      }
    },
    async next() {
      if (items.length > 0) {
        return items.shift() as T;
      }
      if (endReason !== undefined) {
        throw new Error(endReason);
      }
      const waiter = createWaiter<T>();
      waiters.push(waiter);
      return waiter.promise;
    },
    unread() {
      return [...items];
    },
  };
}

/**
 * A value that's set once. `wait()` resolves with it, or rejects if the signal fails first.
 * Settling an already settled signal does nothing.
 */
export type Signal<T> = {
  resolve: (value: T) => void;
  fail: (reason: string) => void;
  wait: () => Promise<T>;
};

export function createSignal<T>(): Signal<T> {
  let state:
    | { status: 'pending' }
    | { status: 'resolved'; value: T }
    | { status: 'failed'; reason: string } = { status: 'pending' };
  const waiters: Waiter<T>[] = [];

  return {
    resolve(value) {
      if (state.status !== 'pending') {
        return;
      }
      state = { status: 'resolved', value };
      for (const waiter of waiters.splice(0)) {
        waiter.resolve(value);
      }
    },
    fail(reason) {
      if (state.status !== 'pending') {
        return;
      }
      state = { status: 'failed', reason };
      for (const waiter of waiters.splice(0)) {
        waiter.reject(reason);
      }
    },
    async wait() {
      if (state.status === 'resolved') {
        return state.value;
      }
      if (state.status === 'failed') {
        throw new Error(state.reason);
      }
      const waiter = createWaiter<T>();
      waiters.push(waiter);
      return waiter.promise;
    },
  };
}

type Waiter<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: string) => void;
};

/**
 * The error is created here, inside the `next()`/`wait()` call, so its stack trace
 * points at the test line that was waiting rather than at whatever settled the waiter.
 */
function createWaiter<T>(): Waiter<T> {
  const { promise, resolve, reject } = Promise.withResolvers<T>();
  const error = new Error();
  return {
    promise,
    resolve,
    reject(reason) {
      error.message = reason;
      reject(error);
    },
  };
}
