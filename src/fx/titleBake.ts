/**
 * Titles for the FFmpeg export (audit F-0030). FFmpeg's own text filter knows the words, size, colour, place and plate, but not the
 * title's motion, keyframes, blur or auto contrast. So the titles are drawn here, with the same `drawTitle` as the Program monitor,
 * into transparent pictures of the output size: one picture per different look, plus the order they are shown in. The export lays
 * that layer over the finished picture (electron/title-layer.js).
 */
import type { MediaItem, TimelineClip, TimelineTrack } from '../types.ts';
import { createCompositorScratch, drawFrame } from '../playback/compositor.ts';
import { drawTitle, titleMotionAt, type TitleContrast } from '../playback/titleDraw.ts';
import { isSubtitleClip } from '../captionStyles/exportCaptions.ts';
import { loadImage, loadVideo } from './bake.ts';

export type TitleLayer = {
  /** Timeline frame of the first picture. */
  startFrame: number;
  fps: number;
  /** Files of the different pictures. */
  images: string[];
  /** [index into images, number of frames], in order. */
  runs: Array<[number, number]>;
  /** The title clips the layer holds; the export does not draw these a second time. */
  clipIds: string[];
};

export type TitleProject = { timelineClips: TimelineClip[]; timelineTracks: TimelineTrack[]; mediaItems: MediaItem[] };

/** One title as it looks in one frame. */
export type TitleInFrame = { clip: TimelineClip; keyframeTime: number; contrast: TitleContrast };

export type TitleTools = {
  /** A transparent PNG of the output size with these titles on it, bottom one first. */
  paint: (titles: TitleInFrame[], width: number, height: number) => Promise<Uint8Array>;
  save: (name: string, png: Uint8Array) => Promise<string>;
  /** What auto contrast picks at a timeline time, per clip id, from the picture the monitor would show there. */
  contrastAt: (time: number) => Promise<Map<string, TitleContrast>>;
};

/** Auto contrast looks at the picture this often; in between it keeps its choice. */
export const CONTRAST_SAMPLE_SECONDS = 0.25;

/** The title clips the export shows between `from` and `to`, bottom one first. Same track rules as the export itself. */
export function titleClipsInRange(project: TitleProject, from: number, to: number, skipSubtitles = false): TimelineClip[] {
  const trackById = new Map(project.timelineTracks.map((track) => [track.id, track]));
  const order = new Map(project.timelineTracks.map((track, index) => [track.id, index]));
  const mediaById = new Map(project.mediaItems.map((item) => [item.id, item]));
  const anySolo = project.timelineTracks.some((track) => track.type === 'video' && track.isSolo);
  return project.timelineClips
    .filter((clip) => {
      if (clip.disabled === true || !String(clip.textConfig?.content ?? '').trim()) return false;
      if (skipSubtitles && isSubtitleClip(clip)) return false;
      const media = mediaById.get(clip.mediaId);
      if (!media || media.type === 'audio') return false;
      const track = trackById.get(clip.trackId);
      if (track && (track.isMuted || (anySolo && !track.isSolo))) return false;
      return clip.end > from && clip.start < to;
    })
    .sort((a, b) => (order.get(a.trackId) ?? 0) - (order.get(b.trackId) ?? 0) || a.start - b.start || a.id.localeCompare(b.id));
}

const round = (value: number) => Math.round(value * 10000) / 10000;

const hash = (text: string) => {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    a = Math.imul(a ^ text.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ text.charCodeAt(i), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16).padStart(14, '0');
};

export async function buildTitleLayer(
  clips: TimelineClip[],
  options: { from: number; to: number; fps: number; width: number; height: number; signal?: AbortSignal; onProgress?: (frame: number, frameCount: number) => void },
  tools: TitleTools,
): Promise<TitleLayer | null> {
  if (clips.length === 0) return null;
  const { fps, width, height } = options;
  const first = Math.max(options.from, Math.min(...clips.map((clip) => clip.start)));
  const last = Math.min(options.to, Math.max(...clips.map((clip) => clip.end)));
  const startFrame = Math.max(0, Math.floor(first * fps + 1e-6));
  const endFrame = Math.max(startFrame + 1, Math.ceil(last * fps - 1e-6));
  const images: string[] = [];
  const runs: Array<[number, number]> = [];
  const known = new Map<string, number>();
  const samples = new Map<number, Map<string, TitleContrast>>();

  for (let frame = startFrame; frame < endFrame; frame += 1) {
    if (options.signal?.aborted) throw new DOMException('Export canceled', 'AbortError');
    const time = frame / fps;
    const titles: TitleInFrame[] = [];
    for (const clip of clips) {
      if (!(time >= clip.start - 1e-6 && time < clip.end - 1e-6)) continue;
      let contrast: TitleContrast = null;
      if (clip.textConfig?.autoContrast) {
        const at = clip.start + Math.floor((time - clip.start + 1e-6) / CONTRAST_SAMPLE_SECONDS) * CONTRAST_SAMPLE_SECONDS;
        let sample = samples.get(at);
        if (!sample) {
          sample = await tools.contrastAt(at);
          samples.set(at, sample);
        }
        contrast = sample.get(clip.id) ?? null;
      }
      // The same clock as the monitor: seconds into the clip, times its speed.
      titles.push({ clip, keyframeTime: Math.max(0, time - clip.start) * Math.max(0.05, clip.speed || 1), contrast });
    }
    const look = JSON.stringify([width, height, titles.map(({ clip, keyframeTime, contrast }) => {
      const motion = titleMotionAt(clip, keyframeTime);
      return [clip.textConfig, contrast, round(motion.scale), round(motion.x), round(motion.y), round(motion.opacity), round(motion.blur)];
    })]);
    let image = known.get(look);
    if (image === undefined) {
      image = images.length;
      images.push(await tools.save(`title-${hash(look)}`, await tools.paint(titles, width, height)));
      known.set(look, image);
    }
    const run = runs[runs.length - 1];
    if (run && run[0] === image) run[1] += 1;
    else runs.push([image, 1]);
    if (frame % 8 === 0) options.onProgress?.(frame - startFrame, endFrame - startFrame);
  }
  return { startFrame, fps, images, runs, clipIds: clips.map((clip) => clip.id) };
}

