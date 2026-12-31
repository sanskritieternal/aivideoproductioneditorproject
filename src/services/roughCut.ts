// Assemble rough cut: scenes (clip + narration + text) become a first edit on the Timeline in one step.
// Each scene lasts as long as its narration (plus a short pause), or as long as its clip when it has no
// narration. A clip longer than its scene is trimmed; a shorter one is slowed down, never below half speed.
// Subtitles follow the narration's own word times when it has them (Edge voices, or a clip that was
// transcribed); otherwise they are timed across the narration in proportion to their length. A music bed
// runs under the whole cut at a low level. Nothing already on the Timeline is moved or covered: the cut
// starts after it.
import type { MediaItem, TimelineClip, TimelineTrack, TransitionType } from '../types';
import { buildCues, clipWords } from './voiceTiming.ts';
import { shownText } from './voiceScript.ts';
import { duckKeyframes, fadeKeyframes, mergeVolumeKeyframes, type Window } from './voiceDuck.ts';
import type { StoryBible } from '../types';

// TransitionType.CROSS_FADE; the value is used directly so this file also runs under node's test runner.
const CROSS_FADE = 'Cross Fade' as TransitionType;
import type { StudioToolContext } from '../mcp/toolModules';

export type RoughCutScene = {
  label: string;
  text: string;
  video?: MediaItem | null;
  voice?: MediaItem | null;
};

export type RoughCutOptions = {
  clips: boolean;
  voice: boolean;
  subtitles: boolean;
  music?: MediaItem | null;
  /** Seconds of cross-fade between scenes; 0 for straight cuts. */
  crossFade: number;
  /** Pause after each line of narration, in seconds. */
  pause?: number;
  /** Clip length assumed when a clip has no known duration. */
  fallbackSeconds?: number;
  /** Music level (0–1) under the narration; 0.25 for a steady bed, 0.5 between the lines when the music dips (`duckMusic`). */
  musicVolume?: number;
  /** The music drops under each narration line (a short fade down and up, `duckKeyframes`) and is louder between them. */
  duckMusic?: boolean;
  /** Seconds the music fades in at the start of the cut and out at its end (Project Setup, musicMix). */
  musicFadeIn?: number;
  musicFadeOut?: number;
};

export type PlannedSubtitle = { start: number; end: number; text: string };

export type PlannedScene = {
  index: number;
  label: string;
  start: number;
  length: number;
  video?: { media: MediaItem; speed: number; sourceOut: number; timelineLength: number; /** Repeats of the clip, after the first copy, that cover a scene the clip cannot stretch to fill. */ repeats?: Array<{ offset: number; length: number; sourceOut: number }> };
  voice?: { media: MediaItem; start: number; length: number };
  subtitles: PlannedSubtitle[];
  /** "voice": timed by the narration's word times. "text": spread over the narration by text length. */
  subtitleTiming?: 'voice' | 'text';
};

export type RoughCutPlan = { start: number; end: number; scenes: PlannedScene[]; warnings: string[] };

/** The slowest a clip is played to cover a longer narration (half speed). */
export const ROUGH_CUT_MIN_SPEED = 0.5;
/** The pause kept after each narration. */
export const ROUGH_CUT_PAUSE = 0.4;
const MIN_SPEED = ROUGH_CUT_MIN_SPEED;
const round = (value: number) => Math.round(value * 1000) / 1000;

/** Splits narration into subtitle lines of about `maxChars`, preferring sentence and comma breaks. */
export const subtitleLines = (text: string, maxChars = 42): string[] => {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && next.length > maxChars) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
    // Break after a sentence end once the line has some length, so lines follow the speech.
    if (/[.!?।。]["')\]]*$/.test(word) && current.length >= maxChars * 0.45) {
      lines.push(current);
      current = '';
    }
  }
  if (current) lines.push(current);
  return lines;
};

/** Times subtitle lines across [start, start + length] in proportion to their character count. */
export const timeSubtitles = (lines: string[], start: number, length: number): PlannedSubtitle[] => {
  const total = lines.reduce((sum, line) => sum + Math.max(1, line.length), 0);
  let at = start;
  return lines.map((line, index) => {
    const share = index === lines.length - 1 ? start + length - at : (length * Math.max(1, line.length)) / total;
    const entry = { start: round(at), end: round(at + share), text: line };
    at += share;
    return entry;
  });
};

