// Project Setup page (plan 100): the pure parts. No React, nothing is sent anywhere, so node's test runner reads it.
//
// The page does NOT keep a second copy of the settings. The values it shows (picture and video model, sizes, length, memory, the
// continuity switches, the review models) are the same React state and saved fields the pipeline pages use, so a change on either
// side is the same change. What lives here is only what is new: the quality presets, "my defaults", the export targets, the run
// mode, the pause rule of an Autonomous run, and the rules for filling empty fields from a script package.

import { getProductionFormat, PRODUCTION_FORMATS } from '../data/productionFormats.ts';
import { VIDEO_RESOLUTION_LADDER } from '../config/videoResolutionLadder.ts';
import { isFinalPictureSize, type FinalPictureSize } from './pictureSizing.ts';

// ---------------------------------------------------------------------------
// Shared values (they live elsewhere; the page reads and writes them in place)

export type SetupField = 'referenceImageModel' | 'marketingImageModel' | 'videoModel' | 'imageSize' | 'videoResolution' | 'videoSeconds' | 'aspectRatio' | 'visualStyle';

export const SETUP_FIELD_LABELS: Readonly<Record<SetupField, string>> = {
  referenceImageModel: 'Picture model',
  marketingImageModel: 'Marketing picture model',
  videoModel: 'Video model',
  imageSize: 'Picture size',
  videoResolution: 'Video resolution',
  videoSeconds: 'Seconds per clip',
  aspectRatio: 'Aspect ratio',
  visualStyle: 'Visual style',
};

export type ImageSize = '1K' | '2K' | '4K';
export const IMAGE_SIZES: readonly ImageSize[] = ['1K', '2K', '4K'];
export const isImageSize = (value: unknown): value is ImageSize => value === '1K' || value === '2K' || value === '4K';

export type SetupValues = Partial<{
  referenceImageModel: string;
  marketingImageModel: string;
  videoModel: string;
  imageSize: ImageSize;
  videoResolution: string;
  videoSeconds: number;
  aspectRatio: string;
  visualStyle: string;
}>;

// ---------------------------------------------------------------------------
// Quality presets (Draft, Standard, Final). The owner can change what each one sets; the change is saved with "my defaults".

export type QualityPresetId = 'draft' | 'standard' | 'final' | 'custom';
export type EditablePresetId = Exclude<QualityPresetId, 'custom'>;

export type PresetValues = {
  imageSize: ImageSize;
  /** A rung of the video ladder ("1080p"); the page fits it to what the chosen engine makes. */
  videoResolution: string;
  contextMemory: boolean;
  storyboardAutoRefine: boolean;
  filmingAutoRefine: boolean;
};

export const DEFAULT_PRESETS: Readonly<Record<EditablePresetId, PresetValues>> = {
  draft: { imageSize: '1K', videoResolution: '720p', contextMemory: false, storyboardAutoRefine: false, filmingAutoRefine: false },
  standard: { imageSize: '2K', videoResolution: '1080p', contextMemory: true, storyboardAutoRefine: false, filmingAutoRefine: true },
  final: { imageSize: '4K', videoResolution: '2160p', contextMemory: true, storyboardAutoRefine: true, filmingAutoRefine: true },
};

export const PRESET_LABELS: Readonly<Record<QualityPresetId, string>> = {
  draft: 'Draft (cheap, fast)', standard: 'Standard', final: 'Final (best)', custom: 'Custom',
};

export const isPresetId = (value: unknown): value is QualityPresetId => value === 'draft' || value === 'standard' || value === 'final' || value === 'custom';

// ---------------------------------------------------------------------------
// Export targets: one choice that sets the frame and the video size together.

export type ExportTargetId = 'youtube-1080' | 'youtube-4k' | 'shorts' | 'square' | 'cinema' | 'custom';
export type ExportTarget = { id: ExportTargetId; label: string; aspectRatio?: string; videoResolution?: string };

export const EXPORT_TARGETS: readonly ExportTarget[] = [
  { id: 'youtube-1080', label: 'YouTube 1080p', aspectRatio: '16:9', videoResolution: '1080p' },
  { id: 'youtube-4k', label: 'YouTube 4K', aspectRatio: '16:9', videoResolution: '2160p' },
  { id: 'shorts', label: 'Reels / Shorts / TikTok (9:16)', aspectRatio: '9:16', videoResolution: '1080p' },
  { id: 'square', label: 'Instagram feed (1:1)', aspectRatio: '1:1', videoResolution: '1080p' },
  { id: 'cinema', label: 'Cinema widescreen (21:9)', aspectRatio: '21:9', videoResolution: '1080p' },
  { id: 'custom', label: 'Custom' },
];
/** The picture size of each target in pixels, for the Export page's video settings (Autonomous render). Custom has none: the Export page decides. */
export const EXPORT_TARGET_SIZES: Readonly<Partial<Record<ExportTargetId, { width: number; height: number }>>> = {
  'youtube-1080': { width: 1920, height: 1080 },
  'youtube-4k': { width: 3840, height: 2160 },
  shorts: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
  cinema: { width: 2560, height: 1080 },
};
export const exportTargetSize = (id: unknown): { width: number; height: number } | null => EXPORT_TARGET_SIZES[id as ExportTargetId] ?? null;

