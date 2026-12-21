/**
 * "Describe your film": the owner writes what they want in plain words ("a 2 minute cartoon about a shy hedgehog, 9:16, girl's voice, no niche rules,
 * TikTok and YouTube Shorts extras") and the model reads it into the brief. Only what the words say is taken; everything else starts from the niche's
 * default setup (the Topics page's setup), so a short sentence is enough. The run remembers what was understood, what came from the default and what
 * was not understood, and the wizard shows it so the owner can correct it before the steps run.
 */
import { ASPECT_RATIOS, NARRATOR_VOICES, PRODUCTION_FORMATS, lookLineFor, parseNumber, withBrief, setRunRules, type RunLibrary } from './brief.ts';
import { extrasValue } from './extraIds.ts';
import type { ResearchMode } from './research.ts';
import { nicheSetupOf, runFromTopic, type NicheSetup } from './topics.ts';
import type { Run, ScriptGenSettings, StyleVariation, VisualStyle } from './types.ts';
import { VIDEO_RESOLUTION_LADDER } from '../config/videoResolutionLadder.ts';

export type AskStructured = (prompt: string, schema: Record<string, unknown>) => Promise<string>;

/** What the model is told it may fill: the brief boxes the words can name, with a label for the "understood" list. */
export const DESCRIBE_FIELDS: Array<{ key: string; label: string; kind: 'text' | 'seconds' | 'choice'; options?: readonly string[]; help: string }> = [
  { key: 'lengthSeconds', label: 'Length', kind: 'seconds', help: 'the whole film, in seconds (2 minutes is 120)' },
  { key: 'secondsPerShot', label: 'Seconds per shot', kind: 'seconds', help: 'the length of one shot, in seconds' },
  { key: 'productionFormat', label: 'Format', kind: 'choice', options: PRODUCTION_FORMATS, help: 'the kind of film' },
  { key: 'aspectRatio', label: 'Aspect ratio', kind: 'choice', options: ASPECT_RATIOS, help: '16:9 wide, 9:16 vertical, 1:1 square, 4:5' },
  { key: 'videoResolution', label: 'Video size', kind: 'choice', options: VIDEO_RESOLUTION_LADDER, help: 'the size clips are filmed at, for example 1080p' },
  { key: 'chainLongShots', label: 'Chain long shots', kind: 'choice', options: ['yes', 'no'], help: 'whether a shot longer than the video model\'s longest clip is made as joined clips' },
  { key: 'imageSize', label: 'Picture size', kind: 'choice', options: ['1K', '2K', '4K'], help: 'the size of the pictures' },
  { key: 'narratorVoice', label: 'Narrator voice', kind: 'choice', options: NARRATOR_VOICES, help: 'man, woman, boy or girl' },
  { key: 'narrationLanguage', label: 'Narration language', kind: 'text', help: 'the language and script of the narration' },
  { key: 'onScreenText', label: 'On-screen text', kind: 'choice', options: ['none', 'key terms', 'full quotes'], help: 'how much text appears in the picture' },
  { key: 'narratorSetup', label: 'Narrator setup', kind: 'choice', options: ['one narrator', 'narrator plus speaking characters', 'characters only'], help: 'who speaks' },
  { key: 'tone', label: 'Tone', kind: 'text', help: 'three words at most' },
  { key: 'audience', label: 'Audience', kind: 'text', help: 'who the film is for' },
  { key: 'promise', label: 'Promise', kind: 'text', help: 'what the viewer knows or feels at the end' },
  { key: 'mustInclude', label: 'Must include', kind: 'text', help: 'things the film has to contain' },
  { key: 'mustAvoid', label: 'Must avoid', kind: 'text', help: 'things the film must not contain' },
  { key: 'filmLook', label: 'Film look', kind: 'text', help: 'an optional film look, for example warm Amber with a little mist' },
  { key: 'titleCardSeconds', label: 'Title card seconds', kind: 'seconds', help: 'how long the title card is' },
  { key: 'bannerSeconds', label: 'Chapter banner seconds', kind: 'seconds', help: 'how long a chapter banner is' },
  { key: 'endCardSeconds', label: 'End card seconds', kind: 'seconds', help: 'how long the end card is (5 to 20)' },
  { key: 'cardNarration', label: 'Spoken cards', kind: 'choice', options: ['on', 'off'], help: 'whether the title card and banners are spoken' },
];

