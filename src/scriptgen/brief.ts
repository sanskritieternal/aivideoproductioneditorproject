// Step 1 of a run, the brief: its fields, defaults, the text of 1_Brief.md, and the warnings the form shows. Plain functions only
// (they run under node's test runner). The fields and defaults are those of workflow/1_Brief.md in the generator folder.

import { VIDEO_RESOLUTION_LADDER } from '../config/videoResolutionLadder.ts';
import { kvDict } from './checker/text.ts';
import { wantedExtraIds } from './extraIds.ts';
import { combineLookLine } from './beatChecks.ts';
import { applyRunRules } from './runRules.ts';
import type { ExtraDefinition, FrameRules, Niche, Run, RunRules, Structure, VisualStyle, StyleVariation } from './types.ts';
import { DEFAULT_FRAME_RULES } from './types.ts';

export const PRODUCTION_FORMATS = ['feature', 'short', 'microdrama', 'commercial', 'music-video', 'documentary', 'social', 'explainer', 'audiobook', 'animated-series', 'podcast', 'corporate', 'game-trailer', 'arch-viz', 'travel', 'devotional'];
export const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:5'];
export const NARRATOR_VOICES = ['man', 'woman', 'boy', 'girl'];

export type BriefFieldKind = 'text' | 'long' | 'number' | 'select' | 'niche' | 'structure' | 'style' | 'extras';

export type BriefField = {
  key: string;
  label: string;
  kind: BriefFieldKind;
  options?: string[];
  required?: boolean;
  help: string;
};

/** The brief's fields in the order of 1_Brief.md. */
export const BRIEF_FIELDS: BriefField[] = [
  { key: 'topic', label: 'Topic', kind: 'long', required: true, help: 'What the film is about, in a sentence.' },
  { key: 'niche', label: 'Niche', kind: 'niche', required: true, help: 'The kind of content; its rules come from the Library. General when there is no niche for it.' },
  { key: 'promise', label: 'Promise', kind: 'long', required: true, help: 'One sentence: what the viewer knows or feels at the end.' },
  { key: 'audience', label: 'Audience', kind: 'long', required: true, help: 'Who it is for, and what they already know.' },
  { key: 'lengthSeconds', label: 'Length (seconds)', kind: 'number', required: true, help: 'Total running time. 600 for a main video, 60 for a short.' },
  { key: 'secondsPerShot', label: 'Seconds per shot', kind: 'number', required: true, help: 'Planned length of one shot (normally 8).' },
  { key: 'productionFormat', label: 'Format', kind: 'select', options: PRODUCTION_FORMATS, required: true, help: 'One of the app\'s sixteen production formats.' },
  { key: 'aspectRatio', label: 'Aspect ratio', kind: 'select', options: ASPECT_RATIOS, required: true, help: '9:16 for a short or social film.' },
  { key: 'narrationLanguage', label: 'Narration language', kind: 'text', required: true, help: 'Language and script, for example Hindi in Devanagari.' },
  { key: 'onScreenText', label: 'On-screen text', kind: 'select', options: ['none', 'key terms', 'full quotes'], help: 'How much text appears in the picture.' },
  { key: 'narratorSetup', label: 'Narrator setup', kind: 'select', options: ['one narrator', 'narrator plus speaking characters', 'characters only'], help: 'Who speaks.' },
  { key: 'narratorVoice', label: 'Narrator voice', kind: 'select', options: NARRATOR_VOICES, help: 'man, woman, boy or girl.' },
  { key: 'visualStyle', label: 'Look', kind: 'style', required: true, help: 'One named look, plus a few words on palette and light. Pick a style from the Library or write your own.' },
  { key: 'filmLook', label: 'Film look', kind: 'text', help: 'Optional. Leave empty for none, or name the look you want, for example warm Amber with a little mist, strength 60. The bible step writes it as the film look block (section 9a); the app adds it to every picture.' },
  { key: 'tone', label: 'Tone', kind: 'text', required: true, help: 'Three words at most.' },
  { key: 'mustInclude', label: 'Must include', kind: 'long', help: 'Things the film has to contain.' },
  { key: 'mustAvoid', label: 'Must avoid', kind: 'long', help: 'Things the film must not contain.' },
  { key: 'preferredSources', label: 'Preferred sources', kind: 'long', help: 'Books, sites or traditions to use first.' },
  { key: 'structure', label: 'Structure', kind: 'structure', help: 'The order of beats. Left to the niche\'s default when empty.' },
  { key: 'titleCardSeconds', label: 'Title card seconds', kind: 'number', help: 'Optional. One shot when empty.' },
  { key: 'bannerSeconds', label: 'Chapter banner seconds', kind: 'number', help: 'Optional. One shot when empty.' },
  { key: 'endCardSeconds', label: 'End card seconds', kind: 'number', help: 'Optional, 5 to 20. One shot when empty.' },
  { key: 'cardNarration', label: 'Spoken cards', kind: 'select', options: ['on', 'off'], help: 'Whether the title card and chapter banners are spoken. The end card is always silent.' },
  { key: 'approvalMode', label: 'Approval', kind: 'select', options: ['step-by-step', 'run-all'], help: 'Stop after each step, or run all the steps without stopping.' },
  { key: 'extras', label: 'Extras', kind: 'extras', help: 'Optional step 6: none, or the extras of the Library to write (YouTube metadata and any extra you built).' },
  // Setup (step 0): the film choices that Project Setup in the editor holds. Empty means "follow the editor's own setting". Written in 1_Brief.md, read by the importer and by the Setup upload.
  { key: 'videoResolution', label: 'Video size', kind: 'select', options: ['', ...VIDEO_RESOLUTION_LADDER], help: 'The size every clip is filmed at (480p to 2160p). Empty: each video model uses its own size.' },
  { key: 'imageSize', label: 'Picture size', kind: 'select', options: ['', '1K', '2K', '4K'], help: 'The size of the pictures (1K, 2K or 4K). Empty: the setting in the editor.' },
  { key: 'chainLongShots', label: 'Chain long shots', kind: 'select', options: ['', 'yes', 'no'], help: 'yes: a shot wanted longer than the longest clip the video model makes is filmed as chained clips and joined into one. no: it films at the longest length the model makes. Empty: the setting in the editor.' },
  { key: 'musicVolume', label: 'Music level (%)', kind: 'number', help: 'How loud the music is under the narration, 0 to 100. Empty: the setting in the editor.' },
  { key: 'musicDuck', label: 'Music dips under narration', kind: 'select', options: ['', 'yes', 'no'], help: 'yes: the music goes down while the narrator speaks. Empty: the setting in the editor.' },
  { key: 'musicFadeIn', label: 'Music fade in (s)', kind: 'number', help: 'Seconds, 0 to 30. Empty: the setting in the editor.' },
  { key: 'musicFadeOut', label: 'Music fade out (s)', kind: 'number', help: 'Seconds, 0 to 30. Empty: the setting in the editor.' },
];

