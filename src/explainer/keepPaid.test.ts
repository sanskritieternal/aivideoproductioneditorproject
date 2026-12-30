import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { carryUnchanged, lossQuestion, paidWork } from './keepPaid.ts';

const done = { state: 'done' as const, bytes: new Uint8Array([1]) };
const scene = (text: string) => ({ text } as never);
const cue = (prompt: string) => ({ prompt } as never);

test('the question names what would be lost, and nothing is asked when nothing is finished', () => {
  assert.equal(lossQuestion(paidWork({ '0-0': { state: 'failed', error: 'x' } }, {}, false)), null);
  assert.match(lossQuestion(paidWork({ '0-0': done, '0-1': done }, { '0': done }, true))!, /2 pictures, 1 clip, the recorded voice/);
});

test('a new plan keeps the pictures and clip of a scene whose words did not change', () => {
  const before = { scenes: [scene('One.'), scene('Two.')], cues: [[cue('old a')], [cue('old b')]] };
  const after = { scenes: [scene('Zero.'), scene('Two.')], cues: [[cue('new z')], [cue('new b')]] };
  const kept = carryUnchanged(before, after, { '0-0': done, '1-0': done }, { '1': done });
  assert.deepEqual(Object.keys(kept.results), ['1-0']);
  assert.deepEqual(Object.keys(kept.clips), ['1']);
  assert.equal(kept.planned.cues[1], before.cues[1]);
  assert.equal(kept.planned.cues[0], after.cues[0]);
});

test('the page stays while other pages are open, and asks before discarding', () => {
  const page = readFileSync(new URL('./ExplainerWorkspace.tsx', import.meta.url), 'utf8');
  assert.equal((page.match(/await mayDiscard\(/g) || []).length, 4, 'language, plan again, style, shape');
  const registry = readFileSync(new URL('../workspaces/studioToolsRegistry.ts', import.meta.url), 'utf8');
  assert.match(registry, /id: 'EXPLAINER_VIDEOS',[\s\S]{0,400}keepAlive: true/);
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /display: id === shownToolId[\s\S]{0,400}findStudioTool\(id\)!/);
});
