/**
 * Auteur Script Studio — AI co-writing (propose a patch, draft from a brief, review lint/audit
 * findings). Three pure, testable async operations; the actual text-model call is passed in by
 * the caller (`callTextModel`) so nothing here ever reaches the network or IPC directly.
 *
 * The calling convention mirrors the Script Generator's Topics page (`src/scriptgen/topicsAbout.ts`),
 * which calls `askStructuredJson` from `src/services/geminiService.ts` — prompt + JSON schema in,
 * JSON text out — gated on `getPipelineTextAvailability()` from `src/services/pipelineTextService.ts`.
 * That function and its gate are app-wide services (not Script Generator code), so they are imported
 * directly; only the *shape* of the calling convention is copied, never Script Generator code itself.
 */
import { getPipelineTextAvailability } from '../services/pipelineTextService.ts';

/** A configured text model, called with a prompt and a plain JSON schema (Gemini-style type names:
 * OBJECT, STRING, ARRAY, NUMBER ...); resolves to the model's raw answer text. Matches `AskStructured`
 * in `src/scriptgen/topics.ts` and `askStructuredJson` in `src/services/geminiService.ts`. */
export type CallTextModel = (prompt: string, schema: Record<string, unknown>) => Promise<string>;

export type AiCoWriterResult<T> = { ok: true } & T | { ok: false; error: string };

const NOT_CONFIGURED = (): string => getPipelineTextAvailability().reason || 'Choose a text model first (Settings).';
const isReady = (): boolean => getPipelineTextAvailability().available;

/** Strips a ```json fence (or a bare ``` fence) and parses the rest as a JSON object. Never throws:
 * returns null on anything that is not a JSON object, same defensive posture as topicsAbout.ts. */
const parseObject = (answer: string): Record<string, unknown> | null => {
  if (typeof answer !== 'string' || !answer.trim()) return null;
  const stripped = answer.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const tryParse = (text: string): Record<string, unknown> | null => {
    try {
      const raw = JSON.parse(text);
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null;
    } catch { return null; }
  };
  const direct = tryParse(stripped);
  if (direct) return direct;
  // Prose-wrapped JSON: pull out the first {...} span and try that.
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start >= 0 && end > start) return tryParse(stripped.slice(start, end + 1));
  return null;
};

const asString = (value: unknown): string => (typeof value === 'string' ? value : '');

