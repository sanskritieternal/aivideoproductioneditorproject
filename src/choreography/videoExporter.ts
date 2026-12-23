/**
 * Choreography Sketchbook — renders the current score to an MP4 through the app's existing,
 * generic "draw frames, pipe them to bundled ffmpeg" IPC (electron/playback-render.js, exposed on
 * `window.electron.playbackCache.render` — see electron/preload.js and src/playback/renderCacheRunner.ts
 * for the one other caller of that exact contract, which this follows).
 *
 * Deliberately independent of Scene Map / 3D Previs / the Edit page's own render pipeline: this
 * file only needs a tiny stage-shaped object (`setTime` + `exportFrameDataURL`), not the real
 * `ChoreographyStage` class, so it can be driven by a stub in tests.
 */
import type { ChoreographyScore } from './types.ts';
import { getScoreDurationSec } from './choreographyStage.ts';
import { cacheFileUrl } from '../playback/renderCacheController.ts';

/** The slice of ChoreographyStage this module actually needs. The real class satisfies this
 * structurally once it grows these two methods; a test stub can implement just these two. */
export interface ExportableStage {
  setTime(timeSec: number): void;
  exportFrameDataURL(): string;
}

export interface ExportChoreographyVideoOptions {
  score: ChoreographyScore;
  stage: ExportableStage;
  /** Frames per second of the exported file. Default 24. */
  fps?: number;
  /** Frame width in pixels. Default 1280. */
  width?: number;
  /** Frame height in pixels. Default 720. */
  height?: number;
  onProgress?: (framesDone: number, totalFrames: number) => void;
  /** Asked before every frame; true stops the render and removes the unfinished file. */
  isCancelled?: () => boolean;
}

export type ExportChoreographyVideoResult =
  | { ok: true; bytes: number; url?: string }
  | { ok: false; error: string };

/** The exact shape of `window.electron.playbackCache.render` (electron/preload.js). */
export interface PlaybackRenderApi {
  start: (payload: { key: string; width: number; height: number; fps: number; seconds: number }) => Promise<{ ok: boolean; id?: string; error?: string }>;
  frame: (id: string, data: Uint8Array) => Promise<{ ok: boolean; frames?: number; error?: string }>;
  finish: (id: string) => Promise<{ ok: boolean; bytes?: number; frames?: number; removed?: string[]; error?: string }>;
  cancel: (id: string) => Promise<{ ok: boolean; cancelled?: boolean }>;
}

const getRenderApi = (): PlaybackRenderApi | undefined => {
  const electron = typeof window !== 'undefined' ? (window as any).electron : undefined;
  return electron?.playbackCache?.render;
};

/** Address of the finished file. The app keeps it in its render folder for a week, so the page offers to save it. */
const finishedUrl = async (key: string): Promise<string | undefined> => {
  try {
    const list = await (window as any).electron?.playbackCache?.list?.();
    return list?.ok && list.dir ? cacheFileUrl(list.dir, key) : undefined;
  } catch { return undefined; }
};

/** Waits for the stage's next drawn frame after a `setTime` call, the same way the Edit page's
 * own render-cache runner waits for a seek before it grabs a canvas (src/playback/renderCacheRunner.ts) —
 * here the stage's own requestAnimationFrame render loop (ChoreographyStage) just needs one tick. */
const nextRenderedFrame = (): Promise<void> => new Promise((resolve) => {
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => resolve());
  } else {
    setTimeout(() => resolve(), 0);
  }
});

const base64FromDataUrl = (dataUrl: string): string => {
  const commaIndex = dataUrl.indexOf(',');
  return commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
};

const bytesFromBase64 = (base64: string): Uint8Array => {
  if (typeof atob === 'function') {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  return new Uint8Array(Buffer.from(base64, 'base64'));
};

/**
 * Turns one stage frame (a PNG data URL from `exportFrameDataURL`) into JPEG bytes the render IPC
 * can pipe into ffmpeg, through a real `<canvas>` when one is available (the desktop app's
 * renderer). In a DOM-less environment (the unit tests below) there is no `document`/`Image` to
 * decode or re-encode a picture with, so this falls back to the data URL's own bytes unchanged —
 * the stubbed IPC in those tests never looks at the bytes, only that a frame was sent.
 */
const frameToJpegBytes = async (dataUrl: string): Promise<Uint8Array> => {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return bytesFromBase64(base64FromDataUrl(dataUrl));
  }
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Could not read the stage frame.'));
    image.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth || image.width || 1;
  canvas.height = image.naturalHeight || image.height || 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available.');
  ctx.drawImage(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Could not encode the frame as JPEG.');
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
};

const toHex = (value: number, length: number): string => Math.max(0, Math.floor(value)).toString(16).padStart(length, '0').slice(-length);

/** A cache key in the exact form `electron/playback-cache.js` requires: 14 hex chars, a dash,
 * 6 hex chars. There is nothing to reuse between exports, so this is just unique-enough-for-now,
 * not a content hash like the Edit page's own render-cache keys. */
const makeRenderKey = (): string => `${toHex(Date.now(), 14)}-${toHex(Math.floor(Math.random() * 0xffffff), 6)}`;

/**
 * Renders the score to an MP4 by stepping the stage through every frame, grabbing a picture of
 * each one, and piping it to the app's bundled-ffmpeg render IPC. Never throws: every failure
 * (no desktop IPC, a failed start/frame/finish) comes back as `{ ok: false, error }`.
 */
export async function exportChoreographyVideo(options: ExportChoreographyVideoOptions): Promise<ExportChoreographyVideoResult> {
  const api = getRenderApi();
  if (!api) return { ok: false, error: 'Video export needs the desktop app.' };

  const fps = options.fps ?? 24;
  const width = options.width ?? 1280;
  const height = options.height ?? 720;
  const durationSec = Math.max(0, getScoreDurationSec(options.score));
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));

  const key = makeRenderKey();
  const started = await api.start({ key, width, height, fps, seconds: durationSec });
  if (!started.ok || !started.id) {
    return { ok: false, error: started.error || 'The render could not start.' };
  }
  const id = started.id;
  let finished = false;

  try {
    for (let index = 0; index < totalFrames; index += 1) {
      if (options.isCancelled?.()) return { ok: false, error: 'Recording stopped.' };
      options.stage.setTime(index / fps);
      await nextRenderedFrame();
      const dataUrl = options.stage.exportFrameDataURL();
      const bytes = dataUrl ? await frameToJpegBytes(dataUrl) : new Uint8Array(0);
      const sent = await api.frame(id, bytes);
      if (!sent.ok) throw new Error(sent.error || 'The frame could not be saved.');
      options.onProgress?.(index + 1, totalFrames);
    }

    const done = await api.finish(id);
    finished = true;
    if (!done.ok) return { ok: false, error: done.error || 'The render could not be finished.' };
    const url = await finishedUrl(key);
    return { ok: true, bytes: done.bytes ?? 0, ...(url ? { url } : {}) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    if (!finished) {
      try { await api.cancel(id); } catch { /* the session may already be gone */ }
    }
  }
}