/** Subtitles that follow the voice: the narration's word times lined up with the written text, starting at `start`. */
export const voiceSubtitles = (text: string, voice: MediaItem, start: number): PlannedSubtitle[] =>
  buildCues(clipWords(text, voice).words).map((cue) => ({ start: round(start + cue.start), end: round(start + cue.end), text: cue.text }));

/** Works out where every piece goes. Pure: no Timeline changes. */
export const planRoughCut = (scenes: RoughCutScene[], options: RoughCutOptions, timelineStart = 0): RoughCutPlan => {
  const pause = options.pause ?? ROUGH_CUT_PAUSE;
  const fallback = options.fallbackSeconds ?? 8;
  const warnings: string[] = [];
  const planned: PlannedScene[] = [];
  let at = timelineStart;

  scenes.forEach((scene, index) => {
    const video = options.clips && scene.video ? scene.video : null;
    const voice = options.voice && scene.voice ? scene.voice : null;
    const clipLength = video ? (video.duration && video.duration > 0 ? video.duration : fallback) : 0;
    const voiceLength = voice ? (voice.duration && voice.duration > 0 ? voice.duration : 0) : 0;
    if (voice && !voiceLength) warnings.push(`${scene.label}: the narration has no known length, so the scene uses the clip length.`);
    const length = voiceLength ? voiceLength + pause : clipLength || (scene.text.trim() ? Math.max(2, scene.text.trim().split(/\s+/).length / 2.5) : 0);
    if (!length) { warnings.push(`${scene.label}: nothing to place (no clip and no narration), skipped.`); return; }
    if (options.clips && !scene.video) warnings.push(`${scene.label}: no filmed clip yet; the scene is left empty on the picture track.`);

    const entry: PlannedScene = { index, label: scene.label, start: round(at), length: round(length), subtitles: [] };
    if (video) {
      if (clipLength >= length) {
        entry.video = { media: video, speed: 1, sourceOut: round(length), timelineLength: round(length) };
      } else {
        const speed = Math.max(MIN_SPEED, clipLength / length);
        const timelineLength = clipLength / speed;
        entry.video = { media: video, speed: round(speed), sourceOut: round(clipLength), timelineLength: round(timelineLength) };
        if (timelineLength < length - 0.05) {
          // Slowing is not enough: play the clip again (same speed) until the scene is covered; the last copy is cut short.
          const repeats: Array<{ offset: number; length: number; sourceOut: number }> = [];
          let covered = timelineLength;
          while (covered < length - 0.01 && repeats.length < 20) {
            const piece = Math.min(timelineLength, length - covered);
            repeats.push({ offset: round(covered), length: round(piece), sourceOut: round(piece * speed) });
            covered += piece;
          }
          entry.video.repeats = repeats;
          warnings.push(`${scene.label}: the narration is ${length.toFixed(1)} s but the ${clipLength.toFixed(1)} s clip only stretches to ${timelineLength.toFixed(1)} s at half speed, so it plays ${repeats.length + 1} times to cover the scene. Film a longer clip or split the scene for a better result.`);
        }
      }
    }
    if (voice && voiceLength) entry.voice = { media: voice, start: round(at), length: round(voiceLength) };
    // Subtitles show the text without directives: [pause 1s] is not subtitle text, and [[NPX|N P X]] shows NPX.
    const shownLine = shownText(scene.text);
    if (options.subtitles && shownLine.trim()) {
      const followVoice = Boolean(voice && voiceLength && voice.wordTimings?.length);
      entry.subtitles = followVoice ? voiceSubtitles(shownLine, voice!, at) : timeSubtitles(subtitleLines(shownLine), at, voiceLength || length);
      entry.subtitleTiming = followVoice ? 'voice' : 'text';
    }
    planned.push(entry);
    at += length;
  });

  return { start: round(timelineStart), end: round(at), scenes: planned, warnings };
};

