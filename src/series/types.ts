/**
 * A series above projects (plan 103, ADD-05): a series has seasons, a season has episodes, and one cast and world belongs to the whole series.
 * An episode becomes an ordinary project when it is sent to Project work. A project keeps only `SeriesEpisodeLink`, so it works without the series.
 */
import type { CharacterVoiceProfile } from '../services/characterVoice';
import type { ReferenceItem, WorldbuildingState } from '../types';
import type {
  AuteurPartAnchor, CastStage, EpisodeAfter, EpisodeBlueprint, EpisodeChapter, EpisodeFidelity, EpisodeProgress, EpisodeRecap, EpisodeStoryTime, EpisodeUses, Promotion, Relation, ScriptMode,
  SeasonWorld, SeriesBudget, SeriesPackaging, SeriesPart, SeriesPublish, SeriesSetup, SeriesStatus, SeriesWorld,
} from './typesExtra';
export type * from './typesExtra';

export type CastKind = 'character' | 'place' | 'prop';

/** Words that go into every prompt unchanged. A character uses clothes, hair and props; a place or a prop uses `place`. */
export type LockPhrases = { clothes?: string; hair?: string; props?: string; place?: string };
export const LOCK_PARTS = ['clothes', 'hair', 'props', 'place'] as const;
export type LockPart = (typeof LOCK_PARTS)[number];

/** One look or state: "Everyday", "Injured", "At night". */
export type SeriesLook = { id: string; name: string } & LockPhrases;

export type CastVoice = {
  voiceType?: 'man' | 'woman' | 'boy' | 'girl';
  voiceNotes?: string;
  speechStyle?: string;
  elevenLabsVoiceId?: string;
  elevenLabsModelId?: string;
  voiceProfile?: CharacterVoiceProfile;
};

/** The detail the Concept page keeps for a reference: backstory, goals, arc, rules, locks, turnaround and sheet pictures and so on. Every episode project starts from it. */
export type CastProfile = Partial<Pick<ReferenceItem, 'backstory' | 'characterGoals' | 'characterArc' | 'personalityNotes' | 'designNotes' | 'gestureNotes' | 'doDontRules' | 'recognitionSignature' | 'consistencyNotes' | 'propStatePrompt' | 'leaveOut' | 'brandingColorNotes' | 'brandingApplicationPrompt' | 'scaleReferenceNote' | 'useNotesInPrompts' | 'baseAge' | 'tags' | 'consistencyLocks' | 'consistencyLockStates' | 'characterBackground' | 'baseReferenceMode' | 'characterPerspective' | 'environmentTimeOfDay' | 'environmentCoverageZones' | 'voiceOnly' | 'priority' | 'characterSheetUrl' | 'turnaroundUrls' | 'multiAngleUrls'>>;

export type CastMember = {
  id: string;
  kind: CastKind;
  name: string;
  /** Face, age and body, or what the place is. The same words in every episode. */
  description: string;
  /** A face or place picture as a data address or web address. */
  imageUrl?: string;
  imagePrompt?: string;
  /** What is true about them in the whole story. It is not put into picture prompts. */
  facts?: string;
  voice?: CastVoice;
  /** The Concept detail of this person, place or thing. */
  profile?: CastProfile;
  looks: SeriesLook[];
  /** Time skips: age, words and looks from a season or an episode on (plan 108, stage 13). */
  stages?: CastStage[];
};

/** Which look a cast member has in an episode, from which scene. No entry = the first look. */
export type EpisodeLook = { castId: string; lookId: string; fromScene?: number };

export type EpisodeStage = 'draft' | 'final';
export type EpisodeSend = { at: string; stage: EpisodeStage; projectPath: string; projectName: string; fingerprint: string };

export type ProblemLevel = 'must' | 'should' | 'small';
export type ReviewKind = 'script' | 'storyboard' | 'cut';
export type ReviewProblem = {
  id: string;
  level: ProblemLevel;
  place: string;
  evidence: string;
  effect: string;
  fix: string;
  shot?: number;
  /** A name the shot should list; "Apply fix" adds it. */
  addName?: { kind: CastKind; name: string };
  /** The model gave a quote that is not in the text, so it is not shown as proof. */
  quoteMissing?: boolean;
  sent?: boolean;
};
export type SeriesReview = { kind: ReviewKind; by: 'rules' | 'model'; at: string; problems: ReviewProblem[] };

