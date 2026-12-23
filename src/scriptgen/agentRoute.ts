// The agent route of the Script Generator: what an agent connected over MCP needs to do the AI steps instead of the app's own model.
// It reuses the app's own functions: the prompt and the JSON schema come from the same build*Prompt / *JsonSchema functions, and an
// agent's answer goes through the same draft*WithAi functions (so the same merge, the same "left out" notes and the same refusals).
// The agent never writes a file or the run itself. Plain functions (they run under node's test runner).

import { withWritingRules } from '../services/wordRulesStore.ts';
import { approveBible, bibleIssues, bibleOf, draftBibleSection, withBible, type BibleSection } from './bible.ts';
import { REQUIRED_KEYS, approveBrief, briefIssues, briefToText, withBrief, type RunLibrary } from './brief.ts';
import { fillBriefWithAi, keysToAsk, type AiMode } from './briefAi.ts';
import { contextForRun, type CheckContext } from './checker/index.ts';
import { approveAllExtras, customHasText, customIssues, customOf, customWanted, draftCustomWithAi, withCustom } from './extraBuilder.ts';
import { draftYoutubeWithAi, extrasIssues, withYoutube, youtubeHasText, youtubeWanted } from './extras.ts';
import { fixShotPrompt, fixesFor, type FixKind } from './fixes.ts';
import { approveCheck, packageReport } from './package.ts';
import { acceptedCitationCount, applyResearchMode, researchModeOf, approveResearch, draftResearchWithAi, keepNotes, researchIssues, researchOf, withResearch } from './research.ts';
import { approveScript, chapterShotTotal, draftChapterWithAi, draftPlanWithAi, scriptIssues, scriptOf, withScript } from './script.ts';
import { approveShots, chapterShots, draftShotsWithAi, isWritten, remapForChapterReplace, remapSceneDrafts, shotsApproved, shotsIssues, shotsOf, withShots } from './shots.ts';
import type { ExtraDefinition, MusicStyle, Niche, Run, ScriptGenSettings, Structure, VisualStyle } from './types.ts';

/** What the Library holds that the steps need. */
export type AgentLibrary = { music?: MusicStyle[]; niches: Niche[]; structures: Structure[]; styles: VisualStyle[]; settings: ScriptGenSettings; /** The extras of the Library (their numbers are the limits the check reads). Optional: a caller without them gets the generator's own numbers. */ extras?: ExtraDefinition[] };

export type StepRef =
  | { kind: 'brief' }
  | { kind: 'research' }
  | { kind: 'bible'; section: BibleSection }
  | { kind: 'plan' }
  | { kind: 'chapter'; index: number }
  | { kind: 'shots'; index: number }
  | { kind: 'youtube' }
  | { kind: 'extra'; id: string }
  | { kind: 'fix'; label: string };

export const BIBLE_SECTIONS: BibleSection[] = ['world', 'places', 'characters', 'props'];

/** The id an agent uses for a step. Chapters are numbered from 1, as in the wizard. */
export const stepId = (ref: StepRef): string => {
  switch (ref.kind) {
    case 'bible': return `bible:${ref.section}`;
    case 'chapter': return `chapter:${ref.index + 1}`;
    case 'shots': return `shots:${ref.index + 1}`;
    case 'fix': return `fix:${ref.label}`;
    case 'extra': return `extra:${ref.id}`;
    default: return ref.kind;
  }
};

export const STEP_IDS_HELP = 'brief, research, bible:world, bible:places, bible:characters, bible:props, plan, chapter:N, shots:N (N counts chapters from 1), youtube, extra:ID (an extra built in the Library, by its id), fix:S14-01 (a shot label from the check)';

