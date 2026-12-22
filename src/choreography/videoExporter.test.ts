import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportChoreographyVideo } from './videoExporter.ts';
import type { ChoreographyScore } from './types.ts';

const score: ChoreographyScore = {
  entities: [],
  shots: [
    {
      id: 'a', camPos: { x: 0, y: 0, z: 0 }, lookAt: { x: 0, y: 0, z: 0 },
      focalLengthMm: 35, apertureStop: 4, startSec: 0, durationSec: 2,
    },
  ],
};

const makeStage = () => {
  const calls: number[] = [];
  return {
    calls,
    setTime(timeSec: number) { calls.push(timeSec); },
    exportFrameDataURL() { return 'data:image/png;base64,QUJD'; },
  };
};

type Fake = ReturnType<typeof makeFakeApi>;

const makeFakeApi = (overrides: Partial<{
  startOk: boolean;
  startError: string;
  frameOkUntil: number;
  finishOk: boolean;
  finishError: string;
  finishBytes: number;
}> = {}) => {
  const calls: { start: any[]; frame: any[]; finish: any[]; cancel: any[] } = { start: [], frame: [], finish: [], cancel: [] };
  const startOk = overrides.startOk ?? true;
  const frameOkUntil = overrides.frameOkUntil ?? Infinity;
  const finishOk = overrides.finishOk ?? true;
  let frameCount = 0;
  const api = {
    calls,
    start: async (payload: any) => {
      calls.start.push(payload);
      if (!startOk) return { ok: false, error: overrides.startError || 'could not start' };
      return { ok: true, id: 'render-1' };
    },
    frame: async (id: string, data: Uint8Array) => {
      calls.frame.push({ id, length: data.length });
      frameCount += 1;
      if (frameCount > frameOkUntil) return { ok: false, error: 'frame failed' };
      return { ok: true, frames: frameCount };
    },
    finish: async (id: string) => {
      calls.finish.push(id);
      if (!finishOk) return { ok: false, error: overrides.finishError || 'could not finish' };
      return { ok: true, bytes: overrides.finishBytes ?? 12345, frames: frameCount };
    },
    cancel: async (id: string) => {
      calls.cancel.push(id);
      return { ok: true, cancelled: true };
    },
  };
  return api;
};

const withWindowElectron = async (render: any, fn: () => Promise<void>) => {
  const previous = (globalThis as any).window;
  (globalThis as any).window = { electron: { playbackCache: { render } } };
  try {
    await fn();
  } finally {
    if (previous === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = previous;
  }
};

test('returns a desktop-only error when window.electron is missing entirely', async () => {
  const previous = (globalThis as any).window;
  delete (globalThis as any).window;
  try {
    const result = await exportChoreographyVideo({ score, stage: makeStage() as any });
    assert.deepEqual(result, { ok: false, error: 'Video export needs the desktop app.' });
  } finally {
    if (previous !== undefined) (globalThis as any).window = previous;
  }
});

test('returns a desktop-only error when playbackCache.render is missing', async () => {
  await withWindowElectron(undefined, async () => {
    (globalThis as any).window.electron.playbackCache = {};
    const result = await exportChoreographyVideo({ score, stage: makeStage() as any });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /desktop app/);
  });
});

test('calls start once with the score duration, default fps/width/height', async () => {
  const api = makeFakeApi();
  await withWindowElectron(api, async () => {
    await exportChoreographyVideo({ score, stage: makeStage() as any });
    assert.equal(api.calls.start.length, 1);
    const payload = api.calls.start[0];
    assert.equal(payload.fps, 24);
    assert.equal(payload.width, 1280);
    assert.equal(payload.height, 720);
    assert.equal(payload.seconds, 2);
    assert.match(payload.key, /^[0-9a-f]{14}-[0-9a-f]{6}$/);
  });
});

test('passes through custom fps/width/height', async () => {
  const api = makeFakeApi();
  await withWindowElectron(api, async () => {
    await exportChoreographyVideo({ score, stage: makeStage() as any, fps: 30, width: 640, height: 480 });
    const payload = api.calls.start[0];
    assert.equal(payload.fps, 30);
    assert.equal(payload.width, 640);
    assert.equal(payload.height, 480);
  });
});

test('calls frame once per computed total frame, then finish once, and reports progress each time', async () => {
  const api = makeFakeApi();
  const progress: Array<[number, number]> = [];
  await withWindowElectron(api, async () => {
    const result = await exportChoreographyVideo({
      score, stage: makeStage() as any, fps: 10,
      onProgress: (done, total) => progress.push([done, total]),
    });
    assert.equal(result.ok, true);
    const totalFrames = Math.ceil(2 * 10); // 2s score at 10fps
    assert.equal(api.calls.frame.length, totalFrames);
    assert.equal(api.calls.finish.length, 1);
    assert.equal(progress.length, totalFrames);
    assert.deepEqual(progress[progress.length - 1], [totalFrames, totalFrames]);
  });
});

test('steps the stage through each frame time before grabbing it', async () => {
  const api = makeFakeApi();
  const stage = makeStage();
  await withWindowElectron(api, async () => {
    await exportChoreographyVideo({ score, stage: stage as any, fps: 10 });
    assert.equal(stage.calls.length, 20);
    assert.equal(stage.calls[0], 0);
    assert.ok(Math.abs(stage.calls[1] - 0.1) < 1e-9);
  });
});

test('cancels the render when a frame send fails, and returns ok:false', async () => {
  const api = makeFakeApi({ frameOkUntil: 2 });
  await withWindowElectron(api, async () => {
    const result = await exportChoreographyVideo({ score, stage: makeStage() as any, fps: 10 });
    assert.equal(result.ok, false);
    assert.equal(api.calls.cancel.length, 1);
    assert.equal(api.calls.finish.length, 0);
  });
});

test('returns the start error without calling frame or finish when start fails', async () => {
  const api = makeFakeApi({ startOk: false, startError: 'no ffmpeg' });
  await withWindowElectron(api, async () => {
    const result = await exportChoreographyVideo({ score, stage: makeStage() as any });
    assert.deepEqual(result, { ok: false, error: 'no ffmpeg' });
    assert.equal(api.calls.frame.length, 0);
    assert.equal(api.calls.finish.length, 0);
    assert.equal(api.calls.cancel.length, 0);
  });
});

test('returns the finish error when finish fails, without calling cancel again', async () => {
  const api = makeFakeApi({ finishOk: false, finishError: 'ffmpeg crashed' });
  await withWindowElectron(api, async () => {
    const result = await exportChoreographyVideo({ score, stage: makeStage() as any, fps: 10 });
    assert.deepEqual(result, { ok: false, error: 'ffmpeg crashed' });
    assert.equal(api.calls.cancel.length, 0);
  });
});

test('returns the finished byte count on success', async () => {
  const api = makeFakeApi({ finishBytes: 98765 });
  await withWindowElectron(api, async () => {
    const result = await exportChoreographyVideo({ score, stage: makeStage() as any, fps: 10 });
    assert.deepEqual(result, { ok: true, bytes: 98765 });
  });
});

test('an empty score (no shots) still renders at least one frame', async () => {
  const api = makeFakeApi();
  const emptyScore: ChoreographyScore = { entities: [], shots: [] };
  await withWindowElectron(api, async () => {
    const result = await exportChoreographyVideo({ score: emptyScore, stage: makeStage() as any });
    assert.equal(result.ok, true);
    assert.equal(api.calls.frame.length, 1);
  });
});
