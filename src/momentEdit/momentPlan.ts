/**
 * "Edit a moment" (plan 103, ADD-07): one change in a chosen part of a clip. Pure code: which part is sent, what the model is told, what it
 * costs, what is refused, and how the new part goes into the timeline between the untouched parts of the original clip.
 *
 * Model: Seedance 2.5 reference-to-video at fal with task "editing". fal documents one source video (`video_urls`, 1.8 to 30.2 s) and an
 * instruction that names it as @Video1. Its price with a video input is $0.0128 per 1,000 tokens at 480p and 720p and $0.0140 at 1080p;
 * tokens = height x width x (seconds in + seconds out) x 24 / 1024.
 */
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';
import { splitClipAt } from '../workspaces/edit-pro/editOps.ts';

export const MOMENT_MODEL = { label: 'Seedance 2.5 (video edit)', endpoint: 'bytedance/seedance-2.5/reference-to-video', /** Its own row in the price list: with a video input the price is lower. */ priceModel: 'bytedance/seedance-2.5/reference-to-video (video edit)', minSeconds: 2, maxSeconds: 30 } as const;

export type MomentSize = '480p' | '720p' | '1080p';
export const MOMENT_SIZES: MomentSize[] = ['720p', '480p', '1080p'];
/** Dollars for one second, in or out, in a 16:9 picture. The same number of pixels in other shapes costs the same. */
export const MOMENT_PER_SECOND: Record<MomentSize, number> = {
  '480p': ((864 * 480 * 24) / 1024 / 1000) * 0.0128,
  '720p': ((1280 * 720 * 24) / 1024 / 1000) * 0.0128,
  '1080p': ((1920 * 1080 * 24) / 1024 / 1000) * 0.014,
};
/** Seconds to bill (in and out together) in the unit of the price list, which is a second at 720p. */
export const momentUnits = (sentSeconds: number, size: MomentSize): number => 2 * sentSeconds * (MOMENT_PER_SECOND[size] / MOMENT_PER_SECOND['720p']);

export type MomentKind = 'light' | 'place' | 'angle' | 'remove-object' | 'remove-person' | 'other';
export const MOMENT_KINDS: Array<{ id: MomentKind; label: string; example: string }> = [
  { id: 'light', label: 'Light', example: 'Warm evening light from the left' },
  { id: 'place', label: 'Place', example: 'The street becomes a quiet beach' },
  { id: 'angle', label: 'Camera angle', example: 'Seen from a low angle, closer' },
  { id: 'remove-object', label: 'Remove an object', example: 'The red car on the right' },
  { id: 'remove-person', label: 'Remove a person', example: 'The man in the background' },
  { id: 'other', label: 'Something else', example: 'It starts to rain' },
];

/** Words that name a person: then the question "Who is in the video?" must be answered. English, Hindi and Gujarati. */
const PERSON = /(?<![\p{L}\p{M}])(person|people|man|men|woman|women|boy|girl|child|children|kid|kids|baby|actor|actress|speaker|presenter|singer|dancer|crowd|he|she|him|her|his|face|hair|beard|skin|body|clothes|clothing|shirt|dress|outfit|age|older|younger|smile|आदमी|औरत|महिला|पुरुष|लड़का|लड़की|बच्चा|बच्चे|व्यक्ति|लोग|चेहरा|बाल|कपड़े|માણસ|સ્ત્રી|પુરુષ|છોકરો|છોકરી|બાળક|વ્યક્તિ|લોકો|ચહેરો|વાળ|કપડાં)(?![\p{L}\p{M}])/iu;
export const changesPerson = (kind: MomentKind, instruction: string, ticked = false): boolean => ticked || kind === 'remove-person' || PERSON.test(instruction.normalize('NFC'));

const MARK = /water\s*-?\s*marks?|logos?\b|copyright (mark|notice|sign)|channel (bug|mark)|stock (mark|label)|वॉटरमार्क|वाटरमार्क|लोगो|વોટરમાર્ક|લોગો/iu;
const TAKE_AWAY = /\b(remove|delete|erase|hide|clean|clear|wipe|cover|blur|without|get rid|take (off|away|out))\b|हटा|मिटा|छिपा|છુપાવ|હટાવ|કાઢ|ભૂંસ/iu;
const FACE = /face\s*-?\s*swap|swap (the |his |her |their )?(face|head)s?|deep\s*-?fake|(replace|change|put|give|exchange)\b[^.]*\b(face|head)s?\b|look like\b|(चेहरा|चेहरे)[^।.]*(बदल|लगा)|(ચહેરો|ચહેરા)[^.]*(બદલ|લગાવ)/iu;

/** Why this change is not made. Empty when it is allowed. */
export const refusedChange = (kind: MomentKind, instruction: string): string => {
  const text = instruction.normalize('NFC');
  if (MARK.test(text) && (kind === 'remove-object' || TAKE_AWAY.test(text))) return 'Watermarks and logos are not removed here. Use a clip you have the rights to.';
  if (FACE.test(text)) return 'Faces are not swapped here. To put your own character in a clip, use Avatar, Swap character.';
  return '';
};

export const momentPrompt = (kind: MomentKind, instruction: string): string => {
  const text = instruction.trim().replace(/\s+/g, ' ').replace(/[.।]+$/, '');
  const change: Record<MomentKind, string> = {
    light: `Change only the light in @Video1: ${text}.`,
    place: `Change only the place around the people and objects in @Video1: ${text}.`,
    angle: `Show the same scene and the same action as @Video1 from another camera angle: ${text}.`,
    'remove-object': `Remove this from @Video1 and fill the space with what is behind it: ${text}.`,
    'remove-person': `Remove this person from @Video1 and fill the space with what is behind them: ${text}.`,
    other: `Edit @Video1 with this one change: ${text}.`,
  };
  const keep = kind === 'angle' ? 'Keep the people, their faces, clothes, movement and timing, the place and the light the same.' : 'Keep everything else exactly the same: people, faces, clothes, movement, timing, camera and framing.';
  return `${change[kind]} ${keep} Do not add text, captions or new cuts.`;
};