export type LibraryChoices = {
  niches: Array<{ id: string; name: string }>;
  styles: Array<Pick<VisualStyle, 'id' | 'name' | 'group'>>;
  extras: Array<{ id: string; name: string }>;
};

export type FilmDescription = {
  topic: string;
  niche: string;
  /** Brief boxes the words named, already checked. */
  brief: Record<string, string>;
  styleId: string;
  /** A look written in the words (used when no Library style fits). */
  look: string;
  rules: 'follow' | 'skip' | '';
  approval: Run['approvalMode'] | '';
  research: ResearchMode | '';
  extras: string[] | null;
  /** Labels of what was taken from the words, for the "understood" list. */
  understood: string[];
  /** What the model gave that the app could not use. */
  ignored: string[];
};

export const describeSchema = (): Record<string, unknown> => ({
  type: 'OBJECT',
  properties: {
    topic: { type: 'STRING' },
    niche: { type: 'STRING' },
    fields: { type: 'OBJECT', properties: Object.fromEntries(DESCRIBE_FIELDS.map((field) => [field.key, { type: 'STRING' }])) },
    styleId: { type: 'STRING' },
    look: { type: 'STRING' },
    rules: { type: 'STRING' },
    approval: { type: 'STRING' },
    research: { type: 'STRING' },
    extras: { type: 'ARRAY', items: { type: 'STRING' } },
  },
  required: ['topic'],
});

export const describePrompt = (text: string, choices: LibraryChoices): string => [
  'Read the film description below and fill in only what it says. Leave out anything it does not say; the app fills the rest from defaults.',
  `Description:\n"""\n${text.trim().slice(0, 3000)}\n"""`,
  '',
  'Answer with JSON: topic, niche, fields, styleId, look, rules, approval, research, extras.',
  '- topic: what the film is about, one sentence in the words of the description.',
  `- niche: the id of the best matching niche from this list, or "General" when none fits: ${choices.niches.map((niche) => `${niche.id} (${niche.name})`).join(', ') || 'General'}.`,
  '- fields: an object with only the boxes the description names. Boxes and what each takes:',
  ...DESCRIBE_FIELDS.map((field) => `  - ${field.key}: ${field.help}${field.options ? ` (one of: ${field.options.join(', ')})` : ''}`),
  `- styleId: the id of a visual style from this list when the description names a look that matches one, else leave it empty: ${choices.styles.slice(0, 120).map((style) => `${style.id} ${style.name}`).join('; ') || 'none'}.`,
  '- look: the look in the description\'s own words when no style fits, else empty.',
  '- rules: "skip" when the description says to use no niche rules, "follow" when it says to follow them, else empty.',
  '- approval: "run-all" when it says to run everything automatically, "step-by-step" when it says to stop after each step, else empty.',
  '- research: "none" when it asks for no research or says the story is invented, "light" for quick research, "full" for full research, else empty.',
  `- extras: the ids of the extras it asks for (platform posts, metadata) from this list, else an empty list: ${choices.extras.map((extra) => `${extra.id} (${extra.name})`).join(', ') || 'none'}.`,
  'Never invent a value. A number is written in the unit asked (seconds for lengths). Do not copy these instructions into the answer.',
].join('\n');