const overlaps = (clips: TimelineClip[], trackId: string, start: number, end: number) =>
  clips.some((clip) => clip.trackId === trackId && clip.end > start + 0.001 && clip.start < end - 0.001);

/** End of everything already on the Timeline; a new cut starts there. */
/**
 * A library item for a shot's filmed clip, for a clip the library does not hold yet (a project that was reopened keeps
 * the clip file on the shot but not a library item). The length is measured afterwards by withMeasuredDurations.
 * `sourceUrl` is the saved file of a clip still held as video data.
 */
export const shotClipMedia = (shot: { shot: number; shotId?: string; videoUrl?: string | null; description?: string; aiChange?: MediaItem['aiChange'] }, sourceUrl?: string): MediaItem | null => {
  if (!shot.videoUrl) return null;
  return {
    id: `video-shot-${shot.shot}-${Date.now()}${shot.shotId ? `~${shot.shotId}` : ''}`,
    name: `Shot ${shot.shot}: ${String(shot.description || '').slice(0, 20)}...`,
    type: 'video',
    url: shot.videoUrl,
    ...(sourceUrl ? { sourceUrl } : {}),
    source: 'generated',
    duration: 0,
    ...(shot.aiChange ? { aiChange: shot.aiChange } : {}),
  } as MediaItem;
};

export const timelineEnd = (clips: TimelineClip[]) => Math.max(0, ...clips.map((clip) => clip.end));

export type ApplyResult = { placed: { video: number; voice: number; subtitles: number; music: number }; start: number; end: number; tracksAdded: number; warnings: string[]; /** The music bed has dips under the narration. */ musicDucked?: boolean };

/**
 * Places a plan on the Timeline through the studio context. `makeTextMedia` creates the transparent image
 * that text clips sit on (the page draws it on a canvas).
 */
