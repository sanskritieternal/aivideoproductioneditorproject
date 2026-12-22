// Step 5, the Fix and Fix all buttons: a repair for the kinds of checker messages that a real model leaves behind.
// Two kinds need no model (tags with spaces, a "high" rating that rests on one weak source); two ask the text model for one
// rewritten shot prompt (a prompt over 40 words, an unseen figure with no limit phrase). Plain functions (they run under node's test runner).
import { bibleOf, withBible } from './bible.ts';
import { normalizeTags, researchOf, withResearch } from './research.ts';
import { emptyDraft, isWritten, shotPlan, shotsOf, sourceLinesFor, withShots, type AskStructured } from './shots.ts';
import { scriptOf, withScript } from './script.ts';
import type { Run } from './types.ts';

export type FixKind = 'tags' | 'confidence' | 'prompt-length' | 'limit-phrase' | 'sheet' | 'card-sources' | 'sound' | 'titles' | 'glossary' | 'spoken-label';
export type IssueFix = { kind: FixKind; /** Shot label (S14-01) or fact id (F15); empty for the tags fix, which covers every source. */ target: string; /** The model is asked. */ ai: boolean };

/** Which repair, if any, goes with one checker message. */
export const fixFor = (text: string): IssueFix | null => {
  let m = /(?:^|\s)(S\d+-\d+): prompt has \d+ words \(max 40\)/.exec(text);
  if (m) return { kind: 'prompt-length', target: m[1], ai: true };
  m = /(?:^|\s)(S\d+-\d+): prompt says '[^']+' with no limit phrase/.exec(text);
  if (m) return { kind: 'limit-phrase', target: m[1], ai: true };
  if (/tag '[^']*' should be lowercase with no spaces/.test(text)) return { kind: 'tags', target: '', ai: false };
  m = /(?:^|\s)(S\d+-\d+): voiceoverText has a speaker label inside it/.exec(text);
  if (m) return { kind: 'spoken-label', target: m[1], ai: false };
  // APP-290: the warnings a real model leaves in step 5 that need no model to repair.
  m = /(?:^|\s)(S\d+-\d+): the preview line after the title may state a fact; list its sources/.exec(text);
  if (m) return { kind: 'card-sources', target: m[1], ai: false };
  m = /(?:^|\s)(S\d+-\d+): has narration but cites no source/.exec(text);
  if (m) return { kind: 'card-sources', target: m[1], ai: false };
  if (/narrated shots have both 'Sound - Music cue' and 'Sound - SFX \/ ambience' blank/.test(text)) return { kind: 'sound', target: '', ai: false };
  if (/§14: source title '[^']*' should be about 3-10 words/.test(text)) return { kind: 'titles', target: '', ai: false };
  m = /§4 glossary: meaning of '([^']*)' is over 25 words/.exec(text);
  if (m) return { kind: 'glossary', target: m[1], ai: false };
  m = /§7: (CH-[A-Z0-9-]+) appears in \d+ shots but its sheet is missing: (?:voiceNotes|speechStyle)/.exec(text);
  if (m) return { kind: 'sheet', target: m[1], ai: false };
  m = /^(F\d+) is rated high but rests on one source that is not primary/.exec(text.replace(/^2_Research\.md:?\s*/, ''));
  if (m) return { kind: 'confidence', target: m[1], ai: false };
  return null;
};

// ---- the repairs that need no model -------------------------------------------------------------------------------------------------

export const fixTags = (run: Run, now: string = new Date().toISOString()): { run: Run; changed: number } => {
  const research = researchOf(run);
  let changed = 0;
  const sources = research.sources.map((source) => {
    const next = normalizeTags(source.tags);
    if (next === source.tags) return source;
    changed += 1;
    return { ...source, tags: next };
  });
  return changed ? { run: withResearch(run, { ...research, sources }, now), changed } : { run, changed };
};

