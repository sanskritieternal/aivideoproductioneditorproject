/**
 * Monotonic TypeScript escape-hatch ratchet for production code under `src/`.
 * Mirrors `designTokens.test.ts`: counts may only go down. When you remove `any`
 * usages in production code, lower the corresponding limit in the same change.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIMITS = {
  colonAny: 405,
  asAny: 169,
  angleAny: 44,
  totalAny: 618,
  tsIgnore: 0,
  tsExpectError: 0,
  tsNocheck: 0,
};

const root = fileURLToPath(new URL('../../', import.meta.url));
const walk = (folder: string): string[] => readdirSync(join(root, folder)).flatMap((name) => {
  const path = `${folder}/${name}`;
  return statSync(join(root, path)).isDirectory() ? walk(path) : [path];
});

const productionFiles = () => walk('src').filter((path) => (path.endsWith('.ts') || path.endsWith('.tsx')) && !/\.test\.|\.spec\./.test(path));

const countMatches = (pattern: RegExp) => productionFiles().reduce(
  (sum, path) => sum + (readFileSync(join(root, path), 'utf8').match(pattern)?.length ?? 0),
  0,
);

test('production code gains no new TypeScript any escape hatches', () => {
  const colonAny = countMatches(/:\s*any\b/g);
  const asAny = countMatches(/\bas\s+any\b/g);
  const angleAny = countMatches(/<any>/g);
  const totalAny = colonAny + asAny + angleAny;

  assert.ok(colonAny <= LIMITS.colonAny, `${colonAny} ": any" annotations in production src/, limit is ${LIMITS.colonAny}`);
  assert.ok(asAny <= LIMITS.asAny, `${asAny} "as any" assertions in production src/, limit is ${LIMITS.asAny}`);
  assert.ok(angleAny <= LIMITS.angleAny, `${angleAny} "<any>" type arguments in production src/, limit is ${LIMITS.angleAny}`);
  assert.ok(totalAny <= LIMITS.totalAny, `${totalAny} total any escape hatches in production src/, limit is ${LIMITS.totalAny}`);
});

test('production code contains no ts-ignore, ts-expect-error, or ts-nocheck pragmas', () => {
  assert.equal(countMatches(/@ts-ignore\b/g), LIMITS.tsIgnore, 'remove @ts-ignore from production src/');
  assert.equal(countMatches(/@ts-expect-error\b/g), LIMITS.tsExpectError, 'remove @ts-expect-error from production src/');
  assert.equal(countMatches(/@ts-nocheck\b/g), LIMITS.tsNocheck, 'remove @ts-nocheck from production src/');
});
