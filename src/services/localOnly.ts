// "Local only" in the window: a step that would go online is refused with the reason (audit WP-41).
// The main process closes the same way (electron/local-only.js); this is here so the message says why.

type Bridge = { get: () => Promise<boolean>; set: (value: boolean) => Promise<boolean> };

let enabled = false;

const bridge = (): Bridge | undefined => (typeof window !== 'undefined' ? (window as any).electron?.localOnly : undefined);

export const isLocalOnlyAvailable = () => Boolean(bridge());

const isLoopbackHost = (host: string) => {
  const name = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return name === 'localhost' || name.endsWith('.localhost') || name === '::1' || name === '0.0.0.0' || /^127(\.\d{1,3}){3}$/.test(name);
};

/** The reason this address may not be reached now, or null. */
export const onlineStepRefusal = (url: string, base?: string): string | null => {
  if (!enabled) return null;
  let parsed: URL;
  try { parsed = new URL(url, base); } catch { return null; }
  if (!/^(https?|wss?|ftp):$/.test(parsed.protocol) || isLoopbackHost(parsed.hostname)) return null;
  return `Local only is on, so this step was not run: it would go online (${parsed.hostname}). Switch Local only off in Settings to run it.`;
};

export const getLocalOnly = async (): Promise<boolean> => {
  enabled = Boolean(await bridge()?.get());
  return enabled;
};

export const setLocalOnly = async (value: boolean): Promise<boolean> => {
  enabled = Boolean(await bridge()?.set(value));
  return enabled;
};

/** Called once at start-up: every fetch of the window asks first. */
export const installLocalOnlyFetch = (): void => {
  if (!bridge()) return;
  void getLocalOnly();
  const send = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const refusal = onlineStepRefusal(url, window.location.href);
    return refusal ? Promise.reject(new Error(refusal)) : send(input, init);
  };
};