/** A fact rated "high" on one source that is not primary is rated "medium", which is what the checker says is honest. */
export const fixConfidence = (run: Run, factId: string, now: string = new Date().toISOString()): { run: Run; changed: boolean } => {
  const research = researchOf(run);
  const fact = research.facts.find((entry) => entry.id === factId);
  if (!fact || fact.confidence !== 'high') return { run, changed: false };
  return { run: withResearch(run, { ...research, facts: research.facts.map((entry) => (entry.id === factId ? { ...entry, confidence: 'medium' } : entry)) }, now), changed: true };
};

/** A character in two or more shots needs a whole sheet; for the voice lines of a silent one the app writes that it is silent. */
export const fixSheet = (run: Run, characterId: string, now: string = new Date().toISOString()): { run: Run; changed: boolean } => {
  const bible = bibleOf(run);
  const character = bible.characters.find((entry) => entry.id === characterId);
  if (!character) return { run, changed: false };
  const fields = { ...character.fields };
  let changed = false;
  if (!(fields.voiceNotes ?? '').trim()) { fields.voiceNotes = 'Silent; never speaks.'; changed = true; }
  if (!(fields.speechStyle ?? '').trim()) { fields.speechStyle = 'silent, gestures only'; changed = true; }
  if (!changed) return { run, changed };
  return { run: withBible(run, { ...bible, characters: bible.characters.map((entry) => (entry.id === characterId ? { ...entry, fields } : entry)) }, now), changed };
};

// APP-292: a spoken line that starts with a label and a colon ("Established fact: ...") is read by the checker as a speaker label.

const LEADING_LABEL = /^([A-Z][A-Za-z ]{1,20}):\s+(\S[\s\S]*)$/;

/** The line without the colon: a label that is a character's name is dropped (it is a speaker label), any other label is kept as spoken words ("Established fact. It grew."). */
export const relabelSpoken = (text: string, names: string[]): string => {
  const m = LEADING_LABEL.exec(text.trim());
  if (!m) return text;
  const label = m[1].trim(); const rest = m[2];
  if (names.some((name) => name.toLowerCase() === label.toLowerCase())) return rest;
  return `${label}. ${rest.charAt(0).toUpperCase()}${rest.slice(1)}`;
};

export const fixSpokenLabel = (run: Run, label: string, now: string = new Date().toISOString()): { run: Run; changed: boolean } => {
  const shot = shotPlan(run).find((entry) => entry.label === label);
  const script = scriptOf(run);
  const scene = shot ? script.scenes[shot.scene - 1] : undefined;
  if (!shot || !scene) return { run, changed: false };
  const names = [...bibleOf(run).characters.map((c) => c.fields.name ?? ''), 'NARRATOR', 'Narrator'].filter(Boolean);
  let changed = false;
  const lines = scene.lines.map((line) => { const next = relabelSpoken(line.text, names); if (next === line.text) return line; changed = true; return { ...line, text: next }; });
  if (!changed) return { run, changed: false };
  return { run: withScript(run, { ...script, scenes: script.scenes.map((s, i) => (i === shot.scene - 1 ? { ...s, lines } : s)) }, now), changed };
};

// APP-290: more repairs that need no model.

const wordsOf = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

/** A title cut to a label of at most 10 words: the part before the first comma or colon when that is 3 to 10 words, else the first 10 words. */
export const shortTitle = (title: string): string => {
  const words = wordsOf(title);
  if (words.length <= 10) return title;
  const lead = title.split(/[,:;]/)[0].trim();
  if (wordsOf(lead).length >= 3 && wordsOf(lead).length <= 10) return lead;
  return words.slice(0, 10).join(' ').replace(/[,:;.\s]+$/, '');
};

/** A glossary meaning cut to 25 words: its first sentence when that fits, else its first 25 words. */
export const shortMeaning = (meaning: string): string => {
  const first = meaning.trim().split(/(?<=[.!?])\s+/)[0];
  if (wordsOf(first).length <= 25) return first;
  return wordsOf(meaning).slice(0, 25).join(' ').replace(/[,:;\s]+$/, '').replace(/\.*$/, '') + '.';
};