/** The fields of the Setup card (step 0 of the wizard), in the order the card shows them. The others belong to the Brief card. Their order in 1_Brief.md is the order of BRIEF_FIELDS. */
export const SETUP_BRIEF_KEYS: string[] = ['secondsPerShot', 'aspectRatio', 'videoResolution', 'imageSize', 'chainLongShots', 'narrationLanguage', 'narratorVoice', 'musicVolume', 'musicDuck', 'musicFadeIn', 'musicFadeOut'];

export const REQUIRED_KEYS = BRIEF_FIELDS.filter((field) => field.required).map((field) => field.key);
export const BRIEF_KEYS = BRIEF_FIELDS.map((field) => field.key);

export type Brief = Record<string, string>;

export const emptyBrief = (): Brief => Object.fromEntries(BRIEF_KEYS.map((key) => [key, '']));

/** The brief of a new run: the topic you gave, the defaults of workflow/1_Brief.md, and the niche's own default structure. */
export const defaultBrief = (topic: string, niche: Pick<Niche, 'id' | 'defaultStructureId'> | null): { brief: Brief; defaulted: string[] } => {
  const brief = emptyBrief();
  const defaulted: string[] = [];
  const set = (key: string, value: string, isDefault = true) => { brief[key] = value; if (isDefault) defaulted.push(key); };
  brief.topic = topic.trim();
  set('niche', niche?.id ?? 'General', false);
  set('lengthSeconds', '600');
  set('secondsPerShot', '8');
  set('productionFormat', niche?.id === 'Cartoon' ? 'animated-series' : 'explainer');
  set('aspectRatio', '16:9');
  set('narrationLanguage', 'English');
  set('onScreenText', 'key terms');
  set('narratorSetup', 'one narrator');
  set('narratorVoice', 'man');
  if (niche?.defaultStructureId) set('structure', niche.defaultStructureId);
  set('cardNarration', 'on');
  set('approvalMode', 'step-by-step');
  set('extras', 'none');
  return { brief, defaulted };
};