const clean = (value: unknown, max = 600): string => (typeof value === 'string' ? value.replace(/\s*\n\s*/g, ' ').trim().slice(0, max) : '');
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Reads the model's answer: each value is checked against what the brief accepts; what fails is listed in `ignored`, never used. Throws when there is no topic. */
export const readDescription = (answer: string, choices: LibraryChoices, library: { styles: Array<Pick<VisualStyle, 'id' | 'line' | 'variationIds'>>; variations: StyleVariation[] }): FilmDescription => {
  let raw: any;
  try { raw = JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new Error('The model did not answer in the form asked. Try again.'); }
  if (!raw || typeof raw !== 'object') throw new Error('The model did not answer in the form asked. Try again.');
  const topic = clean(raw.topic, 300);
  if (!topic) throw new Error('The description did not say what the film is about. Add a sentence about the topic.');
  const understood: string[] = ['Topic'];
  const ignored: string[] = [];
  const niche = choices.niches.find((entry) => same(entry.id, clean(raw.niche, 80)) || same(entry.name, clean(raw.niche, 80)));
  const wantedNiche = clean(raw.niche, 80);
  if (niche) understood.push(`Niche: ${niche.name}`); else if (wantedNiche && !same(wantedNiche, 'General')) ignored.push(`niche "${wantedNiche}" is not in the Library`);
  const brief: Record<string, string> = {};
  const fields = raw.fields && typeof raw.fields === 'object' ? raw.fields as Record<string, unknown> : {};
  for (const field of DESCRIBE_FIELDS) {
    if (!(field.key in fields)) continue;
    const given = clean(fields[field.key], 400);
    if (!given) continue;
    if (field.kind === 'choice') {
      const match = (field.options ?? []).find((option) => same(option, given));
      if (!match) { ignored.push(`${field.label} "${given}" is not allowed`); continue; }
      brief[field.key] = match; understood.push(`${field.label}: ${match}`);
    } else if (field.kind === 'seconds') {
      const n = parseNumber(given);
      if (n === null || n <= 0) { ignored.push(`${field.label} "${given}" is not a number of seconds`); continue; }
      const seconds = Math.round(n);
      if (field.key === 'endCardSeconds' && (seconds < 5 || seconds > 20)) { ignored.push(`${field.label} ${seconds} is outside 5 to 20`); continue; }
      brief[field.key] = String(seconds); understood.push(`${field.label}: ${seconds} s`);
    } else {
      brief[field.key] = given; understood.push(`${field.label}: ${given.length > 50 ? `${given.slice(0, 47)}...` : given}`);
    }
  }
  let styleId = '';
  const wantedStyle = clean(raw.styleId, 40);
  if (wantedStyle) {
    const style = choices.styles.find((entry) => same(entry.id, wantedStyle));
    if (style) { styleId = style.id; understood.push(`Look: ${style.name}`); } else ignored.push(`style "${wantedStyle}" is not in the Library`);
  }
  const look = styleId ? '' : clean(raw.look, 400);
  if (look) understood.push(`Look: ${look.length > 50 ? `${look.slice(0, 47)}...` : look}`);
  const rules = clean(raw.rules, 12).toLowerCase() === 'skip' ? 'skip' : clean(raw.rules, 12).toLowerCase() === 'follow' ? 'follow' : '';
  if (rules === 'skip') understood.push('No niche rules');
  const approvalRaw = clean(raw.approval, 20).toLowerCase();
  const approval = approvalRaw === 'run-all' ? 'run-all' : approvalRaw === 'step-by-step' ? 'step-by-step' : '';
  if (approval) understood.push(`Approval: ${approval === 'run-all' ? 'Run all' : 'stop after each step'}`);
  const researchRaw = clean(raw.research, 10).toLowerCase();
  const research = researchRaw === 'none' || researchRaw === 'light' || researchRaw === 'full' ? researchRaw as ResearchMode : '';
  if (research) understood.push(`Research: ${research}`);
  let extras: string[] | null = null;
  if (Array.isArray(raw.extras) && raw.extras.length) {
    const found: string[] = [];
    for (const item of raw.extras) {
      const wanted = clean(item, 60);
      const extra = choices.extras.find((entry) => same(entry.id, wanted) || same(entry.name, wanted));
      if (extra) { if (!found.includes(extra.id)) found.push(extra.id); } else if (wanted) ignored.push(`extra "${wanted}" is not in the Library`);
    }
    if (found.length) { extras = found; understood.push(`Extras: ${found.join(', ')}`); }
  }
  return { topic, niche: niche?.id ?? 'General', brief, styleId, look, rules, approval, research, extras, understood, ignored };
};

