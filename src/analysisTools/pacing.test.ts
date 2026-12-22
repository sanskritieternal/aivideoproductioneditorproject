import test from 'node:test';
import assert from 'node:assert/strict';
import type { ShotPrompt } from '../types';
import '../mcp/modules/pacingTools.ts';
import { createMcpHarness, createTestContext } from '../mcp/mcpHarness.ts';
import { comparePace, paceCsv, planPace, readPace, type PaceRaw } from './pacing.ts';

const flat = (seconds: number, at: (t: number) => number) => Array.from({ length: Math.round(seconds * 10) }, (_, i) => at(i / 10));
const raw = (patch: Partial<PaceRaw> = {}): PaceRaw => ({ duration: 24, cuts: [8, 16], hasSound: true, step: 0.1, levels: flat(24, (t) => (t < 22 ? -20 : -80)), talk: [{ start: 4, end: 7 }, { start: 16, end: 21 }], ...patch });

test('shot length, talking, hook and ending come out as numbers with times', () => {
  const p = readPace(raw());
  assert.deepEqual([p.shots.length, p.averageShot, p.middleShot, p.longestShot, p.cutsPerMinute], [3, 8, 8, 8, 5]);
  assert.deepEqual([p.talkSeconds, p.talkShare, p.firstTalkAt], [8, 33, 4]);
  assert.deepEqual([p.hookAt, p.hookWhy], [4, 'talk']);
  assert.deepEqual([p.lastShot, p.afterLastTalk, p.quietAtEnd], [8, 3, 2]);
});

test('the hook is the first change in the opening, or what the user sets', () => {
  assert.deepEqual([readPace(raw({ cuts: [1.5, 16] })).hookAt, readPace(raw({ cuts: [1.5, 16] })).hookWhy], [1.5, 'cut']);
  const jump = raw({ talk: [], cuts: [], levels: flat(24, (t) => (t < 2 ? -60 : -15)) });
  assert.deepEqual([readPace(jump).hookAt, readPace(jump).hookWhy], [2, 'loud']);
  assert.deepEqual([readPace(raw({ talk: [], cuts: [20] })).hookAt, readPace(raw({ talk: [], cuts: [20] })).hookWhy], [null, 'none']);
  assert.deepEqual([readPace(raw(), 0).hookAt, readPace(raw(), 0).hookWhy], [0, 'you']);
  assert.equal(readPace(raw(), 99).hookWhy, 'talk', 'a time after the end is ignored');
});

test('without a sound track talking is unknown, not zero', () => {
  const p = readPace(raw({ hasSound: false, levels: [], talk: [], step: 0 }));
  assert.deepEqual([p.talkSeconds, p.talkShare, p.quietAtEnd], [null, null, null]);
});

test('the table compares with the middle of the references and the file leaves out names', () => {
  const refs = [readPace(raw({ cuts: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22] })), readPace(raw({ cuts: [4, 8, 12, 16, 20] })), readPace(raw({ cuts: [4, 8, 12, 16, 20] }))];
  const row = comparePace(readPace(raw()), refs).find((r) => r.key === 'averageShot')!;
  assert.deepEqual([row.mine, row.references, row.middle, row.note], ['8 s', ['2 s', '4 s', '4 s'], '4 s', '4 s more']);
  assert.match(paceCsv(readPace(raw()), refs), /Reference 3/);
  assert.equal(comparePace(null, refs)[1].note, '');
});

test('the storyboard plan can stand in for the episode', () => {
  const p = planPace([{ shot: 2, clipSeconds: 6, voiceoverText: 'Hello there', voiceoverDurationSeconds: 2 }, { shot: 1, clipSeconds: 3 }] as ShotPrompt[])!;
  assert.deepEqual([p.duration, p.averageShot, p.talkSeconds, p.firstTalkAt, p.hookAt], [9, 4.5, 2, 3, 3]);
  assert.equal(planPace([]), null);
});

test('the agent tool measures through the desktop bridge and gives timecodes', async () => {
  const { ctx } = createTestContext({ extras: { shotPrompts: [] } });
  const mcp = await createMcpHarness(ctx);
  const asked: unknown[] = [];
  const holder = globalThis as { window?: unknown };
  const before = holder.window;
  holder.window = { electron: { pacing: { measure: async (payload: unknown) => { asked.push(payload); return { ok: true, ...raw() }; } } } };
  try {
    const out = await mcp.call('analysis_compare_pace', { references: ['C:/a.mp4'], episode: 'C:/b.mp4', sensitivity: 'high' });
    assert.deepEqual(asked, [{ filePath: 'C:/b.mp4', threshold: 0.18 }, { filePath: 'C:/a.mp4', threshold: 0.18 }]);
    assert.equal((out.episode as { hook: { at: string } }).hook.at, '0:04.0');
    assert.equal(JSON.stringify(out).includes('a.mp4'), false);
  } finally { holder.window = before; mcp.dispose(); }
});
