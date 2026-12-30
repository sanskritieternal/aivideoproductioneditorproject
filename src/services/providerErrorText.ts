// A provider's error as a short readable sentence (APP-869). Image and text providers answer a failure with a JSON
// body such as {"error":{"code":400,"message":"...","status":"INVALID_ARGUMENT"}}; showing that body in a banner
// is noise. The sentence is the error's own message; the HTTP code and status go in `detail`, for a small second line or a title.

import { classifyFailure } from './providerFailure.ts';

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

export type FailureAdvice = {
  /** A short name for the kind of problem, used as the filter on the Error log page. */
  title: string;
  summary: string;
  nextStep: string;
};

// Failures whose own words mislead or say too little. Each sentence pair stays short: a banner shows 200 characters.
const KNOWN: Array<{ pattern: RegExp; advice: FailureAdvice }> = [
  {
    pattern: /PUBLIC_ERROR_MINOR/,
    advice: { title: 'Child safety', summary: "The model's child-safety rule refused it: the prompt or a picture involves a child or teenager.", nextStep: 'Use a shot without them, or try another model.' },
  },
  {
    pattern: /already have \d+ (images|videos|clips) in progress/i,
    advice: { title: 'Provider busy', summary: 'The provider is already making as many at once as it allows.', nextStep: 'Wait for one to finish, then try again.' },
  },
  {
    pattern: /did not finish before the polling limit|polling limit was reached/i,
    advice: { title: 'Stopped waiting', summary: 'The app stopped waiting; the job may still finish on the server.', nextStep: 'Check there before retrying, or raise "Maximum status checks".' },
  },
];

const knownAdvice = (reason: string): FailureAdvice | null => KNOWN.find((entry) => entry.pattern.test(reason))?.advice ?? null;

const TITLES: Record<string, string> = {
  'auth': 'Key refused', 'quota-exhausted': 'Out of credit', 'rate-limited': 'Provider busy', 'content-policy': 'Refused by safety rules',
  'bad-request': 'Not accepted', 'timeout': 'Too slow', 'network': 'Not reachable', 'server': 'Provider problem', 'cancelled': 'Stopped', 'unknown': 'Other',
};

/** What happened and what to do about it, for any failure reason. */
export const explainFailure = (reason: string): FailureAdvice => {
  const known = knownAdvice(reason);
  if (known) return known;
  // Kept out of KNOWN: a banner shows the message itself, which names the service whose key is missing.
  if (/API key is missing/i.test(reason)) return { title: 'Key missing', summary: reason.trim(), nextStep: 'Add the key in Settings, then try again.' };
  const failure = classifyFailure(reason);
  return { title: TITLES[failure.kind], summary: failure.summary, nextStep: failure.nextStep };
};

/**
 * Whether a failed step cost money, said only as far as it is known (audit WP-42): a refused request was never worked on;
 * anything that broke while the provider may have been working is left to the account to tell.
 */
export const chargeNote = (reason: string): string => {
  if (/API key is missing|Local only is on|ECONNREFUSED/i.test(reason)) return 'Nothing was charged.';
  const { kind } = classifyFailure(reason);
  if (kind === 'auth' || kind === 'quota-exhausted' || kind === 'rate-limited' || kind === 'bad-request') return 'Nothing was charged.';
  return 'You may have been charged: check your provider account.';
};

/** The banner for a storyboard picture that could not be made. */
export const shotFailureMessage = (reason: string): string => {
  const known = knownAdvice(reason);
  if (known) return `Failed to generate shot: ${known.summary} ${known.nextStep}`;
  const said = reason.trim().replace(/\.+$/, '');
  const failure = classifyFailure(reason);
  // Changing references or the sketch only helps when the picture or the wording was refused.
  const advice = failure.kind === 'content-policy' ? 'Try removing complex references or sketching simpler composition.'
    : failure.kind === 'unknown' ? '' : failure.nextStep;
  return `Failed to generate shot: ${said}.${advice ? ` ${advice}` : ''}`;
};

export const readableProviderError = (raw: unknown, max: number = READABLE_ERROR_MAX): ReadableProviderError => {
  const text = (raw instanceof Error ? raw.message : String(raw ?? '')).trim();
  if (!text) return { message: '', detail: '' };
  const known = knownAdvice(text);
  if (known) return { message: `${known.summary} ${known.nextStep}`, detail: known.title };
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
