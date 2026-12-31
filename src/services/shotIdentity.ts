/**
 * Shot identity and "out of date" tracking (Release 1b).
 *
 * A shot used to be a bare number: it is also the file name, the join key and (through a pattern on media ids) the link to
 * its timeline clip. Renumbering or reordering changes it. `shotId` is given once and never changes, so anything that must
 * follow a shot can follow the id.
 *
 * A picture or clip also does not know whether it still matches what the shot now says. For each shot this remembers a hash
 * of the inputs that made the picture (and the clip) at the moment that picture (or clip) appeared. When the inputs change
 * afterwards, the media is marked out of date, so the user sees which pictures and clips need making again, and only those.
 *
 * Limits, by design: a legacy project's first look counts as up to date (nothing is known about how its media was made);
 * choosing another version of a picture counts as a new picture made from the current inputs; editing a reference's own image
 * or description does not mark shots that use it (shots point at references by name; id links come later).
 */
import type { ShotPrompt } from '../types';
import { hashText } from '../utils/hashText.ts';

/** `image` (clips only): the key of the starting picture when the clip was made. It is kept apart from the hash so a save, which renames the picture, does not look like a new picture. */
export type MediaBaseline = { hash: string; media: string; image?: string };
/** `voice`: written only when an import changes the line of a shot that holds a recording: the line that recording was made for. */
export type ShotTracking = { image?: MediaBaseline; video?: MediaBaseline; voice?: MediaBaseline };

/** What a picture is made from. Notes (description) are not an input; the prompt is. */
const IMAGE_INPUTS = [
  'prompt', 'characters', 'environment', 'products', 'shotTypePresetId', 'lightingPresetId', 'cameraPresetId', 'lensPresetId',
  'cameraAngle', 'cameraYaw', 'cameraPitch', 'visualTriggers', 'leaveOut', 'outfitSelections', 'filmLookOverride',
] as const;
/** A clip is made from the picture's inputs, the picture itself, and the motion. */
const MOTION_INPUTS = ['motionPrompt', 'cameraMovementPreset', 'cameraMovementPreset2', 'focusStyle', 'cameraStability', 'cameraPace'] as const;

const stable = (value: unknown): string => {
  if (value === undefined) return '~';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).sort().map((k) => `${JSON.stringify(k)}:${stable(object[k])}`).join(',')}}`;
};

const pick = (shot: ShotPrompt, keys: readonly string[]): string => keys.map((key) => stable((shot as unknown as Record<string, unknown>)[key])).join('|');

export const imageInputsHash = (shot: ShotPrompt): string => hashText(pick(shot, IMAGE_INPUTS));

/** Includes the picture the clip starts from, so a new picture makes an older clip out of date. */
export const videoInputsHash = (shot: ShotPrompt): string => hashText(`${pick(shot, IMAGE_INPUTS)}#${pick(shot, MOTION_INPUTS)}`);

/** The hash older builds wrote: it had the picture's address inside, so it changed when a save renamed the picture. Still accepted for clips made before. */
const legacyVideoInputsHash = (shot: ShotPrompt): string => hashText(`${pick(shot, IMAGE_INPUTS)}#${pick(shot, MOTION_INPUTS)}#${mediaKey(shot.imageUrl)}`);

const videoBaselineFor = (shot: ShotPrompt, media: string): MediaBaseline => ({ hash: videoInputsHash(shot), media, image: mediaKey(shot.imageUrl) });

/** A data: address up to this long is still hashed whole; a longer one is sampled (see mediaKeyOf). */
const DATA_ADDRESS_FULL_HASH_LIMIT = 4096;
const DATA_ADDRESS_SAMPLES = 16;
const DATA_ADDRESS_SAMPLE_LENGTH = 48;

