/** The work around a multicam: reading the sound of the cameras, and making the sound file that lies under the cut. All on this computer. */
import { decodeInPage, eachSoundPart } from '../editSound/mediaSound.ts';
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';
import { encodeWav } from '../workspaces/sound-pro/engine/wav.ts';
import { createLoudness, matchCurves, type Curve, type Match } from './align.ts';
import { freeTrack, multicamClips, planPieces, type Camera, type SoundTrackSource, type Stretch, type Switch } from './switches.ts';

const curves = new Map<string, Promise<Curve>>();
const curveOf = (media: MediaItem, seconds: number): Promise<Curve> => {
  const key = `${media.id}|${media.url}`;
  let curve = curves.get(key);
  if (!curve) {
    curve = (async () => { const loudness = createLoudness(); await eachSoundPart(media, seconds, loudness.add); return loudness.curve(); })();
    curves.set(key, curve);
    curve.catch(() => curves.delete(key));
  }
  return curve;
};

export type Alignment = { mediaId: string; offset: number; match: Match | null; /** Why there is no match. */ problem: string };
export type AlignItem = { media: MediaItem; seconds: number };

/** Every file against the first one. A file without usable sound does not stop the others: it stays at 0 and says so. */
export const alignAll = async (items: AlignItem[], onStep?: (text: string) => void, read: (media: MediaItem, seconds: number) => Promise<Curve> = curveOf): Promise<Alignment[]> => {
  const [first, ...rest] = items;
  onStep?.(`Listening to ${first.media.name}…`);
  let base: Curve | null = null;
  let baseProblem = '';
  try { base = await read(first.media, first.seconds); } catch (error) { baseProblem = error instanceof Error ? error.message : String(error); }
  const out: Alignment[] = [{ mediaId: first.media.id, offset: 0, match: null, problem: baseProblem }];
  for (const { media, seconds } of rest) {
    onStep?.(`Listening to ${media.name}…`);
    let match: Match | null = null;
    let problem = '';
    try { const curve = await read(media, seconds); match = base ? matchCurves(base, curve) : null; if (!match) problem = base ? 'No common sound was found.' : 'The first video has no sound to compare with.'; } catch (error) { problem = error instanceof Error ? error.message : String(error); }
    out.push({ mediaId: media.id, offset: match?.offset ?? 0, match, problem });
  }
  return out;
};

/** The sound of a video as its own file. The timeline plays a video's sound only while its picture is on screen, so the sound under a multicam must be separate. */
export const soundOfCamera = async (media: MediaItem, camera: Camera, stretch: Stretch): Promise<{ item: MediaItem; source: SoundTrackSource }> => {
  const decoded = await decodeInPage(media);
  const from = Math.max(stretch.from, camera.offset);
  const to = Math.min(stretch.to, camera.offset + camera.seconds);
  if (!(to - from > 0.05)) throw new Error(`"${camera.name}" has no sound in this part.`);
  const a = Math.round((from - camera.offset) * decoded.sampleRate);
  const b = Math.min(decoded.channels[0].length, Math.round((to - camera.offset) * decoded.sampleRate));
  const wav = encodeWav(decoded.channels.map((channel) => channel.subarray(a, b)), decoded.sampleRate, 'pcm16');
  const seconds = (b - a) / decoded.sampleRate;
  return {
    item: { id: `multicam-sound-${Date.now()}`, name: `${camera.name.replace(/\.[a-z0-9]{2,4}$/i, '')} (sound).wav`, type: 'audio', url: URL.createObjectURL(new Blob([wav as BlobPart], { type: 'audio/wav' })), source: 'generated', generatedBy: 'Multicam', duration: seconds },
    source: { mediaId: '', offset: from, seconds },
  };
};

export type MulticamPlan = {
  cameras: Camera[];
  switches: Switch[];
  stretch: Stretch;
  /** A camera (its place in the list), or a sound file with its place on the shared clock. */
  sound: { camera: number } | SoundTrackSource;
  at: number;
  fps: number;
};
export type MulticamHost = {
  clips: TimelineClip[];
  tracks: TimelineTrack[];
  mediaItems: MediaItem[];
  addTrack: (type: 'video' | 'audio') => string;
  addMedia: (item: MediaItem) => void;
  setClips: (clips: TimelineClip[]) => void;
  makeSound?: typeof soundOfCamera;
};

/** Writes the cut onto the timeline: one change of the clips, so one undo takes it away. */
export const placeMulticam = async (plan: MulticamPlan, host: () => MulticamHost): Promise<{ clips: TimelineClip[]; standIns: number }> => {
  const pieces = planPieces(plan.cameras, plan.switches, plan.stretch, plan.fps);
  if (!pieces.length) throw new Error('No camera has a picture in this part.');
  let sound: SoundTrackSource;
  if ('camera' in plan.sound) {
    const camera = plan.cameras[plan.sound.camera];
    const media = host().mediaItems.find((item) => item.id === camera?.mediaId);
    if (!camera || !media) throw new Error('Choose where the sound comes from.');
    const made = await (host().makeSound ?? soundOfCamera)(media, camera, plan.stretch);
    host().addMedia(made.item);
    sound = { ...made.source, mediaId: made.item.id };
  } else sound = plan.sound;
  // The timeline as it is now: reading the sound took a while.
  const now = host();
  const end = plan.at + plan.stretch.to - plan.stretch.from;
  const video = freeTrack(now.tracks, now.clips, 'video', plan.at, end)?.id ?? now.addTrack('video');
  const audio = freeTrack(now.tracks, now.clips, 'audio', plan.at, end)?.id ?? now.addTrack('audio');
  const clips = multicamClips(plan.cameras, pieces, sound, plan.stretch, { at: plan.at, videoTrackId: video, audioTrackId: audio, makeId: () => `clip-${Date.now()}-${Math.random().toString(16).slice(2, 10)}` });
  now.setClips([...now.clips, ...clips]);
  return { clips, standIns: pieces.filter((piece) => piece.standIn).length };
};
