// Puts the cue plan on the Timeline: finds where each shot's clip sits, places generated
// music and sound effects on free audio tracks, and sets planned transitions on the clips.
// Works through the same context the tool modules use, so the page and the agent tools agree.

import type { MediaItem, ShotPrompt, TimelineClip, TimelineTrack, TransitionType } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import type { ShotSpan, TransitionAssignment } from './cuePlan';

const sameFile = (a?: string | null, b?: string | null) => {
  if (!a || !b) return false;
  if (a === b) return true;
  const tail = (value: string) => decodeURIComponent(value.split('?')[0].split('#')[0]).replace(/\\/g, '/').split('/').pop() || '';
  const left = tail(a);
  return Boolean(left) && left === tail(b);
};

/**
 * The timeline clip that plays a shot's video. Matched first by the video file; a project that was saved and
 * reopened keeps its clips under copied file names, so the media item's name ("Shot 7: 007 / S03-02 …") is the fallback.
 */
export const clipForShot = (state: ReturnType<StudioToolContext['getState']>, shot: Pick<ShotPrompt, 'videoUrl'> & { shot?: number }): TimelineClip | undefined => {
  if (!shot.videoUrl) return undefined;
  const named = typeof shot.shot === 'number' ? new RegExp(`^Shot\\s+${shot.shot}(?![0-9])\\s*[:\\s]`, 'i') : null;
  const media = state.mediaItems.find((item) => item.type === 'video' && sameFile(item.url, shot.videoUrl))
    || (named ? state.mediaItems.find((item) => item.type === 'video' && named.test(item.name || '')) : undefined);
  if (!media) return undefined;
  const videoTrackIds = new Set(state.timelineTracks.filter((track) => track.type === 'video').map((track) => track.id));
  return state.timelineClips.find((clip) => clip.mediaId === media.id && videoTrackIds.has(clip.trackId));
};

export const shotSpans = (state: ReturnType<StudioToolContext['getState']>, shots: Array<Pick<ShotPrompt, 'shot' | 'videoUrl'>>): Map<number, ShotSpan> => {
  const spans = new Map<number, ShotSpan>();
  for (const shot of shots) {
    const clip = clipForShot(state, shot);
    if (clip) spans.set(shot.shot, { start: clip.start, end: clip.end });
  }
  return spans;
};

export type PlacedSound = { media: MediaItem; start: number; kind: 'music' | 'sfx' | 'voice'; /** Seconds the sound should fill. */ cover?: number };

const MUSIC_VOLUME = 0.3;
const SFX_VOLUME = 0.6;
const VOICE_VOLUME = 1;
const overlaps = (clips: TimelineClip[], trackId: string, start: number, end: number) =>
  clips.some((clip) => clip.trackId === trackId && clip.end > start + 0.001 && clip.start < end - 0.001);

/** Adds the sounds to the project and places each on an audio track that is free at that time. */
export const placeSounds = (ctx: StudioToolContext, sounds: PlacedSound[], options: { musicVolume?: number } = {}): { placed: number; tracksAdded: number } => {
  if (!sounds.length) return { placed: 0, tracksAdded: 0 };
  let tracks: TimelineTrack[] = [...ctx.getState().timelineTracks];
  const clips: TimelineClip[] = [...ctx.getState().timelineClips];
  const created: TimelineClip[] = [];
  let tracksAdded = 0;
  const stamp = Date.now().toString(36);

  sounds.forEach((sound, index) => {
    const own = Math.max(0.5, sound.media.duration || 5);
    const start = Math.max(0, sound.start);
    // With `cover`, a piece that is too long is cut there, and music that is too short is repeated up to there.
    const total = sound.cover && sound.cover > 0 ? (sound.kind === 'music' ? sound.cover : Math.min(own, sound.cover)) : own;
    const end = start + total;
    const audio = tracks.filter((track) => track.type === 'audio' && !track.isLocked);
    let track = audio.find((candidate) => !overlaps([...clips, ...created], candidate.id, start, end));
    if (!track) {
      const count = tracks.filter((entry) => entry.type === 'audio').length + 1;
      track = { id: `audio-${stamp}-${count}`, name: `A${count}`, type: 'audio', isLocked: false, isMuted: false } as TimelineTrack;
      tracks = [...tracks, track];
      tracksAdded += 1;
    }
    for (let at = 0, part = 0; total - at > 0.05; at += own, part += 1) { const length = Math.min(own, total - at); created.push({
      id: `cue-${sound.kind}-${stamp}-${index}${part ? `-${part + 1}` : ''}`, mediaId: sound.media.id, trackId: track.id,
      start: start + at, end: start + at + length, duration: length, speed: 1, sourceIn: 0, sourceOut: length,
      volume: sound.kind === 'music' ? (typeof options.musicVolume === 'number' && options.musicVolume >= 0 && options.musicVolume <= 1 ? options.musicVolume : MUSIC_VOLUME) : sound.kind === 'voice' ? VOICE_VOLUME : SFX_VOLUME, effect: null,
    }); }
  });

  for (const sound of sounds) ctx.actions.addMediaItem({ ...sound.media, generatedBy: sound.media.generatedBy || (sound.kind === 'music' ? 'Cue plan music' : sound.kind === 'voice' ? 'Narrator voiceover' : 'Cue plan sound effect') });
  if (tracksAdded) ctx.actions.setTimelineTracks(tracks);
  ctx.actions.setTimelineClips([...clips, ...created]);
  return { placed: created.length, tracksAdded };
};

