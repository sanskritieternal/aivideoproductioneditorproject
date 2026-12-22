/**
 * Auteur Script Studio — AI-assisted review of a generated clip against the script (the reference
 * app ScriptFlow's "Eval" view, for inspiration only — this is a native, simpler
 * re-implementation).
 *
 * This reuses the SAME calling convention as this app's existing video-review feature
 * ("Review all takes" on the Project Hub's Filming phase): `reviewShotVideoWithGemini` in
 * `src/services/geminiService.ts` (built on `src/utils/videoReview.ts`'s prompt/schema/parsing
 * helpers). That function takes `{ video, videoUrl, prompt, references?, fps?, usage? }`, watches
 * the clip natively (frames + audio) and returns a structured, already-parsed verdict; it throws
 * (never returns an error object) when no Gemini key is configured, e.g. "Video review needs the
 * Gemini API (Settings → Google models → Gemini)." — this module matches that: it never calls
 * geminiService itself (the caller passes in `callVideoReview`, so this stays unit-testable and
 * network-free), and it turns a thrown error from that call into `{ ok: false, error: <message> }`
 * rather than throwing further, same message, so a UI built on both reads one error convention.
 */

export interface EvalScorecard { label: string; score: number /* 0-3 */; note?: string }

export type EvalOverallMatch = 'strong' | 'partial' | 'weak' | 'off-script';

export type EvalResult =
  | { ok: true; overallMatch: EvalOverallMatch; scorecards: EvalScorecard[]; primaryIssue?: string }
  | { ok: false; error: string };

/** Matches `reviewShotVideoWithGemini`'s payload shape in `src/services/geminiService.ts` (video +
 * videoUrl + prompt, with optional references/fps) — minus the fields this module never produces
 * itself (no concept references, no file uploads) — so a real implementation can be dropped in. */
export type CallVideoReview = (payload: {
  video: string;
  videoUrl: string;
  prompt: string;
  fps?: number;
}) => Promise<unknown>;

const MAX_SCORECARDS = 6;
const DEFAULT_LABELS = ['Camera direction followed', 'Dialogue delivered', 'Prop continuity', 'Pacing'];
const OVERALL_MATCHES: EvalOverallMatch[] = ['strong', 'partial', 'weak', 'off-script'];

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Accepts either an already-parsed object (what `reviewShotVideoWithGemini` itself returns) or a
 * raw answer string (possibly ```json-fenced or prose-wrapped, same defensive posture used
 * elsewhere in this folder) and returns a plain object, or null when nothing usable is found. */
const toObject = (raw: unknown): Record<string, unknown> | null => {
  if (isRecord(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const stripped = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const tryParse = (text: string): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(text);
      return isRecord(parsed) ? parsed : null;
    } catch { return null; }
  };
  const direct = tryParse(stripped);
  if (direct) return direct;
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  return start >= 0 && end > start ? tryParse(stripped.slice(start, end + 1)) : null;
};

/** 0-3, clamped; null (dropped) for anything that is not a usable number. */
const clampScore = (value: unknown): number | null => {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.max(0, Math.min(3, Math.round(number * 10) / 10));
};

const toScorecards = (value: unknown): EvalScorecard[] => {
  const list = Array.isArray(value) ? value : [];
  const cards: EvalScorecard[] = [];
  for (const item of list) {
    if (!isRecord(item)) continue;
    const label = typeof item.label === 'string' ? item.label.trim() : '';
    if (!label) continue;
    const score = clampScore(item.score);
    if (score === null) continue;
    const note = typeof item.note === 'string' ? item.note.trim() : '';
    cards.push(note ? { label, score, note } : { label, score });
    if (cards.length >= MAX_SCORECARDS) break;
  }
  return cards;
};

/** The weakest-scorecard fallback when the model gives no `overallMatch` of its own. */
const overallFromScorecards = (scorecards: EvalScorecard[]): EvalOverallMatch => {
  if (!scorecards.length) return 'weak';
  const lowest = Math.min(...scorecards.map((card) => card.score));
  if (lowest >= 2.5) return 'strong';
  if (lowest >= 1.5) return 'partial';
  if (lowest >= 0.5) return 'weak';
  return 'off-script';
};

const buildEvalPrompt = (relevantScriptText: string): string => [
  'You are the editor of a film, checking one generated clip against the script it was meant to realise. WATCH the whole clip and LISTEN to its sound.',
  `The relevant part of the script:\n---\n${relevantScriptText}\n---`,
  `Score each of these on a 0-3 scale (0 = not followed/not present, 1 = barely, 2 = mostly, 3 = fully followed/delivered): ${DEFAULT_LABELS.join(', ')}. You may add up to ${MAX_SCORECARDS} scorecards total if another aspect of the script matters here.`,
  'overallMatch — one of "strong", "partial", "weak", "off-script": how well the clip as a whole matches the script. primaryIssue — the single biggest problem, in one sentence (omit if none).',
  'Answer with JSON: {"overallMatch": "...", "scorecards": [{"label": "...", "score": 0, "note": "..."}], "primaryIssue": "..."}.',
].join('\n\n');

/**
 * Checks one generated clip against the relevant script text. Never throws: a thrown/rejected
 * `callVideoReview` call, or a malformed/unusable answer, comes back as `{ ok: false, error }`
 * instead (a best-effort partial result is still returned when at least one scorecard parses).
 */
export const evaluateClipAgainstScript = async (videoUrl: string, relevantScriptText: string, callVideoReview: CallVideoReview): Promise<EvalResult> => {
  let raw: unknown;
  try {
    raw = await callVideoReview({ video: videoUrl, videoUrl, prompt: buildEvalPrompt(relevantScriptText) });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  const data = toObject(raw);
  if (!data) return { ok: false, error: 'The model returned no usable review of this clip.' };

  const scorecards = toScorecards(data.scorecards);
  if (!scorecards.length) return { ok: false, error: 'The model gave no usable scorecards for this clip.' };

  const overallRaw = typeof data.overallMatch === 'string' ? data.overallMatch.trim() : '';
  const overallMatch: EvalOverallMatch = OVERALL_MATCHES.includes(overallRaw as EvalOverallMatch)
    ? (overallRaw as EvalOverallMatch)
    : overallFromScorecards(scorecards);
  const primaryIssue = typeof data.primaryIssue === 'string' ? data.primaryIssue.trim() : '';

  return { ok: true, overallMatch, scorecards, ...(primaryIssue ? { primaryIssue } : {}) };
};