/** The request, with the names of fal's own page. The length and the shape follow the source video when the task is "editing". */
export const buildMomentInput = (input: { videoUrl: string; prompt: string; size: MomentSize }): Record<string, unknown> => ({
  prompt: input.prompt, task: 'editing', video_urls: [input.videoUrl], resolution: input.size, aspect_ratio: 'auto', duration: 'auto', generate_audio: false,
});

export type MomentPlan = {
  /** The chosen part on the timeline, on whole frames. */
  from: number;
  to: number;
  /** The chosen part in the original file. */
  start: number;
  seconds: number;
  /** What is sent: the chosen part with a handle on each side. */
  sendStart: number;
  sendSeconds: number;
  lead: number;
  problem: string;
};
const HANDLE_SECONDS = 1;
const speedOf = (clip: TimelineClip) => Math.max(0.05, clip.speed || 1);

export const clipIsUsable = (clip: TimelineClip | undefined, media: MediaItem | undefined, tracks: TimelineTrack[]): string => {
  if (!clip || !media) return 'Choose a clip on the timeline first.';
  if (media.type !== 'video' || clip.textConfig) return 'Only a video clip can be changed this way.';
  if (tracks.find((track) => track.id === clip.trackId)?.isLocked) return 'This track is locked. Unlock it first.';
  if (clip.speedRamp) return 'This clip has a speed ramp. Remove the ramp in the Inspector first.';
  return '';
};

export const planMoment = (clip: TimelineClip, from: number, to: number, fps: number, mediaSeconds: number): MomentPlan => {
  const frame = 1 / fps;
  const snap = (time: number) => Math.round(time * fps) / fps;
  let a = Math.max(clip.start, snap(from));
  let b = Math.min(clip.end, snap(to));
  // A rest of one frame is not worth a clip of its own.
  if (a - clip.start < 1.5 * frame) a = clip.start;
  if (clip.end - b < 1.5 * frame) b = clip.end;
  const speed = speedOf(clip);
  const start = (clip.sourceIn ?? 0) + (a - clip.start) * speed;
  const seconds = Math.max(0, (b - a) * speed);
  const length = Math.max(mediaSeconds || 0, start + seconds);
  let sendStart = Math.max(0, start - HANDLE_SECONDS);
  let sendEnd = Math.min(length, start + seconds + HANDLE_SECONDS);
  // The model needs 2 s: take more of the file on the sides when the part is short.
  if (sendEnd - sendStart < MOMENT_MODEL.minSeconds) { sendStart = Math.max(0, Math.min(sendStart, sendEnd - MOMENT_MODEL.minSeconds)); sendEnd = Math.min(length, Math.max(sendEnd, sendStart + MOMENT_MODEL.minSeconds)); }
  const sendSeconds = sendEnd - sendStart;
  const problem = b - a < 0.25 ? 'Choose at least a quarter of a second.'
    : sendSeconds < MOMENT_MODEL.minSeconds - 0.01 ? 'The whole video is shorter than 2 seconds. The model needs at least 2.'
      : sendSeconds > MOMENT_MODEL.maxSeconds + 0.01 ? `Choose a shorter part: with a second on each side the model takes ${MOMENT_MODEL.maxSeconds} s at most, and this is ${sendSeconds.toFixed(1)} s.` : '';
  return { from: a, to: b, start, seconds, sendStart, sendSeconds, lead: start - sendStart, problem };
};

/**
 * Puts the new part in the place of the chosen part: before it and after it the original clip goes on, from the original file. The clip may
 * have been moved or cut while the model worked, so the place is looked up again by its place in the file. Null when it is not there any more.
 */
export const putMoment = (clips: TimelineClip[], on: { clipId: string; mediaId: string; speed: number; start: number; seconds: number }, item: MediaItem, makeId: () => string): TimelineClip[] | null => {
  const holds = (clip: TimelineClip) => clip.mediaId === on.mediaId && !clip.speedRamp && !clip.textConfig && Math.abs(speedOf(clip) - on.speed) < 0.001
    && (clip.sourceIn ?? 0) <= on.start + 0.002 && (clip.sourceIn ?? 0) + (clip.end - clip.start) * on.speed >= on.start + on.seconds - 0.002;
  const clip = clips.find((entry) => entry.id === on.clipId && holds(entry));
  if (!clip) return null;
  const from = clip.start + (on.start - (clip.sourceIn ?? 0)) / on.speed;
  const to = from + on.seconds / on.speed;
  const parts: TimelineClip[] = [];
  let middle: TimelineClip = clip;
  const head = from - clip.start > 0.002 ? splitClipAt(middle, from, makeId()) : null;
  if (head) { parts.push({ ...head[0], transitionOut: undefined }); middle = head[1]; }
  const tail = middle.end - to > 0.002 ? splitClipAt(middle, to, makeId()) : null;
  if (tail) middle = { ...tail[0], transitionOut: undefined };
  parts.push({ ...middle, id: head || tail ? makeId() : clip.id, mediaId: item.id, sourceIn: 0, sourceOut: on.seconds, duration: on.seconds });
  if (tail) parts.push(tail[1]);
  // The first piece keeps the id of the clip, so a selection and links to it stay.
  if (parts[0].id !== clip.id) parts[0] = { ...parts[0], id: clip.id };
  return clips.flatMap((entry) => (entry === clip ? parts : [entry]));
};
