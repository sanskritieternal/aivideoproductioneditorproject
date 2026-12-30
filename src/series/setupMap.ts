/**
 * Series Setup (plan 108, stage 2): the fields, the inheritance (app defaults, your defaults, series, episode, project) and how the series values
 * become the saved fields of a project. The values use the same words as the project Setup page (src/services/projectSetup.ts), so nothing is translated twice. Pure.
 */
import type { StoryBible } from '../types';
import { EXPORT_TARGETS, isExportTargetId, isImageSize, isPresetId, type ProjectSetupPrefs } from '../services/projectSetup.ts';
import type { Series, SeriesEpisode, SeriesSetup } from './types.ts';
import { SETUP_KEYS } from './typesExtra.ts';

export type FieldKind = 'select' | 'number' | 'text' | 'switch';
export type SetupField = {
  key: keyof SeriesSetup;
  group: string;
  label: string;
  kind: FieldKind;
  options?: Array<{ value: string; label: string }>;
  hint: string;
  /** The saved field of the project Setup page this value goes into. */
  goesTo: string;
};

const opt = (...values: string[]) => values.map((value) => ({ value, label: value }));
export const SETUP_GROUPS = ['Story', 'Pictures', 'Clips', 'Voice and music', 'Quality and export', 'Spending and autonomy'] as const;

export const SETUP_FIELDS: SetupField[] = [
  { key: 'language', group: 'Story', label: 'Language', kind: 'select', options: [{ value: 'en', label: 'English' }, { value: 'hi', label: 'Hindi' }, { value: 'ta', label: 'Tamil' }, { value: 'es', label: 'Spanish' }, { value: 'fr', label: 'French' }], hint: 'Language of scripts, voices and subtitles.', goesTo: 'Project language' },
  { key: 'episodeMinutes', group: 'Story', label: 'Episode length (minutes)', kind: 'number', hint: 'The target length. The script writer and the cut check use it.', goesTo: 'Episode seconds in the link' },
  { key: 'format', group: 'Story', label: 'Format', kind: 'select', options: [{ value: '16:9', label: '16:9 (YouTube)' }, { value: '9:16', label: '9:16 (vertical)' }, { value: '1:1', label: '1:1 (square)' }, { value: '4:3', label: '4:3' }, { value: '21:9', label: '21:9 (cinema)' }], hint: 'The picture format of every episode.', goesTo: 'Aspect ratio' },
  { key: 'filmLook', group: 'Pictures', label: 'Visual style', kind: 'text', hint: 'The visual style words every episode starts with.', goesTo: 'Visual style' },
  { key: 'imageModel', group: 'Pictures', label: 'Picture model', kind: 'text', hint: 'The reference picture model id, as on the Setup page.', goesTo: 'Picture model' },
  { key: 'imageResolution', group: 'Pictures', label: 'Picture size', kind: 'select', options: opt('1K', '2K', '4K'), hint: 'Size of the pictures.', goesTo: 'Picture size' },
  { key: 'videoModel', group: 'Clips', label: 'Video model', kind: 'text', hint: 'The video model id, as on the Setup page.', goesTo: 'Video model' },
  { key: 'videoResolution', group: 'Clips', label: 'Video resolution', kind: 'select', options: opt('480p', '720p', '1080p', '1440p', '2160p'), hint: 'Drafts at 480p; "Make the final" sets 1080p.', goesTo: 'Video resolution' },
  { key: 'clipSeconds', group: 'Clips', label: 'Seconds per clip', kind: 'select', options: [{ value: 'auto', label: 'Auto' }, ...['4', '5', '6', '8', '10', '12'].map((value) => ({ value, label: `${value} s` }))], hint: 'The model\'s own lengths.', goesTo: 'Seconds per clip' },
  { key: 'frameChaining', group: 'Clips', label: 'Frame chaining', kind: 'switch', hint: 'Each clip starts from the last frame of the one before.', goesTo: 'Frame chaining' },
  { key: 'voiceMode', group: 'Voice and music', label: 'Voice mode', kind: 'select', options: opt('Automatic', 'Video model speaks', 'Recorded voiceover', 'No voice'), hint: 'How voices are made.', goesTo: 'Voice mode' },
  { key: 'narrator', group: 'Voice and music', label: 'Narrator', kind: 'select', options: opt('Off', 'Off-screen narrator'), hint: 'The series narrator. It also speaks the recap.', goesTo: 'Production guidelines' },
  { key: 'oneVoicePerCharacter', group: 'Voice and music', label: 'One voice per character', kind: 'switch', hint: 'Keeps each character\'s voice the same in every episode.', goesTo: 'On-screen speakers' },
  { key: 'music', group: 'Voice and music', label: 'Music', kind: 'select', options: opt('None', 'Auto-pick', 'Own file', 'Generate'), hint: 'None and Own file: the video model makes no music. Auto-pick: the model\'s own music. Generate: built from the shot cues.', goesTo: 'Music source' },
  { key: 'quality', group: 'Quality and export', label: 'Quality preset', kind: 'select', options: [{ value: 'draft', label: 'Draft (cheap, fast)' }, { value: 'standard', label: 'Standard' }, { value: 'final', label: 'Final (best)' }, { value: 'custom', label: 'Custom' }], hint: 'A preset sets picture size, video resolution and the continuity switches together.', goesTo: 'Quality preset' },
  { key: 'exportTarget', group: 'Quality and export', label: 'Export target', kind: 'select', options: EXPORT_TARGETS.map((target) => ({ value: target.id, label: target.label })), hint: 'Where the finished video goes.', goesTo: 'Export target' },
  { key: 'contextMemory', group: 'Quality and export', label: 'Context memory', kind: 'switch', hint: 'Keeps story context across shots.', goesTo: 'Context memory' },
  { key: 'autoFixContinuity', group: 'Quality and export', label: 'Auto-fix continuity', kind: 'switch', hint: 'Storyboard and Filming continuity fixes.', goesTo: 'Continuity switches' },
  { key: 'limitSpending', group: 'Spending and autonomy', label: 'Limit spending', kind: 'switch', hint: 'Off = unlimited. On = an amount per episode.', goesTo: 'Spending limit' },
  { key: 'amountPerEpisode', group: 'Spending and autonomy', label: 'Amount per episode', kind: 'number', hint: 'An episode project stops at this amount.', goesTo: 'Spending limit' },
  { key: 'autonomous', group: 'Spending and autonomy', label: 'Autonomous mode', kind: 'switch', hint: 'Off = manual. On = every next step runs by itself.', goesTo: 'Run mode' },
  { key: 'pauseRule', group: 'Spending and autonomy', label: 'Pause for my OK', kind: 'select', options: [{ value: 'never', label: 'Never' }, { value: 'step', label: 'Before each step' }, { value: 'spend', label: 'Before spending' }], hint: 'Only when autonomous.', goesTo: 'Pause rule' },
];