/** Sets the planned transition on the clip of each shot. Returns the shots that have no clip yet. */
export const applyPlannedTransitions = (ctx: StudioToolContext, shots: Array<Pick<ShotPrompt, 'shot' | 'videoUrl'>>, assignments: TransitionAssignment[]): { applied: number; noClip: number[] } => {
  const state = ctx.getState();
  const byClip = new Map<string, TransitionAssignment>();
  const noClip: number[] = [];
  for (const assignment of assignments) {
    const shot = shots.find((entry) => entry.shot === assignment.shot);
    const clip = shot ? clipForShot(state, shot) : undefined;
    if (!clip) { noClip.push(assignment.shot); continue; }
    byClip.set(clip.id, assignment);
  }
  if (byClip.size === 0) return { applied: 0, noClip };
  ctx.actions.setTimelineClips(state.timelineClips.map((clip) => {
    const assignment = byClip.get(clip.id);
    return assignment ? { ...clip, transitionOut: { type: assignment.type as unknown as TransitionType, duration: assignment.duration } } : clip;
  }));
  return { applied: byClip.size, noClip };
};

export type PlacedCard = { text: string; start: number; duration: number; style: { font: string; size: number; color: string } };

/** Draws each card's words as a text clip on a video track that is free at that time, held for the whole shot. */
export const placeTextCards = (ctx: StudioToolContext, cards: PlacedCard[], makeMedia: (name: string, duration: number) => MediaItem): { placed: number; tracksAdded: number } => {
  if (!cards.length) return { placed: 0, tracksAdded: 0 };
  let tracks: TimelineTrack[] = [...ctx.getState().timelineTracks];
  const clips: TimelineClip[] = [...ctx.getState().timelineClips];
  const created: TimelineClip[] = [];
  const media: MediaItem[] = [];
  let tracksAdded = 0;
  const stamp = Date.now().toString(36);

  cards.forEach((card, index) => {
    const start = Math.max(0, card.start);
    const end = start + card.duration;
    // Titles sit above the picture: prefer the topmost video track that is free for this time.
    const free = [...tracks].filter((track) => track.type === 'video' && !track.isLocked).reverse()
      .find((track) => !overlaps([...clips, ...created], track.id, start, end));
    let track = free;
    if (!track) {
      const count = tracks.filter((entry) => entry.type === 'video').length + 1;
      track = { id: `video-${stamp}-${count}`, name: `V${count}`, type: 'video', isLocked: false, isMuted: false } as TimelineTrack;
      tracks = [...tracks, track];
      tracksAdded += 1;
    }
    const item = makeMedia(`${card.text.slice(0, 24)} Title`, card.duration);
    media.push(item);
    created.push({
      id: `card-${stamp}-${index}`, mediaId: item.id, trackId: track.id,
      start, end, duration: card.duration, speed: 1, sourceIn: 0, sourceOut: card.duration, effect: null,
      textConfig: { content: card.text, font: card.style.font, size: card.style.size, color: card.style.color, position: 'center' },
    } as TimelineClip);
  });

  for (const item of media) ctx.actions.addMediaItem(item);
  if (tracksAdded) ctx.actions.setTimelineTracks(tracks);
  ctx.actions.setTimelineClips([...clips, ...created]);
  return { placed: created.length, tracksAdded };
};

/**
 * Appends clips one after another on the first unlocked track of their kind, after what is already
 * there (a video track for video and images, an audio track for audio). Adds a track when none is free.
 */
export const appendClipsInOrder = (ctx: StudioToolContext, items: MediaItem[], fallbackSeconds = 5): { placed: number; start: number; end: number } => {
  if (!items.length) return { placed: 0, start: 0, end: 0 };
  const state = ctx.getState();
  let tracks: TimelineTrack[] = [...state.timelineTracks];
  const kind: TimelineTrack['type'] = items[0].type === 'audio' ? 'audio' : 'video';
  let track = tracks.find((entry) => entry.type === kind && !entry.isLocked);
  if (!track) {
    const count = tracks.filter((entry) => entry.type === kind).length + 1;
    track = { id: `${kind}-${Date.now().toString(36)}-${count}`, name: `${kind === 'audio' ? 'A' : 'V'}${count}`, type: kind, isLocked: false, isMuted: false } as TimelineTrack;
    tracks = [...tracks, track];
    ctx.actions.setTimelineTracks(tracks);
  }
  const trackId = track.id;
  const first = Math.max(0, ...state.timelineClips.filter((clip) => clip.trackId === trackId).map((clip) => clip.end));
  const stamp = Date.now().toString(36);
  let at = first;
  const created: TimelineClip[] = items.map((item, index) => {
    if (!ctx.getState().mediaItems.some((media) => media.id === item.id)) ctx.actions.addMediaItem(item);
    const length = Math.max(0.5, item.duration || fallbackSeconds);
    const clip: TimelineClip = { id: `clip-${stamp}-${index}`, mediaId: item.id, trackId, start: at, end: at + length, duration: length, speed: 1, sourceIn: 0, sourceOut: length, effect: null };
    at += length;
    return clip;
  });
  ctx.actions.setTimelineClips([...ctx.getState().timelineClips, ...created]);
  return { placed: created.length, start: first, end: at };
};

