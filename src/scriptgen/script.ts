// Step 4, first part, the chapter plan and the script: the shot budget and the cards the structure asks for, the text of 4_Script.txt, the
// checks the screen shows, the prompts for the plan and for each chapter, and the strict reading of the model's answers. Plain functions only
// (they run under node's test runner).

import { bibleOf } from './bible.ts';
import { parseNumber, plannedShots, type Brief } from './brief.ts';
import { SLUG } from './checker/text.ts';
import { loreGlossaryWarning } from './loreCheck.ts';
import { missingDisclaimerNotes } from './nicheCompliance.ts';
import { researchOf } from './research.ts';
import type { Niche, Run, Script, ScriptChapter, ScriptLine, ScriptScene, Structure } from './types.ts';

type Beat = Structure['beats'][number];
type CardKind = 'title' | 'chapter' | 'end';

const NARRATOR = 'NARRATOR (V.O.)';

export const emptyScript = (): Script => ({ chapters: [], titlePreview: '', growingChapters: 0, scenes: [], approved: false });
export const scriptOf = (run: Run): Script => run.script ?? withChapters(emptyScript(), run);

const beatsOf = (run: Pick<Run, 'snapshots'>): Beat[] => run.snapshots.structure?.beats ?? [];

/** Whether the film has the frame (title card, banners, end card): a structure is chosen and the film is long enough. */
export const frameApplies = (run: Pick<Run, 'brief' | 'snapshots'>): boolean => {
  const length = parseNumber(run.brief.lengthSeconds ?? '');
  return beatsOf(run).length > 0 && length !== null && length >= run.snapshots.frameRules.minSeconds;
};

/** How many chapters each beat has: one, and more for the growing (1+) beat. No structure means one chapter. */
export const chapterBeatIndexes = (beats: Beat[], growing: number): number[] => {
  if (!beats.length) return [-1];
  const out: number[] = [];
  beats.forEach((beat, index) => { const count = 1 + (beat.chapters === '1+' ? Math.max(0, growing) : 0); for (let i = 0; i < count; i += 1) out.push(index); });
  return out;
};

/** Cards a chapter of this beat carries: none, a title card on its first scene, or a banner. */
const beatCard = (beat: Beat | undefined): 'title' | 'banner' | 'end' | 'none' => (beat && ['title', 'banner', 'end'].includes(beat.card) ? (beat.card as 'title' | 'banner' | 'end') : 'none');

/** A sensible number of chapters for the growing beat: more for a long film, none for a short one. */
export const defaultGrowth = (run: Pick<Run, 'brief' | 'snapshots'>): number => {
  const beats = beatsOf(run);
  if (!beats.some((beat) => beat.chapters === '1+')) return 0;
  const narrated = Math.max(0, plannedShots(run.brief));
  return Math.min(6, Math.max(0, Math.floor(narrated / 12) - beats.length));
};

/** The chapter list for this many growing chapters, and which old chapter each new one is (-1 for a new one). */
const chapterPlan = (script: Script, run: Pick<Run, 'brief' | 'snapshots'>, growing: number) => {
  const beats = beatsOf(run);
  const slots = chapterBeatIndexes(beats, growing);
  const old = script.chapters.map((chapter, index) => ({ chapter, index }));
  const used = new Set<number>();
  const chapters: ScriptChapter[] = [];
  const oldIndexFor: number[] = [];
  slots.forEach((beatIndex) => {
    const beatName = beatIndex >= 0 ? beats[beatIndex].name : '';
    const match = old.find((entry) => !used.has(entry.index) && entry.chapter.beat === beatName);
    if (match) { used.add(match.index); chapters.push(match.chapter); oldIndexFor.push(match.index); }
    else { chapters.push({ title: '', beat: beatName, summary: '', preview: '' }); oldIndexFor.push(-1); }
  });
  return { chapters, oldIndexFor };
};

/** Fits the chapter list to the structure and the number of growing chapters, keeping the chapters you already wrote (by their place in the beat). */
export const withChapters = (script: Script, run: Pick<Run, 'brief' | 'snapshots'>, growing: number = script.growingChapters): Script => {
  const { chapters, oldIndexFor } = chapterPlan(script, run, growing);
  const scenes = script.scenes.map((scene) => ({ scene, to: oldIndexFor.indexOf(scene.chapter) })).filter((entry) => entry.to >= 0).map((entry) => ({ ...entry.scene, chapter: entry.to }));
  return { ...script, chapters, scenes, growingChapters: growing, approved: false };
};

