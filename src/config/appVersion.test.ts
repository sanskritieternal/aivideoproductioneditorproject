/** Sync rule (plan 50): the version in package.json and the newest release in CHANGELOG.md are the same. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseChangelog } from '../services/guideDocs.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the newest release in the changelog is the version in package.json', () => {
  const { version } = JSON.parse(read('../../package.json')) as { version: string };
  assert.equal(parseChangelog(read('../../CHANGELOG.md'))[0]?.version, version);
});

/**
 * Numbering rule (RELEASE_PROCESS.md): 3.2.0 to 3.2.299 is the old series, one number per build.
 * From 4.0.0 on, a minor series holds 100 builds (patch 0 to 99) and a major series holds 10
 * minor series (0 to 9): 4.0.99 is followed by 4.1.0 and 4.9.99 by 5.0.0. Every number appears
 * in the changelog, so a missing one is a failing test, not something to find by hand.
 */
const LAST_OLD_SERIES = [3, 2, 299] as const;
const parts = (v: string) => v.split('.').map(Number) as [number, number, number];
export function nextVersion(v: string): string {
  const [major, minor, patch] = parts(v);
  if (major === 3 && minor === 2) return patch < LAST_OLD_SERIES[2] ? `3.2.${patch + 1}` : '4.0.0';
  if (patch < 99) return `${major}.${minor}.${patch + 1}`;
  if (minor < 9) return `${major}.${minor + 1}.0`;
  return `${major + 1}.0.0`;
}

test('the numbering rule steps through series (3.2.299 to 4.0.0, 4.0.99 to 4.1.0, 4.9.99 to 5.0.0)', () => {
  assert.equal(nextVersion('3.2.298'), '3.2.299');
  assert.equal(nextVersion('3.2.299'), '4.0.0');
  assert.equal(nextVersion('4.0.0'), '4.0.1');
  assert.equal(nextVersion('4.0.99'), '4.1.0');
  assert.equal(nextVersion('4.9.99'), '5.0.0');
});

test('every version from 3.2.0 to the newest has a section in the changelog, none twice, none missing', () => {
  const versions = parseChangelog(read('../../CHANGELOG.md')).map((e) => e.version);
  const fromOldest = versions.filter((v) => { const [a, b] = parts(v); return a > 3 || (a === 3 && b >= 2); }).reverse();
  assert.equal(fromOldest[0], '3.2.0');
  const problems: string[] = [];
  for (let i = 1; i < fromOldest.length; i++) {
    const expected = nextVersion(fromOldest[i - 1]);
    if (fromOldest[i] !== expected) problems.push(`after ${fromOldest[i - 1]} the changelog has ${fromOldest[i]}, expected ${expected}`);
  }
  assert.deepEqual(problems.slice(0, 5), [], 'a changelog number is missing, twice or out of order: add a section (a skipped number gets one line saying so)');
});

test('no component writes an app version by hand', () => {
  const folder = new URL('../components/', import.meta.url);
  const typed = readdirSync(folder)
    .filter((name) => name.endsWith('.tsx'))
    .filter((name) => />\s*v\d+\.\d+\.\d+\b/.test(readFileSync(new URL(name, folder), 'utf8')));
  assert.deepEqual(typed, [], 'use APP_VERSION from config/appVersion.ts');
});
