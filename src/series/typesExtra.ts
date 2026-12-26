/**
 * Series version 2 (plan 108): the world book, setup, parts, story so far, stages, fidelity, packaging, publishing, time skips and relations.
 * Everything here is optional on the record it hangs from, so a version 1 series opens as before.
 */
import type { WorldbuildingState } from '../types';

/** How the episodes of one series are written (plan 108, decision 16). */
export type ScriptMode = 'plain-blueprint' | 'plain' | 'auteur';
export const SCRIPT_MODES: Array<{ id: ScriptMode; name: string; about: string }> = [
  { id: 'plain-blueprint', name: 'Plain + Blueprint', about: 'Write a plain screenplay. A Blueprint view in Auteur Script Studio is optional and derived from it.' },
  { id: 'plain', name: 'Plain only', about: 'Write a plain screenplay. No Blueprint view.' },
  { id: 'auteur', name: 'Auteur only', about: 'Every episode is an Auteur Script. One text.' },
];

export type SeriesStatus = 'active' | 'paused' | 'finished';

/** Defaults every episode project starts with. Every key is optional; an empty key means "follow the app or your own defaults". */
export type SeriesSetup = {
  language?: string;
  episodeMinutes?: number;
  format?: string;
  filmLook?: string;
  imageModel?: string;
  /** 1K, 2K or 4K, as on the project Setup page. */
  imageResolution?: string;
  videoModel?: string;
  videoResolution?: string;
  /** Seconds per clip as text: "auto" or a number. */
  clipSeconds?: string;
  frameChaining?: boolean;
  voiceMode?: string;
  narrator?: string;
  oneVoicePerCharacter?: boolean;
  music?: string;
  quality?: string;
  exportTarget?: string;
  contextMemory?: boolean;
  autoFixContinuity?: boolean;
  limitSpending?: boolean;
  amountPerEpisode?: number;
  autonomous?: boolean;
  /** The same words as the project Setup page: never, before each step (step), before spending (spend). */
  pauseRule?: 'never' | 'step' | 'spend';
};
export const SETUP_KEYS = [
  'language', 'episodeMinutes', 'format', 'filmLook', 'imageModel', 'imageResolution', 'videoModel', 'videoResolution', 'clipSeconds', 'frameChaining',
  'voiceMode', 'narrator', 'oneVoicePerCharacter', 'music', 'quality', 'exportTarget', 'contextMemory', 'autoFixContinuity', 'limitSpending',
  'amountPerEpisode', 'autonomous', 'pauseRule',
] as const satisfies ReadonlyArray<keyof SeriesSetup>;

/** A pin on the map picture. x and y are percent of the picture. It points to a map region or an environment of the world book. */
export type MapPin = { id: string; x: number; y: number; entryKind: 'region' | 'environment'; entryId: string };

/** A reusable 3D stage and camera scores kept on a place entry (plan 108, stage 8). `scene` is a Set Design scene as JSON. */
export type PlaceStage = {
  scene: unknown;
  models: Array<{ name: string; path: string }>;
  scores: Array<{ id: string; name: string; text: string }>;
  updatedAt: string;
  /** Size of the scene JSON in bytes when it was saved. */
  bytes?: number;
};

export type SeriesWorld = WorldbuildingState & {
  mapImageUrl?: string;
  mapPins: MapPin[];
  /** The text of a version 1 series' `world` field, word for word. */
  notes: string;
  lookPrompt?: string;
  /** Stages by entry id (a map region or an environment). */
  stages?: Record<string, PlaceStage>;
};

export type EpisodeUses = { regions: string[]; factions: string[]; environments: string[]; glossary: string[] };
/** A season can hide world entries or add entries that exist only from it on. */
export type SeasonWorld = { hidden: EpisodeUses; added?: EpisodeUses };

/** Where a part starts in an Auteur Script: before the beat with this number (counted from 0) and this first line. No `beat` means the end of the script. */
export type AuteurPartAnchor = { title: string; beforeState: number; beat?: string };
export type SeriesPart = { id: string; title: string; kind: 'chapter' | 'storyline'; color?: string; note?: string; flashback?: boolean; splitInto?: string };

export type StateFactKind = 'status' | 'injury' | 'location' | 'relationship' | 'secret' | 'object' | 'world' | 'cliffhanger';
export type StateFact = {
  id: string;
  subject: { castId?: string; entryId?: string; label: string };
  kind: StateFactKind;
  text: string;
  /** The fact ends something (a death, a secret told). It closes earlier facts on the same subject. */
  ends?: boolean;
  /** A line of the script that shows it. */
  quote?: string;
  verified?: 'shown' | 'not shown' | 'unchecked';
  storyTime?: string;
};
export type EpisodeAfter = { at: string; by: 'rules' | 'model' | 'owner'; facts: StateFact[]; endLooks: Array<{ castId: string; lookId: string }>; checked: boolean };

export type EpisodeBlueprint = { text: string; fromHash: string; at: string };
export type EpisodeFidelity = { at: string; model: string; scenes: Array<{ scene: number; score: number | null }>; total: number | null; cost?: number };
export type EpisodeChapter = { partId: string; seconds: number };
export const PROGRESS_STEPS = ['setup', 'script', 'world', 'concept', 'storyboard', 'filming', 'review', 'marketing', 'publishing'] as const;
export type ProgressStep = (typeof PROGRESS_STEPS)[number];
export type StepState = 'done' | 'part' | 'none' | 'unknown';
export type EpisodeProgress = { at: string; steps: Record<ProgressStep, StepState> };
export type EpisodeRecap = { text: string; clipIds: string[]; at: string };
export type EpisodeStoryTime = { label: string; order: number };

export type CastStage = { id: string; fromSeasonId?: string; fromEpisodeId?: string; age?: string; descriptionAdd?: string; lookIds?: string[]; imageUrl?: string };

export type SeriesPackaging = {
  introUrl?: string; introName?: string; introSeconds?: number;
  endCardUrl?: string; endCardName?: string; endCardSeconds?: number;
  themeUrl?: string; themeName?: string;
  brandKitId?: string;
  /** "final-cut" = the app adds them when the final cut is made; "manual" = the owner adds them. */
  mode?: 'final-cut' | 'manual';
};

export type SeriesPublish = {
  playlist?: string;
  titlePattern?: string;
  descriptionTemplate?: string;
  thumbnailStyle?: 'frame-title' | 'close-up-number' | 'manual';
  chapters?: boolean;
};

export type RelationKind = 'family' | 'ally' | 'rival' | 'enemy' | 'love' | 'other';
export type Relation = { id: string; a: string; b: string; kind: RelationKind; fromEpisodeId?: string; untilEpisodeId?: string; note?: string };

export type PromotionKind = 'character' | 'place' | 'prop' | 'region' | 'faction' | 'environment' | 'glossary';
export type Promotion = { id: string; episodeId: string; kind: PromotionKind; name: string; summary: string; status: 'new' | 'accepted' | 'dismissed' };

export type SeriesBudget = { limit?: number; currency: string };