/** The chapters with something written that this number would remove, as the person knows them. */
export const chaptersLost = (script: Script, run: Pick<Run, 'brief' | 'snapshots'>, growing: number): string[] => {
  const kept = new Set(chapterPlan(script, run, growing).oldIndexFor);
  return script.chapters.flatMap((chapter, index) => {
    const scenes = script.scenes.filter((scene) => scene.chapter === index).length;
    if (kept.has(index) || (!scenes && !chapter.title && !chapter.summary && !chapter.preview)) return [];
    return [`chapter ${index + 1}${chapter.title ? ` "${chapter.title}"` : ''}${scenes ? ` (${scenes} scene${scenes === 1 ? '' : 's'})` : ''}`];
  });
};

/** Where each old scene goes when the chapters are refitted, so written shots stay with their own scene. */
export const remapForGrowth = (script: Script, run: Pick<Run, 'brief' | 'snapshots'>, growing: number) => {
  const kept = new Set(chapterPlan(script, run, growing).oldIndexFor);
  const to = new Map<number, number>();
  script.scenes.forEach((scene, index) => { if (kept.has(scene.chapter)) to.set(index, to.size); });
  return (index: number): number | null => to.get(index) ?? null;
};

/** The script of a run, made from its structure the first time. */
export const startScript = (run: Pick<Run, 'brief' | 'snapshots'>): Script => withChapters(emptyScript(), run, defaultGrowth(run));

// ---- the shot budget and the cards ------------------------------------------------------------------------------------------

const largestRemainder = (total: number, weights: number[], minEach = 1): number[] => {
  const n = weights.length;
  if (!n) return [];
  const base = Math.min(minEach, Math.floor(total / n));
  const left = Math.max(0, total - base * n);
  const sum = weights.reduce((a, b) => a + b, 0) || n;
  const exact = weights.map((w) => (left * (sum ? w / sum : 1 / n)));
  const out = exact.map((x) => base + Math.floor(x));
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, frac: x - Math.floor(x) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; rest > 0; k = (k + 1) % n, rest -= 1) out[order[k].i] += 1;
  return out;
};

const cardKey: Record<CardKind, string> = { title: 'titleCardSeconds', chapter: 'bannerSeconds', end: 'endCardSeconds' };

/** Shots one card takes: its seconds over the seconds per shot (one shot when the brief sets none). */
export const cardShotCount = (brief: Brief, kind: CardKind, shotsPerCard = 1): number => {
  const per = parseNumber(brief.secondsPerShot ?? '') || 8;
  const seconds = parseNumber(brief[cardKey[kind]] ?? '');
  // The brief's own card seconds decide; without them the Library's "Shots one card takes" does (one by default; APP-252).
  return seconds ? Math.max(1, Math.ceil(seconds / per)) : Math.max(1, Math.round(shotsPerCard) || 1);
};

export type Budget = {
  /** Shots the brief asks for. */
  total: number;
  /** Shots the cards take. */
  cards: number;
  /** Narrated shots, shared among the chapters. */
  narrated: number;
  perChapter: number[];
};

export const budgetFor = (run: Pick<Run, 'brief' | 'snapshots'>, script: Script): Budget => {
  const total = plannedShots(run.brief);
  const beats = beatsOf(run);
  const slots = chapterBeatIndexes(beats, script.growingChapters);
  let cards = 0;
  if (frameApplies(run)) {
    slots.forEach((beatIndex, i) => {
      const kind = beatCard(beats[beatIndex]);
      const first = slots.indexOf(beatIndex) === i;
      if (kind === 'title' && first) cards += cardShotCount(run.brief, 'title', run.snapshots.frameRules.shotsPerCard);
      if (kind === 'banner') cards += cardShotCount(run.brief, 'chapter', run.snapshots.frameRules.shotsPerCard);
    });
    if (beatCard(beats[beats.length - 1]) === 'end') cards += cardShotCount(run.brief, 'end', run.snapshots.frameRules.shotsPerCard);
  }
  const narrated = Math.max(0, total - cards);
  const beatWeights = beats.map((beat) => (beat.shareMin + beat.shareMax) / 2 || 1);
  const perBeat = beats.length ? largestRemainder(narrated, beatWeights) : [narrated];
  const perChapter = slots.map((beatIndex, i) => {
    const idx = beatIndex < 0 ? 0 : beatIndex;
    const group = slots.map((b, k) => ({ b, k })).filter((entry) => entry.b === beatIndex);
    const spot = group.findIndex((entry) => entry.k === i);
    const base = Math.floor(perBeat[idx] / group.length);
    return base + (spot < perBeat[idx] % group.length ? 1 : 0);
  });
  return { total, cards, narrated, perChapter };
};

