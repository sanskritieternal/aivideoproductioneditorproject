/**
 * Unified AI Provider Gateway (PKG-10).
 *
 * Wraps provider calls with AbortSignal propagation, configurable timeout,
 * failure classification via the existing `providerFailure.ts`, retry/backoff
 * only for retryable failures, and structured usage-tag metadata.
 */

import { classifyFailure, type Failure } from '../services/providerFailure.ts';

export type ProviderUsageTag = {
  provider: string;
  model?: string;
  operation: string;
  projectPath?: string;
  sceneNumber?: number;
  shot?: number;
};

export type ProviderRequestOptions = {
  tag: ProviderUsageTag;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  signal?: AbortSignal;
  /** Optional hook called whenever a failure is classified (before retrying or throwing). */
  onFailure?: (failure: Failure, attempt: number) => void;
  /** Injectable sleep for deterministic tests. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
};

export type ProviderRequestResult<T> = {
  data: T;
  attempts: number;
  elapsedMs: number;
  tag: ProviderUsageTag;
};

const DEFAULT_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_BASE_DELAY_MS = 350;

const defaultSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error('Cancelled'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error('Cancelled'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

const combineSignals = (parent: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; cleanup: () => void; timedOut: () => boolean } => {
  const controller = new AbortController();
  let didTimeout = false;
  const onParentAbort = () => controller.abort(parent?.reason ?? new Error('Cancelled'));
  if (parent) {
    if (parent.aborted) controller.abort(parent.reason ?? new Error('Cancelled'));
    else parent.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer = setTimeout(() => {
    didTimeout = true;
    controller.abort(new Error(`Provider request timed out after ${timeoutMs}ms`));
  }, timeoutMs);
  return {
    signal: controller.signal,
    timedOut: () => didTimeout,
    cleanup: () => {
      clearTimeout(timer);
      parent?.removeEventListener('abort', onParentAbort);
    },
  };
};

export async function executeProviderRequest<T>(
  run: (signal: AbortSignal, attempt: number) => Promise<T>,
  options: ProviderRequestOptions,
): Promise<ProviderRequestResult<T>> {
  const timeoutMs = Math.max(100, options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const maxRetries = Math.max(0, options.maxRetries ?? DEFAULT_MAX_RETRIES);
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS);
  const sleep = options.sleep ?? defaultSleep;
  const startedAt = Date.now();

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
    const combined = combineSignals(options.signal, timeoutMs);
    try {
      const data = await run(combined.signal, attempt);
      return {
        data,
        attempts: attempt,
        elapsedMs: Date.now() - startedAt,
        tag: options.tag,
      };
    } catch (error) {
      lastError = error;
      const failure = classifyFailure(
        combined.timedOut() ? new Error(`timeout after ${timeoutMs}ms`) : error,
      );
      options.onFailure?.(failure, attempt);
      const canRetry = failure.retryable && attempt <= maxRetries && !options.signal?.aborted;
      if (!canRetry) throw error;
      const delayMs = failure.retryAfterMs ?? Math.round(baseDelayMs * Math.pow(2, attempt - 1));
      await sleep(delayMs, options.signal);
    } finally {
      combined.cleanup();
    }
  }
  throw lastError;
}