export const isExportTargetId = (value: unknown): value is ExportTargetId => EXPORT_TARGETS.some((target) => target.id === value);
export const getExportTarget = (id: unknown): ExportTarget => EXPORT_TARGETS.find((target) => target.id === id) || EXPORT_TARGETS[EXPORT_TARGETS.length - 1];

// ---------------------------------------------------------------------------
// Run mode and the pause rule of an Autonomous run

export type RunMode = 'manual' | 'autonomous';
export type PauseMode = 'never' | 'step' | 'spend';
/** What a batch does when the provider says "too many at once": use fewer places and wait (slow), or pause and tell the person (stop). */
export type LimitHitMode = 'slow' | 'stop';

export const PAUSE_LABELS: Readonly<Record<PauseMode, string>> = { never: 'Never', step: 'Before each step', spend: 'Before spending' };

export type AutonomousStep = { id: string; label: string; /** The step asks a provider to make something that costs money. */ paid: boolean };

/** The steps an Autonomous run goes through today (autonomousProject.ts). Voice, Music and Export have no agent tool yet: see tracker APP-959. */
export const AUTONOMOUS_STEPS: readonly AutonomousStep[] = [
  { id: 'script', label: 'Script: read the script folder', paid: false },
  { id: 'concept', label: 'Concept: reference pictures', paid: true },
  { id: 'storyboard', label: 'Storyboard: frames', paid: true },
  { id: 'filming', label: 'Filming: clips', paid: true },
  { id: 'voice', label: 'Voice: record the narration', paid: true },
  { id: 'music', label: 'Music: build the soundtrack from cues', paid: true },
  { id: 'export', label: 'Export: assemble the rough cut', paid: false },
  { id: 'render', label: 'Export: render the final video', paid: false },
  { id: 'output', label: 'Save the output', paid: false },
];

/** True when an Autonomous run must wait for the owner before this step. */
export const shouldPauseBefore = (mode: PauseMode, step: Pick<AutonomousStep, 'paid'>): boolean => mode === 'step' ? true : mode === 'spend' ? step.paid : false;

// ---------------------------------------------------------------------------
// Per-project prefs (kept next to the other hub prefs, in the browser store, scoped by project)

export type ImportMode = 'fill-empty' | 'overwrite' | 'ask';
export type ImportResult = 'filled' | 'overwritten' | 'kept' | 'same' | 'pending';
export type ImportRow = { field: SetupField; packageValue: string; previousValue: string; result: ImportResult };
export type ImportRecord = { at: string; source: string; mode: ImportMode; rows: ImportRow[] };

export type ProjectSetupPrefs = {
  /** The size the pictures end up at (SD and HD shrink them here; 8K sends them to the Upscale page). */
  finalPictureSize?: FinalPictureSize;
  qualityPreset?: QualityPresetId;
  exportTarget?: ExportTargetId;
  runMode?: RunMode;
  pauseMode?: PauseMode;
  limitHitMode?: LimitHitMode;
  /** The money this project may spend in all (Setup, or the series' "Amount per episode"). 0 or left out = no limit of its own. */
  spendLimit?: number;
  /** Pictures and clips at once for this project only (Setup, "Only for this project"); a kind left out follows the account's number. */
  lanes?: { image?: number; video?: number };
  /** "Save and go" was pressed: the Setup step counts as done. */
  confirmed?: boolean;
  lastImport?: ImportRecord;
};

const FIELDS = Object.keys(SETUP_FIELD_LABELS) as SetupField[];
const isField = (value: unknown): value is SetupField => FIELDS.includes(value as SetupField);
const RESULTS: readonly ImportResult[] = ['filled', 'overwritten', 'kept', 'same', 'pending'];

