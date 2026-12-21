// APP-247 part 2 (mockup 10e, the builder): an extra made in the Library from sections. Each section has a kind (text, list, several options,
// a choice, the chapters), its limit, its rules and checks from a fixed menu. Step 6 builds its form from them, the check reads them, the AI draft
// is asked from them, and the finished extra is written as Extras/<Name>.md. The YouTube extra stays the built-in one (its form and checks are
// code, the old generator's own). Plain functions only (they run under node's test runner).

import { sourcesForBible } from './bible.ts';
import type { CheckContext } from './checker/index.ts';
import { approveExtras, chapterLines, type ExtraIssue } from './extras.ts';
import { extraFileName, isYoutubeId, wantedExtraIds } from './extraIds.ts';
import { staleLimitsText } from './extraLimits.ts';
import { researchModeOf, researchOf } from './research.ts';
import { bibleOf } from './bible.ts';
import type { CustomExtra, ExtraCheck, ExtraDefinition, ExtraKind, ExtraSection, Niche, Run } from './types.ts';

// ---- the menu ---------------------------------------------------------------------------------------------------------------

export const EXTRA_KINDS: Array<{ kind: ExtraKind; label: string; help: string }> = [
  { kind: 'text', label: 'Text', help: 'One block of text.' },
  { kind: 'list', label: 'List', help: 'One item per line.' },
  { kind: 'options', label: 'Several options', help: 'A few options to choose from, and one picked.' },
  { kind: 'choice', label: 'A choice', help: 'One answer from a short list (yes or no unless you write others).' },
  { kind: 'chapters', label: 'Chapters', help: 'The chapter lines, worked out from the shots. Nothing to type.' },
];

export const EXTRA_CHECKS: Array<{ check: ExtraCheck; label: string; help: string; kinds: ExtraKind[] }> = [
  { check: 'length', label: 'Length', help: 'No item is longer than the limit, and a list or the options have the right number.', kinds: ['text', 'list', 'options'] },
  { check: 'leftover', label: 'No leftover <...>', help: 'A placeholder from the form is not left in.', kinds: ['text', 'list', 'options', 'choice'] },
  { check: 'times', label: 'Times match the shot list', help: 'Lines that start with MM:SS use the chapter times worked out from the shots.', kinds: ['text', 'list'] },
  { check: 'links', label: 'Links only from the bible\'s sources', help: 'A link that is not one of the sources of the bible is an error.', kinds: ['text', 'list', 'options'] },
];

export const DEFAULT_OPTIONS_COUNT = 3;
export const DEFAULT_CHOICES = ['yes', 'no'];

/** Which of the menu's checks a kind can have. */
export const checksFor = (kind: ExtraKind): ExtraCheck[] => EXTRA_CHECKS.filter((entry) => entry.kinds.includes(kind)).map((entry) => entry.check);

/** A new section: text, up to 300 characters, with the length and leftover checks on. */
export const newSection = (name = ''): ExtraSection => ({ name, rules: '', kind: 'text', max: 300, checks: ['length', 'leftover'] });

/** The section with another kind: the limit, the count and the checks that make no sense for the new kind are dropped, the others kept. */
export const withKind = (section: ExtraSection, kind: ExtraKind | undefined): ExtraSection => {
  if (!kind) {
    const plain: ExtraSection = { ...section };
    for (const key of ['kind', 'max', 'count', 'choices', 'checks', 'optional'] as const) delete plain[key];
    return plain;
  }
  const allowed = checksFor(kind);
  const checks = (section.checks ?? ['length', 'leftover']).filter((check) => allowed.includes(check));
  const next: ExtraSection = { ...section, kind, checks };
  if (kind === 'choice' || kind === 'chapters') { delete next.max; delete next.count; } else if (next.max === undefined) next.max = 300;
  if (kind !== 'choice') delete next.choices;
  if (kind === 'options' && next.count === undefined) next.count = DEFAULT_OPTIONS_COUNT;
  if (kind !== 'options' && kind !== 'list') delete next.count;
  if (kind === 'chapters') delete next.optional;
  return next;
};

export type FormSection = ExtraSection & { kind: ExtraKind };

/** The sections that are places in the form (the ones with a kind). */
export const formSections = (definition: Pick<ExtraDefinition, 'sections'>): FormSection[] => definition.sections.filter((section): section is FormSection => Boolean(section.kind));

