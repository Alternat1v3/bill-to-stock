/** Worth another try: the service was busy (5xx) or the connection broke. Not a wrong key, a used-up limit or a timeout. */
export function isPassing(error: unknown): boolean {
  const { status, name = '' } = (error ?? {}) as { status?: number; name?: string };
  if (/timeout|abort/i.test(name)) return false;
  return status === undefined ? /connection|fetch/i.test(name) : status >= 500;
}

/** Runs `work` again after a passing error, up to twice, waiting a little longer each time. */
export async function withRetry<T>(work: () => Promise<T>, waits = [1000, 3000]): Promise<T> {
  for (const wait of waits) {
    try {
      return await work();
    } catch (error) {
      if (!isPassing(error)) throw error;
      console.warn('Trying again after:', error instanceof Error ? `${error.name}: ${error.message}` : error);
      await new Promise((done) => setTimeout(done, wait));
    }
  }
  return work();
}
