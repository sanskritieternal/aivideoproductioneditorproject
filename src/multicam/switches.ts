/** Multicam: which camera is seen when, and the ordinary timeline clips that come out of it. Times are on the shared clock of all cameras. */
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';

export const MIN_CAMERAS = 2;
export const MAX_CAMERAS = 6;

/** `offset` is the place on the shared clock where this file begins. */
export type Camera = { mediaId: string; name: string; offset: number; seconds: number };
export type Switch = { at: number; camera: number };
export type Piece = { camera: number; from: number; to: number; sourceIn: number; /** The camera chosen here has no picture at this time, so another one stands in. */ standIn?: boolean };
export type Stretch = { from: number; to: number };

const has = (camera: Camera, from: number, to: number): boolean => camera.offset <= from + 1e-4 && camera.offset + camera.seconds >= to - 1e-4;

/** The part of the clock that every camera has, or, when there is none, everything any camera has. */
export const sharedStretch = (cameras: Camera[]): Stretch & { all: boolean } => {
  const from = Math.max(...cameras.map((camera) => camera.offset));
  const to = Math.min(...cameras.map((camera) => camera.offset + camera.seconds));
  return to - from > 0.5 ? { from, to, all: true } : { ...fullStretch(cameras), all: false };
};
export const fullStretch = (cameras: Camera[]): Stretch => ({ from: Math.min(...cameras.map((camera) => camera.offset)), to: Math.max(...cameras.map((camera) => camera.offset + camera.seconds)) });

/** In order, one for each moment, and none that changes nothing. */
export const tidySwitches = (switches: Switch[]): Switch[] => {
  const sorted = [...switches].sort((a, b) => a.at - b.at);
  return sorted.filter((entry, i) => i + 1 === sorted.length || sorted[i + 1].at - entry.at > 1e-6).filter((entry, i, list) => i === 0 || list[i - 1].camera !== entry.camera);
};

/** Cut to a camera at a moment. A cut that lies closer than `near` is replaced, so a second press corrects the first. */
export const switchTo = (switches: Switch[], at: number, camera: number, near = 0.2): Switch[] => {
  const first = switches[0];
  return tidySwitches([...switches.filter((entry) => Math.abs(entry.at - at) > near || (entry === first && at > entry.at)), { at, camera }]);
};
export const cameraAt = (switches: Switch[], at: number): number => { let camera = switches[0]?.camera ?? 0; for (const entry of switches) if (entry.at <= at + 1e-6) camera = entry.camera; return camera; };

/** The film as pieces, cut on whole frames counted from its start. Where the chosen camera was not running, the first camera that was stands in. */
export const planPieces = (cameras: Camera[], switches: Switch[], stretch: Stretch, fps = 24): Piece[] => {
  const length = Math.floor((stretch.to - stretch.from) * fps + 1e-4);
  if (length < 1) return [];
  const onFrame = (time: number) => Math.max(0, Math.min(length, Math.round((time - stretch.from) * fps)));
  // Frames where something changes: a switch, or a camera that starts or stops.
  const edges = new Set([0, length]);
  switches.forEach((entry) => edges.add(onFrame(entry.at)));
  cameras.forEach((camera) => { edges.add(Math.max(0, Math.min(length, Math.ceil((camera.offset - stretch.from) * fps - 1e-4)))); edges.add(Math.max(0, Math.min(length, Math.floor((camera.offset + camera.seconds - stretch.from) * fps + 1e-4)))); });
  const marks = [...edges].sort((a, b) => a - b);
  const pieces: Piece[] = [];
  for (let i = 0; i + 1 < marks.length; i += 1) {
    const from = stretch.from + marks[i] / fps;
    const to = stretch.from + marks[i + 1] / fps;
    let chosen = switches[0]?.camera ?? 0;
    for (const entry of switches) if (onFrame(entry.at) <= marks[i]) chosen = entry.camera;
    let camera = chosen;
    if (!cameras[camera] || !has(cameras[camera], from, to)) camera = cameras.findIndex((entry) => has(entry, from, to));
    if (camera < 0) continue;
    const last = pieces[pieces.length - 1];
    const standIn = camera !== chosen;
    if (last && last.camera === camera && Math.abs(last.to - from) < 1e-6 && Boolean(last.standIn) === standIn) last.to = to;
    else pieces.push({ camera, from, to, sourceIn: Math.max(0, from - cameras[camera].offset), ...(standIn ? { standIn } : {}) });
  }
  return pieces;
};

export type SoundTrackSource = { mediaId: string; offset: number; seconds: number };

/** Ordinary clips: the pictures without their own sound, and one sound under all of them. `at` is where the film starts on the timeline. */
export const multicamClips = (cameras: Camera[], pieces: Piece[], sound: SoundTrackSource, stretch: Stretch, place: { at: number; videoTrackId: string; audioTrackId: string; makeId: () => string }): TimelineClip[] => {
  const clip = (mediaId: string, trackId: string, from: number, to: number, sourceIn: number, volume: number): TimelineClip => ({
    id: place.makeId(), mediaId, trackId, start: place.at + from - stretch.from, end: place.at + to - stretch.from, speed: 1, duration: to - from, sourceIn, sourceOut: sourceIn + to - from, effect: null, volume,
  });
  const out = pieces.map((piece) => clip(cameras[piece.camera].mediaId, place.videoTrackId, piece.from, piece.to, piece.sourceIn, 0));
  const from = Math.max(stretch.from, sound.offset);
  const to = Math.min(stretch.to, sound.offset + sound.seconds);
  if (to - from > 0.05) out.push(clip(sound.mediaId, place.audioTrackId, from, to, from - sound.offset, 1));
  return out;
};

/** A track of this kind with nothing on it in this part of the timeline. */
export const freeTrack = (tracks: TimelineTrack[], clips: TimelineClip[], type: 'video' | 'audio', from: number, to: number): TimelineTrack | undefined =>
  tracks.find((track) => track.type === type && !track.isLocked && !clips.some((clip) => clip.trackId === track.id && clip.end > from + 0.001 && clip.start < to - 0.001));

/** Why these clips cannot be a multicam, in words. Empty when they can. */
export const cameraProblem = (items: MediaItem[]): string => {
  const videos = items.filter((item) => item.type === 'video');
  if (videos.length < MIN_CAMERAS) return 'Choose at least 2 videos of the same event.';
  if (videos.length > MAX_CAMERAS) return `Choose no more than ${MAX_CAMERAS} videos.`;
  if (new Set(items.map((item) => item.id)).size !== items.length) return 'The same video is chosen twice.';
  return '';
};