export const applyRoughCut = (
  ctx: StudioToolContext,
  plan: RoughCutPlan,
  options: RoughCutOptions,
  makeTextMedia: (name: string, duration: number) => MediaItem,
): ApplyResult => {
  const state = ctx.getState();
  let tracks: TimelineTrack[] = [...state.timelineTracks];
  const existing: TimelineClip[] = [...state.timelineClips];
  const created: TimelineClip[] = [];
  const known = new Set(state.mediaItems.map((item) => item.id));
  const addMedia = (item: MediaItem) => { if (!known.has(item.id)) { ctx.actions.addMediaItem(item); known.add(item.id); } };
  let tracksAdded = 0;
  const stamp = Date.now().toString(36);
  let counter = 0;
  const nextId = (kind: string) => `rough-${kind}-${stamp}-${counter++}`;

  /** A track of `type` free over the whole cut, never one of `avoid`; a new one is added at the top when none is free. */
  const freeTrack = (type: 'video' | 'audio', avoid: string[] = []) => {
    const found = tracks.find((track) => track.type === type && !track.isLocked && !avoid.includes(track.id) && !overlaps([...existing, ...created], track.id, plan.start, plan.end));
    if (found) return found;
    const count = tracks.filter((track) => track.type === type).length + 1;
    const track = { id: `${type}-${stamp}-${count}`, name: `${type === 'video' ? 'V' : 'A'}${count}`, type, isLocked: false, isMuted: false } as TimelineTrack;
    tracks = [...tracks, track];
    tracksAdded += 1;
    return track;
  };

  const placed = { video: 0, voice: 0, subtitles: 0, music: 0 };
  let musicDucked = false;
  const videoScenes = plan.scenes.filter((scene) => scene.video);
  if (videoScenes.length) {
    const track = freeTrack('video');
    videoScenes.forEach((scene, index) => {
      const video = scene.video!;
      addMedia(video.media);
      const isLast = index === videoScenes.length - 1;
      const next = videoScenes[index + 1];
      // A cross-fade only joins scenes that touch; there is nothing to fade into across a gap.
      const covered = video.repeats?.length ? scene.length : video.timelineLength;
      const touches = next && Math.abs(scene.start + covered - next.start) < 0.05;
      const repeats = video.repeats || [];
      created.push({
        id: nextId('video'), mediaId: video.media.id, trackId: track.id,
        start: scene.start, end: round(scene.start + video.timelineLength), duration: video.sourceOut,
        speed: video.speed, sourceIn: 0, sourceOut: video.sourceOut, effect: null,
        ...(options.crossFade > 0 && !isLast && touches && !repeats.length ? { transitionOut: { type: CROSS_FADE, duration: Math.min(options.crossFade, video.timelineLength / 2) } } : {}),
      });
      repeats.forEach((repeat, at) => {
        const last = at === repeats.length - 1;
        created.push({
          id: nextId('video'), mediaId: video.media.id, trackId: track.id,
          start: round(scene.start + repeat.offset), end: round(scene.start + repeat.offset + repeat.length), duration: repeat.sourceOut,
          speed: video.speed, sourceIn: 0, sourceOut: repeat.sourceOut, effect: null,
          ...(options.crossFade > 0 && !isLast && touches && last ? { transitionOut: { type: CROSS_FADE, duration: Math.min(options.crossFade, repeat.length / 2) } } : {}),
        });
      });
      placed.video += 1;
    });
  }

  const voiceScenes = plan.scenes.filter((scene) => scene.voice);
  const voiceTrack = voiceScenes.length ? freeTrack('audio') : null;
  voiceScenes.forEach((scene) => {
    const voice = scene.voice!;
    addMedia(voice.media);
    created.push({
      id: nextId('voice'), mediaId: voice.media.id, trackId: voiceTrack!.id,
      start: voice.start, end: round(voice.start + voice.length), duration: voice.length,
      speed: 1, sourceIn: 0, sourceOut: voice.length, volume: 1, effect: null,
    });
    placed.voice += 1;
  });

  const subtitleScenes = plan.scenes.filter((scene) => scene.subtitles.length);
  if (subtitleScenes.length) {
    const used = created.filter((clip) => tracks.find((track) => track.id === clip.trackId)?.type === 'video').map((clip) => clip.trackId);
    const track = freeTrack('video', used);
    const textMedia = makeTextMedia('Rough cut subtitles', plan.end - plan.start);
    addMedia(textMedia);
    subtitleScenes.forEach((scene) => scene.subtitles.forEach((line) => {
      const length = Math.max(0.3, line.end - line.start);
      created.push({
        id: nextId('subtitle'), mediaId: textMedia.id, trackId: track.id,
        start: line.start, end: round(line.start + length), duration: length, speed: 1, sourceIn: 0, sourceOut: length, effect: null,
        textConfig: {
          content: line.text, font: 'Arial', size: 40, color: '#F8FAFC', position: 'bottom-center', autoContrast: true, motionPreset: null,
          background: { enabled: true, color: '#020617', opacity: 0.72, paddingX: 20, paddingY: 10, radius: 18, style: 'plate' },
        },
      });
      placed.subtitles += 1;
    }));
  }

  if (options.music && plan.end > plan.start) {
    const music = options.music;
    addMedia(music);
    const avoid = voiceTrack ? [voiceTrack.id] : [];
    const track = freeTrack('audio', avoid);
    const length = music.duration && music.duration > 0.5 ? music.duration : plan.end - plan.start;
    // Where the narrator speaks, in Timeline seconds: the music dips there when asked to.
    const speaking: Window[] = options.duckMusic ? plan.scenes.filter((scene) => scene.voice).map((scene) => ({ start: scene.voice!.start, end: scene.voice!.start + scene.voice!.length })) : [];
    const base = options.musicVolume ?? (options.duckMusic ? 0.5 : 0.25);
    // Repeat the bed until the cut ends; the last piece is trimmed.
    for (let at = plan.start; at < plan.end - 0.05; at += length) {
      const piece = Math.min(length, plan.end - at);
      const clip: TimelineClip = {
        id: nextId('music'), mediaId: music.id, trackId: track.id,
        start: round(at), end: round(at + piece), duration: round(piece), speed: 1, sourceIn: 0, sourceOut: round(piece),
        volume: base, effect: null,
      };
      const duck = speaking.length ? duckKeyframes(speaking, clip, { base }) : [];
      if (duck.length) musicDucked = true;
      const fades = fadeKeyframes(clip, { base, fadeIn: at === plan.start ? options.musicFadeIn : 0, fadeOut: at + piece >= plan.end - 0.05 ? options.musicFadeOut : 0 });
      const frames = mergeVolumeKeyframes(duck, fades);
      if (frames.length) clip.keyframes = frames;
      created.push(clip);
      placed.music += 1;
    }
  }

  if (tracksAdded) ctx.actions.setTimelineTracks(tracks);
  ctx.actions.setTimelineClips([...existing, ...created]);
  return { placed, start: plan.start, end: plan.end, tracksAdded, warnings: plan.warnings, ...(musicDucked ? { musicDucked } : {}) };
};

