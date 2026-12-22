/**
 * Polls a getter until it returns a value, or a deadline passes. Used where a lazy-loaded page
 * (for example Project Hub, `App.tsx`) needs a moment to mount and register its live bindings
 * before an agent tool can use them: a fixed small attempt count was too short for a cold first
 * mount (the chunk has to load), so this waits by wall-clock time instead (APP-966).
 */
export const pollUntilReady = async <T>(
  getCurrent: () => T | null | undefined,
  tick: () => Promise<void>,
  timeoutMs: number,
): Promise<T> => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = getCurrent();
    if (value) return value;
    if (Date.now() >= deadline) throw new Error('Timed out waiting.');
    await tick();
  }
};
