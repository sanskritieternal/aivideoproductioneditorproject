/**
 * Moves API keys and cloud tokens out of plain-text localStorage into the desktop app's encrypted store.
 *
 * Dozens of places read and write these with localStorage.getItem/setItem/removeItem and need the answer at once, so
 * instead of changing every caller this wraps those three methods for the secret names only. Everything else in
 * localStorage is untouched. The secrets are loaded once at start-up into memory; changes are written to the encrypted
 * store in the background. Keys therefore stay readable by the page while it runs (they are sent with requests), but no
 * longer sit on disk as plain text.
 *
 * If the computer has no credential store, nothing is wrapped and everything behaves as before.
 */

export type SecretBridge = {
  available: () => Promise<boolean>;
  loadAll: () => Promise<Record<string, string>>;
  set: (name: string, value: string) => Promise<unknown>;
  remove: (name: string) => Promise<unknown>;
  migrate: (secrets: Record<string, string>) => Promise<string[]>;
  /** Managed keys (electron/key-injection.js): when enabled, the page gets a placeholder for the names listed and the main process adds the key to requests. */
  managedInfo?: () => Promise<{ enabled: boolean; names: string[]; placeholder: string }>;
};

const SECRET_KEY_PATTERNS: RegExp[] = [
  /_api_key$/,
  /^sketchfab_token$/,
  /^unsplash_access_key$/,
  // A custom endpoint's key and a custom video server's auth value are kept in slots of their own (customEndpoints.ts, customVideoAdapter.ts).
  /^custom_endpoint_key_[A-Za-z0-9_.:-]+$/,
  /^custom_video_adapter_auth_v1$/,
  // The speech key and the own voice server's key had names that matched nothing above (audit F-0466).
  /^azure_speech_key$/,
  /^voice_studio_server_key_v1$/,
  /^cloud_(?:dropbox|google)_auth_v1$/,
  /^cloud_client_config_v1$/,
  /^cloud_oauth_(?:verifier|state)_v1$/,
];

export const isSecretKey = (name: string): boolean => SECRET_KEY_PATTERNS.some((pattern) => pattern.test(name));

type StorageProto = {
  getItem: (this: unknown, key: string) => string | null;
  setItem: (this: unknown, key: string, value: string) => void;
  removeItem: (this: unknown, key: string) => void;
};

export type InstallResult =
  | { state: 'active'; migrated: number }
  | { state: 'unavailable' }
  | { state: 'failed'; error: string };

let installed = false;

/**
 * `proto` is Storage.prototype and `storage` is window.localStorage (injectable for tests).
 * Resolves after the secrets are in memory, so call it before anything reads a key.
 */
export const installSecretStorage = async (
  proto: StorageProto,
  storage: object,
  bridge: SecretBridge | undefined,
): Promise<InstallResult> => {
  if (installed) return { state: 'active', migrated: 0 };
  if (!bridge) return { state: 'unavailable' };
  try {
    if (!(await bridge.available())) return { state: 'unavailable' };

    const memory = new Map<string, string>(Object.entries(await bridge.loadAll()));
    // Managed keys: for these names the page only ever reads the placeholder; the real value stays here for the write paths and goes to the main process.
    let managedNames = new Set<string>();
    let placeholder = '';
    try {
      const info = await bridge.managedInfo?.();
      if (info?.enabled && info.placeholder) { managedNames = new Set(info.names); placeholder = info.placeholder; }
    } catch { /* an older main process: keys stay readable as before */ }
    const rawGet = proto.getItem;
    const rawSet = proto.setItem;
    const rawRemove = proto.removeItem;

    // Move any plain-text copy left from an older version, and drop it only once the encrypted store has it.
    const leftovers: Record<string, string> = {};
    const stored = storage as { length: number; key: (index: number) => string | null };
    const names: string[] = [];
    for (let i = 0; i < stored.length; i += 1) {
      const name = stored.key(i);
      if (name && isSecretKey(name)) names.push(name);
    }
    for (const name of names) {
      const value = rawGet.call(storage, name);
      if (typeof value === 'string' && value && !memory.has(name)) leftovers[name] = value;
    }
    let migrated = 0;
    if (Object.keys(leftovers).length) {
      const safe = await bridge.migrate(leftovers);
      for (const name of safe) {
        memory.set(name, leftovers[name]);
        migrated += 1;
      }
    }
    for (const name of names) {
      // A value the store already had wins; the plain copy goes either way. A failed migration keeps its copy.
      if (memory.has(name)) rawRemove.call(storage, name);
    }

    const report = (action: string) => (error: unknown) => console.warn(`[secrets] could not ${action}:`, error instanceof Error ? error.message : error);

    proto.getItem = function getItem(this: unknown, key: string) {
      if (this === storage && isSecretKey(key)) {
        if (!memory.has(key)) return null;
        return managedNames.has(key) ? placeholder : (memory.get(key) as string);
      }
      return rawGet.call(this, key);
    };
    proto.setItem = function setItem(this: unknown, key: string, value: string) {
      if (this === storage && isSecretKey(key)) {
        const text = String(value);
        if (!text) {
          memory.delete(key);
          void bridge.remove(key).catch(report('remove a secret'));
          return;
        }
        memory.set(key, text);
        void bridge.set(key, text).catch(report('store a secret'));
        return;
      }
      rawSet.call(this, key, value);
    };
    proto.removeItem = function removeItem(this: unknown, key: string) {
      if (this === storage && isSecretKey(key)) {
        memory.delete(key);
        void bridge.remove(key).catch(report('remove a secret'));
        return;
      }
      rawRemove.call(this, key);
    };
    installed = true;
    return { state: 'active', migrated };
  } catch (error) {
    return { state: 'failed', error: error instanceof Error ? error.message : String(error) };
  }
};

/** Test hook. */
export const resetSecretStorageForTests = (): void => {
  installed = false;
};