export type SceneCard = { kind: CardKind; text: string };

/** The card a chapter opens with, from the structure (so it is known before any scene is written). */
export const chapterOpeningCard = (run: Pick<Run, 'brief' | 'snapshots'>, script: Script, chapterIndex: number): 'title' | 'chapter' | null => {
  if (!frameApplies(run)) return null;
  const beats = beatsOf(run);
  const slots = chapterBeatIndexes(beats, script.growingChapters);
  const beatIndex = slots[chapterIndex];
  const kind = beatCard(beats[beatIndex]);
  if (kind === 'title' && slots.indexOf(beatIndex) === chapterIndex) return 'title';
  return kind === 'banner' ? 'chapter' : null;
};

/** The cards each scene carries: the title card or a banner on the first scene of a chapter, the end card on the last scene. */
export const sceneCards = (run: Run, script: Script): SceneCard[][] => {
  const result: SceneCard[][] = script.scenes.map(() => []);
  if (!frameApplies(run) || !script.scenes.length) return result;
  const beats = beatsOf(run);
  const slots = chapterBeatIndexes(beats, script.growingChapters);
  const title = bibleOf(run).basics.title || run.name;
  script.chapters.forEach((chapter, chapterIndex) => {
    const sceneIndex = script.scenes.findIndex((scene) => scene.chapter === chapterIndex);
    if (sceneIndex < 0) return;
    const beatIndex = slots[chapterIndex];
    const kind = beatCard(beats[beatIndex]);
    if (kind === 'title' && slots.indexOf(beatIndex) === chapterIndex) result[sceneIndex].push({ kind: 'title', text: title });
    if (kind === 'banner') result[sceneIndex].push({ kind: 'chapter', text: chapter.title });
  });
  if (beatCard(beats[beats.length - 1]) === 'end') result[script.scenes.length - 1].push({ kind: 'end', text: '' });
  return result;
};

// ---- the text ---------------------------------------------------------------------------------------------------------------

const clean = (text: string): string => text.replace(/\s*\n\s*/g, ' ').trim();
const spokenCards = (brief: Brief): boolean => (brief.cardNarration || 'on') !== 'off';