export const fixTitles = (run: Run, now: string = new Date().toISOString()): { run: Run; changed: number } => {
  const research = researchOf(run);
  let changed = 0;
  const sources = research.sources.map((source) => { const next = shortTitle(source.title); if (next === source.title) return source; changed += 1; return { ...source, title: next }; });
  return changed ? { run: withResearch(run, { ...research, sources }, now), changed } : { run, changed };
};

export const fixGlossary = (run: Run, term: string, now: string = new Date().toISOString()): { run: Run; changed: boolean } => {
  const bible = bibleOf(run);
  const entry = bible.glossary.find((g) => g.term === term && wordsOf(g.meaning).length > 25);
  if (!entry) return { run, changed: false };
  return { run: withBible(run, { ...bible, glossary: bible.glossary.map((g) => (g === entry ? { ...g, meaning: shortMeaning(g.meaning) } : g)) }, now), changed: true };
};

/** A card whose spoken preview line has no source: it cites the sources of its chapter's facts, or says "No factual claim" when the chapter has none. */
export const fixCardSources = (run: Run, label: string, now: string = new Date().toISOString()): { run: Run; changed: boolean; note: string } => {
  const shot = shotPlan(run).find((entry) => entry.label === label && entry.kind !== 'narrated');
  if (!shot) return { run, changed: false, note: `${label} was left as it is.` };
  const facts = scriptOf(run).scenes.filter((scene) => scene.chapter === shot.chapter).flatMap((scene) => scene.facts);
  const lines = sourceLinesFor(run, facts);
  const shots = shotsOf(run);
  const draft = shots.drafts[shot.key] ?? { ...emptyDraft() };
  const value = lines.length ? lines.join('\n') : 'No factual claim';
  if (draft.sources === value) return { run, changed: false, note: `${label} was left as it is.` };
  const next = withShots(run, { ...shots, drafts: { ...shots.drafts, [shot.key]: { ...draft, sources: value } } }, now);
  return { run: next, changed: true, note: lines.length ? `${label} cites the ${lines.length} source${lines.length === 1 ? '' : 's'} of its chapter's facts.` : `${label} says "No factual claim" (its chapter has no opened source).` };
};

/** A narrated shot with no music and no sound cue carries on the music cue of the nearest shot before it that has one. */
export const fixSound = (run: Run, now: string = new Date().toISOString()): { run: Run; changed: number } => {
  const shots = shotsOf(run);
  const drafts = { ...shots.drafts };
  let changed = 0; let carried = '';
  for (const shot of shotPlan(run)) {
    const draft = drafts[shot.key];
    if (!draft || shot.kind !== 'narrated') continue;
    if (draft.music.trim()) { carried = draft.music.trim(); continue; }
    if (!draft.sfx.trim() && carried) { drafts[shot.key] = { ...draft, music: carried }; changed += 1; }
  }
  return changed ? { run: withShots(run, { ...shots, drafts }, now), changed } : { run, changed };
};

// ---- the repairs that ask the model --------------------------------------------------------------------------------------------------

const wordCount = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;
const LIMIT = /(?<![A-Za-z])no\s|\bmust not\b/i;

const parseJson = (reply: string): unknown => {
  const cleaned = reply.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
};

const promptOf = (run: Run, label: string): { key: string; prompt: string } | null => {
  const shot = shotPlan(run).find((entry) => entry.label === label && entry.kind === 'narrated');
  if (!shot || !isWritten(run, shot.key)) return null;
  return { key: shot.key, prompt: shotsOf(run).drafts[shot.key].prompt };
};