/** An extra can be written in step 6 once it has at least one section with a kind. The YouTube extra is built in and needs none. */
export const hasForm = (definition: Pick<ExtraDefinition, 'sections'>): boolean => formSections(definition).length > 0;

/** The answers of a choice section. */
export const choicesOf = (section: Pick<ExtraSection, 'choices'>): string[] => {
  const own = (section.choices ?? []).map((choice) => choice.trim()).filter(Boolean);
  return own.length ? [...new Set(own)] : DEFAULT_CHOICES;
};

/** How many options a section offers. */
export const optionCount = (section: Pick<ExtraSection, 'count'>): number => (section.count && section.count >= 2 ? section.count : DEFAULT_OPTIONS_COUNT);

/** The name of a section as a key of the model's JSON ("Pinned comment" gives pinned_comment). */
export const sectionKey = (name: string): string => name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'section';

/** The limit of a section in words, for the list in the Library and the form. */
export const limitText = (section: ExtraSection): string => {
  const checked = section.checks?.includes('length');
  const chars = section.max ? `${section.max} characters` : '';
  switch (section.kind) {
    case 'text': return chars ? `up to ${chars}${checked ? '' : ' (not checked)'}` : 'no limit';
    case 'list': return `${section.count ? `up to ${section.count} lines` : 'any number of lines'}${chars ? `, each up to ${chars}` : ''}${checked ? '' : ' (not checked)'}`;
    case 'options': return `${optionCount(section)} options${chars ? `, each up to ${chars}` : ''}, one picked`;
    case 'choice': return choicesOf(section).join(' / ');
    case 'chapters': return 'worked out from the shots';
    default: return 'rules only';
  }
};

/** What is wrong with the way an extra is built (shown beside it in the Library). */
export const definitionProblems = (definition: Pick<ExtraDefinition, 'sections'>): string[] => {
  const out: string[] = [];
  const names = new Map<string, number>();
  formSections(definition).forEach((section, index) => {
    const label = section.name.trim() ? `"${section.name.trim()}"` : `Section ${index + 1}`;
    if (!section.name.trim()) out.push(`${label} has no name.`);
    else names.set(section.name.trim().toLowerCase(), (names.get(section.name.trim().toLowerCase()) ?? 0) + 1);
    if (section.max !== undefined && !(Number.isInteger(section.max) && section.max >= 1 && section.max <= 5000)) out.push(`${label}: the limit must be a whole number from 1 to 5000.`);
    if (section.kind === 'list' && section.count !== undefined && !(Number.isInteger(section.count) && section.count >= 1 && section.count <= 50)) out.push(`${label}: the number of lines must be from 1 to 50.`);
    if (section.kind === 'options' && !(Number.isInteger(optionCount(section)) && optionCount(section) >= 2 && optionCount(section) <= 6)) out.push(`${label}: the number of options must be from 2 to 6.`);
    if (section.kind === 'choice' && choicesOf(section).length < 2) out.push(`${label}: a choice needs at least two answers.`);
  });
  for (const [name, count] of names) if (count > 1) out.push(`Two sections are called "${name}"; the form keeps what you write by name, so give each its own.`);
  return out;
};

// ---- what a run holds -------------------------------------------------------------------------------------------------------

export const emptyCustom = (): CustomExtra => ({ values: {}, picks: {} });
export const customOf = (run: Run, id: string): CustomExtra => run.extras?.custom?.[id] ?? emptyCustom();
export const withCustom = (run: Run, id: string, next: CustomExtra, now: string = new Date().toISOString()): Run => ({ ...run, extras: { ...(run.extras ?? { youtube: null }), custom: { ...(run.extras?.custom ?? {}), [id]: next } }, updatedAt: now });

/** Anything written in it. A form that was only started does not count. */
export const customHasText = (custom: CustomExtra | null | undefined): boolean => Boolean(custom && Object.values(custom.values).some((lines) => lines.some((line) => line.trim())));

const linesOf = (custom: CustomExtra, section: ExtraSection): string[] => custom.values[section.name] ?? [];
const textOf = (custom: CustomExtra, section: ExtraSection): string => (linesOf(custom, section)[0] ?? '').replace(/\r\n?/g, '\n').trim();
const itemsOf = (custom: CustomExtra, section: ExtraSection): string[] => linesOf(custom, section).map((line) => line.trim()).filter(Boolean);