/** The text of 4_Script.txt. */
export const scriptToText = (run: Run): string => {
  const script = scriptOf(run);
  const cards = sceneCards(run, script);
  const blocks = script.scenes.map((scene, index) => {
    const out: string[] = [scene.slugline, ''];
    const notes = cards[index].map((card) => (card.kind === 'title' ? `Title card: "${card.text}".` : card.kind === 'chapter' ? `Chapter banner: "${card.text}".` : 'End card: calm, clear space, no text.'));
    out.push(`${[...notes, clean(scene.action)].filter(Boolean).join(' ')}`, '');
    if (spokenCards(run.brief)) {
      for (const card of cards[index]) {
        if (card.kind === 'title') out.push(NARRATOR, [card.text, script.titlePreview].filter(Boolean).map(clean).join('. ').replace(/\.\./g, '.'), '');
        if (card.kind === 'chapter') out.push(NARRATOR, [card.text, script.chapters[scene.chapter]?.preview].filter(Boolean).map(clean).join('. ').replace(/\.\./g, '.'), '');
      }
    }
    for (const line of scene.lines) out.push(line.speaker, clean(line.text), '');
    return out.join('\n');
  });
  return `${blocks.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
};

// ---- the checks -------------------------------------------------------------------------------------------------------------

export type ScriptIssue = { level: 'error' | 'warning'; text: string };

/** Spoken words per second by narration language (audit C-008). English and Hindi keep the values the generator always used; the others follow the Reel Maker's table. Unknown languages count as English. */
const NARRATION_RATES: Array<[RegExp, number]> = [
  [/hindi/i, 2], [/spanish|espa/i, 2.9], [/french|fran/i, 2.8], [/german|deutsch/i, 2.2], [/portug/i, 2.8], [/bengali|bangla/i, 2.4],
  [/indonesian/i, 2.6], [/turkish/i, 2.3], [/russian/i, 2.4], [/italian/i, 2.8], [/arabic/i, 2.3], [/urdu/i, 2.6],
];
export const wordsPerSecond = (brief: Brief): number => NARRATION_RATES.find(([pattern]) => pattern.test(brief.narrationLanguage || ''))?.[1] ?? 2.5;
const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

export const sceneNarrationSeconds = (scene: ScriptScene, brief: Brief): number => scene.lines.reduce((sum, line) => sum + countWords(line.text), 0) / wordsPerSecond(brief);

/** Lore drift (C-036): narration terms the bible's glossary does not define. A warning only; the step can be approved without it. */
const loreWarning = (run: Run): string | null => loreGlossaryWarning(run);

export const scriptIssues = (run: Run): ScriptIssue[] => {
  const script = scriptOf(run);
  const bible = bibleOf(run);
  const research = researchOf(run);
  const issues: ScriptIssue[] = [];
  const err = (text: string) => issues.push({ level: 'error', text });
  const warn = (text: string) => issues.push({ level: 'warning', text });
  const budget = budgetFor(run, script);
  const per = parseNumber(run.brief.secondsPerShot ?? '') || 8;
  const placeCodes = new Set(bible.places.map((p) => p.id));
  const allCodes = new Set([...bible.characters.map((c) => c.id), ...bible.props.map((p) => p.id)]);
  const speakerNames = new Set([NARRATOR, ...bible.characters.map((c) => (c.fields.name || '').toUpperCase())]);
  const factIds = new Set(research.facts.map((f) => f.id));
  const framed = frameApplies(run);

  const lore = loreWarning(run);
  if (lore && script.scenes.some((scene) => scene.lines.some((line) => line.text.trim()))) warn(lore);
  for (const note of missingDisclaimerNotes(run.snapshots.niche, script.scenes.flatMap((scene) => scene.lines.map((line) => line.text)).join(String.fromCharCode(10)))) warn(note);
  script.chapters.forEach((chapter, index) => {
    if (framed && !chapter.title.trim()) err(`Chapter ${index + 1} has no title (its banner shows it).`);
    if (!script.scenes.some((scene) => scene.chapter === index)) err(`Chapter ${index + 1}${chapter.title ? ` "${chapter.title}"` : ''} has no scene yet.`);
  });
  if (!script.scenes.length) err('The script has no scenes yet.');
  script.scenes.forEach((scene, i) => {
    const n = i + 1;
    if (!SLUG.test(scene.slugline.trim())) err(`Scene ${n}: the slugline must start with INT. / EXT. / INT./EXT. / I/E. and then LOCATION - TIME. Now: "${scene.slugline.slice(0, 50)}".`);
    if (scene.slugline.length > 90) err(`Scene ${n}: the slugline is ${scene.slugline.length} characters (at most 90).`);
    if (!script.chapters[scene.chapter]) err(`Scene ${n} belongs to a chapter that does not exist.`);
    if (!scene.environment) err(`Scene ${n}: choose its place (an ENV- code from the bible).`);
    else if (!placeCodes.has(scene.environment)) err(`Scene ${n}: ${scene.environment} is not a place in the bible.`);
    for (const code of scene.characters) if (!allCodes.has(code)) err(`Scene ${n}: ${code} is not a character or prop in the bible.`);
    if (!Number.isInteger(scene.shots) || scene.shots < 1 || scene.shots > 3) err(`Scene ${n}: it must take 1 to 3 shots.`);
    for (const id of scene.facts) if (!factIds.has(id)) warn(`Scene ${n} cites ${id}, which is not in the research.`);
    if (!scene.lines.some((line) => line.text.trim())) warn(`Scene ${n} has no spoken line (a silent scene is allowed, but its narration shot will be empty).`);
    for (const line of scene.lines) if (!speakerNames.has(line.speaker.trim().toUpperCase())) warn(`Scene ${n}: the speaker "${line.speaker}" is not a character in the bible. Use NARRATOR (V.O.) or a character's name in capitals.`);
    const seconds = sceneNarrationSeconds(scene, run.brief);
    if (scene.shots >= 1 && seconds > scene.shots * per + 0.5) warn(`Scene ${n}: the narration needs about ${Math.ceil(seconds)} s but the scene has ${scene.shots * per} s (${scene.shots} shot${scene.shots === 1 ? '' : 's'} of ${per} s). Shorten it or give the scene more shots.`);
  });
  const written = script.scenes.reduce((sum, scene) => sum + (scene.shots || 0), 0);
  if (script.scenes.length && budget.narrated && Math.abs(written - budget.narrated) > Math.max(1, Math.round(budget.narrated * 0.1))) {
    warn(`The scenes take ${written} narrated shots but the plan has ${budget.narrated} (${budget.total} shots in all, ${budget.cards} of them cards). The film will run ${written > budget.narrated ? 'longer' : 'shorter'} than the brief asks.`);
  }
  script.chapters.forEach((_, index) => {
    const have = script.scenes.filter((scene) => scene.chapter === index).reduce((sum, scene) => sum + scene.shots, 0);
    const want = budget.perChapter[index];
    if (want !== undefined && have && Math.abs(have - want) > 1) warn(`Chapter ${index + 1} has ${have} narrated shots against ${want} planned.`);
  });
  return issues;
};