/** What a new series starts with: the app's own defaults, as plain values the form can show. */
export const SETUP_DEFAULTS: Required<Pick<SeriesSetup, 'language' | 'episodeMinutes' | 'format' | 'imageResolution' | 'videoResolution' | 'clipSeconds' | 'frameChaining' | 'voiceMode' | 'narrator' | 'oneVoicePerCharacter' | 'music' | 'quality' | 'exportTarget' | 'contextMemory' | 'autoFixContinuity' | 'limitSpending' | 'amountPerEpisode' | 'autonomous' | 'pauseRule'>> = {
  language: 'en', episodeMinutes: 10, format: '16:9', imageResolution: '2K', videoResolution: '480p', clipSeconds: 'auto', frameChaining: true, voiceMode: 'Automatic', narrator: 'Off',
  oneVoicePerCharacter: true, music: 'None', quality: 'standard', exportTarget: 'youtube-1080', contextMemory: true, autoFixContinuity: true, limitSpending: false, amountPerEpisode: 25, autonomous: false, pauseRule: 'spend',
};

export type Source = 'series' | 'you' | 'project' | 'episode';
/** The value of a key: the episode's own, else the series', else undefined (the app or your own defaults decide). */
export const resolveSetup = (series: Pick<Series, 'setup'>, episode?: Pick<SeriesEpisode, 'setupOverride'>): SeriesSetup => ({ ...(series.setup ?? {}), ...(episode?.setupOverride ?? {}) });
export const setupSource = (key: keyof SeriesSetup, series: Pick<Series, 'setup'>, episode?: Pick<SeriesEpisode, 'setupOverride'>): Source => (episode?.setupOverride && key in episode.setupOverride ? 'episode' : series.setup && key in series.setup ? 'series' : 'you');
export const setSetupValue = (setup: SeriesSetup | undefined, key: keyof SeriesSetup, value: string | number | boolean | undefined): SeriesSetup => {
  const next = { ...(setup ?? {}) } as Record<string, unknown>;
  if (value === undefined || value === '') delete next[key]; else next[key] = value;
  return next as SeriesSetup;
};
export const cleanSetup = (raw: unknown): SeriesSetup => {
  const out: Record<string, unknown> = {};
  if (raw && typeof raw === 'object') for (const key of SETUP_KEYS) { const value = (raw as Record<string, unknown>)[key]; if (value !== undefined && value !== null && value !== '') out[key] = value; }
  return out as SeriesSetup;
};