/** Reads a step id; "bible-world" is accepted too. Throws a readable message for anything else. */
export const parseStepId = (raw: string): StepRef => {
  const text = String(raw ?? '').trim().toLowerCase().replace(/^bible-/, 'bible:');
  if (text === 'brief' || text === 'research' || text === 'plan' || text === 'youtube') return { kind: text };
  const bible = /^bible:(\w+)$/.exec(text);
  if (bible && (BIBLE_SECTIONS as string[]).includes(bible[1])) return { kind: 'bible', section: bible[1] as BibleSection };
  const numbered = /^(chapter|shots):(\d+)$/.exec(text);
  if (numbered && Number(numbered[2]) >= 1) return { kind: numbered[1] as 'chapter' | 'shots', index: Number(numbered[2]) - 1 };
  const fix = /^fix:(s\d+-\d+)$/.exec(text);
  if (fix) return { kind: 'fix', label: fix[1].toUpperCase() };
  const extra = /^extra:([a-z0-9][a-z0-9_-]*)$/.exec(text);
  if (extra) return { kind: 'extra', id: extra[1] };
  throw new Error(`"${raw}" is not a step. Use one of: ${STEP_IDS_HELP}.`);
};

export type Issue = { level: 'error' | 'warning'; text: string };

const runLibraryOf = (library: AgentLibrary): RunLibrary => ({ niches: library.niches, structures: library.structures, styles: library.styles, frameRules: library.settings.frameRules });
const ctxOf = (run: Run, library: AgentLibrary): CheckContext => contextForRun(run, library);
const nicheOf = (run: Run, library: AgentLibrary): Niche | null => run.snapshots.niche ?? library.niches.find((entry) => entry.id.toLowerCase() === (run.brief.niche ?? '').trim().toLowerCase()) ?? null;
const sameId = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const briefContext = (run: Run, library: AgentLibrary) => {
  const niche = library.niches.find((entry) => sameId(entry.id, (run.brief.niche ?? '').trim())) ?? null;
  const structure = library.structures.find((entry) => sameId(entry.id, run.brief.structure || niche?.defaultStructureId || '')) ?? null;
  return { context: { niche, structure, styles: library.styles, variations: library.settings.variations, topicType: run.topicType }, lib: { styles: library.styles, variations: library.settings.variations } };
};

// ---- the prompt the app would send ------------------------------------------------------------------------------------------

class Captured extends Error {}

export type StepPrompt = { step: string; prompt: string; schema: Record<string, unknown> };

/** What the app would ask its own model for this step, taken from the app's own functions (they call `ask` first, so asking is how it is read). */
export const promptForStep = async (run: Run, ref: StepRef, library: AgentLibrary, mode: AiMode = 'fill'): Promise<StepPrompt> => {
  let got: { prompt: string; schema: Record<string, unknown> } | null = null;
  const ask = async (prompt: string, schema: Record<string, unknown>): Promise<string> => { got = { prompt, schema }; throw new Captured('captured'); };
  try { await drive(ask, run, ref, library, mode); } catch (error) { if (!(error instanceof Captured)) throw error; }
  if (!got) throw new Error('That step builds no question for a model.');
  const { prompt, schema } = got as { prompt: string; schema: Record<string, unknown> };
  return { step: stepId(ref), prompt: withWritingRules(prompt), schema };
};