// ---- asking the model -------------------------------------------------------------------------------------------------------

export type ScriptAiContext = { niche: Pick<Niche, 'name' | 'sections'> | null };

const bullets = (title: string, items: string[]): string => (items.length ? `${title}:\n${items.map((i) => `- ${i}`).join('\n')}` : '');
const str = { type: 'STRING' };
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'OBJECT', properties, required });
const arr = (items: unknown) => ({ type: 'ARRAY', items });

const factsText = (run: Run): string => researchOf(run).facts.map((f) => `- ${f.id}: ${f.fact}`).join('\n');
const referencesText = (run: Run): string => {
  const bible = bibleOf(run);
  return [
    `Places (use these codes): ${bible.places.map((p) => `${p.id} = ${p.name}`).join('; ') || '(none)'}`,
    `Characters (use these codes and names): ${bible.characters.map((c) => `${c.id} = ${c.fields.name}${c.fields.voiceNotes ? ` [${c.fields.voiceNotes.split(/[\s,]+/)[0]}]` : ''}`).join('; ') || '(none)'}`,
    `Props (use these codes): ${bible.props.map((p) => `${p.id} = ${p.name}`).join('; ') || '(none)'}`,
  ].join('\n');
};

const head = (run: Run, context: ScriptAiContext): string[] => [
  `Topic: ${run.brief.topic}`,
  `Promise: ${run.brief.promise}`,
  `Format: ${run.brief.productionFormat}; tone: ${run.brief.tone}; narration language: ${run.brief.narrationLanguage}; narrator voice: ${run.brief.narratorVoice}; look: ${run.brief.visualStyle}.`,
  run.brief.mustInclude ? `Must include: ${run.brief.mustInclude}` : '',
  run.brief.mustAvoid ? `Must avoid: ${run.brief.mustAvoid}` : '',
  context.niche ? bullets(`Niche (${context.niche.name}) rules for the script and shots — follow them`, context.niche.sections.scriptAndShots) : '',
  context.niche ? bullets('The content must', context.niche.sections.must) : '',
  context.niche ? bullets('The content never', context.niche.sections.never) : '',
  context.niche ? bullets('Disclaimers', context.niche.sections.disclaimers) : '',
  // The niche's own checklist was stored and shown in the Library but no prompt ever carried it (audit C-010).
  context.niche ? bullets('Check each of these before you answer', context.niche.sections.checklist) : '',
];

export const buildPlanPrompt = (run: Run, script: Script, context: ScriptAiContext): string => {
  const budget = budgetFor(run, script);
  const beats = beatsOf(run);
  const slots = chapterBeatIndexes(beats, script.growingChapters);
  return [
    'You are planning the chapters of a video before its script is written.',
    'Return only the JSON asked for. Use only facts from the research. Write single lines of plain text.',
    '', ...head(run, context), '',
    beats.length ? `Structure: ${beats.map((b, i) => `${i + 1}. ${b.name}: ${b.mustDo}`).join(' ')}` : 'No structure: one chapter.',
    `The film has ${budget.total} shots in all: ${budget.cards} cards and ${budget.narrated} narrated shots.`,
    '', 'Research facts:', factsText(run), '',
    `Write exactly ${slots.length} chapters, in this order, one for each of: ${slots.map((s, i) => `${i + 1}. ${s >= 0 ? beats[s].name : 'the whole film'} (${budget.perChapter[i]} narrated shots)`).join('; ')}.`,
    '- title: about the chapter\'s content, NOT the beat\'s name and without "Chapter N" ("The Rope, the Nest and the Wait").',
    '- summary: one line on what happens or is explained in the chapter.',
    '- preview: one short sentence that teases the chapter, for a spoken chapter banner; it must state no fact that is not in the research.',
    '- titlePreview: one short sentence that follows the film\'s title on a spoken title card.',
  ].filter((l) => l !== '').join('\n');
};

export const planJsonSchema = (): Record<string, unknown> => obj({
  titlePreview: str,
  chapters: arr(obj({ title: str, summary: str, preview: str }, ['title', 'summary'])),
}, ['titlePreview', 'chapters']);

