import test from 'node:test';
import assert from 'node:assert/strict';
import { runAutonomousProject, isFatalGenerationError, samePath, type AutonomousDeps, type AutonomousShot, type AutonomousReference } from './autonomousProject.ts';

const makeDeps = (overrides: { empty?: boolean; failShots?: number[]; scriptFolder?: string | null; fatalOn?: string } = {}) => {
  const calls: string[] = [];
  const state = {
    projectPath: '/p' as string | null,
    shotPrompts: (overrides.empty ? [] : [1, 2, 3, 4, 5].map((shot) => ({ shot }))) as AutonomousShot[],
    references: (overrides.empty ? [] : [{ id: 'r1', name: 'Hero' }]) as AutonomousReference[],
  };
  let exported = false;
  const tools: AutonomousDeps['tools'] = {
    project_open: async () => { calls.push('open'); },
    project_import_package: async () => {
      calls.push('import');
      state.shotPrompts = [1, 2, 3, 4, 5].map((shot) => ({ shot }));
      state.references = [{ id: 'r1', name: 'Hero' }];
    },
    project_save: async () => { calls.push('save'); },
    project_generate: async () => { calls.push('concepts'); state.references.forEach((ref) => { ref.imageUrl = 'x'; }); },
    project_generate_shot_images: async ({ shots }: { shots: number[] }) => {
      calls.push(`images:${shots.join(',')}`);
      if (overrides.fatalOn === 'images') return { results: [{ shot: shots[0], ok: false, error: 'Insufficient credits' }] };
      const results = shots.map((shot) => {
        if (overrides.failShots?.includes(shot)) return { shot, ok: false, error: 'content blocked' };
        state.shotPrompts.find((entry) => entry.shot === shot)!.imageUrl = 'f';
        return { shot, ok: true };
      });
      return { results };
    },
    project_generate_shot_videos: async ({ shots }: { shots: number[] }) => {
      calls.push(`videos:${shots.join(',')}`);
      shots.forEach((shot) => { state.shotPrompts.find((entry) => entry.shot === shot)!.videoUrl = 'v'; });
      return { results: shots.map((shot) => ({ shot, ok: true })) };
    },
  };
  const deps: AutonomousDeps = {
    tools,
    getState: () => state,
    scriptFolderFor: () => (overrides.scriptFolder === undefined ? '/script' : overrides.scriptFolder),
    exportOutput: async () => { exported = true; },
    chunkSize: 2,
  };
  return { deps, calls, state, wasExported: () => exported };
};

test('imports, generates in chunks, exports, and reports success', async () => {
  const { deps, calls, wasExported } = makeDeps({ empty: true });
  assert.equal(await runAutonomousProject('/p', deps), true);
  assert.ok(calls.includes('import'));
  assert.ok(calls.includes('concepts'));
  assert.deepEqual(calls.filter((c) => c.startsWith('images:')), ['images:1,2', 'images:3,4', 'images:5']);
  assert.deepEqual(calls.filter((c) => c.startsWith('videos:')), ['videos:1,2', 'videos:3,4', 'videos:5']);
  assert.ok(wasExported());
});

test('a project that already has shots is not imported again', async () => {
  const { deps, calls } = makeDeps();
  await runAutonomousProject('/p', deps);
  assert.ok(!calls.includes('import'));
});

test('a project with no linked script folder asks for one', async () => {
  const { deps, calls } = makeDeps({ scriptFolder: null });
  const result = await runAutonomousProject('/p', deps) as { ok: boolean; error?: string };
  assert.equal(result.ok, false);
  assert.match(result.error || '', /script folder/);
  assert.deepEqual(calls, []);
});

test('shots whose frame failed fail the project with the reason, and videos are not started', async () => {
  const { deps, calls } = makeDeps({ failShots: [3] });
  const result = await runAutonomousProject('/p', deps) as { ok: boolean; error?: string; fatal?: boolean };
  assert.equal(result.ok, false);
  assert.match(result.error || '', /1 shot have no storyboard frame/);
  assert.match(result.error || '', /content blocked/);
  assert.equal(result.fatal, false);
  assert.ok(!calls.some((c) => c.startsWith('videos:')));
});

test('a credits error is fatal and stops at once', async () => {
  const { deps, calls } = makeDeps({ fatalOn: 'images' });
  const result = await runAutonomousProject('/p', deps) as { ok: boolean; fatal?: boolean };
  assert.equal(result.fatal, true);
  assert.deepEqual(calls.filter((c) => c.startsWith('images:')), ['images:1,2']);
});

test('a stop from the checkpoint ends the run', async () => {
  const { deps } = makeDeps();
  deps.checkpoint = async () => { throw new Error('Stopped'); };
  const result = await runAutonomousProject('/p', deps) as { ok: boolean; error?: string };
  assert.equal(result.ok, false);
  assert.equal(result.error, 'Stopped');
});

