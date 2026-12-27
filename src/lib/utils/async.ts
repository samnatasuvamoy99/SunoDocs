export async function mapConcurrent<T, R>(values: readonly T[], concurrency: number, action: (value: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(values.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(values.length, Math.max(1, Math.floor(concurrency))) }, async () => {
    while (next < values.length) { const index = next++; results[index] = await action(values[index], index); }
  }));
  return results;
}

/** Only overlapping work is shared; settled results are never cached. */
export function singleFlight<T>() {
  const active = new Map<string, Promise<T>>();
  return (key: string, action: () => Promise<T>): Promise<T> => {
    const existing = active.get(key);
    if (existing) return existing;
    const task = Promise.resolve().then(action).finally(() => active.delete(key));
    active.set(key, task);
    return task;
  };
}
