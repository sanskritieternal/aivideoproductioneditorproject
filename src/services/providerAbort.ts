// Stopping provider calls that are in flight (audit D-011).
//
// A run that can be stopped hands its own AbortSignal to its own calls (on the usage tag), and each provider service passes it here.
// There is no shared list of signals: one added every run's Stop to every request in the app (audit F-0430).
// A job that was already submitted can still finish at the provider and be billed there; only the waiting stops.

/** Default per-request HTTP timeout for provider API calls (2 minutes). */
export const DEFAULT_PROVIDER_TIMEOUT_MS = 120_000;

/** fetch for the provider services; `init.signal` is the caller's own Stop, when it has one. */
export const providerFetch = (
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs: number = DEFAULT_PROVIDER_TIMEOUT_MS,
): Promise<Response> => {
  const controller = new AbortController();
  const callerSignal = init?.signal;
  let timedOut = false;

  const onCallerAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const timer = timeoutMs > 0
    ? setTimeout(() => {
      timedOut = true;
      controller.abort(new Error(`Provider request timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs)
    : undefined;

  return fetch(input, { ...init, signal: controller.signal })
    .catch((error) => {
      if (timedOut) {
        throw new Error(`Provider request timed out after ${Math.round(timeoutMs / 1000)}s`);
      }
      throw error;
    })
    .finally(() => {
      if (timer !== undefined) clearTimeout(timer);
      if (callerSignal) callerSignal.removeEventListener('abort', onCallerAbort);
    });
};

/**
 * True when an error means the person (or a run) cancelled the call, not that the provider failed. A fallback that sends the request
 * again with another payload must not do so after a cancel: it would start, and pay for, a second job after Stop (plan 99).
 */
export const isProviderCancel = (error: unknown): boolean => {
  const e = error as { name?: string; message?: string } | null;
  return Boolean(e && (e.name === 'AbortError' || e.name === 'ShotStoppedError' || /^cancell?ed\.?$|abort(ed)?/i.test(String(e.message || ''))));
};