/** The Library extras (other than the YouTube one) the brief asks for, or that a run already has something written for. */
export const customWanted = (run: Run, definitions: readonly ExtraDefinition[]): ExtraDefinition[] => {
  const ids = wantedExtraIds(run.brief.extras);
  return definitions.filter((definition) => !isYoutubeId(definition.id) && hasForm(definition) && (ids.includes(definition.id.toLowerCase()) || Boolean(run.extras?.custom?.[definition.id])));
};

// ---- the checks -------------------------------------------------------------------------------------------------------------

const PLACEHOLDER = /<[^<>\n]{2,60}>/;
const URL_PATTERN = /https?:\/\/[^\s|)]+/g;
const characters = (text: string): number => Array.from(text).length;
const mmss = (seconds: number): string => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.trunc(seconds) % 60).padStart(2, '0')}`;

/** The errors and warnings of one extra written for a run: what each section asks for, then its checks from the menu. */
export const customIssues = (run: Run, definition: ExtraDefinition, today: Date = new Date()): ExtraIssue[] => {
  const file = extraFileName(definition);
  const custom = customOf(run, definition.id);
  const issues: ExtraIssue[] = [];
  const error = (text: string) => issues.push({ level: 'error', text: `${file}: ${text}` });
  const chapters = chapterLines(run);
  const known = new Set(sourcesForBible(researchOf(run), researchModeOf(run)).map((source) => source.url.trim()).filter(Boolean));
  for (const section of formSections(definition)) {
    const name = section.name.trim() || 'A section';
    const checks = new Set(section.checks ?? []);
    const max = section.max && section.max > 0 ? section.max : 0;
    const lengthCheck = checks.has('length');
    const items = itemsOf(custom, section);
    const text = textOf(custom, section);
    const empty = section.kind === 'text' || section.kind === 'choice' ? !text : items.length === 0;
    if (section.kind === 'chapters') continue;
    if (empty) { if (!section.optional) error(`${name} is empty.`); continue; }
    if (section.kind === 'text' && lengthCheck && max && characters(text) > max) error(`${name} is ${characters(text)} characters; the limit is ${max}.`);
    if (section.kind === 'list') {
      if (lengthCheck && section.count && items.length > section.count) error(`${name} has ${items.length} lines; the limit is ${section.count}.`);
      if (lengthCheck && max) items.forEach((item, index) => { if (characters(item) > max) error(`${name}, line ${index + 1} is ${characters(item)} characters; the limit is ${max}.`); });
    }
    if (section.kind === 'options') {
      const wanted = optionCount(section);
      if (lengthCheck && items.length !== wanted) error(`${name} needs exactly ${wanted} options, found ${items.length}.`);
      if (lengthCheck && max) items.forEach((item, index) => { if (characters(item) > max) error(`${name}, option ${index + 1} is ${characters(item)} characters; the limit is ${max}.`); });
      const pick = custom.picks[section.name];
      if (!(Number.isInteger(pick) && pick >= 1 && pick <= items.length)) error(`Choose which of the ${name} options you pick.`);
    }
    if (section.kind === 'choice') {
      const answers = choicesOf(section);
      if (!answers.some((answer) => answer.toLowerCase() === text.toLowerCase())) error(`${name} must be one of: ${answers.join(', ')}.`);
    }
    const body = section.kind === 'text' ? text : items.join('\n');
    if (checks.has('leftover') && PLACEHOLDER.test(body)) error(`${name}: a <...> placeholder from the form is left in.`);
    if (checks.has('times') && (section.kind === 'text' || section.kind === 'list')) {
      const found = [...body.matchAll(/^\s*(\d{1,3}):(\d\d)\s+\S/gm)].map((match) => Number(match[1]) * 60 + Number(match[2]));
      const want = chapters.map((chapter) => chapter.start);
      if (found.length && want.length && (found.length !== want.length || found.some((seconds, index) => seconds !== want[index]))) error(`${name}: the chapter times do not match the shots; expected ${want.map(mmss).join(', ')}.`);
    }
    if (checks.has('links')) for (const link of body.match(URL_PATTERN) ?? []) if (!known.has(link.replace(/[.,]+$/, ''))) error(`${name}: link not in the bible's sources: ${link}`);
  }
  const stale = definition.checkedOn ? staleLimitsText(definition.checkedOn, today, `The limits of ${definition.name}`) : null;
  if (stale) issues.push({ level: 'warning', text: stale });
  return issues;
};

