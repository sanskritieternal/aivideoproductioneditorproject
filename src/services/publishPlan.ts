// The publishing plan of one project (plan 51, Part A): which platforms the film goes to, when, with which video, and whether
// it has gone out. Saved in the project as storyBible.publishPlan. Pure functions only (they run under node's test runner).
// The Distribution page reads the same data from every project; it never writes it.

import { PLATFORM_IDS, platformProfile, captionProblems, titleProblems, videoProblems, type PlatformId, type VideoFacts } from './socialPlatforms.ts';
import { hashtagsOf, serializedCaption } from './publishPackage.ts';

/** The pieces of a package that can change on their own. A receipt keeps a fingerprint of each, so a change can be named. */
export type PartKey = 'caption' | 'title' | 'comment' | 'instructions' | 'video';

/** What was exported or uploaded, bound to the exact media and text it was made from (APP-797). */
export type DeliveryReceipt = {
  at: string;
  /** Fingerprint of all parts at that time: the same inputs always give the same key. */
  key: string;
  parts: Record<PartKey, string>;
  /** The video it was made from (path, size, modified time). */
  mediaId: string;
  /** Files the package held (export only). */
  files?: string[];
  folder?: string;
  /** Which package revision the folder holds (export only). */
  revision?: number;
  /** The measured length of the video then, in seconds (export only). */
  seconds?: number | null;
};

/** One line of the delivery history: what happened and which revision it was. */
export type DeliveryEvent = { kind: 'exported' | 'uploaded' | 'failed'; at: string; key: string; note?: string };

export type PlatformEntry = {
  chosen: boolean;
  /** When it should go out, as local date-time text from a datetime-local field ("2026-12-10T18:00"). */
  scheduledAt?: string;
  /** The video file to upload, as the path picked by the owner. */
  videoPath?: string;
  /** Facts read from the video when it was picked (length, size, shape). */
  video?: VideoFacts;
  /** The date the owner marked it uploaded by hand (ISO). */
  uploadedAt?: string;
  /** When the export package was last written (ISO). */
  exportedAt?: string;
  /** Folder the package was written to, relative to the project ("Export/youtube"). */
  exportFolder?: string;
  /** Identity of the chosen video (path, size, modified time), set when it is picked. A new value means a different video. */
  mediaId?: string;
  /** The last export that worked, bound to what it was made from. Missing on entries saved before receipts existed. */
  exportReceipt?: DeliveryReceipt;
  /** What was uploaded when the owner marked it, bound the same way. Missing on entries saved before receipts existed. */
  uploadReceipt?: DeliveryReceipt;
  /** The last export that failed, kept until a later export works. The earlier package is still in its folder. */
  failedExport?: { at: string; reason: string; key: string };
  /** The private upload the app made itself (plan 103, ADD-12). Missing when it was uploaded by hand. */
  post?: { uploadId: string; videoId: string; url: string; privacy: string; at: string };
  /** The last few exports, uploads and failures, newest last. */
  history?: DeliveryEvent[];
};

export type PublishPlan = {
  platforms: Partial<Record<PlatformId, PlatformEntry>>;
};

export const emptyPublishPlan = (): PublishPlan => ({ platforms: {} });

export const entryFor = (plan: PublishPlan | undefined, id: PlatformId): PlatformEntry => plan?.platforms[id] || { chosen: false };

/** A copy of the plan with one platform's entry changed. Never mutates the input. */
export const updateEntry = (plan: PublishPlan | undefined, id: PlatformId, change: Partial<PlatformEntry>): PublishPlan => {
  const current = entryFor(plan, id);
  return { ...(plan || emptyPublishPlan()), platforms: { ...(plan?.platforms || {}), [id]: { ...current, ...change } } };
};

/** Turns a platform on or off. Turning it off keeps its schedule and files, so turning it back on loses nothing. */
export const setChosen = (plan: PublishPlan | undefined, id: PlatformId, chosen: boolean): PublishPlan => updateEntry(plan, id, { chosen });

export const chosenPlatforms = (plan: PublishPlan | undefined): PlatformId[] =>
  PLATFORM_IDS.filter((id) => entryFor(plan, id).chosen);