/** Runs the app's own function for one step with the given `ask`; returns the changed run and the merge's notes. */
const drive = async (ask: (prompt: string, schema: Record<string, unknown>) => Promise<string>, run: Run, ref: StepRef, library: AgentLibrary, mode: AiMode): Promise<{ run: Run; ignored: string[]; applied?: string[] }> => {
  const niche = nicheOf(run, library);
  switch (ref.kind) {
    case 'brief': {
      const { context, lib } = briefContext(run, library);
      const result = await fillBriefWithAi(ask, run.brief, run.defaulted, run.styleId, run.variationId, mode, context, lib);
      return { run: withBrief(run, { brief: result.brief, defaulted: result.defaulted, styleId: result.styleId, variationId: result.variationId }, runLibraryOf(library)), ignored: result.ignored, applied: result.applied };
    }
    case 'research': {
      const result = await draftResearchWithAi(ask, run.brief, niche, researchOf(run).notes);
      return { run: withResearch(run, keepNotes(result.research, researchOf(run))), ignored: result.ignored };
    }
    case 'bible': {
      const result = await draftBibleSection(ask, ref.section, run, { niche: run.snapshots.niche ?? null, structure: run.snapshots.structure });
      return { run: withBible(run, result.bible), ignored: result.ignored };
    }
    case 'plan': {
      const result = await draftPlanWithAi(ask, run, { niche });
      return { run: withScript(run, result.script), ignored: result.ignored };
    }
    case 'chapter': {
      const result = await draftChapterWithAi(ask, run, ref.index, { niche });
      // The chapter's scenes are new; the scenes of other chapters keep their written shots even if their numbers shifted (APP-312, the same as the wizard's button).
      const redrafted = withScript(run, result.script);
      return { run: withShots(redrafted, remapSceneDrafts(shotsOf(redrafted), remapForChapterReplace(scriptOf(run).scenes, result.script.scenes, ref.index))), ignored: result.ignored };
    }
    case 'shots': {
      const result = await draftShotsWithAi(ask, run, ref.index, { niche, music: library.music });
      return { run: withShots(run, result.shots), ignored: result.ignored };
    }
    case 'youtube': {
      const result = await draftYoutubeWithAi(ask, run, { niche, limits: ctxOf(run, library).youtubeLimits });
      return { run: withYoutube(run, result.youtube), ignored: result.ignored };
    }
    case 'extra': {
      const definition = extraOf(library, ref.id);
      const result = await draftCustomWithAi(ask, run, definition, { niche });
      return { run: withCustom(run, definition.id, result.custom), ignored: result.ignored };
    }
    case 'fix': {
      const fix = fixFor(run, ref.label, library);
      return { run: await fixShotPrompt(ask, run, ref.label, fix, new Date().toISOString()), ignored: [] };
    }
  }
};

/** An extra of the Library that has a form (the YouTube extra is the step `youtube`). */
const extraOf = (library: AgentLibrary, id: string): ExtraDefinition => {
  const found = (library.extras ?? []).find((entry) => sameId(entry.id, id));
  if (!found || sameId(found.id, 'youtube')) throw new Error(`"${id}" is not an extra built in the Library. ${found ? 'The YouTube extra is the step youtube.' : 'Open the Library (Extras) to build it.'}`);
  if (!found.sections.some((section) => section.kind)) throw new Error(`The extra "${found.name}" has no section with a kind yet, so it has no form to write. Add one in the Library (Extras).`);
  return found;
};

const fixFor = (run: Run, label: string, library: AgentLibrary): Extract<FixKind, 'prompt-length' | 'limit-phrase'> => {
  const report = packageReport(run, ctxOf(run, library));
  const found = fixesFor([...report.errors, ...report.warnings].map((issue) => issue.text)).find((fix) => fix.ai && fix.target === label);
  if (!found) throw new Error(`The check has nothing to repair for ${label} (only a prompt over 40 words, or an unseen figure with no limit phrase, is repaired this way).`);
  return found.kind as 'prompt-length' | 'limit-phrase';
};

// ---- what must be approved before a step, and whether it is locked ----------------------------------------------------------------

const needs = (run: Run, steps: number[], what: string) => { if (!steps.every((step) => run.approved.includes(step))) throw new Error(`Approve ${what} first; the wizard asks for the same order.`); };

/** Throws when the wizard would not let this step be drafted now (an earlier step is not approved, or this step is approved and locked). */
export const assertStepOpen = (run: Run, ref: StepRef, library?: AgentLibrary): void => {
  switch (ref.kind) {
    case 'brief': if (run.approved.includes(1)) throw new Error('The brief is approved and locked. The user has to reopen it in the wizard.'); return;
    case 'research': needs(run, [1], 'the brief'); if (run.approved.includes(2)) throw new Error('The research is approved and locked. The user has to reopen it in the wizard.'); return;
    case 'bible': needs(run, [1, 2], 'the brief and the research'); if (run.approved.includes(3)) throw new Error('The bible is approved and locked. The user has to reopen it in the wizard.'); return;
    case 'plan': case 'chapter':
      needs(run, [1, 2, 3], 'the brief, the research and the bible');
      if (scriptOf(run).approved) throw new Error('The script is approved and locked. The user has to reopen it in the wizard.');
      return;
    case 'shots': needs(run, [1, 2, 3], 'the brief, the research and the bible'); if (!scriptOf(run).approved) throw new Error('Approve the script first.'); if (shotsApproved(run)) throw new Error('The shots are approved and locked. The user has to reopen them in the wizard.'); return;
    case 'youtube': needs(run, [1, 2, 3, 4, 5], 'steps 1 to 5'); if (!youtubeWanted(run)) throw new Error('The brief does not ask for the YouTube extra.'); if (run.approved.includes(6)) throw new Error('The extras are approved and locked. The user has to reopen them in the wizard.'); return;
    case 'extra': needs(run, [1, 2, 3, 4, 5], 'steps 1 to 5'); if (library && !customWanted(run, library.extras ?? []).some((entry) => sameId(entry.id, ref.id))) throw new Error(`The brief does not ask for the extra "${ref.id}".`); if (run.approved.includes(6)) throw new Error('The extras are approved and locked. The user has to reopen them in the wizard.'); return;
    case 'fix': if (run.approved.includes(5)) throw new Error('The package is approved and locked. The user has to reopen it in the wizard.'); return;
  }
};