/** The length, the first and last characters, and sixteen evenly spaced pieces of a long data: address. Two different pictures do not share these. */
const sampledDataAddress = (url: string): string => {
  const length = url.length;
  let sample = `${length}:${url.slice(0, 64)}`;
  for (let i = 1; i <= DATA_ADDRESS_SAMPLES; i += 1) {
    const at = Math.floor(((length - DATA_ADDRESS_SAMPLE_LENGTH) * i) / (DATA_ADDRESS_SAMPLES + 1));
    sample += `|${url.slice(at, at + DATA_ADDRESS_SAMPLE_LENGTH)}`;
  }
  return `${sample}|${url.slice(-64)}`;
};

/**
 * A short key for a media address (data: addresses can be megabytes). A file inside the project is keyed by its project-relative
 * path (`media/...`), so the same file has the same key whichever folder the project sits in and whether the address is a
 * file:// URL in the editor or the relative path in project.json.
 */
export const mediaKeyOf = (url: string | undefined | null): string => {
  if (!url) return '';
  // A picture that was just made is held as a data: address of several megabytes, and this runs for every shot on every redraw of the
  // Project Hub (and again whenever a picture lands). Decoding, matching and hashing all of it cost about 50 ms per picture, so a
  // 44-shot storyboard froze the page for 10 to 15 seconds while frames arrived (APP-937). Such an address can never be a project
  // path, so it is keyed by its length and a few pieces taken along it instead.
  if (url.length > DATA_ADDRESS_FULL_HASH_LIMIT && url.startsWith('data:')) return hashText(sampledDataAddress(url));
  let text = url;
  try { text = decodeURIComponent(url); } catch { /* keep as is */ }
  const inside = /(?:^|[\\/])(media\/[^?#]+)$/.exec(text.replace(/\\/g, '/'));
  return hashText(inside ? inside[1] : url);
};
const mediaKey = mediaKeyOf;

/**
 * What to write into project.json: the baseline's media keys follow the paths the pictures and clips were SAVED under (the saver
 * names them itself), so after a reload the key of the loaded address matches and the out-of-date mark survives.
 */
export const baselineForSavedPaths = (baseline: ShotTracking | undefined, paths: { imagePath?: string | null; videoPath?: string | null; voicePath?: string | null }): ShotTracking | undefined => {
  if (!baseline) return baseline;
  const next: ShotTracking = {};
  if (baseline.image && paths.imagePath) next.image = { hash: baseline.image.hash, media: mediaKeyOf(paths.imagePath) };
  if (baseline.video && paths.videoPath) next.video = { ...baseline.video, media: mediaKeyOf(paths.videoPath), ...(baseline.video.image && paths.imagePath ? { image: mediaKeyOf(paths.imagePath) } : {}) };
  if (baseline.voice && paths.voicePath) next.voice = { hash: baseline.voice.hash, media: mediaKeyOf(paths.voicePath) };
  return next.image || next.video || next.voice ? next : undefined;
};

/** The line a recording is for, as it is compared (the same folding as the import's). */
export const spokenLineHash = (line: string | undefined): string => hashText((line ?? '').replace(/\s+/g, ' ').trim().toLowerCase());

/** True when the shot's recording is known to say another line than the shot has now. A new recording is not old. */
export const isRecordingOld = (shot: { voiceoverUrl?: string; voiceoverText?: string; mediaBaseline?: ShotTracking }): boolean => {
  const voice = shot.mediaBaseline?.voice;
  return Boolean(voice && shot.voiceoverUrl && voice.media === mediaKey(shot.voiceoverUrl) && voice.hash !== spokenLineHash(shot.voiceoverText));
};

export const newShotId = (random: () => number = Math.random): string => `shot_${Math.floor(random() * 2 ** 32).toString(36)}${Date.now().toString(36)}`;

type WithTracking = ShotPrompt & { shotId?: string; mediaBaseline?: ShotTracking };
const trackingOf = (shot: ShotPrompt): ShotTracking => (shot as WithTracking).mediaBaseline || {};

/**
 * Gives every shot an id and brings its baselines up to date: a baseline is (re)set when the shot's picture or clip is new,
 * and dropped when the media is gone. Returns the same array when nothing changed, so it is safe to run on every change.
 */
export const reconcileShotTracking = (shots: ShotPrompt[], makeId: () => string = newShotId): ShotPrompt[] => {
  let changed = false;
  const next = shots.map((shot) => {
    const typed = shot as WithTracking;
    const track = trackingOf(shot);
    const imageKey = mediaKey(shot.imageUrl);
    const videoKey = mediaKey(shot.videoUrl);
    const nextTrack: ShotTracking = {};
    if (imageKey) nextTrack.image = track.image && track.image.media === imageKey ? track.image : { hash: imageInputsHash(shot), media: imageKey };
    // A clip fingerprint an older build wrote (no start-picture key) held the picture's address at filming time, a temporary one a save renamed,
    // so after a reopen it matches nothing and every clip read "out of date" (APP-1097). It cannot be rebuilt, so it is taken up to date with the
    // clip's current inputs once; from then on an edit is caught. A clip edited before this upgrade is not flagged that one time.
    const legacyVideo = Boolean(track.video && track.video.media === videoKey && track.video.image === undefined);
    if (videoKey) nextTrack.video = track.video && track.video.media === videoKey && !legacyVideo ? track.video : videoBaselineFor(shot, videoKey);
    if (track.voice && shot.voiceoverUrl && track.voice.media === mediaKey(shot.voiceoverUrl)) nextTrack.voice = track.voice;
    const sameTrack = JSON.stringify(nextTrack) === JSON.stringify(track);
    const needsId = !typed.shotId;
    if (sameTrack && !needsId) return shot;
    changed = true;
    const updated: WithTracking = { ...shot, shotId: typed.shotId || makeId() };
    if (nextTrack.image || nextTrack.video || nextTrack.voice) updated.mediaBaseline = nextTrack; else delete updated.mediaBaseline;
    return updated;
  });
  return changed ? next : shots;
};

export type ShotStaleness = { image: boolean; video: boolean };

/** A clip is out of date when the motion or the picture inputs changed, or when its starting picture was replaced. */
const videoOutOfDate = (shot: ShotPrompt, baseline: MediaBaseline): boolean => {
  if (baseline.image === undefined) return baseline.hash !== videoInputsHash(shot) && baseline.hash !== legacyVideoInputsHash(shot);
  return baseline.hash !== videoInputsHash(shot) || baseline.image !== mediaKey(shot.imageUrl);
};

export const shotStaleness = (shot: ShotPrompt): ShotStaleness => {
  const track = trackingOf(shot);
  return {
    image: Boolean(shot.imageUrl && track.image && track.image.media === mediaKey(shot.imageUrl) && track.image.hash !== imageInputsHash(shot)),
    video: Boolean(shot.videoUrl && track.video && track.video.media === mediaKey(shot.videoUrl) && videoOutOfDate(shot, track.video)),
  };
};

export const isShotStale = (shot: ShotPrompt): boolean => {
  const s = shotStaleness(shot);
  return s.image || s.video;
};

/** The shots whose picture or clip no longer matches what the shot says: the ones worth making again. */
export const staleShots = (shots: ShotPrompt[]): Array<{ shot: number; shotId?: string; image: boolean; video: boolean }> =>
  shots.flatMap((shot) => {
    const s = shotStaleness(shot);
    return s.image || s.video ? [{ shot: shot.shot, shotId: (shot as WithTracking).shotId, ...s }] : [];
  });

/** Marks the current picture and clip as matching the shot (after the user keeps them on purpose). */
export const acceptCurrentMedia = (shot: ShotPrompt): ShotPrompt => {
  const typed = shot as WithTracking;
  const next: ShotTracking = {};
  if (shot.imageUrl) next.image = { hash: imageInputsHash(shot), media: mediaKey(shot.imageUrl) };
  if (shot.videoUrl) next.video = videoBaselineFor(shot, mediaKey(shot.videoUrl));
  const updated: WithTracking = { ...typed };
  if (next.image || next.video) updated.mediaBaseline = next; else delete updated.mediaBaseline;
  return updated;
};