export type Readiness = {
  /** Each check, in order: label, whether it is done, and a short reason when it is not. */
  checks: { key: 'video' | 'caption' | 'tags' | 'schedule' | 'uploaded'; label: string; done: boolean; reason?: string }[];
  problems: string[];
  ready: boolean;
};

/**
 * What is still missing before a platform's package is complete. `caption` is the description and `hashtags` the tags as typed;
 * the limits are checked on the text the package really carries (the description, a blank line, the normalized hashtags), the
 * same text caption.txt holds. `title` is the chosen title, checked against the platform's title limit. The package has no
 * title fallback: with no description the caption is missing.
 */
export const readinessFor = (
  id: PlatformId,
  entry: PlatformEntry,
  input: { caption: string; hashtags: string[]; title?: string },
): Readiness => {
  const profile = platformProfile(id);
  const problems = [
    ...(entry.video ? videoProblems(profile, entry.video) : []),
    ...captionProblems(profile, serializedCaption(input.caption, input.hashtags), hashtagsOf(input.hashtags)),
    ...titleProblems(profile, input.title || ''),
  ];
  const checks: Readiness['checks'] = [
    { key: 'video', label: 'Video chosen', done: Boolean(entry.videoPath), reason: 'Pick the finished video.' },
    { key: 'caption', label: 'Caption written', done: input.caption.trim().length > 0, reason: 'Write the description on the Marketing step.' },
    { key: 'tags', label: 'Within limits', done: problems.length === 0, reason: problems[0] },
    { key: 'schedule', label: 'Time set', done: Boolean(entry.scheduledAt), reason: 'Set the date and time.' },
    { key: 'uploaded', label: 'Uploaded by hand', done: Boolean(entry.uploadedAt), reason: 'Mark it when it is up.' },
  ];
  // "Ready" means the package can be made: everything except the upload itself. The AI label is not a check: the readme always carries it.
  const ready = checks.filter((check) => check.key !== 'uploaded').every((check) => check.done);
  return { checks, problems, ready };
};

export type QueueState = 'not ready' | 'ready to export' | 'exported' | 'uploaded' | 'overdue';

export type QueueItem = {
  projectPath: string;
  projectName: string;
  platform: PlatformId;
  platformName: string;
  scheduledAt?: string;
  state: QueueState;
  /** A short note on the delivery when it needs attention ("Changed since the last export", "Last export failed"). */
  detail?: string;
};

/**
 * The state of one scheduled item, as the Distribution page shows it. Pass `now` for tests. An item is "overdue" when its time
 * has passed and it is not uploaded; "uploaded" wins over every other state. With `delivery` (see publishRevision.ts) an upload or
 * export made from an older video or text no longer counts: the item goes back to needing an export.
 */
export const queueState = (entry: PlatformEntry, ready: boolean, now: Date, delivery?: { exportCurrent: boolean; uploadCurrent: boolean }): QueueState => {
  if (entry.uploadedAt && (!delivery || delivery.uploadCurrent)) return 'uploaded';
  if (entry.scheduledAt && new Date(entry.scheduledAt).getTime() < now.getTime()) return 'overdue';
  if (entry.exportedAt && (!delivery || delivery.exportCurrent)) return 'exported';
  return ready ? 'ready to export' : 'not ready';
};

/** Items sorted by time (no time last), then by project and platform, so the queue reads as a calendar. */
export const sortQueue = (items: QueueItem[]): QueueItem[] =>
  [...items].sort((a, b) => {
    const at = a.scheduledAt ? Date.parse(a.scheduledAt) : Number.POSITIVE_INFINITY;
    const bt = b.scheduledAt ? Date.parse(b.scheduledAt) : Number.POSITIVE_INFINITY;
    if (at !== bt) return at - bt;
    return a.projectName.localeCompare(b.projectName) || a.platformName.localeCompare(b.platformName);
  });

/** Two or more items on the same platform at the same minute. */
export const conflictingItems = (items: QueueItem[]): QueueItem[] => {
  const seen = new Map<string, number>();
  for (const item of items) {
    if (!item.scheduledAt) continue;
    const key = `${item.platform}|${item.scheduledAt.slice(0, 16)}`;
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  return items.filter((item) => item.scheduledAt && (seen.get(`${item.platform}|${item.scheduledAt.slice(0, 16)}`) || 0) > 1);
};
