/**
 * What the window does with an error nobody caught.
 *
 * Before the app has mounted there is nothing to fall back to, so a full-page error overlay is right.
 * After it has mounted, an unhandled promise rejection or a stray script error must not wipe the page
 * (the sidebar, the open project and the unsaved work with it): it becomes a notice and a log line.
 * A render error inside a workspace is caught by WorkspaceErrorBoundary and never reaches here.
 */

export type FatalErrorAction = 'overlay' | 'notify';

let appMounted = false;

export const markAppMounted = (): void => {
  appMounted = true;
};

export const isAppMounted = (): boolean => appMounted;

/** Test hook; the app never unmounts. */
export const resetAppMountedForTests = (): void => {
  appMounted = false;
};

export const decideFatalErrorAction = (mounted: boolean = appMounted): FatalErrorAction => (mounted ? 'notify' : 'overlay');

export const describeError = (error: unknown): string => {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return String(error);
  }
};

/** A full drive makes the browser database fail with a long internal message; say what to do instead (APP-1039). */
export const explainError = (message: string): string => (/FILE_ERROR_NO_SPACE|QuotaExceededError/i.test(message)
  ? 'The drive that holds the editor\'s data is full, so the last change was not saved. Free some space on it, then try again.'
  : message);

/** Browsers report this for harmless layout work; it is never worth a notice. */
export const isIgnorableWindowError = (message: string): boolean =>
  /ResizeObserver loop (limit exceeded|completed with undelivered notifications)/i.test(message);