// ---- an agent's answer ------------------------------------------------------------------------------------------------------

export type SubmitResult = { run: Run; ignored: string[]; applied?: string[]; issues: Issue[] };

const issuesFor = (run: Run, ref: StepRef, library: AgentLibrary): Issue[] => {
  const ctx = ctxOf(run, library);
  switch (ref.kind) {
    case 'brief': return briefIssues(run.brief, { niches: library.niches, structures: library.structures, frameRules: library.settings.frameRules, extras: library.extras }).map(({ level, text }) => ({ level, text }));
    case 'research': return researchIssues(researchOf(run), run.brief, researchModeOf(run));
    case 'bible': return bibleIssues(run, ctx);
    case 'plan': case 'chapter': return scriptIssues(run);
    case 'shots': return shotsIssues(run, ctx);
    case 'youtube': return extrasIssues(run, ctx);
    case 'extra': return customIssues(run, extraOf(library, ref.id));
    case 'fix': { const report = packageReport(run, ctx); return [...report.errors, ...report.warnings].map(({ level, text }) => ({ level, text })); }
  }
};

/** Feeds an agent's answer through the app's own function for the step. Nothing is saved here; a refused answer throws the app's own message. */
export const submitStep = async (run: Run, ref: StepRef, answer: unknown, library: AgentLibrary, mode: AiMode = 'fill'): Promise<SubmitResult> => {
  if (answer === undefined || answer === null || (typeof answer !== 'object' && typeof answer !== 'string')) throw new Error('answer must be the JSON object the schema asks for.');
  assertStepOpen(run, ref, library);
  let calls = 0;
  // One answer per call: the app's chapter step may ask again for missing shots; the agent is asked to send the whole chapter at once instead.
  const ask = async (): Promise<string> => { calls += 1; if (calls > 1) throw new Error('One answer per submit.'); return typeof answer === 'string' ? answer : JSON.stringify(answer); };
  const result = await drive(ask, run, ref, library, mode);
  return { ...result, issues: issuesFor(result.run, ref, library) };
};

/**
 * One step answered by the app's own model ("Run all", APP-244): the app's function for the step with the model as `ask`. Nothing is saved here; a step that is
 * locked or not open yet throws the same message as for an agent.
 */
export const runStepWithModel = async (ask: (prompt: string, schema: Record<string, unknown>) => Promise<string>, run: Run, ref: StepRef, library: AgentLibrary, mode: AiMode = 'fill'): Promise<SubmitResult> => {
  assertStepOpen(run, ref, library);
  const result = await drive(ask, run, ref, library, mode);
  return { ...result, issues: issuesFor(result.run, ref, library) };
};

/** How many research sources have a link that the user has not opened and ticked yet (the one thing Run all cannot do for them). */
export const unverifiedSourceCount = (run: Run): number => researchModeOf(run) === 'light' ? 0 : researchOf(run).sources.filter((source) => source.url.trim() && !source.checked).length;

/** How many research sources are accepted by edition and page instead of a link (C-016). Run all does not wait on them. */
export const citedSourceCount = (run: Run): number => acceptedCitationCount(researchOf(run));

// ---- approving --------------------------------------------------------------------------------------------------------------------