const oneLine = (value: string): string => value.replace(/\s*\n\s*/g, ' ').trim();

/** The text of 1_Brief.md: one "key: value" per line, the defaults marked "(default)". */
export const briefToText = (brief: Brief, defaulted: string[] = []): string => {
  const title = oneLine(brief.topic || 'Untitled').slice(0, 70);
  const lines = BRIEF_FIELDS.map((field) => {
    const value = oneLine(brief[field.key] ?? '');
    const mark = value && defaulted.includes(field.key) ? ' (default)' : '';
    return value ? `${field.key}: ${value}${mark}` : `${field.key}:`;
  });
  return `# Brief — ${title}\n\n${lines.join('\n')}\n`;
};

/** Reads a 1_Brief.md back (used to start a run from an existing brief). Unknown keys are ignored. */
export const parseBriefText = (text: string): { brief: Brief; defaulted: string[] } => {
  const brief = emptyBrief();
  const defaulted: string[] = [];
  for (const [key, raw] of kvDict(text.replace(/\r\n?/g, '\n'))) {
    if (!(key in brief)) continue;
    const marked = raw.match(/^(.*?)\s*\(default[^)]*\)\s*$/);
    if (marked) defaulted.push(key);
    brief[key] = (marked ? marked[1] : raw).trim();
  }
  return { brief, defaulted };
};

export const parseNumber = (text: string): number | null => (/^\s*\d+(\.\d+)?\s*$/.test(text) ? Number(text) : null);

/** Planned shot count: length divided by seconds per shot, rounded (0 when either is not a number). */
export const plannedShots = (brief: Brief): number => {
  const length = parseNumber(brief.lengthSeconds ?? '');
  const per = parseNumber(brief.secondsPerShot ?? '');
  return length && per ? Math.round(length / per) : 0;
};

export type BriefLibrary = { niches: Pick<Niche, 'id' | 'name'>[]; structures: Array<Pick<Structure, 'id' | 'name' | 'beats'>>; frameRules: FrameRules; /** The Library's extras. Without them the extras of the brief are not looked up. */ extras?: Array<Pick<ExtraDefinition, 'id' | 'name'>> };

export type BriefIssue = { level: 'error' | 'warning'; field?: string; text: string };

/** The structures that can carry `shots` shots with the YouTube extra: every beat is a chapter and needs two shots. */
export const structuresThatFit = (structures: Array<Pick<Structure, 'id' | 'name' | 'beats'>>, shots: number): Array<Pick<Structure, 'id' | 'name' | 'beats'>> =>
  structures.filter((structure) => structure.beats.length * 2 <= shots);