export const sanitizeSetupPrefs = (raw: unknown): ProjectSetupPrefs => {
  if (!raw || typeof raw !== 'object') return {};
  const input = raw as Record<string, unknown>;
  const out: ProjectSetupPrefs = {};
  if (isFinalPictureSize(input.finalPictureSize) && input.finalPictureSize !== 'asMade') out.finalPictureSize = input.finalPictureSize;
  if (isPresetId(input.qualityPreset)) out.qualityPreset = input.qualityPreset;
  if (isExportTargetId(input.exportTarget)) out.exportTarget = input.exportTarget;
  if (input.runMode === 'manual' || input.runMode === 'autonomous') out.runMode = input.runMode;
  if (input.pauseMode === 'never' || input.pauseMode === 'step' || input.pauseMode === 'spend') out.pauseMode = input.pauseMode;
  if (input.limitHitMode === 'slow' || input.limitHitMode === 'stop') out.limitHitMode = input.limitHitMode;
  if (Number.isFinite(Number(input.spendLimit)) && Number(input.spendLimit) > 0) out.spendLimit = Number(input.spendLimit);
  if (input.lanes && typeof input.lanes === 'object') {
    const lanes: { image?: number; video?: number } = {};
    for (const kind of ['image', 'video'] as const) {
      const value = Number((input.lanes as Record<string, unknown>)[kind]);
      if (Number.isFinite(value) && value >= 1) lanes[kind] = Math.min(32, Math.round(value));
    }
    if (Object.keys(lanes).length > 0) out.lanes = lanes;
  }
  if (input.confirmed === true) out.confirmed = true;
  const record = input.lastImport as Partial<ImportRecord> | undefined;
  if (record && typeof record === 'object' && Array.isArray(record.rows)) {
    const rows = record.rows
      .filter((row): row is ImportRow => Boolean(row) && isField((row as ImportRow).field) && typeof (row as ImportRow).packageValue === 'string' && typeof (row as ImportRow).previousValue === 'string' && RESULTS.includes((row as ImportRow).result))
      .map((row) => ({ field: row.field, packageValue: row.packageValue, previousValue: row.previousValue, result: row.result }));
    const mode: ImportMode = record.mode === 'overwrite' || record.mode === 'ask' ? record.mode : 'fill-empty';
    out.lastImport = { at: typeof record.at === 'string' ? record.at : '', source: typeof record.source === 'string' ? record.source : '', mode, rows };
  }
  return out;
};

// ---------------------------------------------------------------------------
// "My defaults" and the editable presets (app-wide, so a new project can start from them)

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export const SETUP_DEFAULTS_KEY = 'project_setup_defaults_v1';
export const SETUP_PRESETS_KEY = 'project_setup_presets_v1';

export type SetupFlags = Partial<{ contextMemory: boolean; storyboardAutoRefine: boolean; filmingAutoRefine: boolean }>;
export type MyDefaults = {
  values: SetupValues;
  flags: SetupFlags;
  prefs: Pick<ProjectSetupPrefs, 'qualityPreset' | 'exportTarget' | 'pauseMode'>;
};

const cleanValues = (raw: unknown): SetupValues => {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: SetupValues = {};
  for (const key of ['referenceImageModel', 'marketingImageModel', 'videoModel', 'videoResolution', 'aspectRatio', 'visualStyle'] as const) {
    if (typeof input[key] === 'string' && (input[key] as string).trim()) out[key] = (input[key] as string).trim();
  }
  if (isImageSize(input.imageSize)) out.imageSize = input.imageSize;
  if (typeof input.videoSeconds === 'number' && Number.isFinite(input.videoSeconds) && input.videoSeconds > 0) out.videoSeconds = Math.round(input.videoSeconds);
  return out;
};

const cleanFlags = (raw: unknown): SetupFlags => {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: SetupFlags = {};
  for (const key of ['contextMemory', 'storyboardAutoRefine', 'filmingAutoRefine'] as const) if (typeof input[key] === 'boolean') out[key] = input[key] as boolean;
  return out;
};