export const buildFixPrompt = (kind: 'prompt-length' | 'limit-phrase', prompt: string): string => kind === 'prompt-length'
  ? [
    'Shorten this picture prompt for an image model. Keep who or what is seen, the place, the light and the look. Keep every code such as CH-MIRA or ENV-X exactly as written.',
    'The answer must be 36 words or fewer, one plain sentence or two, with no quotation marks and no text to print in the picture.',
    '', `Prompt (${wordCount(prompt)} words):`, prompt, '', 'Return JSON: {"prompt": "<the shortened prompt>"}.',
  ].join('\n')
  : [
    'This picture prompt shows an unseen or half-seen presence (a figure, a silhouette, a shadow). The image model draws what it is told about, so the prompt must say what that presence must not look like.',
    'Add a short limit phrase that starts with "no " or "must not be", for example "no coat, no boots, no face visible" or "must not be a person". Keep the rest as it is; keep every code such as CH-MIRA exactly as written.',
    'The whole answer must be 40 words or fewer; if it is too long, drop the least important detail.',
    '', `Prompt (${wordCount(prompt)} words):`, prompt, '', 'Return JSON: {"prompt": "<the prompt with the limit phrase>"}.',
  ].join('\n');

const fixSchema = { type: 'OBJECT', properties: { prompt: { type: 'STRING' } }, required: ['prompt'] };

/**
 * Asks the model to rewrite one shot prompt and returns a function that puts the new prompt on a run. The question is asked about `run`,
 * but the answer can be put on a newer run (what was changed while the model worked is kept). Nothing is returned when the answer is not usable.
 */
export const proposeShotPrompt = async (ask: AskStructured, run: Run, label: string, kind: 'prompt-length' | 'limit-phrase', now: string = new Date().toISOString()): Promise<(current: Run) => Run> => {
  const found = promptOf(run, label);
  if (!found) throw new Error(`${label} has no picture prompt to repair.`);
  const answer = parseJson(await ask(buildFixPrompt(kind, found.prompt), fixSchema)) as { prompt?: unknown } | null;
  const next = typeof answer?.prompt === 'string' ? answer.prompt.replace(/\s+/g, ' ').trim() : '';
  if (!next) throw new Error(`The model gave no new prompt for ${label}, so it was not changed.`);
  if (wordCount(next) > 40) throw new Error(`The model's prompt for ${label} still has ${wordCount(next)} words (the limit is 40), so it was not changed.`);
  if (kind === 'limit-phrase' && !LIMIT.test(next)) throw new Error(`The model's prompt for ${label} has no limit phrase, so it was not changed.`);
  return (current) => {
    const shots = shotsOf(current);
    if (!shots.drafts[found.key]) throw new Error(`${label} has no picture prompt to repair any more, so it was not changed.`);
    return withShots(current, { ...shots, drafts: { ...shots.drafts, [found.key]: { ...shots.drafts[found.key], prompt: next } } }, now);
  };
};

/** Asks the model to rewrite one shot prompt; nothing changes when the answer is not usable. */
export const fixShotPrompt = async (ask: AskStructured, run: Run, label: string, kind: 'prompt-length' | 'limit-phrase', now: string = new Date().toISOString()): Promise<Run> =>
  (await proposeShotPrompt(ask, run, label, kind, now))(run);

// ---- one repair, and all of them ------------------------------------------------------------------------------------------------------

export type FixResult = { run: Run; note: string };