const newCanvas = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

export const paintTitles = async (titles: TitleInFrame[], width: number, height: number): Promise<Uint8Array> => {
  const canvas = newCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  for (const { clip, keyframeTime, contrast } of titles) {
    ctx.save();
    drawTitle(ctx, clip, keyframeTime, width, height, contrast);
    ctx.restore();
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG encoding failed');
  return new Uint8Array(await blob.arrayBuffer());
};

const seeked = (video: HTMLVideoElement) =>
  new Promise<void>((resolve) => {
    if (!video.seeking && video.readyState >= 2) {
      resolve();
      return;
    }
    const done = () => {
      clearTimeout(timer);
      video.removeEventListener('seeked', done);
      resolve();
    };
    const timer = setTimeout(done, 5000);
    video.addEventListener('seeked', done);
  });

/** The monitor's own drawing, run off screen, to ask what auto contrast picks. */
const monitorContrast = (project: TitleProject, width: number, height: number, signal?: AbortSignal) => {
  const scale = Math.min(1, 540 / height);
  const canvas = newCanvas(Math.max(2, Math.round(width * scale)), Math.max(2, Math.round(height * scale)));
  const scratch = createCompositorScratch();
  const trackMap = new Map(project.timelineTracks.map((track) => [track.id, track]));
  const trackIndexMap = new Map(project.timelineTracks.map((track, index) => [track.id, index]));
  const mediaMap = new Map(project.mediaItems.map((item) => [item.id, item]));
  const elements = new Map<string, HTMLVideoElement | HTMLImageElement>();
  const failed = new Set<string>();

  const contrastAt = async (time: number) => {
    const active = project.timelineClips.filter((clip) => time >= clip.start && time < clip.end);
    for (const clip of active) {
      const media = mediaMap.get(clip.mediaId);
      if (!media || media.type === 'audio' || elements.has(media.id) || failed.has(media.id)) continue;
      try {
        elements.set(media.id, media.type === 'video' ? await loadVideo(media.url, signal) : await loadImage(media.url));
      } catch (error) {
        if (signal?.aborted) throw error;
        // The monitor shows no picture for this file either, so auto contrast reads what is left.
        failed.add(media.id);
        console.warn(`Auto contrast: ${media.name} could not be read`, error);
      }
    }
    const picked = new Map<string, TitleContrast>();
    const draw = () => drawFrame({
      canvas, playhead: time, isPlaying: false, clips: project.timelineClips, trackMap, trackIndexMap, mediaMap, elements,
      fxMaxDimension: undefined, scratch, onTitleDrawn: (id, contrast) => picked.set(id, contrast),
    });
    draw(); // puts every video on its frame
    const videos = active.map((clip) => elements.get(clip.mediaId)).filter((element): element is HTMLVideoElement => element instanceof HTMLVideoElement);
    await Promise.all(videos.map(seeked));
    draw();
    return picked;
  };

  const dispose = () => elements.forEach((element) => {
    if (element instanceof HTMLVideoElement) {
      element.removeAttribute('src');
      element.load();
    }
  });
  return { contrastAt, dispose };
};

/**
 * Returns the project with its titles drawn into a layer for the FFmpeg export, or the project as it was when the range has none.
 * `monitor` is the project as the monitor plays it (before effects were baked into intermediate files it cannot play).
 */
export async function bakeTitlesForExport<P extends TitleProject>(
  project: P,
  options: {
    folderPath: string; monitor?: TitleProject; from: number; to: number; fps: number; width: number; height: number;
    skipSubtitles?: boolean; signal?: AbortSignal; onProgress?: (frame: number, frameCount: number) => void;
  },
): Promise<P & { titleLayer?: TitleLayer }> {
  const clips = titleClipsInRange(project, options.from, options.to, options.skipSubtitles);
  if (clips.length === 0) return project;
  const bridge = window.electron?.fx;
  if (!bridge) throw new Error('Titles need the desktop app to be exported.');
  const even = (value: number) => Math.max(16, Math.round(value / 2) * 2);
  const size = { width: even(options.width), height: even(options.height) };
  const monitor = monitorContrast(options.monitor ?? project, size.width, size.height, options.signal);
  try {
    const titleLayer = await buildTitleLayer(clips, { ...options, ...size }, {
      paint: paintTitles,
      contrastAt: monitor.contrastAt,
      save: async (name, bytes) => {
        const result = await bridge.bakeImage({ folderPath: options.folderPath, name, bytes });
        if (!result.ok || !result.path) throw new Error(result.error || 'Could not save a title picture.');
        return result.path;
      },
    });
    return titleLayer ? { ...project, titleLayer } : project;
  } finally {
    monitor.dispose();
  }
}
