import test from 'node:test';
import assert from 'node:assert/strict';
import { cancelTask, clearFinishedTasks, dismissFailedCallsSince, getTasks, setTaskCenterContext, startTask, summarizeTasks } from './taskCenter.ts';

const cleanup = () => {
  for (const task of getTasks()) {
    if (task.status === 'running' || task.status === 'queued') cancelTask(task.id);
  }
  clearFinishedTasks();
};

test('stable keys deduplicate one active producer and preserve origin metadata', () => {
  cleanup();
  const first = startTask({
    key: 'project:demo:filming', label: 'Filming · 3 shots', kind: 'video',
    projectId: 'demo', workspaceId: 'project.filming', originLabel: 'Project · Filming', progress: 0,
  });
  const duplicate = startTask({ key: 'project:demo:filming', label: 'Duplicate', kind: 'video' });
  assert.equal(duplicate.id, first.id);
  assert.equal(getTasks().length, 1);
  assert.equal(getTasks()[0].originLabel, 'Project · Filming');
  first.complete('3 shots filmed');
  cleanup();
});

test('cancellation is terminal and a late provider completion cannot overwrite it', () => {
  cleanup();
  let cancelled = false;
  const task = startTask({ label: 'Storyboard batch', cancel: () => { cancelled = true; }, cancelMessage: 'Batch stopped safely.' });
  cancelTask(task.id);
  task.complete('Late completion');
  task.fail('Late failure');
  const record = getTasks().find((entry) => entry.id === task.id);
  assert.equal(cancelled, true);
  assert.equal(record?.status, 'cancelled');
  assert.equal(record?.message, 'Batch stopped safely.');
  cleanup();
});

test('summary counts queued/running and failed work consistently', () => {
  cleanup();
  const running = startTask({ label: 'Running' });
  const failed = startTask({ label: 'Failed' });
  failed.fail('No output');
  const summary = summarizeTasks(getTasks());
  assert.equal(summary.activeCount, 1);
  assert.equal(summary.failedCount, 1);
  running.complete();
  cleanup();
});

test('new jobs inherit the current project and workspace unless a producer is more specific', () => {
  cleanup();
  setTaskCenterContext({ projectId: 'project-1', workspaceId: 'sound', originLabel: 'Demo · Sound' });
  const inherited = startTask({ label: 'Generate speech', kind: 'audio' });
  const explicit = startTask({ label: 'Render scene', workspaceId: 'project.filming', originLabel: 'Project · Filming' });
  assert.deepEqual(
    { projectId: getTasks().find((task) => task.id === inherited.id)?.projectId, workspaceId: getTasks().find((task) => task.id === inherited.id)?.workspaceId },
    { projectId: 'project-1', workspaceId: 'sound' },
  );
  assert.equal(getTasks().find((task) => task.id === explicit.id)?.originLabel, 'Project · Filming');
  cleanup();
  setTaskCenterContext({});
});

test('job history retains the effective provider and stable model identity', () => {
  cleanup();
  const job = startTask({ label: 'Seedream', kind: 'image', provider: 'fal', modelId: 'bytedance/seedream/v5/pro/text-to-image' });
  job.complete('Saved');
  const record = getTasks().find((task) => task.id === job.id);
  assert.equal(record?.provider, 'fal');
  assert.equal(record?.modelId, 'bytedance/seedream/v5/pro/text-to-image');
  cleanup();
});

test('an owner that cancels its own row from inside the cancel callback stops exactly once', () => {
  cleanup();
  // Mirrors the Studio Agent runtime: the row's cancel callback asks the owner to stop,
  // and the owner's stop cancels the row again through its handle.
  let active: ReturnType<typeof startTask> | null = null;
  let stops = 0;
  const stopOwner = () => {
    stops += 1;
    const current = active;
    active = null;
    current?.cancel();
  };
  const task = startTask({
    label: 'Studio Agent · Write script', kind: 'agent', cancelMessage: 'Stopped.',
    cancel: () => { if (active?.id === task.id) stopOwner(); },
  });
  active = task;
  cancelTask(task.id);
  let record = getTasks().find((entry) => entry.id === task.id);
  assert.equal(stops, 1);
  assert.equal(record?.status, 'cancelled');
  assert.equal(record?.message, 'Stopped.');

  // Stopping from the owner's side (Stop Run button) cancels the row without re-entering the owner.
  const second = startTask({
    label: 'Studio Agent · Storyboard', kind: 'agent',
    cancel: () => { if (active?.id === second.id) stopOwner(); },
  });
  active = second;
  stopOwner();
  record = getTasks().find((entry) => entry.id === second.id);
  assert.equal(stops, 2);
  assert.equal(record?.status, 'cancelled');
  cleanup();
});

