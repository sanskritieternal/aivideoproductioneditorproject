// A provider's error as a short readable sentence (APP-869). Image and text providers answer a failure with a JSON
// body such as {"error":{"code":400,"message":"...","status":"INVALID_ARGUMENT"}}; showing that body in a banner
// is noise. The sentence is the error's own message; the HTTP code and status go in `detail`, for a small second line or a title.

export const READABLE_ERROR_MAX = 200;

export type ReadableProviderError = {
  /** One short sentence for the person. */
  message: string;
  /** What the sentence leaves out: the provider's words before the JSON, the HTTP code and the status. Empty when there is none. */
  detail: string;
};

const clip = (text: string, max: number): string => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
};

type Parsed = { message: string; code?: string | number; status?: string };

const parseJsonError = (text: string): Parsed | null => {
  const start = text.indexOf('{');
  if (start < 0) return null;
  let data: unknown;
  try { data = JSON.parse(text.slice(start)); } catch { return null; }
  if (!data || typeof data !== 'object') return null;
  const body = data as { error?: unknown; message?: unknown; code?: unknown; status?: unknown };
  const inner = body.error && typeof body.error === 'object' ? body.error as { message?: unknown; code?: unknown; status?: unknown } : null;
  const message = inner?.message ?? (typeof body.error === 'string' ? body.error : undefined) ?? body.message;
  if (typeof message !== 'string' || !message.trim()) return null;
  const code = inner?.code ?? body.code;
  const status = inner?.status ?? body.status;
  return {
    message: message.trim(),
    code: typeof code === 'string' || typeof code === 'number' ? code : undefined,
    status: typeof status === 'string' ? status : undefined,
  };
};

/** A program on this computer that is not running (APP-921): "connect ECONNREFUSED 127.0.0.1:38108" says nothing a person can act on. */
const refusedLocal = (text: string): ReadableProviderError | null => {
  const found = /ECONNREFUSED[^0-9]*(?:127\.0\.0\.1|localhost|::1)[:\]]*(\d{2,5})/i.exec(text);
  if (!found) return null;
  const port = found[1];
  const message = port === '38108'
    ? "VEO Studio's local engine is not running (nothing is listening on port 38108). Switch on the API Engine in VEO Studio, or choose a hosted VEO Studio model instead."
    : `Nothing is listening on port ${port} of this computer. Start that program, or choose another model.`;
  return { message, detail: `connection refused · port ${port}` };
};

/** A web page where text was expected (a "502 Bad Gateway" page from a hosted service): its title is the message, the HTML is dropped. */
const htmlPage = (text: string): ReadableProviderError | null => {
  if (!/<html[\s>]|<!doctype html/i.test(text)) return null;
  const title = /<title>([^<]{1,120})<\/title>/i.exec(text)?.[1]?.trim();
  const code = /HTTP\s+(\d{3})/i.exec(text)?.[1] || /(\d{3})\s/.exec(title || '')?.[1];
  const before = text.slice(0, text.search(/<html|<!doctype/i)).replace(/[\s:\-–]+$/, '').trim();
  const message = `${before && before.length <= 120 ? `${before}: ` : ''}${title || 'the service answered with a web page instead of data'}. This is usually short-lived: try again in a moment.`;
  return { message, detail: code ? `HTTP ${code}` : '' };
};

export const readableProviderError = (raw: unknown, max: number = READABLE_ERROR_MAX): ReadableProviderError => {
  const text = (raw instanceof Error ? raw.message : String(raw ?? '')).trim();
  if (!text) return { message: '', detail: '' };
  const refused = refusedLocal(text);
  if (refused) return refused;
  const page = htmlPage(text);
  if (page) return page;
  const parsed = parseJsonError(text);
  if (!parsed) return { message: clip(text, max), detail: '' };
  // A provider sometimes puts the whole JSON body inside the message of another one.
  const nested = parsed.message.startsWith('{') || parsed.message.includes('{"error"') ? parseJsonError(parsed.message) : null;
  const inner = nested || parsed;
  const before = text.slice(0, text.indexOf('{')).replace(/[\s:\-–]+$/, '').trim();
  const code = inner.code ?? parsed.code;
  const status = inner.status ?? parsed.status;
  const detail = [
    before && before.length <= 80 ? before : '',
    code !== undefined && code !== '' ? (typeof code === 'number' || /^\d{3}$/.test(String(code)) ? `HTTP ${code}` : String(code)) : '',
    status && status !== String(code) ? status : '',
  ].filter(Boolean).join(' · ');
  return { message: clip(inner.message, max), detail };
};