export type ScriptMerge = { script: Script; ignored: string[] };
const text = (value: unknown, max = 600): string => (typeof value === 'string' ? value.replace(/\s*\n\s*/g, ' ').trim().slice(0, max) : '');

/** Puts the model's chapter titles, summaries and previews onto the chapter slots the app made. Chapters are never added or removed by the model. */
export const mergeAiPlan = (script: Script, answer: unknown): ScriptMerge => {
  const data = (answer && typeof answer === 'object' ? answer : {}) as Record<string, any>;
  const ignored: string[] = [];
  const list: any[] = Array.isArray(data.chapters) ? data.chapters : [];
  if (list.length !== script.chapters.length) ignored.push(`the plan has ${script.chapters.length} chapters but the answer had ${list.length}${list.length > script.chapters.length ? '; the extra ones were left out' : '; the rest were left as they were'}`);
  const chapters = script.chapters.map((chapter, i) => {
    const raw = list[i];
    if (!raw) return chapter;
    return { ...chapter, title: text(raw.title, 120).replace(/^chapter\s*\d+\s*[:.-]\s*/i, '') || chapter.title, summary: text(raw.summary, 300) || chapter.summary, preview: text(raw.preview, 220) || chapter.preview };
  });
  return { script: { ...script, chapters, titlePreview: text(data.titlePreview, 220) || script.titlePreview, approved: false }, ignored };
};

/** The narrated shots a chapter's scenes add up to. */
export const chapterShotTotal = (script: Script, chapterIndex: number): number => script.scenes.filter((scene) => scene.chapter === chapterIndex).reduce((sum, scene) => sum + scene.shots, 0);

export const buildChapterPrompt = (run: Run, script: Script, chapterIndex: number, context: ScriptAiContext, written: ScriptScene[] = []): string => {
  const budget = budgetFor(run, script);
  const chapter = script.chapters[chapterIndex];
  const planned = budget.perChapter[chapterIndex] ?? 1;
  const writtenShots = written.reduce((sum, scene) => sum + scene.shots, 0);
  const want = Math.max(1, planned - writtenShots);
  const per = parseNumber(run.brief.secondsPerShot ?? '') || 8;
  const words = Math.round(per * wordsPerSecond(run.brief));
  const previous = written.length ? written.slice(-2) : script.scenes.filter((scene) => scene.chapter === chapterIndex - 1).slice(-2);
  const opening = chapterOpeningCard(run, script, chapterIndex);
  return [
    'You are writing one chapter of the screenplay for a video made with an AI production editor.',
    'Return only the JSON asked for. Use only facts from the research. Write single lines of plain text.',
    '', ...head(run, context), '',
    referencesText(run), '',
    'Research facts (cite the ones each scene rests on by id):', factsText(run), '',
    `The film's chapters: ${script.chapters.map((c, i) => `${i + 1}. ${c.title || '(untitled)'}${c.summary ? ` — ${c.summary}` : ''}`).join(' | ')}`,
    `Write chapter ${chapterIndex + 1}: "${chapter.title}" — ${chapter.summary}.`,
    previous.length ? `The scenes just before it ended like this (continue, do not repeat): ${previous.map((s) => `${s.slugline}: ${s.action}`).join(' | ')}` : 'This is the opening of the film: start on the hook, with no greeting.',
    opening ? `The chapter opens with a ${opening === 'title' ? 'title card' : 'chapter banner'}, which the app adds; do not write it.` : '',
    '',
    written.length ? `${writtenShots} of the chapter's ${planned} narrated shots are already written (${written.length} scenes). Write only the ${want} that are missing, as new scenes that carry on from the last one; do not repeat or rewrite the earlier scenes.` : '',
    `${written.length ? 'The new scenes have' : 'The chapter has'} ${want} narrated shots. By default one scene is one narrated shot; give a scene 2 or 3 shots only when two people speak in it or one action needs two framings. The scenes' shots must add up to ${want}.`,
    `A shot lasts ${per} seconds, so a scene's spoken words must fit: about ${words} words per shot (${/hindi/i.test(run.brief.narrationLanguage || '') ? 'Hindi' : 'English'}).`,
    '- slugline: INT. or EXT. or INT./EXT. or I/E., then LOCATION - TIME in capitals, at most 90 characters; a new slugline for every scene even when the place has not changed.',
    '- action: one or two lines in the present tense: what is seen. No camera directions.',
    `- environment: ONE place code from the list. characters: the codes of the characters and props in frame (may be empty). facts: the ids of the research facts the narration rests on.`,
    `- lines: the spoken words, in order. speaker is ${NARRATOR} for the unseen narrator, or a character's name in capitals; text is the words only: never begin it with a label and a colon (for example "Established fact: ...", which the checker reads as a speaker label); say such a label as words, for example "Established fact. ...", or work it into the sentence. Open with the hook and keep every line kind to the facts.`,
  ].filter((l) => l !== '').join('\n');
};