export type ApproveTarget = 'brief' | 'research' | 'bible' | 'script' | 'shots' | 'check' | 'extras';
export const APPROVE_TARGETS: ApproveTarget[] = ['brief', 'research', 'bible', 'script', 'shots', 'check', 'extras'];

const errorsText = (issues: Array<{ level: string; text: string }>) => issues.filter((issue) => issue.level === 'error').map((issue) => issue.text);

/** The approval the wizard's own button does, with the same checks. Throws the wizard's message when it would refuse. */
export const approveStep = (run: Run, target: string, library: AgentLibrary, now: string = new Date().toISOString()): { run: Run; warnings: string[] } => {
  const ctx = ctxOf(run, library);
  const refuse = (what: string, errors: string[]) => { if (errors.length) throw new Error(`${what} still has errors, so it was not approved: ${errors.slice(0, 5).join(' | ')}`); };
  switch (target) {
    case 'brief': {
      const issues = briefIssues(run.brief, { niches: library.niches, structures: library.structures, frameRules: library.settings.frameRules, extras: library.extras });
      refuse('The brief', errorsText(issues));
      return { run: applyResearchMode(approveBrief(run, runLibraryOf(library), now), now), warnings: issues.filter((i) => i.level === 'warning').map((i) => i.text) };
    }
    case 'research': {
      const issues = researchIssues(researchOf(run), run.brief, researchModeOf(run));
      refuse('The research', errorsText(issues));
      return { run: approveResearch(run, now), warnings: issues.filter((i) => i.level === 'warning').map((i) => i.text) };
    }
    case 'bible': {
      const issues = bibleIssues(run, ctx);
      refuse('The bible', errorsText(issues));
      return { run: approveBible(run, now), warnings: issues.filter((i) => i.level === 'warning').map((i) => i.text) };
    }
    case 'script': {
      const issues = scriptIssues(run);
      refuse('The script', errorsText(issues));
      return { run: approveScript(run, now), warnings: issues.filter((i) => i.level === 'warning').map((i) => i.text) };
    }
    case 'shots': return { run: approveShots(run, ctx, now), warnings: shotsIssues(run, ctx).filter((i) => i.level === 'warning').map((i) => i.text) };
    case 'check': return { run: approveCheck(run, ctx, now), warnings: packageReport(run, ctx).warnings.map((i) => i.text) };
    case 'extras': {
      const definitions = library.extras ?? [];
      return { run: approveAllExtras(run, ctx, definitions, now), warnings: [...extrasIssues(run, ctx), ...customWanted(run, definitions).flatMap((definition) => customIssues(run, definition))].filter((i) => i.level === 'warning').map((i) => i.text) };
    }
    default: throw new Error(`"${target}" cannot be approved. Use one of: ${APPROVE_TARGETS.join(', ')}.`);
  }
};

/** The error messages that keep one step from being approved, for the steps that have a repair: the shots and the package check (APP-291). */
export const approvalErrors = (run: Run, target: string, library: AgentLibrary): string[] => {
  const ctx = ctxOf(run, library);
  if (target === 'shots') return shotsIssues(run, ctx).filter((issue) => issue.level === 'error').map((issue) => issue.text);
  if (target === 'check') return packageReport(run, ctx).errors.map((issue) => issue.text);
  return [];
};

/** Every message of the package check, errors and warnings (APP-290: Run all tidies what needs no model before it approves the check). */
export const checkMessages = (run: Run, library: AgentLibrary): string[] => {
  const report = packageReport(run, ctxOf(run, library));
  return [...report.errors, ...report.warnings].map((issue) => issue.text);
};

// ---- where the run is -------------------------------------------------------------------------------------------------------------

export type NextAction = { action: 'draft'; step: string; why: string } | { action: 'approve'; target: ApproveTarget; why: string } | { action: 'done'; why: string };

const bibleSectionEmpty = (run: Run, section: BibleSection): boolean => {
  const bible = bibleOf(run);
  if (section === 'world') return !bible.universe.universeName && !bible.dna.directorMode;
  if (section === 'places') return bible.places.length === 0;
  // A film told by the narrator alone has nothing to write here once the model has said so (APP-289).
  if (section === 'characters') return !bible.charactersNone && bible.characters.filter((c) => c.id !== 'CH-NARRATOR').length === 0;
  return bible.props.length === 0;
};