/** What the form tells you about the brief as it stands. Errors stop the approval; warnings do not. */
export const briefIssues = (brief: Brief, library: BriefLibrary): BriefIssue[] => {
  const issues: BriefIssue[] = [];
  const err = (field: string, text: string) => issues.push({ level: 'error', field, text });
  const warn = (field: string | undefined, text: string) => issues.push({ level: 'warning', field, text });
  for (const field of BRIEF_FIELDS) if (field.required && !(brief[field.key] ?? '').trim()) err(field.key, `${field.label} is empty.`);
  if (brief.productionFormat && !PRODUCTION_FORMATS.includes(brief.productionFormat)) err('productionFormat', `${brief.productionFormat} is not one of the app's sixteen formats.`);
  if (brief.aspectRatio && !ASPECT_RATIOS.includes(brief.aspectRatio)) err('aspectRatio', `${brief.aspectRatio} is not one of ${ASPECT_RATIOS.join(', ')}.`);
  if (brief.narratorVoice && !NARRATOR_VOICES.includes(brief.narratorVoice)) err('narratorVoice', 'The narrator voice must be man, woman, boy or girl.');
  const length = parseNumber(brief.lengthSeconds ?? '');
  const per = parseNumber(brief.secondsPerShot ?? '');
  if (brief.lengthSeconds && (length === null || length <= 0)) err('lengthSeconds', 'Length must be a number of seconds above 0.');
  if (brief.secondsPerShot && (per === null || per <= 0)) err('secondsPerShot', 'Seconds per shot must be a number above 0.');
  for (const key of ['titleCardSeconds', 'bannerSeconds', 'endCardSeconds']) {
    if (brief[key] && parseNumber(brief[key]) === null) err(key, `${BRIEF_FIELDS.find((f) => f.key === key)?.label} must be a number of seconds.`);
  }
  if (brief.videoResolution && !(VIDEO_RESOLUTION_LADDER as readonly string[]).includes(brief.videoResolution)) err('videoResolution', `Video size must be one of ${VIDEO_RESOLUTION_LADDER.join(', ')}.`);
  if (brief.imageSize && !['1K', '2K', '4K'].includes(brief.imageSize)) err('imageSize', 'Picture size must be 1K, 2K or 4K.');
  for (const key of ['chainLongShots', 'musicDuck']) if (brief[key] && !['yes', 'no'].includes(brief[key])) err(key, `${BRIEF_FIELDS.find((f) => f.key === key)?.label} must be yes or no.`);
  const level = parseNumber(brief.musicVolume ?? '');
  if (brief.musicVolume && (level === null || level > 100)) err('musicVolume', 'Music level must be a number from 0 to 100.');
  for (const key of ['musicFadeIn', 'musicFadeOut']) {
    const seconds = parseNumber(brief[key] ?? '');
    if (brief[key] && (seconds === null || seconds > 30)) err(key, `${BRIEF_FIELDS.find((f) => f.key === key)?.label} must be a number from 0 to 30.`);
  }
  const end = parseNumber(brief.endCardSeconds ?? '');
  if (end !== null && (end < 5 || end > 20)) err('endCardSeconds', 'The end card must be 5 to 20 seconds.');
  const niche = (brief.niche ?? '').trim();
  if (niche && niche.toLowerCase() !== 'general' && !library.niches.some((n) => n.id.toLowerCase() === niche.toLowerCase())) {
    warn('niche', `Niche "${niche}" is not in the Library, so no niche rules will be used. Write General, or add the niche in the Library.`);
  }
  if (library.extras) {
    for (const id of wantedExtraIds(brief.extras)) {
      if (!library.extras.some((extra) => extra.id.toLowerCase() === id)) warn('extras', `Extra "${id}" is not in the Library, so step 6 will not offer it. Choose one of the extras listed, or build it in the Library (Extras).`);
    }
  }
  const structureId = (brief.structure ?? '').trim();
  const structure = structureId ? library.structures.find((s) => s.id.toLowerCase() === structureId.toLowerCase()) : undefined;
  if (structureId && !structure) err('structure', `Structure "${structureId}" is not in the Library.`);
  const shots = plannedShots(brief);
  if (shots) {
    issues.push({ level: 'warning', text: `Planned: ${shots} shot${shots === 1 ? '' : 's'} of ${brief.secondsPerShot} s.` });
    if (structure && wantedExtraIds(brief.extras).includes('youtube') && per !== null && per > 0 && per < 10 && shots < structure.beats.length * 2) {
      const need = structure.beats.length * 2;
      warn('lengthSeconds', `${shots} shots is too few: ${structure.name} has ${structure.beats.length} beats and each beat is one chapter. YouTube needs every chapter to be at least 10 seconds, so plan at least ${need} shots (${Math.trunc(need * per)} seconds), or drop the YouTube extra.`);
    }
    if (structure && length !== null && length > 0 && length < library.frameRules.minSeconds) {
      warn(undefined, `Films under ${library.frameRules.minSeconds} seconds have no title card, chapter banners or end card.`);
    }
  }
  return issues;
};

/**
 * The look line written into the brief. With a variation chosen, the style file's own written line for that style and variation
 * when it has one (the same line the Library shows as "Look line as it would be used"); otherwise the style's line with the
 * variation's words added.
 */
export const lookLineFor = (style: Pick<VisualStyle, 'line' | 'variationLines'> | null, variation: Pick<StyleVariation, 'id' | 'words'> | null): string => {
  if (!style) return '';
  const written = variation ? style.variationLines?.[variation.id]?.trim() : '';
  return written || combineLookLine(style.line, variation?.words ?? '');
};

export type RunLibrary = { niches: Niche[]; structures: Structure[]; styles: VisualStyle[]; frameRules: FrameRules };

