/** Camera move playback, free-view capture and the view commands moved from the Classic tab (plan 110). */
import test from 'node:test';
import assert from 'node:assert/strict';

import type { SetDesignCamera, SetDesignState } from '../types';
import { createSetDesignBus } from './bus.ts';
import { createSetDesignAgentExecutor, type CaptureRequest } from './agentTools.ts';
import { evaluateCameraPath } from './cameraPath.ts';
import { createCameraPlayer } from './cameraPlayer.ts';
import { createDefaultSetDesignState } from './sceneModel.ts';

const at = (x: number): SetDesignCamera => ({ position: { x, y: 1, z: 5 }, target: { x: 0, y: 1, z: 0 }, fov: 40 });
const path = (loop = false) => ({ durationSeconds: 2, fps: 24, loop, easing: 'linear' as const, keyframes: [{ id: 'a', time: 0, camera: at(0) }, { id: 'b', time: 2, camera: at(4) }] });

const frames = () => {
  let clock = 0;
  let queued: (() => void) | null = null;
  const player = createCameraPlayer({ now: () => clock, request: (fn) => { queued = fn; return 1; }, cancel: () => { queued = null; } });
  const shown: number[] = [];
  player.attach({ show: (pose) => { shown.push(pose.position.x); } });
  const tick = (seconds: number) => { clock += seconds * 1000; const fn = queued; queued = null; fn?.(); };
  return { player, shown, tick };
};

test('playing moves the view along the keyframes and stops at the end', async () => {
  const { player, shown, tick } = frames();
  const done = player.play(path());
  tick(1);
  assert.equal(player.getState().playing, true);
  assert.equal(shown[shown.length - 1], evaluateCameraPath(path(), 1)!.position.x);
  tick(5);
  assert.equal(await done, true);
  assert.deepEqual([player.getState().playing, player.getState().time, shown[shown.length - 1]], [false, 2, 4]);
});

test('a looping move starts again; pause keeps the time and stop goes back to the start', async () => {
  const { player, tick } = frames();
  const done = player.play(path(true));
  tick(2.5);
  assert.equal(player.getState().playing, true);
  player.pause();
  assert.equal(await done, false);
  assert.equal(player.getState().playing, false);
  player.seek(path(), 1.5);
  assert.equal(player.getState().time, 1.5);
  player.stop(path());
  assert.equal(player.getState().time, 0);
});

test('playing needs two keyframes and a view', () => {
  const { player } = frames();
  assert.throws(() => player.play({ ...path(), keyframes: [] }), /two keyframes/);
  const alone = createCameraPlayer({ now: () => 0, request: () => 1, cancel: () => undefined });
  assert.throws(() => alone.play(path()), /view is not open/);
});

test('setting the view or a keyframe from the view keeps what else is saved on them', () => {
  let saved: SetDesignState = { ...createDefaultSetDesignState(), cameraPath: path() };
  saved.camera = { ...saved.camera, xCamera: 'camera' } as SetDesignCamera;
  saved.cameraPath!.keyframes[0].camera = { ...at(0), xPose: 1 } as SetDesignCamera;
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => saved, setScene: (next) => { saved = next!; } });
  bus.run('view.set', { fov: 70 });
  assert.equal((saved.camera as unknown as { xCamera: string }).xCamera, 'camera');
  bus.run('cameraPath.update_keyframe', { id: 'a', from: 'view' });
  const pose = saved.cameraPath!.keyframes[0].camera;
  assert.deepEqual([pose.fov, pose.position, (pose as unknown as { xPose: number }).xPose], [70, saved.camera.position, 1]);
});

test('a reference frame can be taken from the free view', async () => {
  let saved: SetDesignState = createDefaultSetDesignState();
  const bus = createSetDesignBus();
  bus.attachHost({ getScene: () => saved, setScene: (next) => { saved = next!; } });
  const seen: Array<{ request: CaptureRequest; scene: SetDesignState }> = [];
  const tools = createSetDesignAgentExecutor({ bus, capture: async (request, scene) => { seen.push({ request, scene }); return { dataUrl: 'data:image/png;base64,AA==', width: request.width, height: request.height }; } });
  const result = await tools.setdesign_capture_frame({ from: 'view', returnImage: false }) as { camera: string };
  assert.equal(result.camera, 'Free view');
  const used = seen[0].scene.cameras!.find((camera) => camera.id === seen[0].request.cameraId)!;
  assert.deepEqual(used.position, saved.camera.position);
  assert.equal(saved.cameras!.length, 1);
});
