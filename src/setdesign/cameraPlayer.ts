/**
 * Plays the camera move in the viewport and records it (plan 110, moved from the Classic tab).
 * Playback only moves the view; nothing is saved while it runs. The viewport attaches itself as the view.
 */
import type { SetDesignCamera, SetDesignCameraPath } from '../types';
import { evaluateCameraPath } from './cameraPath.ts';

export type CameraView = {
  show: (pose: SetDesignCamera) => void;
  /** The picture to record. */
  canvas?: () => HTMLCanvasElement | null;
  /** Hide grid, gizmos and outlines while recording. */
  clean?: (on: boolean) => void;
};

export type CameraPlayerState = { playing: boolean; recording: boolean; time: number };

type Clock = { now: () => number; request: (fn: () => void) => number; cancel: (handle: number) => void };

const browserClock: Clock = {
  now: () => performance.now(),
  request: (fn) => requestAnimationFrame(fn),
  cancel: (handle) => cancelAnimationFrame(handle),
};

export const createCameraPlayer = (clock: Clock = browserClock) => {
  let view: CameraView | null = null;
  let state: CameraPlayerState = { playing: false, recording: false, time: 0 };
  let handle = 0;
  let finish: ((reachedEnd: boolean) => void) | null = null;
  const listeners = new Set<() => void>();
  const set = (next: Partial<CameraPlayerState>) => { state = { ...state, ...next }; listeners.forEach((listener) => listener()); };

  const halt = (reachedEnd: boolean) => {
    if (handle) clock.cancel(handle);
    handle = 0;
    if (state.playing) set({ playing: false });
    const done = finish;
    finish = null;
    done?.(reachedEnd);
  };

  const seek = (path: SetDesignCameraPath | undefined, time: number) => {
    const at = Math.min(Math.max(0, time), path?.durationSeconds ?? 0);
    const pose = evaluateCameraPath(path, at);
    if (pose) view?.show(pose);
    set({ time: at });
  };

  /** Resolves true when the end is reached, false when paused or stopped before it. */
  const play = (path: SetDesignCameraPath | undefined, options: { once?: boolean; from?: number } = {}): Promise<boolean> => {
    if (!path || path.keyframes.length < 2) throw new Error('Add at least two keyframes to play a move.');
    if (!view) throw new Error('The set design view is not open.');
    halt(false);
    const duration = Math.max(0.1, path.durationSeconds);
    let from = options.from ?? (state.time >= duration ? 0 : state.time);
    let started = clock.now();
    set({ playing: true });
    seek(path, from);
    return new Promise((resolve) => {
      finish = resolve;
      const step = () => {
        let time = from + (clock.now() - started) / 1000;
        if (time >= duration && path.loop && !options.once) { from = 0; started = clock.now(); time = 0; }
        seek(path, time);
        if (time >= duration) { handle = 0; halt(true); return; }
        handle = clock.request(step);
      };
      handle = clock.request(step);
    });
  };

  return {
    attach(next: CameraView) {
      view = next;
      return () => { if (view === next) { view = null; halt(false); } };
    },
    getState: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    seek(path: SetDesignCameraPath | undefined, time: number) { halt(false); seek(path, time); },
    play,
    pause: () => halt(false),
    stop(path: SetDesignCameraPath | undefined) { halt(false); seek(path, 0); },
    /** Play once while filming the view; returns the video. */
    async record(path: SetDesignCameraPath | undefined): Promise<Blob> {
      if (!path || path.keyframes.length < 2) throw new Error('Add at least two keyframes before recording.');
      if (state.recording) throw new Error('A recording is already running.');
      const canvas = view?.canvas?.();
      if (!canvas || typeof MediaRecorder === 'undefined') throw new Error('Recording is not supported in this runtime.');
      const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((candidate) => MediaRecorder.isTypeSupported(candidate)) || 'video/webm';
      const stream = canvas.captureStream(path.fps || 24);
      const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12_000_000 });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
      const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
      const owner = view!;
      set({ recording: true });
      owner.clean?.(true);
      let watchdog: ReturnType<typeof setTimeout> | undefined;
      try {
        const done = play(path, { once: true, from: 0 });
        recorder.start(250);
        // A hidden window gets no animation frames, so the move would never end.
        watchdog = setTimeout(() => halt(false), (path.durationSeconds + 20) * 1000);
        const reachedEnd = await done;
        if (!reachedEnd) throw new Error('The recording was stopped before the end (is the editor window visible?).');
        recorder.stop();
        await stopped;
        return new Blob(chunks, { type });
      } finally {
        if (watchdog) clearTimeout(watchdog);
        if (recorder.state !== 'inactive') recorder.stop();
        stream.getTracks().forEach((track) => track.stop());
        owner.clean?.(false);
        set({ recording: false });
      }
    },
  };
};

export const cameraPlayer = createCameraPlayer();