/** The next thing to do for a run, in the wizard's order. A step with content is offered for approval rather than redrafted. */
/** Whether the brief still needs the model: a required field is empty, or a field is still a default. An optional box the model left empty on purpose (sources for an invented story) does not count, or Run all would ask for it for ever. */
const briefNeedsModel = (run: Run): boolean => keysToAsk(run.brief, run.defaulted, 'fill').some((key) => run.defaulted.includes(key) || REQUIRED_KEYS.includes(key));

export const nextAction = (run: Run, extras: readonly ExtraDefinition[] = []): NextAction => {
  if (!run.approved.includes(1)) return briefNeedsModel(run) ? { action: 'draft', step: 'brief', why: 'Some brief fields are empty or still a default.' } : { action: 'approve', target: 'brief', why: 'Every brief field is filled.' };
  if (!run.approved.includes(2)) return researchOf(run).facts.length ? { action: 'approve', target: 'research', why: 'The research has facts.' } : { action: 'draft', step: 'research', why: 'The research is empty.' };
  if (!run.approved.includes(3)) {
    const section = BIBLE_SECTIONS.find((entry) => bibleSectionEmpty(run, entry));
    return section ? { action: 'draft', step: `bible:${section}`, why: `The bible has nothing in ${section} yet.` } : { action: 'approve', target: 'bible', why: 'Every part of the bible has content.' };
  }
  const script = scriptOf(run);
  if (!script.approved) {
    if (!script.chapters.some((chapter) => chapter.title)) return { action: 'draft', step: 'plan', why: 'The chapters have no titles yet.' };
    const empty = script.chapters.findIndex((_, index) => !script.scenes.some((scene) => scene.chapter === index));
    if (empty >= 0) return { action: 'draft', step: `chapter:${empty + 1}`, why: `Chapter ${empty + 1} has no scenes.` };
    return { action: 'approve', target: 'script', why: 'Every chapter has scenes.' };
  }
  if (!run.approved.includes(4)) {
    const open = script.chapters.findIndex((_, index) => { const shots = chapterShots(run, index); return shots.length > 0 && !shots.every((shot) => isWritten(run, shot.key)); });
    return open >= 0 ? { action: 'draft', step: `shots:${open + 1}`, why: `Chapter ${open + 1} has shots without a picture prompt.` } : { action: 'approve', target: 'shots', why: 'Every shot has a prompt.' };
  }
  if (!run.approved.includes(5)) return { action: 'approve', target: 'check', why: 'Read the package check; repair what it names (fix:S14-01 for a long prompt) and approve when no error is left.' };
  if (!run.approved.includes(6)) {
    if (youtubeWanted(run) && !youtubeHasText(run.extras?.youtube)) return { action: 'draft', step: 'youtube', why: 'The brief asks for YouTube metadata and none is written.' };
    const customs = customWanted(run, extras);
    const open = customs.find((definition) => !customHasText(customOf(run, definition.id)));
    if (open) return { action: 'draft', step: `extra:${open.id}`, why: `The brief asks for the extra "${open.name}" and none of it is written.` };
    if (youtubeWanted(run) || customs.length) return { action: 'approve', target: 'extras', why: youtubeWanted(run) && !customs.length ? 'The YouTube metadata is written.' : 'The extras are written.' };
  }
  return { action: 'done', why: 'Steps 1 to 6 are approved. Step 7 (import into a project) is done by the user in the wizard.' };
};

export const progressOf = (run: Run) => ({
  approvedSteps: run.approved,
  scriptApproved: scriptOf(run).approved,
  chapters: scriptOf(run).chapters.map((chapter, index) => ({
    chapter: index + 1,
    title: chapter.title,
    scenes: scriptOf(run).scenes.filter((scene) => scene.chapter === index).length,
    shotsPlanned: chapterShotTotal(scriptOf(run), index),
    shotPromptsWritten: chapterShots(run, index).filter((shot) => isWritten(run, shot.key)).length,
    shotsToWrite: chapterShots(run, index).length,
  })),
});

export { briefToText, nicheOf };