export type SeriesEpisode = {
  id: string;
  title: string;
  goal: string;
  hook: string;
  turn: string;
  payoff: string;
  cliffhanger: string;
  openSecrets: string[];
  /** The piece of the imported story this episode comes from. */
  source: string;
  script: string;
  looks: EpisodeLook[];
  /** Oldest first. The last one is the project in use; the older ones are untouched projects on disk. */
  sends: EpisodeSend[];
  finished?: boolean;
  reviews?: SeriesReview[];
  /** The world entries this episode uses. Without it the episode uses nothing of the world book (version 1 behaviour). */
  uses?: EpisodeUses;
  parts?: SeriesPart[];
  /** Part markers of an Auteur Script. They are kept beside the script, never in it, so the beat numbers and the linter do not change. */
  auteurParts?: AuteurPartAnchor[];
  after?: EpisodeAfter;
  /** Set when a part was moved here from another episode. */
  partOf?: { episodeId: string; partId: string };
  /** Derived from the plain script; stale when `fromHash` is not the hash of the script. */
  blueprint?: EpisodeBlueprint;
  /** The plain script as it was before the series moved to Auteur-only mode (plan 108, stage 16). */
  plainBackup?: { text: string; at: string };
  fidelity?: EpisodeFidelity;
  chapters?: EpisodeChapter[];
  progress?: EpisodeProgress;
  recap?: EpisodeRecap;
  teaser?: { text: string; at: string };
  storyTime?: EpisodeStoryTime;
  /** Setup values that differ from the series for this episode only. */
  setupOverride?: SeriesSetup;
  /** What the episode project cost when it was read. `partial` and `unpriced`: some prices are not known, so `total` is at least this much. */
  cost?: { at: string; total: number; partial?: boolean; unpriced?: number };
};

export type SeriesSeason = {
  id: string;
  title: string;
  goal: string;
  episodes: SeriesEpisode[];
  /** Viewers pay to go on after this episode. */
  paywallAfterEpisodeId?: string;
  /** World entries this season hides or adds. Without it the season allows the whole world book. */
  world?: SeasonWorld;
};

export type StoryReport = {
  at: string;
  suits: 'well' | 'partly' | 'poorly';
  why: string;
  episodes: number;
  strengths: string[];
  risks: Array<{ risk: string; fix: string; quote?: string }>;
};

export type StorySource = { name: string; kind: 'idea' | 'script' | 'story'; words: number; text: string };

export type Series = {
  id: string;
  /** Records of version 1 are read as version 2 (plan 108). */
  version: 2;
  title: string;
  genreId: string;
  /** Short code such as "hi". */
  language: string;
  episodeSeconds: number;
  idea: string;
  world: string;
  style?: string;
  cast: CastMember[];
  seasons: SeriesSeason[];
  source?: StorySource;
  report?: StoryReport;
  /** The structured world. `world` (text) stays equal to `worldbook.notes` for older readers. */
  worldbook: SeriesWorld;
  scriptMode: ScriptMode;
  status?: SeriesStatus;
  archivedAt?: string;
  coverUrl?: string;
  /** The series folder: episode projects are made inside it. */
  folder?: string;
  folderPattern?: string;
  setup?: SeriesSetup;
  packaging?: SeriesPackaging;
  publish?: SeriesPublish;
  relations?: Relation[];
  budget?: SeriesBudget;
  promotions?: Promotion[];
  createdAt: string;
  updatedAt: string;
};

/** One look as a project carries it. */
export type ProjectLock = LockPhrases & {
  id: string;
  kind: CastKind;
  name: string;
  state: string;
  /** The reference and outfit made from this look, so a look chosen on a shot wins. */
  refId: string;
  outfitId?: string;
  fromScene: number;
};

/** Saved on the story bible of a project made from an episode. */
export type SeriesEpisodeLink = {
  seriesId: string;
  seriesTitle: string;
  episodeId: string;
  episodeNumber: number;
  episodeSeconds: number;
  stage: EpisodeStage;
  sentAt: string;
  locks: ProjectLock[];
  /** The story so far when the episode was sent (plan 108, stage 5). */
  storySoFar?: string;
  /** The world entries this episode uses, as the project's own world (stage 3). */
  worldSlice?: WorldbuildingState;
  /** The series setup the project started with, to tell what the owner changed (stage 2). */
  setup?: SeriesSetup;
  /** Entry ids of the place stages that were copied into the project (stage 8). */
  stages?: string[];
  /** Part ranges by scene number (stage 4). */
  parts?: Array<{ id: string; title: string; kind: 'chapter' | 'storyline'; scenes: number[] }>;
};