export const readMyDefaults = (store: Store | null = defaultStore()): MyDefaults | null => {
  try {
    const raw = store?.getItem(SETUP_DEFAULTS_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<MyDefaults>;
    const prefs = sanitizeSetupPrefs(data.prefs);
    return { values: cleanValues(data.values), flags: cleanFlags(data.flags), prefs: { qualityPreset: prefs.qualityPreset, exportTarget: prefs.exportTarget, pauseMode: prefs.pauseMode } };
  } catch { return null; }
};

export const saveMyDefaults = (defaults: MyDefaults, store: Store | null = defaultStore()): boolean => {
  try { store?.setItem(SETUP_DEFAULTS_KEY, JSON.stringify({ values: cleanValues(defaults.values), flags: cleanFlags(defaults.flags), prefs: sanitizeSetupPrefs(defaults.prefs) })); return Boolean(store); } catch { return false; }
};

const cleanPreset = (raw: unknown, base: PresetValues): PresetValues => {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    imageSize: isImageSize(input.imageSize) ? input.imageSize : base.imageSize,
    videoResolution: typeof input.videoResolution === 'string' && (VIDEO_RESOLUTION_LADDER as readonly string[]).includes(input.videoResolution) ? input.videoResolution : base.videoResolution,
    contextMemory: typeof input.contextMemory === 'boolean' ? input.contextMemory : base.contextMemory,
    storyboardAutoRefine: typeof input.storyboardAutoRefine === 'boolean' ? input.storyboardAutoRefine : base.storyboardAutoRefine,
    filmingAutoRefine: typeof input.filmingAutoRefine === 'boolean' ? input.filmingAutoRefine : base.filmingAutoRefine,
  };
};

/** What Draft, Standard and Final set: the built-in values, with the owner's own changes on top. */
export const readPresets = (store: Store | null = defaultStore()): Record<EditablePresetId, PresetValues> => {
  let saved: Record<string, unknown> = {};
  try { const raw = store?.getItem(SETUP_PRESETS_KEY); if (raw) saved = JSON.parse(raw) as Record<string, unknown>; } catch { saved = {}; }
  return {
    draft: cleanPreset(saved.draft, DEFAULT_PRESETS.draft),
    standard: cleanPreset(saved.standard, DEFAULT_PRESETS.standard),
    final: cleanPreset(saved.final, DEFAULT_PRESETS.final),
  };
};

export const savePreset = (id: EditablePresetId, values: PresetValues, store: Store | null = defaultStore()): Record<EditablePresetId, PresetValues> => {
  const next = { ...readPresets(store), [id]: cleanPreset(values, DEFAULT_PRESETS[id]) };
  try { store?.setItem(SETUP_PRESETS_KEY, JSON.stringify(next)); } catch { /* storage blocked: kept for this session by the caller */ }
  return next;
};

export const resetPreset = (id: EditablePresetId, store: Store | null = defaultStore()): Record<EditablePresetId, PresetValues> => savePreset(id, DEFAULT_PRESETS[id], store);

/** Which preset the current settings equal, or 'custom'. */
export const matchPreset = (current: PresetValues, presets: Record<EditablePresetId, PresetValues> = DEFAULT_PRESETS): QualityPresetId => {
  const same = (a: PresetValues, b: PresetValues) => a.imageSize === b.imageSize && a.videoResolution === b.videoResolution && a.contextMemory === b.contextMemory && a.storyboardAutoRefine === b.storyboardAutoRefine && a.filmingAutoRefine === b.filmingAutoRefine;
  return (['draft', 'standard', 'final'] as const).find((id) => same(current, presets[id])) || 'custom';
};

// ---------------------------------------------------------------------------
// Clip length: what the chosen model makes in one go, and the separate "chain" choice for anything longer

export type DurationConfig = { supported: boolean; options: readonly number[]; fallback: number };
export type LengthChoice =
  | { kind: 'fixed'; seconds: number }
  | { kind: 'native'; seconds: number }
  | { kind: 'above-max'; seconds: number; max: number; clips: number; clipSeconds: number }
  | { kind: 'below-min'; seconds: number; min: number };

/** How a wanted length sits against the model's own lengths. Above the maximum it is NEVER stretched silently: the caller offers "chain N clips". */
export const describeLength = (config: DurationConfig, wanted: number): LengthChoice => {
  const seconds = Math.max(1, Math.round(Number(wanted) || config.fallback || 5));
  if (!config.supported || config.options.length === 0) return { kind: 'fixed', seconds: config.fallback || seconds };
  const min = Math.min(...config.options);
  const max = Math.max(...config.options);
  if (seconds > max) {
    const clips = Math.ceil(seconds / max);
    return { kind: 'above-max', seconds, max, clips, clipSeconds: Math.round((seconds / clips) * 10) / 10 };
  }
  if (seconds < min) return { kind: 'below-min', seconds, min };
  return { kind: 'native', seconds };
};

// ---------------------------------------------------------------------------
// Filling the page from a script package (or from a set of files)