/** Every error of every wanted extra of the Library, for the approval of step 6. */
export const customErrors = (run: Run, definitions: readonly ExtraDefinition[]): Array<{ extra: string; errors: string[] }> =>
  customWanted(run, definitions)
    .map((definition) => ({ extra: definition.name, errors: customIssues(run, definition).filter((issue) => issue.level === 'error').map((issue) => issue.text) }))
    .filter((entry) => entry.errors.length > 0);

/** Step 6 is approved after step 5, with no error in the YouTube file when the brief asks for it and none in any extra of the builder that is wanted. */
export const approveAllExtras = (run: Run, ctx: CheckContext, definitions: readonly ExtraDefinition[], now: string = new Date().toISOString()): Run => {
  const next = approveExtras(run, ctx, now);
  const bad = customErrors(run, definitions);
  if (bad.length) throw new Error(`${bad.map((entry) => entry.extra).join(' and ')} still ${bad.length === 1 ? 'has' : 'have'} errors: ${bad.flatMap((entry) => entry.errors).slice(0, 3).join(' | ')}`);
  return next;
};

// ---- the file ---------------------------------------------------------------------------------------------------------------

const fenced = (body: string): string[] => ['```', body.replace(/```/g, "'''"), '```'];
const one = (text: string): string => text.replace(/\s*\n\s*/g, ' ').trim();

/** The text of Extras/<Name>.md: each section under its own heading in a fenced block, the option picked named under its block. */
export const customToText = (run: Run, definition: ExtraDefinition): string => {
  const custom = customOf(run, definition.id);
  const title = bibleOf(run).basics.title || run.name;
  const out: string[] = [`# ${one(definition.name)} — ${one(title)}`, ''];
  for (const section of formSections(definition)) {
    out.push(`## ${one(section.name)}`, '');
    if (section.kind === 'text') out.push(...fenced(textOf(custom, section)));
    else if (section.kind === 'list') out.push(...fenced(itemsOf(custom, section).map((item) => `- ${one(item)}`).join('\n')));
    else if (section.kind === 'options') { out.push(...fenced(itemsOf(custom, section).map((item, index) => `${index + 1}. ${one(item)}`).join('\n')), '', `picked: ${custom.picks[section.name] ?? ''}`); }
    else if (section.kind === 'choice') out.push(...fenced(textOf(custom, section)));
    else out.push(...fenced(chapterLines(run).map((chapter) => `${chapter.time} ${chapter.title}`).join('\n')));
    out.push('');
  }
  return `${out.join('\n').trimEnd()}\n`;
};

/** The files of the extras made from the builder that are wanted and written, for the package (Export as folder). */
export const customFiles = (run: Run, definitions: readonly ExtraDefinition[]): Array<{ name: string; text: string }> =>
  customWanted(run, definitions).filter((definition) => customHasText(customOf(run, definition.id))).map((definition) => ({ name: extraFileName(definition), text: customToText(run, definition) }));

// ---- asking the model -------------------------------------------------------------------------------------------------------

export type CustomAiContext = { niche: Pick<Niche, 'name' | 'sections'> | null };

const str = { type: 'STRING' };
const arr = (items: unknown) => ({ type: 'ARRAY', items });

const askedSections = (definition: ExtraDefinition): FormSection[] => formSections(definition).filter((section) => section.kind !== 'chapters');

export const buildCustomPrompt = (run: Run, definition: ExtraDefinition, context: CustomAiContext): string => {
  const bible = bibleOf(run);
  const research = researchOf(run);
  const chapters = chapterLines(run);
  const sections = askedSections(definition).map((section) => {
    const how = section.kind === 'list' ? 'a list, one item per line' : section.kind === 'options' ? `${optionCount(section)} options, the best one first` : section.kind === 'choice' ? `one of: ${choicesOf(section).join(', ')}` : 'text';
    const limit = section.kind === 'choice' ? '' : section.max ? `; ${section.kind === 'text' ? 'at most' : 'each at most'} ${section.max} characters` : '';
    const count = section.kind === 'list' && section.count ? `; at most ${section.count} lines` : '';
    return `- ${sectionKey(section.name)} (${section.name}: ${how}${limit}${count}${section.optional ? '; may be an empty string' : ''}): ${one(section.rules) || 'no further rules'}`;
  });
  return [
    `You are writing the "${definition.name}" for a finished short film. Return only the JSON asked for. Write plain text; no markdown.`,
    definition.purpose.trim() ? `What it is for: ${one(definition.purpose)}` : '',
    'Rules: say only what the film says; no new facts; nothing from the do-not-claim list; no "shocking", "secret", "must watch", no all-capitals.',
    '', `Title of the film: ${bible.basics.title || run.name}`, `Topic: ${run.brief.topic}`, `Promise: ${run.brief.promise}`, `Audience: ${run.brief.audience}`,
    `Narration language: ${run.brief.narrationLanguage}. Look: ${run.brief.visualStyle}.`,
    context.niche ? `Niche: ${context.niche.name}.` : '',
    `Facts the film states: ${research.facts.map((fact) => fact.fact).join(' | ')}`,
    research.doNotClaim.length ? `Do not claim: ${research.doNotClaim.join(' | ')}` : '',
    chapters.length ? `Chapters (already timed, do not write times): ${chapters.map((chapter) => `${chapter.time} ${chapter.title}`).join('; ')}` : '',
    '', 'The sections, by the key the answer uses:', ...sections,
  ].filter((line) => line !== '').join('\n');
};

export const customJsonSchema = (definition: ExtraDefinition): Record<string, unknown> => {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  for (const section of askedSections(definition)) {
    const key = sectionKey(section.name);
    properties[key] = section.kind === 'list' || section.kind === 'options' ? arr(str) : str;
    if (!section.optional) required.push(key);
  }
  return { type: 'OBJECT', properties, required };
};

const clip = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').trim().slice(0, max) : '');
const asList = (value: unknown, max: number): string[] => {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split('\n') : [];
  return raw.map((entry) => clip(entry, 600).replace(/\s*\n\s*/g, ' ').replace(/^(?:[-*•]|\d+[.)])\s+/, '')).filter(Boolean).slice(0, max);
};

export type CustomMerge = { custom: CustomExtra; ignored: string[] };

/** Reads the model's answer section by section: text as it is, lists and options as lines, a choice only from its answers. What it cannot use is left as it was and said. */
export const mergeAiCustom = (run: Run, definition: ExtraDefinition, answer: unknown): CustomMerge => {
  const data = (answer && typeof answer === 'object' ? answer : {}) as Record<string, unknown>;
  const previous = customOf(run, definition.id);
  const next: CustomExtra = { values: { ...previous.values }, picks: { ...previous.picks } };
  const ignored: string[] = [];
  for (const section of askedSections(definition)) {
    const given = data[sectionKey(section.name)];
    if (given === undefined || given === null) continue;
    if (section.kind === 'text') { const text = clip(given, 5000); if (text) next.values[section.name] = [text]; }
    else if (section.kind === 'list') { const lines = asList(given, section.count && section.count > 0 ? section.count : 50); if (lines.length) next.values[section.name] = lines; }
    else if (section.kind === 'options') {
      const wanted = optionCount(section);
      const options = asList(given, 12);
      if (options.length === wanted) { next.values[section.name] = options; next.picks[section.name] = 1; }
      else if (options.length) ignored.push(`${section.name}: the answer had ${options.length} options instead of ${wanted}, so it was left as it was`);
    } else if (section.kind === 'choice') {
      const text = clip(given, 80);
      const match = choicesOf(section).find((choice) => choice.toLowerCase() === text.toLowerCase());
      if (match) next.values[section.name] = [match]; else if (text) ignored.push(`${section.name}: "${text}" is not one of ${choicesOf(section).join(', ')}, so it was left as it was`);
    }
  }
  return { custom: next, ignored };
};

export type AskStructured = (prompt: string, schema: Record<string, unknown>) => Promise<string>;

const parseJson = (reply: string): unknown => {
  const cleaned = reply.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
};

export const draftCustomWithAi = async (ask: AskStructured, run: Run, definition: ExtraDefinition, context: CustomAiContext): Promise<CustomMerge> => {
  const answer = parseJson(await ask(buildCustomPrompt(run, definition, context), customJsonSchema(definition)));
  if (!answer || typeof answer !== 'object') throw new Error(`The model did not return JSON, so ${definition.name} was not changed. Try again, or choose another text model in Settings.`);
  const result = mergeAiCustom(run, definition, answer);
  if (JSON.stringify(result.custom) === JSON.stringify(customOf(run, definition.id))) throw new Error(`The answer changed nothing, so ${definition.name} was not changed.`);
  return result;
};