export const chapterJsonSchema = (): Record<string, unknown> => obj({
  scenes: arr(obj({
    slugline: str, action: str, environment: str, characters: arr(str), facts: arr(str), shots: { type: 'NUMBER' },
    lines: arr(obj({ speaker: str, text: str }, ['speaker', 'text'])),
  }, ['slugline', 'action', 'environment', 'shots', 'lines'])),
}, ['scenes']);

const SLUG_PREFIX = /^(INT\.\/EXT\.|EXT\.\/INT\.|INT\.|EXT\.|I\/E\.)\s*/i;

/** A slugline as the generator writes it: capitals, one space after INT./EXT., " - " before the time. null when it cannot be one. */
export const normalizeSlugline = (raw: string): string | null => {
  const flat = raw.replace(/\s+/g, ' ').trim();
  const prefix = flat.match(SLUG_PREFIX);
  if (!prefix) return null;
  const body = flat.slice(prefix[0].length).replace(/\s*[–—]\s*/g, ' - ').trim().toUpperCase();
  if (!body) return null;
  const out = `${prefix[1].toUpperCase()} ${body}`;
  return out.length > 90 ? null : out;
};

const speakerFor = (raw: string, names: Map<string, string>): string => {
  const upper = raw.replace(/\s+/g, ' ').trim().toUpperCase();
  if (/^NARRATOR\b/.test(upper)) return NARRATOR;
  return names.get(upper) ?? upper;
};

/** Reads the model's scenes for one chapter. Bad sluglines drop the scene; unknown codes are removed and reported; the chapter's other scenes are kept. */
export const mergeAiChapter = (run: Run, script: Script, chapterIndex: number, answer: unknown): ScriptMerge => {
  const data = (answer && typeof answer === 'object' ? answer : {}) as Record<string, any>;
  const bible = bibleOf(run);
  const research = researchOf(run);
  const ignored: string[] = [];
  const places = new Set(bible.places.map((p) => p.id));
  const codes = new Set([...bible.characters.map((c) => c.id), ...bible.props.map((p) => p.id)]);
  const factIds = new Set(research.facts.map((f) => f.id));
  // A speaker may come back as the character's code (CH-BEE) instead of the name; the code is turned into the name.
  const names = new Map(bible.characters.flatMap((c) => [[(c.fields.name || '').toUpperCase(), (c.fields.name || '').toUpperCase()], [c.id.toUpperCase(), (c.fields.name || '').toUpperCase()]] as Array<[string, string]>));
  const scenes: ScriptScene[] = [];
  (Array.isArray(data.scenes) ? data.scenes : []).slice(0, 150).forEach((raw: any, index: number) => {
    const slug = normalizeSlugline(text(raw?.slugline, 200));
    if (!slug) { ignored.push(`scene ${index + 1}: "${text(raw?.slugline, 40)}" is not a slugline of the form INT. LOCATION - TIME (90 characters at most), so the scene was left out`); return; }
    let environment = text(raw?.environment, 80).toUpperCase();
    if (!places.has(environment)) { if (environment) ignored.push(`scene ${index + 1}: place ${environment} is not in the bible`); environment = ''; }
    const characters = [...new Set((Array.isArray(raw?.characters) ? raw.characters : []).map((c: unknown) => text(c, 80).toUpperCase()).filter(Boolean))] as string[];
    const keptCodes = characters.filter((c) => codes.has(c));
    if (keptCodes.length !== characters.length) ignored.push(`scene ${index + 1}: ${characters.filter((c) => !codes.has(c)).join(', ')} not in the bible, so removed`);
    const facts = [...new Set((Array.isArray(raw?.facts) ? raw.facts : []).map((f: unknown) => text(f, 20).toUpperCase()).filter((f: string) => factIds.has(f)))] as string[];
    const lines: ScriptLine[] = (Array.isArray(raw?.lines) ? raw.lines : []).map((line: any) => ({ speaker: speakerFor(text(line?.speaker, 60), names), text: text(line?.text, 700) })).filter((line: ScriptLine) => line.speaker && line.text);
    const shots = Math.min(3, Math.max(1, Math.round(Number(raw?.shots)) || 1));
    scenes.push({ chapter: chapterIndex, slugline: slug, action: text(raw?.action, 500), environment, characters: keptCodes, facts, shots, lines });
  });
  const others = script.scenes.filter((scene) => scene.chapter !== chapterIndex);
  const before = others.filter((scene) => scene.chapter < chapterIndex);
  const after = others.filter((scene) => scene.chapter > chapterIndex);
  return { script: { ...script, scenes: [...before, ...scenes, ...after], approved: false }, ignored };
};