/** What the model reads: the Library's niches, styles and extras (the extras the brief can ask for). */
export const choicesOf = (library: { niches: Array<{ id: string; name: string }>; styles: Array<Pick<VisualStyle, 'id' | 'name' | 'group'>>; extras: Array<{ id: string; name: string }> }): LibraryChoices => ({
  niches: library.niches.map((niche) => ({ id: niche.id, name: niche.name })),
  styles: library.styles.map((style) => ({ id: style.id, name: style.name, group: style.group })),
  extras: library.extras.some((extra) => extra.id.toLowerCase() === 'youtube') ? library.extras.map((extra) => ({ id: extra.id, name: extra.name })) : [{ id: 'youtube', name: 'YouTube metadata' }, ...library.extras.map((extra) => ({ id: extra.id, name: extra.name }))],
});

export const askDescription = async (ask: AskStructured, text: string, choices: LibraryChoices, library: Parameters<typeof readDescription>[2]): Promise<FilmDescription> =>
  readDescription(await ask(describePrompt(text, choices), describeSchema()), choices, library);

/** The words of the labels of the setup choices the description did not name: they came from the niche's default setup. */
const SETUP_LABELS: Array<[keyof Omit<NicheSetup, 'researchMode'>, string]> = [
  ['lengthSeconds', 'Length'], ['secondsPerShot', 'Seconds per shot'], ['productionFormat', 'Format'], ['aspectRatio', 'Aspect ratio'], ['onScreenText', 'On-screen text'],
  ['narratorSetup', 'Narrator setup'], ['narratorVoice', 'Narrator voice'], ['tone', 'Tone'], ['audience', 'Audience'],
];

/** A new run from a description: the niche's setup first, then what the words named on top; the run records which is which. */
export const runFromDescription = (
  text: string, description: FilmDescription, library: RunLibrary & { variations?: StyleVariation[] }, settings: Pick<ScriptGenSettings, 'nicheSetups'>,
  defaults: { approvalMode: Run['approvalMode']; researchMode: ResearchMode | '' }, now: Date = new Date(),
): Run => {
  const setup = nicheSetupOf(settings, description.niche);
  const researchMode = description.research || defaults.researchMode || setup.researchMode;
  let run = runFromTopic(description.topic, '', description.niche, setup, { rules: description.rules === 'skip' ? 'skip' : 'follow', researchMode, approvalMode: description.approval || defaults.approvalMode }, library, now);
  const brief = { ...run.brief, ...description.brief };
  if (description.extras) brief.extras = extrasValue(description.extras);
  const defaulted = run.defaulted.filter((key) => !(key in description.brief) && !(key === 'extras' && description.extras));
  let styleId = run.styleId;
  const style = description.styleId ? library.styles.find((entry) => entry.id === description.styleId) ?? null : null;
  if (style) { brief.visualStyle = lookLineFor(style, null); styleId = style.id; } else if (description.look) brief.visualStyle = description.look;
  brief.approvalMode = description.approval || defaults.approvalMode;
  run = withBrief(run, { brief, defaulted, styleId, variationId: '' }, library, now.toISOString());
  if (description.rules === 'skip') run = setRunRules(run, { mode: 'none', off: {}, added: {} }, library, now.toISOString());
  const fromDefault = SETUP_LABELS.filter(([key]) => !(key in description.brief)).map(([, label]) => label);
  return { ...run, fromDescription: { text: text.trim().slice(0, 3000), understood: description.understood, fromDefault, ignored: description.ignored } };
};