const callSafely = async (callTextModel: CallTextModel, prompt: string, schema: Record<string, unknown>): Promise<{ ok: true; answer: string } | { ok: false; error: string }> => {
  try {
    const answer = await callTextModel(prompt, schema);
    return { ok: true, answer };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
};

// ---- propose a patch to the current script -------------------------------------------------------------------------------------

export type ProposeScriptPatchResult = AiCoWriterResult<{ patchedText: string; summary: string; questions?: string[] }>;

/** An answer the writer gave to a question of the model. */
export type AnsweredQuestion = { question: string; answer: string };
export const MAX_QUESTIONS = 3;

const PATCH_SCHEMA = {
  type: 'OBJECT',
  properties: { patchedText: { type: 'STRING' }, summary: { type: 'STRING' }, questions: { type: 'ARRAY', items: { type: 'STRING' } } },
};

const buildPatchPrompt = (scriptText: string, instruction: string, answers: AnsweredQuestion[]): string => [
  'You are co-writing a script in the "Auteur Script" plain-text grammar (macro-blocks like [INTENT], [EXECUTION] with S1/S2/... macro-states and "->" sub-states, and inline tags such as [CAM 01], Name says (tone) {line}, <sound>, (music cue)).',
  `Current script:\n---\n${scriptText}\n---`,
  `Instruction: ${instruction}`,
  ...(answers.length ? [`The writer answered your questions:\n${answers.map((entry) => `- ${entry.question}\n  ${entry.answer}`).join('\n')}`] : []),
  'Rewrite the WHOLE script to follow the instruction, keeping the grammar valid and keeping everything the instruction does not ask you to change. Copy unchanged lines letter by letter, in their own language and script.',
  'Answer with JSON: {"patchedText": "...the full new script text...", "summary": "one line describing what changed"}.',
  answers.length ? 'Do not ask more questions.' : `Only when the instruction can be read in two very different ways, answer {"questions": ["..."]} in place of a script: at most ${MAX_QUESTIONS} short questions.`,
].join('\n\n');

/** Rejects a patch that is empty or wildly shorter than the original (a truncated/garbage answer),
 * same sanity-guard idea for both propose functions below. */
const looksTruncated = (original: string, patched: string): boolean => {
  if (!patched.trim()) return true;
  const originalLen = original.trim().length;
  if (originalLen < 20) return false; // too small a base to judge a ratio
  return patched.trim().length < originalLen * 0.2;
};

export const proposeScriptPatch = async (scriptText: string, instruction: string, callTextModel: CallTextModel, answers: AnsweredQuestion[] = []): Promise<ProposeScriptPatchResult> => {
  if (!isReady()) return { ok: false, error: NOT_CONFIGURED() };
  const call = await callSafely(callTextModel, buildPatchPrompt(scriptText, instruction, answers), PATCH_SCHEMA);
  if ('error' in call) return { ok: false, error: call.error };
  const data = parseObject(call.answer);
  if (!data) return { ok: false, error: 'The model did not answer with a script patch. Try again.' };
  const patchedText = asString(data.patchedText);
  const questions = (Array.isArray(data.questions) ? data.questions : []).map((entry) => asString(entry).trim()).filter(Boolean).slice(0, MAX_QUESTIONS);
  if (!patchedText.trim() && questions.length && !answers.length) return { ok: true, patchedText: '', summary: '', questions };
  if (looksTruncated(scriptText, patchedText)) return { ok: false, error: 'The model\'s answer looked cut short or empty. Try again.' };
  return { ok: true, patchedText, summary: asString(data.summary) };
};

// ---- propose a new draft from a one-paragraph brief ----------------------------------------------------------------------------

export type ProposeScriptDraftResult = AiCoWriterResult<{ scriptText: string }>;

const DRAFT_SCHEMA = {
  type: 'OBJECT',
  properties: { scriptText: { type: 'STRING' } },
  required: ['scriptText'],
};

const buildDraftPrompt = (briefText: string): string => [
  'Write a new script from scratch in the "Auteur Script" plain-text grammar: bracketed macro-blocks such as [INTENT], [AESTHETIC], [EXECUTION]; inside [EXECUTION], macro-states S1, S2, S3 ... each with a first line and, optionally, "->" sub-state lines; inline tags like [CAM 01], Name says (tone) {the line}, <sound>, (music cue).',
  `One-paragraph brief:\n${briefText}`,
  'Write at least an [INTENT] block and an [EXECUTION] block with two or more macro-states.',
  'Answer with JSON: {"scriptText": "...the full new script text..."}.',
].join('\n\n');

const MIN_DRAFT_LENGTH = 20;

export const proposeScriptDraft = async (briefText: string, callTextModel: CallTextModel): Promise<ProposeScriptDraftResult> => {
  if (!isReady()) return { ok: false, error: NOT_CONFIGURED() };
  const call = await callSafely(callTextModel, buildDraftPrompt(briefText), DRAFT_SCHEMA);
  if ('error' in call) return { ok: false, error: call.error };
  const data = parseObject(call.answer);
  if (!data) return { ok: false, error: 'The model did not answer with a script draft. Try again.' };
  const scriptText = asString(data.scriptText);
  if (scriptText.trim().length < MIN_DRAFT_LENGTH) return { ok: false, error: 'The model\'s answer looked cut short or empty. Try again.' };
  return { ok: true, scriptText };
};

// ---- review lint/audit findings and suggest improvements -----------------------------------------------------------------------

export type ReviewSuggestion = { message: string; relatedLine?: number };
export type ReviewScriptIssuesResult = AiCoWriterResult<{ suggestions: ReviewSuggestion[] }>;

const REVIEW_SCHEMA = {
  type: 'OBJECT',
  properties: {
    suggestions: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { message: { type: 'STRING' }, relatedLine: { type: 'NUMBER' } }, required: ['message'] },
    },
  },
  required: ['suggestions'],
};

const MAX_SUGGESTIONS = 5;

const buildReviewPrompt = (scriptText: string, lintIssues: unknown[], auditFindings: unknown[]): string => [
  'You are reviewing a script in the "Auteur Script" plain-text grammar against a grammar linter and a continuity auditor.',
  `Script:\n---\n${scriptText}\n---`,
  `Lint findings (JSON): ${JSON.stringify(lintIssues ?? [])}`,
  `Audit findings (JSON): ${JSON.stringify(auditFindings ?? [])}`,
  `Suggest ${MAX_SUGGESTIONS <= 5 ? '1 to 5' : String(MAX_SUGGESTIONS)} one-sentence improvements a writer could make, each tied to a finding above where possible.`,
  'Answer with JSON: {"suggestions": [{"message": "...", "relatedLine": 12}]}. Omit relatedLine when none applies.',
].join('\n\n');

export const reviewScriptIssues = async (scriptText: string, lintIssues: unknown[], auditFindings: unknown[], callTextModel: CallTextModel): Promise<ReviewScriptIssuesResult> => {
  if (!isReady()) return { ok: false, error: NOT_CONFIGURED() };
  const call = await callSafely(callTextModel, buildReviewPrompt(scriptText, lintIssues, auditFindings), REVIEW_SCHEMA);
  if ('error' in call) return { ok: false, error: call.error };
  const data = parseObject(call.answer);
  // A malformed/unusable answer is not an error here: an empty suggestion list is a valid, if
  // unhelpful, result (per the spec: "never throwing on a bad response").
  const rawList = data && Array.isArray(data.suggestions) ? data.suggestions : [];
  const suggestions: ReviewSuggestion[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as { message?: unknown; relatedLine?: unknown };
    const message = asString(entry.message).trim();
    if (!message) continue;
    const relatedLine = typeof entry.relatedLine === 'number' && Number.isFinite(entry.relatedLine) ? entry.relatedLine : undefined;
    suggestions.push(relatedLine !== undefined ? { message, relatedLine } : { message });
    if (suggestions.length >= MAX_SUGGESTIONS) break;
  }
  return { ok: true, suggestions };
};