/** One repair that needs no model, applied to the run it is given; null when this kind of repair needs the model. */
const applySimple = (run: Run, fix: IssueFix): FixResult | null => {
  if (fix.kind === 'tags') { const r = fixTags(run); return { run: r.run, note: r.changed ? `Tags written with hyphens in ${r.changed} sources.` : 'No tag to change.' }; }
  if (fix.kind === 'sheet') { const r = fixSheet(run, fix.target); return { run: r.run, note: r.changed ? `${fix.target}: voice notes and speech style say it is silent.` : `${fix.target} was left as it is.` }; }
  if (fix.kind === 'spoken-label') { const r = fixSpokenLabel(run, fix.target); return { run: r.run, note: r.changed ? `${fix.target}: the label before the colon is spoken as words, so the line has no speaker label.` : `${fix.target} was left as it is.` }; }
  if (fix.kind === 'titles') { const r = fixTitles(run); return { run: r.run, note: r.changed ? `${r.changed} source title${r.changed === 1 ? '' : 's'} cut to 10 words or fewer.` : 'No title to change.' }; }
  if (fix.kind === 'glossary') { const r = fixGlossary(run, fix.target); return { run: r.run, note: r.changed ? `The meaning of ${fix.target} is cut to 25 words.` : `${fix.target} was left as it is.` }; }
  if (fix.kind === 'card-sources') { const r = fixCardSources(run, fix.target); return { run: r.run, note: r.note }; }
  if (fix.kind === 'sound') { const r = fixSound(run); return { run: r.run, note: r.changed ? `${r.changed} narrated shot${r.changed === 1 ? '' : 's'} carry the music cue of the shot before.` : 'No music cue to carry on.' }; }
  if (fix.kind === 'confidence') { const r = fixConfidence(run, fix.target); return { run: r.run, note: r.changed ? `${fix.target} is now rated medium.` : `${fix.target} was left as it is.` }; }
  return null;
};

/** A repair made ready: the model's part is done, and this puts the result on whichever run it is given (the newest one, in the app). */
export type PreparedFix = (current: Run) => FixResult;

/** Does the model's part of one repair (if it has one) against `run` and returns the step that applies it. Apply it to the newest run, not to `run`. */
export const prepareFix = async (ask: AskStructured | null, run: Run, fix: IssueFix): Promise<PreparedFix> => {
  if (applySimple(run, fix)) return (current) => applySimple(current, fix) as FixResult;
  if (!ask) throw new Error('The text model is not ready, so the prompt cannot be repaired.');
  const put = await proposeShotPrompt(ask, run, fix.target, fix.kind as 'prompt-length' | 'limit-phrase');
  return (current) => ({ run: put(current), note: `Repaired the prompt of ${fix.target}.` });
};

/** One repair for one checker message. */
export const applyFix = async (ask: AskStructured | null, run: Run, fix: IssueFix): Promise<FixResult> => (await prepareFix(ask, run, fix))(run);

/** The repairs for a list of checker messages, each once (the tags fix covers every source). */
export const fixesFor = (texts: string[]): IssueFix[] => {
  const seen = new Set<string>();
  const out: IssueFix[] = [];
  for (const text of texts) {
    const fix = fixFor(text);
    if (!fix) continue;
    const key = `${fix.kind}:${fix.target}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(fix);
  }
  return out;
};

/** Every repair that needs no model first, then the model ones one by one; stops at the first model failure and says what was done.
 * `replay` puts the same repairs on another run (the newest one), so a long job does not throw away what was changed while it ran. */
export const fixAll = async (ask: AskStructured | null, run: Run, texts: string[], onStep?: (done: number, total: number, note: string) => void): Promise<{ run: Run; notes: string[]; failure: string | null; replay: (base: Run) => Run }> => {
  const list = fixesFor(texts).sort((a, b) => Number(a.ai) - Number(b.ai));
  let current = run;
  const notes: string[] = [];
  const steps: PreparedFix[] = [];
  const replay = (base: Run): Run => steps.reduce((made, step) => { try { return step(made).run; } catch { return made; } }, base);
  for (const [index, fix] of list.entries()) {
    try {
      const step = await prepareFix(ask, current, fix);
      const result = step(current);
      current = result.run;
      steps.push(step);
      notes.push(result.note);
      onStep?.(index + 1, list.length, result.note);
    } catch (error) {
      return { run: current, notes, failure: error instanceof Error ? error.message : String(error), replay };
    }
  }
  return { run: current, notes, failure: null, replay };
};
