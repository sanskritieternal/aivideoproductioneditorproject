// A shot that says "No factual claim" states no fact, so the checker does not ask it for a source (GEN-057). A narrated shot with neither a source link
// nor that line still gets the warning.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cartoonContext, cartoonRun } from '../cartoonFixture.ts';
import { packageOf } from '../shots.ts';
import { checkProject } from './index.ts';

const noSourceWarnings = (shots: string): string[] => {
  const files = { ...packageOf(cartoonRun()), shots };
  return checkProject(files, cartoonContext()).warnings.filter((w) => w.includes('cites no source'));
};

test('a shot that says No factual claim is not asked for a source; one with neither a link nor that line is', () => {
  const files = packageOf(cartoonRun());
  assert.deepEqual(noSourceWarnings(files.shots), [], 'the cartoon says No factual claim on every shot');
  const stripped = files.shots.replace(/^No factual claim\.?$/gm, '');
  const warned = noSourceWarnings(stripped);
  assert.ok(warned.length >= 10, `without the line the narrated shots that cite no link are warned (got ${warned.length})`);
});
