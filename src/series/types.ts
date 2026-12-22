/**
 * A series above projects (plan 103, ADD-05): a series has seasons, a season has episodes, and one cast and world belongs to the whole series.
 * An episode becomes an ordinary project when it is sent to Project work. A project keeps only `SeriesEpisodeLink`, so it works without the series.
 */
import type { CharacterVoiceProfile } from '../services/characterVoice';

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
  looks: SeriesLook[];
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
};

export type SeriesSeason = {
  id: string;
  title: string;
  goal: string;
  episodes: SeriesEpisode[];
  /** Viewers pay to go on after this episode. */
  paywallAfterEpisodeId?: string;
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
  version: 1;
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
};