test('fatal error detection', () => {
  assert.equal(isFatalGenerationError('Insufficient credits'), true);
  assert.equal(isFatalGenerationError('Invalid API key'), true);
  assert.equal(isFatalGenerationError('content blocked'), false);
});

test('beforeStep is called before each step that has work, in order, and the step waits for it (Project Setup pause rule)', async () => {
  const { deps, calls } = makeDeps({ empty: true });
  const seen: string[] = [];
  let release: (() => void) | null = null;
  deps.beforeStep = (step) => {
    seen.push(step.id);
    // The run is held here until the person resumes: nothing after this step may have started.
    if (step.id === 'concept') return new Promise<void>((resolve) => { release = resolve; });
  };
  const done = runAutonomousProject('/p', deps);
  for (let i = 0; i < 20 && !release; i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(seen, ['script', 'concept']);
  assert.equal(calls.includes('concepts'), false, 'the paid step has not started while the run waits');
  release!();
  assert.equal(await done, true);
  assert.deepEqual(seen, ['script', 'concept', 'storyboard', 'filming', 'output']);
});

test('beforeStep skips steps with nothing left to do, and a rejection stops the run', async () => {
  const { deps } = makeDeps();
  const seen: Array<{ id: string; paid: boolean }> = [];
  deps.beforeStep = (step) => { seen.push({ id: step.id, paid: step.paid }); };
  await runAutonomousProject('/p', deps);
  assert.deepEqual(seen.map((step) => step.id), ['concept', 'storyboard', 'filming', 'output'], 'the script step is skipped when shots already exist');
  assert.deepEqual(seen.filter((step) => step.paid).map((step) => step.id), ['concept', 'storyboard', 'filming']);
  const second = makeDeps();
  second.deps.beforeStep = () => { throw new Error('Stopped'); };
  const result = await runAutonomousProject('/p', second.deps);
  assert.equal(typeof result === 'object' && result.ok, false);
  assert.equal(second.calls.includes('concepts'), false);
});

test('a step with a problem waits for the person, runs again after Resume, and never exports past it', async () => {
  const { deps, calls, state, wasExported } = makeDeps({ failShots: [3] });
  const problems: string[] = [];
  let release: ((value: 'retry' | 'stop') => void) | null = null;
  deps.onProblem = (problem) => { problems.push(`${problem.step}: ${problem.message}`); return new Promise((resolve) => { release = resolve; }); };
  const done = runAutonomousProject('/p', deps);
  for (let i = 0; i < 40 && !release; i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^storyboard: 1 shot have no storyboard frame/);
  assert.equal(wasExported(), false, 'nothing is exported while a step has a problem');
  assert.equal(calls.some((call) => call.startsWith('videos:')), false, 'the run did not move on to filming');
  // The person fixes what was wrong (here: the shot now works) and presses Resume: only the missing frame is made again.
  state.shotPrompts.find((entry) => entry.shot === 3)!.imageUrl = 'f';
  release!('retry');
  assert.equal(await done, true);
  assert.equal(wasExported(), true);
  assert.equal(problems.length, 1);
});

test('Stop at a problem ends the project with the reason; a credits error also waits instead of parking when a handler is set', async () => {
  const stopped = makeDeps({ failShots: [2] });
  stopped.deps.onProblem = async () => 'stop';
  const result = await runAutonomousProject('/p', stopped.deps);
  assert.equal(typeof result === 'object' && result.ok, false);
  assert.equal(stopped.wasExported(), false);
  const credits = makeDeps({ fatalOn: 'images' });
  const seen: boolean[] = [];
  credits.deps.onProblem = async (problem) => { seen.push(problem.fatal); return 'stop'; };
  await runAutonomousProject('/p', credits.deps);
  assert.deepEqual(seen, [true]);
});

test('Voice, Music and Export steps: asked what is pending first, gated only when there is work, a problem waits, then the output is saved', async () => {
  const { deps, calls, wasExported } = makeDeps();
  const seen: string[] = [];
  deps.beforeStep = (step) => { seen.push(step.id); };
  let voiceTries = 0;
  deps.tools.project_record_narration = async (args: { check?: boolean; wait?: boolean }) => {
    if (args.check) return { pending: 3 };
    assert.equal(args.wait, true, 'the real call asks the editor to wait for the result');
    voiceTries += 1;
    calls.push(`voice:${voiceTries}`);
    return voiceTries === 1 ? { problem: 'No voice key is saved for the narrator.', detail: '0 of 3 recorded' } : { detail: '3 recorded' };
  };
  deps.tools.project_build_soundtrack = async (args: { check?: boolean }) => (args.check ? { pending: 0, detail: 'no shot builds its music from cues' } : {});
  deps.tools.project_assemble_rough_cut = async (args: { check?: boolean }) => { if (!args.check) calls.push('rough-cut'); return { pending: 1 }; };
  const problems: string[] = [];
  deps.onProblem = async (problem) => { problems.push(problem.step); return 'retry'; };
  assert.equal(await runAutonomousProject('/p', deps), true);
  assert.deepEqual(problems, ['voice']);
  assert.equal(voiceTries, 2);
  assert.ok(calls.indexOf('rough-cut') > calls.indexOf('voice:2'), 'the rough cut comes after the narration');
  assert.equal(seen.includes('music'), false, 'a step with nothing pending is not even gated');
  assert.ok(seen.includes('voice') && seen.includes('export') && seen.at(-1) === 'output');
  assert.ok(wasExported());
});

test('a narrator, who is heard and never shown, is not counted as a missing picture', async () => {
  const { deps, calls, state } = makeDeps();
  state.references = [{ id: 'r1', name: 'Hero', imageUrl: 'x' }, { id: 'n', name: 'Narrator', voiceOnly: true }];
  assert.equal(await runAutonomousProject('/p', deps), true);
  assert.ok(!calls.includes('concepts'));
});

test('stops when the editor stays on another project instead of filming it under this one (APP-1136)', async () => {
  const { deps, calls, wasExported, state } = makeDeps();
  state.projectPath = 'F:\\films\\S01E03 - Other';
  const result = await runAutonomousProject('F:\\films\\QA Realm', deps) as { ok: boolean; error?: string };
  assert.equal(result.ok, false);
  assert.match(result.error ?? '', /could not switch to this project/);
  assert.deepEqual(calls, ['open']);
  assert.equal(wasExported(), false);
});

test('a project path written with other slashes, case or a closing slash is the same project', () => {
  assert.equal(samePath('F:\\Films\\QA Realm\\', 'f:/films/qa realm'), true);
  assert.equal(samePath('F:\\films\\a', 'F:\\films\\b'), false);
});

test('Stop sends no further shot from the group that is running (audit F-0082)', async () => {
  const { deps, state, wasExported } = makeDeps();
  let stopped = false;
  const sent: number[] = [];
  state.shotPrompts.forEach((shot) => { shot.imageUrl = 'f'; });
  state.references = [];
  deps.chunkSize = 8;
  // The editor's shot loop asks before every shot whether to go on, as project_generate_shot_videos does.
  deps.tools.project_generate_shot_videos = async ({ shots, __isCancelled }: { shots: number[]; __isCancelled?: () => boolean }) => {
    for (const shot of shots) {
      if (__isCancelled?.()) break;
      sent.push(shot);
      stopped = true;
    }
    return { results: [] };
  };
  deps.isCancelled = () => stopped;
  deps.checkpoint = async () => { if (stopped) throw new Error('Stopped'); };
  const result = await runAutonomousProject('/p', deps) as { ok: boolean };
  assert.equal(result.ok, false);
  assert.deepEqual(sent, [1]);
  assert.equal(wasExported(), false);
});

test('opening another project holds the run: nothing more is sent until this one is open again (audit F-0009)', async () => {
  const { deps, state, wasExported } = makeDeps();
  state.shotPrompts.forEach((shot) => { shot.imageUrl = 'f'; });
  state.references = [];
  deps.chunkSize = 2;
  const sent: number[] = [];
  const held: string[] = [];
  deps.tools.project_generate_shot_videos = async ({ shots, __isCancelled }: { shots: number[]; __isCancelled?: () => boolean }) => {
    for (const shot of shots) {
      if (__isCancelled?.()) break;
      sent.push(shot);
      state.shotPrompts.find((entry) => entry.shot === shot)!.videoUrl = 'v';
      if (sent.length === 1) state.projectPath = '/other';
    }
    return { results: [] };
  };
  deps.onProblem = async (problem) => {
    held.push(problem.step);
    assert.equal(sent.length, held.length === 1 ? 1 : sent.length);
    if (problem.step === 'project') { state.projectPath = '/p'; return 'retry'; }
    return 'retry';
  };
  assert.equal(await runAutonomousProject('/p', deps), true);
  assert.equal(held[0], 'project');
  assert.deepEqual(sent, [1, 3, 4, 5, 2]);
  assert.equal(wasExported(), true);
});

test('one step is one batch: each group is told what the step already sent', async () => {
  const { deps } = makeDeps();
  const seen: unknown[] = [];
  const inner = deps.tools.project_generate_shot_images;
  deps.tools.project_generate_shot_images = async (args: any) => { seen.push(args.__runItems); return { ...(await inner(args) as object), submitted: (args.__runItems || 0) + args.shots.length }; };
  await runAutonomousProject('/p', deps);
  assert.deepEqual(seen, [0, 2, 4]);
});
