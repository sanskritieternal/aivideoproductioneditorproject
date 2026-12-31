// Auto picks only among models whose service has a key on this computer (audit WP-39, F-0211). When none can do the job, nothing
// is sent and the message names the keys that would.

/** The catalog's provider labels name the maker in places; these are the services whose key is needed. */
const SERVICE_BY_LABEL: Record<string, string> = {
  google: 'gemini', 'gemini api': 'gemini', banana: 'gemini',
  bytedance: 'replicate', qwen: 'replicate', seedream: 'replicate', openai: 'replicate',
};
export const serviceForProvider = (label: string): string => SERVICE_BY_LABEL[label.toLowerCase()] || label.toLowerCase();

const SERVICE_NAMES: Record<string, string> = { fal: 'fal.ai', gemini: 'Google Gemini', replicate: 'Replicate', xai: 'xAI' };

const stored = (name: string): string => {
  try { return globalThis.localStorage?.getItem(name) || ''; } catch { return ''; }
};
/** The key the build was given, when there is one. */
const builtInGeminiKey = (): string => {
  try { return process.env.API_KEY || ''; } catch { return ''; }
};

export const hasServiceKey = (service: string): boolean => {
  if (service === 'gemini') return Boolean(builtInGeminiKey() || stored('gemini_api_key'));
  if (service === 'fal' || service === 'replicate' || service === 'xai') return Boolean(stored(`${service}_api_key`));
  return false;
};

/**
 * Runs an Auto picker over the models that have a key. `everyKeyIsThere` is for hosted billing, where the service holds the keys.
 * Throws, before anything is paid, when no model with a key can do the job.
 */
export const pickWithKeys = <T extends string, P extends { model: T; ranked: T[] }>(
  options: ReadonlyArray<{ id: T; provider: string }>,
  pick: (available: readonly T[]) => P,
  kind: 'video' | 'picture',
  { hasKey = hasServiceKey, everyKeyIsThere = false }: { hasKey?: (service: string) => boolean; everyKeyIsThere?: boolean } = {},
): P => {
  const ids = options.map((option) => option.id);
  const keyed = pick(everyKeyIsThere ? ids : options.filter((option) => hasKey(serviceForProvider(option.provider))).map((option) => option.id));
  if (keyed.ranked.length > 0) return keyed;
  const wanted = pick(ids).ranked.map((id) => serviceForProvider(options.find((option) => option.id === id)?.provider || ''));
  const names = [...new Set(wanted.map((service) => SERVICE_NAMES[service] || service))].filter(Boolean);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] || 'a provider';
  throw new Error(`Auto has no ${kind} model it can use for this: it needs a key for ${list}. Nothing was sent. Add a key in Settings → AI providers, or choose a model yourself.`);
};