test('a failed batch and the single provider call it made count once in the header chip (APP-872)', () => {
  cleanup();
  const single = startTask({ label: 'Concept image', kind: 'image', projectId: 'p1', workspaceId: 'project.concept' });
  single.fail('Provider said no');
  const batch = startTask({ key: 'project:p1:batch:concept', label: 'Concept · 1 reference', kind: 'image', projectId: 'p1', workspaceId: 'project.concept' });
  batch.fail('Concept: 0 done, 1 failed.');
  const summary = summarizeTasks(getTasks());
  assert.equal(summary.failedCount, 1);
  assert.equal(summary.failed[0].key, 'project:p1:batch:concept');
  cleanup();
});

test('three failed items of one batch read as one batch, never four', () => {
  cleanup();
  for (let i = 0; i < 3; i += 1) startTask({ label: `Ref ${i}`, kind: 'image', projectId: 'p1', workspaceId: 'project.concept' }).fail('x');
  startTask({ key: 'project:p1:batch:concept', label: 'Concept', kind: 'image', projectId: 'p1', workspaceId: 'project.concept' }).fail('3 failed');
  assert.equal(summarizeTasks(getTasks()).failedCount, 1);
  cleanup();
});

test('failed calls not covered by a failed batch still count', () => {
  cleanup();
  // No batch record at all: a lone failed call counts.
  startTask({ label: 'Lone', kind: 'image', projectId: 'p1', workspaceId: 'project.concept' }).fail('x');
  assert.equal(summarizeTasks(getTasks()).failedCount, 1);
  // Another kind, another project, and a non-project page are not covered by the batch.
  startTask({ key: 'project:p1:batch:filming', label: 'Filming', kind: 'video', projectId: 'p1', workspaceId: 'project.filming' }).fail('x');
  startTask({ label: 'Other project', kind: 'video', projectId: 'p2', workspaceId: 'project.filming' }).fail('x');
  startTask({ label: 'Sound page', kind: 'video', projectId: 'p1', workspaceId: 'sound' }).fail('x');
  assert.equal(summarizeTasks(getTasks()).failedCount, 4);
  cleanup();
});

test('a refused try that the batch repeats is dropped from the failed count (APP-955)', () => {
  cleanup();
  const before = Date.now() - 1000;
  // Three provider calls were refused just now; one older failure and one of another kind and one on another page must stay.
  for (let i = 0; i < 3; i += 1) startTask({ label: `Clip ${i}`, kind: 'video', projectId: 'p1', workspaceId: 'project.filming' }).fail('HTTP 429: Too many concurrent generations');
  startTask({ label: 'Picture', kind: 'image', projectId: 'p1', workspaceId: 'project.storyboard' }).fail('x');
  startTask({ label: 'Sound page clip', kind: 'video', projectId: 'p1', workspaceId: 'sound' }).fail('x');
  const old = startTask({ label: 'Old clip', kind: 'video', projectId: 'p1', workspaceId: 'project.filming' });
  old.fail('older failure');
  const record = getTasks().find((task) => task.label === 'Old clip');
  if (record) record.finishedAt = before - 60_000;
  assert.equal(summarizeTasks(getTasks()).failedCount, 6);
  dismissFailedCallsSince({ kind: 'video', since: before });
  const left = getTasks().map((task) => task.label).sort();
  assert.deepEqual(left, ['Old clip', 'Picture', 'Sound page clip']);
  assert.equal(summarizeTasks(getTasks()).failedCount, 3);
  cleanup();
});

test('a batch own record is never dismissed by a retry', () => {
  cleanup();
  startTask({ key: 'project:p1:batch:filming', label: 'Filming', kind: 'video', projectId: 'p1', workspaceId: 'project.filming' }).fail('2 failed');
  dismissFailedCallsSince({ kind: 'video', since: Date.now() - 5000 });
  assert.equal(getTasks().length, 1);
  cleanup();
});

test('a failed shot run is not counted once the same run finished later (APP-1145)', () => {
  const base = { label: 'Film shot', kind: 'video' as const, progress: null, startedAt: 1, workspaceId: 'project.filming' };
  const failed = { ...base, id: 'a', status: 'failed' as const, runKey: 'video:26', updatedAt: 10, finishedAt: 10, error: 'quota' };
  const later = { ...base, id: 'b', status: 'done' as const, runKey: 'video:26', updatedAt: 20, finishedAt: 20 };
  const otherShot = { ...base, id: 'c', status: 'failed' as const, runKey: 'video:27', updatedAt: 12, finishedAt: 12, error: 'quota' };
  assert.equal(summarizeTasks([failed]).failedCount, 1);
  assert.equal(summarizeTasks([failed, later]).failedCount, 0);
  assert.equal(summarizeTasks([failed, later, otherShot]).failedCount, 1, 'another shot keeps its failure');
  assert.equal(summarizeTasks([{ ...later, updatedAt: 5, finishedAt: 5 }, failed]).failedCount, 1, 'a success from before the failure does not hide it');
});