export type ProjectFromSetup = {
  bible: Partial<StoryBible>;
  /** The Setup page's saved prefs for this project (quality, export target, run mode, pause). */
  setup: ProjectSetupPrefs;
  /** The "Music source" of the project, which is saved next to the bible. */
  musicSource?: 'model' | 'cues' | 'none';
  /** A line for the project's production guidelines: the project has no narrator switch of its own. */
  narratorRule?: string;
  hub: { referenceImageModel?: string; videoModel?: string; imageSize?: '1K' | '2K' | '4K'; videoSeconds?: number; aspectRatio?: string; useGeminiContextMemory?: boolean; useStoryboardContinuityAutoRefine?: boolean; useFilmingContinuityAutoRefine?: boolean };
};
const VOICE_MODES: Record<string, StoryBible['voiceSource']> = { Automatic: 'auto', 'Video model speaks': 'model', 'Recorded voiceover': 'provider', 'No voice': 'none' };
const MUSIC_KINDS: Record<string, ProjectFromSetup['musicSource']> = { None: 'none', 'Auto-pick': 'model', 'Own file': 'none', Generate: 'cues' };
const NARRATOR_RULES: Record<string, string> = {
  Off: 'No off-screen narrator: every spoken line is said by a character on screen.',
  'Off-screen narrator': 'The story is told by one off-screen narrator, who is never seen on screen.',
};
/** The saved fields of a project that a series setup fills. A key the series does not set is left out, so the project keeps its own. */
export const setupToProject = (setup: SeriesSetup): ProjectFromSetup => {
  const bible: Partial<StoryBible> = {};
  const prefs: ProjectSetupPrefs = {};
  const hub: ProjectFromSetup['hub'] = {};
  if (setup.language) bible.projectLanguage = setup.language;
  if (setup.filmLook) bible.selectedStyle = setup.filmLook;
  if (setup.videoResolution) bible.videoResolution = setup.videoResolution as StoryBible['videoResolution'];
  if (setup.imageModel) hub.referenceImageModel = setup.imageModel;
  if (setup.videoModel) hub.videoModel = setup.videoModel;
  if (isImageSize(setup.imageResolution)) hub.imageSize = setup.imageResolution;
  if (setup.clipSeconds && setup.clipSeconds !== 'auto' && Number(setup.clipSeconds) > 0) hub.videoSeconds = Number(setup.clipSeconds);
  if (setup.format) hub.aspectRatio = setup.format;
  if (setup.contextMemory !== undefined) hub.useGeminiContextMemory = setup.contextMemory;
  if (setup.autoFixContinuity !== undefined) { hub.useStoryboardContinuityAutoRefine = setup.autoFixContinuity; hub.useFilmingContinuityAutoRefine = setup.autoFixContinuity; }
  if (isPresetId(setup.quality)) prefs.qualityPreset = setup.quality;
  if (isExportTargetId(setup.exportTarget)) prefs.exportTarget = setup.exportTarget;
  if (setup.autonomous !== undefined) prefs.runMode = setup.autonomous ? 'autonomous' : 'manual';
  if (setup.pauseRule) prefs.pauseMode = setup.pauseRule;
  if (setup.limitSpending && setup.amountPerEpisode > 0) prefs.spendLimit = setup.amountPerEpisode;
  if (setup.music && setup.music !== 'None') bible.musicMix = { volume: 0.3, duck: true };
  if (setup.frameChaining !== undefined) bible.frameMode = setup.frameChaining ? 'auto-chain' : 'manual';
  const voice = VOICE_MODES[setup.voiceMode ?? ''];
  if (voice) bible.voiceSource = voice;
  // 'auto' gives a speaking character their locked voice; 'speaks' leaves the voice to the video model.
  if (setup.oneVoicePerCharacter !== undefined) bible.dialogueVoice = setup.oneVoicePerCharacter ? 'auto' : 'speaks';
  const musicSource = MUSIC_KINDS[setup.music ?? ''];
  const narratorRule = NARRATOR_RULES[setup.narrator ?? ''];
  return { bible, setup: prefs, hub, ...(musicSource ? { musicSource } : {}), ...(narratorRule ? { narratorRule } : {}) };
};
export const setupIsEmpty = (setup: SeriesSetup | undefined): boolean => !setup || Object.keys(cleanSetup(setup)).length === 0;
/** The keys where a project's setup differs from the series setup it started with: those the owner changed there and an update must not overwrite. */
export const changedOnProject = (started: SeriesSetup | undefined, now: Partial<Record<keyof SeriesSetup, unknown>>): Array<keyof SeriesSetup> =>
  (Object.keys(now) as Array<keyof SeriesSetup>).filter((key) => started && key in started && started[key] !== now[key]);
