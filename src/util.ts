export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export interface Throttled<A extends unknown[]> {
  (...args: A): void;
  flush(): void;
  cancel(): void;
}

/** Leading + trailing throttle. `flush()` runs a pending trailing call now. */
export function throttle<A extends unknown[]>(fn: (...args: A) => void, wait: number): Throttled<A> {
  let lastCall = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: A | null = null;

  const run = (args: A): void => {
    lastCall = Date.now();
    pending = null;
    fn(...args);
  };

  const throttled = ((...args: A): void => {
    pending = args;
    const remaining = wait - (Date.now() - lastCall);

    if (remaining <= 0) {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      run(args);
      return;
    }

    if (timer === null) {
      timer = setTimeout(() => {
        timer = null;
        const argsToRun = pending;
        if (argsToRun) run(argsToRun);
      }, remaining);
    }
  }) as Throttled<A>;

  throttled.flush = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    const argsToRun = pending;
    if (argsToRun) run(argsToRun);
  };

  throttled.cancel = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pending = null;
  };

  return throttled;
}
