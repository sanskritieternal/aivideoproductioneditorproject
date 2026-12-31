// Plan 109: the Autonomous run in its own window, with stand-in tools (nothing is generated).
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAutonomousInWindow, type AutonomousHost } from './runAutonomous.ts';
import { mergeProject, type ProjectParts } from './projectMerge.ts';

const shot = (n: number) => ({ shot: n, shotId: `s${n}`, description: `shot ${n}` });

const setup = () => {
  let window_: any = { shotPrompts: [shot(1), shot(2), shot(3)], references: [], storyBible: {} };
  const project: ProjectParts = JSON.parse(JSON.stringify(window_));
  const made: number[] = [];
  const hooks: { afterFrame?: (n: number) => void } = {};
  const frame = async ({ shots }: { shots: number[] }) => {
    for (const n of shots) { made.push(n); window_ = { ...window_, shotPrompts: window_.shotPrompts.map((s: any) => (s.shot === n ? { ...s, imageUrl: `frame-${n}` } : s)) }; hooks.afterFrame?.(n); }
    return { results: [] };
  };
  const film = async ({ shots }: { shots: number[] }) => {
    for (const n of shots) window_ = { ...window_, shotPrompts: window_.shotPrompts.map((s: any) => (s.shot === n ? { ...s, videoUrl: `clip-${n}` } : s)) };
    return { results: [] };
  };
  const host: AutonomousHost = {
    tools: { project_open: async () => ({}), project_generate_shot_images: frame, project_generate_shot_videos: film } as any,
    getState: () => ({ projectPath: '/a', shotPrompts: window_.shotPrompts, references: window_.references }),
    parts: () => window_,
    replace: (parts) => { window_ = parts; },
    keep: async (parts) => parts,
    exportOutput: async () => {},
    publish: async ({ base, made: next }) => { const merged = mergeProject(base, next, project); Object.assign(project, merged.parts); return { current: JSON.parse(JSON.stringify(project)) }; },
    progress: () => {},
  };
  return { host, project: project as any, made, hooks, state: () => window_ };
};
const options = { scriptFolder: '/scripts' };
const running = { paused: () => false, cancelled: () => false };

test('results reach the project at each step and the run finishes', async () => {
  const t = setup();
  assert.deepEqual(await runAutonomousInWindow(t.host, '/a', options, null, running), { ok: true });
  assert.deepEqual(t.project.shotPrompts.map((s: any) => s.videoUrl), ['clip-1', 'clip-2', 'clip-3']);
});

test('a shot edited while the run works is held; the others go on', async () => {
  const t = setup();
  t.hooks.afterFrame = (n) => { if (n === 1) t.project.shotPrompts = t.project.shotPrompts.map((s: any) => (s.shot === 3 ? { ...s, description: 'mine' } : s)); };
  const outcome = await runAutonomousInWindow(t.host, '/a', options, null, running);
  assert.equal(outcome.needsYou, true);
  assert.match(outcome.error!, /Shot 3 \(description\)/);
  assert.deepEqual(t.made, [1, 2]);
  assert.equal(t.project.shotPrompts[2].description, 'mine');
  assert.equal(t.project.shotPrompts[0].videoUrl, 'clip-1');
});

test('pause stops after the request in hand and keeps its result', async () => {
  const t = setup();
  let paused = false;
  t.hooks.afterFrame = () => { paused = true; };
  assert.deepEqual(await runAutonomousInWindow(t.host, '/a', options, null, { paused: () => paused, cancelled: () => false }), { ok: false, paused: true });
  assert.deepEqual(t.made, [1]);
  assert.equal(t.project.shotPrompts[0].imageUrl, 'frame-1');
});

test('a step that needs an OK waits for it', async () => {
  const t = setup();
  const waiting = await runAutonomousInWindow(t.host, '/a', { ...options, pauseBefore: ['storyboard'] }, null, running);
  assert.equal(waiting.needsYou, true);
  assert.deepEqual(t.made, []);
  assert.deepEqual(await runAutonomousInWindow(t.host, '/a', { ...options, pauseBefore: ['storyboard'], approved: ['storyboard'] }, null, running), { ok: true });
});

test('saving files media under another name; that is not taken for an edit, and nothing is made twice', async () => {
  const t = setup();
  const publish = t.host.publish;
  t.host.publish = async (payload) => {
    await publish(payload);
    t.project.shotPrompts = t.project.shotPrompts.map((s: any) => (s.imageUrl?.startsWith('frame-') ? { ...s, imageUrl: `filed-${s.shot}`, imageVersions: [`filed-${s.shot}`] } : s));
    return { current: JSON.parse(JSON.stringify(t.project)) };
  };
  const reported: unknown[] = [];
  t.host.progress = (p) => { if (p.changes) reported.push(...p.changes); };
  assert.deepEqual(await runAutonomousInWindow(t.host, '/a', options, null, running), { ok: true });
  assert.deepEqual(reported, []);
  assert.deepEqual(t.made, [1, 2, 3]);
});

test('go on with what the run had: the edit stays in the project and nothing is held again', async () => {
  const t = setup();
  const recorded = JSON.parse(JSON.stringify(t.state()));
  t.project.shotPrompts[2].description = 'mine';
  assert.deepEqual(await runAutonomousInWindow(t.host, '/a', { ...options, inputs: 'keep' }, recorded, running), { ok: true });
  assert.equal(t.project.shotPrompts[2].description, 'mine');
  // Made from the old words, so it arrives as a take for the person to choose.
  assert.deepEqual(t.project.shotPrompts[2].videoVersions, ['clip-3']);
  assert.equal(t.project.shotPrompts[2].videoUrl, undefined);
});