export type AskStructured = (prompt: string, schema: Record<string, unknown>) => Promise<string>;
const parseJson = (reply: string): unknown => {
  const cleaned = reply.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
};

export const draftPlanWithAi = async (ask: AskStructured, run: Run, context: ScriptAiContext): Promise<ScriptMerge> => {
  const script = scriptOf(run);
  const answer = parseJson(await ask(buildPlanPrompt(run, script, context), planJsonSchema()));
  if (!answer || typeof answer !== 'object') throw new Error('The model did not return JSON, so the plan was not changed. Try again, or choose another text model in Settings.');
  const result = mergeAiPlan(script, answer);
  if (JSON.stringify(result.script.chapters) === JSON.stringify(script.chapters) && result.script.titlePreview === script.titlePreview) throw new Error('The answer changed nothing, so the plan was not changed.');
  return result;
};

/** Extra requests for the shots a long chapter is still missing after the first answer (a model often stops early on 40 or more shots). */
export const MAX_CHAPTER_CONTINUATIONS = 3;

export const draftChapterWithAi = async (ask: AskStructured, run: Run, chapterIndex: number, context: ScriptAiContext): Promise<ScriptMerge> => {
  const script = scriptOf(run);
  if (!script.chapters[chapterIndex]) throw new Error('There is no such chapter.');
  const answer = parseJson(await ask(buildChapterPrompt(run, script, chapterIndex, context), chapterJsonSchema()));
  if (!answer || typeof answer !== 'object') throw new Error('The model did not return JSON, so the chapter was not changed. Try again, or choose another text model in Settings.');
  let result = mergeAiChapter(run, script, chapterIndex, answer);
  // The chapter's scenes are replaced by the answer, so an answer with nothing usable must not wipe what is there.
  if (!result.script.scenes.some((scene) => scene.chapter === chapterIndex)) throw new Error(`The model's answer had no usable scene, so the chapter was not changed.${result.ignored.length ? ` Left out: ${result.ignored.slice(0, 3).join('; ')}.` : ''}`);
  const planned = budgetFor(run, script).perChapter[chapterIndex] ?? 1;
  for (let pass = 0; pass < MAX_CHAPTER_CONTINUATIONS && chapterShotTotal(result.script, chapterIndex) < planned; pass += 1) {
    const written = result.script.scenes.filter((scene) => scene.chapter === chapterIndex);
    let more: unknown;
    try { more = parseJson(await ask(buildChapterPrompt(run, result.script, chapterIndex, context, written), chapterJsonSchema())); } catch { break; }
    if (!more || typeof more !== 'object') break;
    const extra = mergeAiChapter(run, { ...result.script, scenes: result.script.scenes.filter((scene) => scene.chapter !== chapterIndex) }, chapterIndex, more);
    const added = extra.script.scenes.filter((scene) => scene.chapter === chapterIndex);
    if (!added.length) break;
    const others = result.script.scenes.filter((scene) => scene.chapter !== chapterIndex);
    const merged = [...others.filter((scene) => scene.chapter < chapterIndex), ...written, ...added, ...others.filter((scene) => scene.chapter > chapterIndex)];
    result = { script: { ...result.script, scenes: merged, approved: false }, ignored: [...result.ignored, ...extra.ignored] };
  }
  return result;
};

// ---- the run ------------------------------------------------------------------------------------------------------------------

export const withScript = (run: Run, script: Script, now: string = new Date().toISOString()): Run => ({ ...run, script, updatedAt: now });

/** The script is approved only after the brief, the research and the bible. It is part of step 4, which the shots complete. */
export const approveScript = (run: Run, now: string = new Date().toISOString()): Run => {
  if (![1, 2, 3].every((step) => run.approved.includes(step))) throw new Error('Approve the brief, the research and the bible first.');
  return { ...withScript(run, { ...scriptOf(run), approved: true }), step: Math.max(run.step, 4), updatedAt: now };
};

export const reopenScript = (run: Run, now: string = new Date().toISOString()): Run => ({ ...withScript(run, { ...scriptOf(run), approved: false }, now), approved: run.approved.filter((step) => step < 4) });