const clean = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The setup facts a parsed project package carries. Only fields that are really there and valid are returned. */
export const extractSetupFromPackage = (pkg: { brief?: Record<string, unknown>; story?: Record<string, unknown> } | null | undefined): SetupValues => {
  const brief = pkg?.brief || {};
  const story = pkg?.story || {};
  const out: SetupValues = {};
  const resolution = clean(story.videoResolution) || clean(brief.videoResolution);
  if ((VIDEO_RESOLUTION_LADDER as readonly string[]).includes(resolution)) out.videoResolution = resolution;
  const formatId = clean(story.productionFormat) || clean(brief.productionFormat);
  if (formatId && PRODUCTION_FORMATS.some((format) => format.id === formatId)) out.aspectRatio = getProductionFormat(formatId).aspectRatio;
  const ratio = clean(brief.aspectRatio);
  if (ratio && /^(\d+(\.\d+)?:\d+(\.\d+)?)$/.test(ratio)) out.aspectRatio = ratio;
  const style = clean(story.selectedStyle);
  if (style) out.visualStyle = style;
  const size = clean(brief.imageSize).toUpperCase();
  if (isImageSize(size)) out.imageSize = size;
  const seconds = Number(brief.videoSeconds ?? brief.clipSeconds ?? brief.secondsPerShot);
  if (Number.isFinite(seconds) && seconds > 0 && seconds <= 120) out.videoSeconds = Math.round(seconds);
  return out;
};

const show = (value: unknown): string => (value === undefined || value === null ? '' : String(value));

/** True when the person has not chosen this field: it is empty, or still holds the app's own (or "my defaults") value. */
export const isUnset = (field: SetupField, current: SetupValues, untouched: SetupValues): boolean => {
  const value = current[field];
  if (value === undefined || value === null || value === '') return true;
  return untouched[field] !== undefined && show(untouched[field]) === show(value);
};

export const planImport = (current: SetupValues, incoming: SetupValues, mode: ImportMode, untouched: SetupValues = {}): { apply: SetupValues; rows: ImportRow[] } => {
  const apply: SetupValues = {};
  const rows: ImportRow[] = [];
  for (const field of FIELDS) {
    const wanted = incoming[field];
    if (wanted === undefined || wanted === null || wanted === '') continue;
    const before = show(current[field]);
    const row: ImportRow = { field, packageValue: show(wanted), previousValue: before, result: 'same' };
    if (before === show(wanted)) { rows.push(row); continue; }
    const unset = isUnset(field, current, untouched);
    if (mode === 'ask') row.result = 'pending';
    else if (mode === 'overwrite') { row.result = before === '' ? 'filled' : 'overwritten'; (apply as Record<string, unknown>)[field] = wanted; }
    else if (unset) { row.result = 'filled'; (apply as Record<string, unknown>)[field] = wanted; }
    else row.result = 'kept';
    rows.push(row);
  }
  return { apply, rows };
};

/** The value one row stands for: the package's, or the one before the import ("Revert"). A revert to nothing returns undefined. */
export const rowValue = (row: ImportRow, which: 'package' | 'previous'): string | number | undefined => {
  const text = which === 'package' ? row.packageValue : row.previousValue;
  if (text === '') return undefined;
  return row.field === 'videoSeconds' ? Number(text) : text;
};

/** The record after one row is changed by hand ("Use package value" or "Revert"). */
export const updateImportRow = (record: ImportRecord, field: SetupField, result: ImportResult): ImportRecord => ({ ...record, rows: record.rows.map((row) => (row.field === field ? { ...row, result } : row)) });

export const summarizeImport = (record: ImportRecord): string => {
  const count = (result: ImportResult) => record.rows.filter((row) => row.result === result).length;
  const parts = [`${count('filled') + count('overwritten')} filled`];
  if (count('kept')) parts.push(`${count('kept')} kept as you set them`);
  if (count('pending')) parts.push(`${count('pending')} waiting for your answer`);
  return parts.join(', ');
};

// ---------------------------------------------------------------------------
// Copy from another project (the browser store keeps one entry per project, so another project's choices can be read)

/** The part of another project's saved hub choices that a new project may take over. */
export const pickCopyableValues = (other: Record<string, unknown> | undefined): { values: SetupValues; flags: SetupFlags } => {
  const source = other || {};
  const values: SetupValues = {};
  for (const key of ['referenceImageModel', 'marketingImageModel', 'videoModel'] as const) if (typeof source[key] === 'string' && source[key]) values[key] = source[key] as string;
  const flags: SetupFlags = {};
  if (typeof source.useGeminiContextMemory === 'boolean') flags.contextMemory = source.useGeminiContextMemory;
  if (typeof source.useStoryboardContinuityAutoRefine === 'boolean') flags.storyboardAutoRefine = source.useStoryboardContinuityAutoRefine;
  if (typeof source.useFilmingContinuityAutoRefine === 'boolean') flags.filmingAutoRefine = source.useFilmingContinuityAutoRefine;
  return { values, flags };
};