/** The Library items a brief points at, as they are now. */
export const takeSnapshots = (brief: Brief, styleId: string, library: RunLibrary, now: string = new Date().toISOString(), rules?: RunRules): Run['snapshots'] => {
  const libraryNiche = library.niches.find((n) => n.id.toLowerCase() === (brief.niche ?? '').trim().toLowerCase()) ?? null;
  // The film's own rules choice (Rules card) is applied here, the one place a run takes its niche, so every step reads the adjusted rules.
  const niche = applyRunRules(libraryNiche, rules, now);
  const wanted = (brief.structure ?? '').trim() || libraryNiche?.defaultStructureId || '';
  const structure = wanted ? library.structures.find((s) => s.id.toLowerCase() === wanted.toLowerCase()) ?? null : null;
  const style = styleId ? library.styles.find((s) => s.id === styleId) ?? null : null;
  return { niche, structure, style, frameRules: library.frameRules ?? DEFAULT_FRAME_RULES, takenAt: now };
};

export const newId = (now: Date): string => `run-${now.getTime().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

/** A new run for a topic. The snapshots are taken now and follow the brief until it is approved. */
export const createRun = (topic: string, nicheId: string, approvalMode: Run['approvalMode'], library: RunLibrary, now: Date = new Date()): Run => {
  const niche = library.niches.find((n) => n.id === nicheId) ?? null;
  const { brief, defaulted } = defaultBrief(topic, niche);
  brief.approvalMode = approvalMode;
  const stamp = now.toISOString();
  return {
    id: newId(now),
    name: topic.trim().slice(0, 60) || 'Untitled run',
    origin: 'user',
    edited: false,
    createdAt: stamp,
    updatedAt: stamp,
    topic: topic.trim(),
    brief,
    defaulted,
    approvalMode,
    approved: [],
    step: 1,
    styleId: '',
    variationId: '',
    snapshots: takeSnapshots(brief, '', library, stamp),
    frozen: false,
  };
};

/** Approving the brief freezes the snapshots at what the Library holds now (a later Library edit no longer changes the run). */
export const approveBrief = (run: Run, library: RunLibrary, now: string = new Date().toISOString()): Run => ({
  ...run,
  approved: [...new Set([...run.approved, 1])].sort((a, b) => a - b),
  frozen: true,
  step: Math.max(run.step, 1),
  snapshots: takeSnapshots(run.brief, run.styleId, library, now, run.rules),
  updatedAt: now,
});

/** Edits a run's brief: while the brief is open the snapshots follow the new niche, structure and style. */
export const withBrief = (run: Run, change: { brief?: Brief; defaulted?: string[]; styleId?: string; variationId?: string }, library: RunLibrary, now: string = new Date().toISOString()): Run => {
  const brief = change.brief ?? run.brief;
  const styleId = change.styleId ?? run.styleId;
  const next: Run = {
    ...run,
    brief,
    defaulted: change.defaulted ?? run.defaulted.filter((key) => brief[key] === run.brief[key]),
    styleId,
    variationId: change.variationId ?? run.variationId,
    topic: brief.topic ?? run.topic,
    name: (brief.topic ?? run.topic).trim().slice(0, 60) || run.name,
    approvalMode: brief.approvalMode === 'run-all' ? 'run-all' : 'step-by-step',
    updatedAt: now,
  };
  if (!run.frozen) next.snapshots = takeSnapshots(brief, styleId, library, now, run.rules);
  return next;
};

/** Sets the film's rules (the Rules card). While the brief is open the snapshots follow at once; an approved brief keeps its snapshots until it is reopened. */
export const setRunRules = (run: Run, rules: RunRules, library: RunLibrary, now: string = new Date().toISOString()): Run => {
  const next: Run = { ...run, rules, updatedAt: now };
  if (!run.frozen) next.snapshots = takeSnapshots(run.brief, run.styleId, library, now, rules);
  return next;
};

/** Opens an approved brief again for changes. The snapshots follow the Library again until it is approved again. */
export const reopenBrief = (run: Run, library: RunLibrary, now: string = new Date().toISOString()): Run => ({
  ...run,
  // Reopening the brief means every step after it must be approved again.
  approved: [],
  script: run.script ? { ...run.script, approved: false } : run.script,
  frozen: false,
  snapshots: takeSnapshots(run.brief, run.styleId, library, now, run.rules),
  updatedAt: now,
});