/** One-line summary for a notice. */
export const describeResult = (result: ApplyResult) => {
  const parts = [
    result.placed.video && `${result.placed.video} clip${result.placed.video === 1 ? '' : 's'}`,
    result.placed.voice && `${result.placed.voice} narration line${result.placed.voice === 1 ? '' : 's'}`,
    result.placed.subtitles && `${result.placed.subtitles} subtitle${result.placed.subtitles === 1 ? '' : 's'}`,
    result.placed.music && (result.musicDucked ? 'a music bed that dips under the narration' : 'a music bed'),
  ].filter(Boolean);
  const minutes = Math.floor((result.end - result.start) / 60);
  const seconds = Math.round((result.end - result.start) % 60);
  return `Rough cut placed from ${Math.round(result.start)} s: ${parts.join(', ') || 'nothing'} (${minutes ? `${minutes} min ` : ''}${seconds} s).`;
};

/** The transparent full-frame image that subtitle text clips sit on (browser only). */
export const makeTransparentTextMedia = (name: string, duration: number): MediaItem => {
  const canvas = document.createElement('canvas');
  canvas.width = 1920;
  canvas.height = 1080;
  return {
    id: `text-overlay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name, type: 'image', url: canvas.toDataURL('image/png'), source: 'generated', duration, generatedBy: 'Rough cut subtitles',
  };
};

/**
 * Replaces recorded lengths with measured ones. Imported clips are sometimes stored with a placeholder
 * length (5 s), which would make Assemble trim or slow them wrongly. `measure` returns seconds, or throws.
 */
export const withMeasuredDurations = async (scenes: RoughCutScene[], measure: (url: string) => Promise<number>, timeoutMs = 8000): Promise<RoughCutScene[]> => {
  const cache = new Map<string, Promise<number | null>>();
  const measured = (url: string) => {
    if (!cache.has(url)) {
      cache.set(url, Promise.race([
        measure(url).then((seconds) => (Number.isFinite(seconds) && seconds > 0 ? seconds : null)).catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
      ]));
    }
    return cache.get(url)!;
  };
  const fix = async (item?: MediaItem | null) => {
    if (!item?.url) return item;
    const seconds = await measured(item.url);
    return seconds && Math.abs(seconds - (item.duration || 0)) > 0.1 ? { ...item, duration: Math.round(seconds * 1000) / 1000 } : item;
  };
  return Promise.all(scenes.map(async (scene) => ({ ...scene, video: await fix(scene.video), voice: await fix(scene.voice) })));
};

/** The rough cut's music options from the project's mix (Project Setup). With nothing set the music dips under the narration, as before. */
export const musicMixOptions = (mix: StoryBible['musicMix'] | undefined): Pick<RoughCutOptions, 'duckMusic' | 'musicVolume' | 'musicFadeIn' | 'musicFadeOut'> => {
  const clamp = (value: unknown, max: number) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.min(max, value) : undefined);
  return {
    duckMusic: mix?.duck ?? true,
    ...(clamp(mix?.volume, 1) !== undefined ? { musicVolume: clamp(mix?.volume, 1) } : {}),
    ...(clamp(mix?.fadeInSeconds, 30) ? { musicFadeIn: clamp(mix?.fadeInSeconds, 30) } : {}),
    ...(clamp(mix?.fadeOutSeconds, 30) ? { musicFadeOut: clamp(mix?.fadeOutSeconds, 30) } : {}),
  };
};