export type PlacedLine = {
  media: MediaItem;
  start: number;
  /** The speaker's name: the clip goes on the audio track with this name. */
  track: string;
  /** The clip's own length in seconds (default: its media length). On the Timeline it takes length / speed. */
  length?: number;
  /** Seconds of the media the clip begins after (default 0): a line whose quiet start is cut (voiceTrim.ts) begins at its first sound. */
  sourceIn?: number;
  /** Playback speed, 1 = as spoken (a dub line sped up to fit). Default 1. The pitch is kept on export. */
  speed?: number;
  /** Playback volume, 0 to 1 (default 1). */
  volume?: number;
};

/** The speaker's track: named exactly like the speaker, or "Name 2", "Name 3" and so on. */
const trackFamily = (label: string, name?: string) => {
  const value = name || '';
  if (value === label) return true;
  if (!value.startsWith(`${label} `)) return false;
  const rest = value.slice(label.length + 1);
  return rest.length > 0 && [...rest].every((ch) => ch >= '0' && ch <= '9');
};

/**
 * Puts each line of a dialogue on the audio track named after its speaker ("Ravi", "Meera"): a track with that name is
 * used when it is free for the line, otherwise a new one is added ("Ravi 2" when "Ravi" is taken). A speaker's lines
 * never overlap each other, so moving one clip leaves the others alone. Locked tracks are never used.
 */
export const placeDialogue = (
  ctx: StudioToolContext,
  lines: PlacedLine[],
  /** Changes the clips already on the Timeline in the same write as the new ones (for example the original sound of a dubbed clip). */
  options: { adjust?: (clips: TimelineClip[]) => TimelineClip[] } = {},
): { placed: number; tracksAdded: number; tracks: string[]; clipIds: string[] } => {
  if (!lines.length) return { placed: 0, tracksAdded: 0, tracks: [], clipIds: [] };
  const state = ctx.getState();
  let tracks: TimelineTrack[] = [...state.timelineTracks];
  // The adjustment comes first, so tracks are chosen as they will be (a clip that is being replaced no longer takes up room).
  const clips: TimelineClip[] = options.adjust ? options.adjust([...state.timelineClips]) : [...state.timelineClips];
  const created: TimelineClip[] = [];
  const used: string[] = [];
  let tracksAdded = 0;
  const stamp = Date.now().toString(36);

  lines.forEach((line, index) => {
    const source = Math.max(0.05, line.length ?? (line.media.duration || 5));
    const speed = Number.isFinite(line.speed) && (line.speed as number) > 0 ? Math.min(4, Math.max(0.25, line.speed as number)) : 1;
    const length = source / speed;
    const start = Math.max(0, line.start);
    const end = start + length;
    const sourceIn = Number.isFinite(line.sourceIn) && (line.sourceIn as number) > 0 ? (line.sourceIn as number) : 0;
    let track = tracks.find((candidate) => candidate.type === 'audio' && !candidate.isLocked && trackFamily(line.track, candidate.name) && !overlaps([...clips, ...created], candidate.id, start, end));
    if (!track) {
      const taken = new Set(tracks.map((entry) => entry.name));
      let name = line.track;
      for (let n = 2; taken.has(name); n += 1) name = `${line.track} ${n}`;
      const count = tracks.filter((entry) => entry.type === 'audio').length + 1;
      track = { id: `audio-${stamp}-${count}`, name, type: 'audio', isLocked: false, isMuted: false } as TimelineTrack;
      tracks = [...tracks, track];
      tracksAdded += 1;
    }
    if (!used.includes(track.name || line.track)) used.push(track.name || line.track);
    created.push({
      id: `dlg-${stamp}-${index}`, mediaId: line.media.id, trackId: track.id,
      start, end, duration: source, speed, sourceIn, sourceOut: sourceIn + source,
      volume: Math.max(0, Math.min(1, line.volume ?? VOICE_VOLUME)), effect: null,
    });
  });

  for (const line of lines) {
    if (!state.mediaItems.some((item) => item.id === line.media.id)) ctx.actions.addMediaItem({ ...line.media, generatedBy: line.media.generatedBy || 'Dialogue voice' });
  }
  if (tracksAdded) ctx.actions.setTimelineTracks(tracks);
  ctx.actions.setTimelineClips([...clips, ...created]);
  return { placed: created.length, tracksAdded, tracks: used, clipIds: created.map((clip) => clip.id) };
};
