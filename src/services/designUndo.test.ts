import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rememberDesign, replaceQuestion, replacedCount, takeBackDesign } from './designUndo.ts';

const design = (n: number) => ({ elements: Array.from({ length: n }, (_, i) => ({ id: String(i) })) }) as never;

test('a design with layers is asked about, and comes back with Undo', () => {
  assert.equal(replaceQuestion(design(0)), null);
  assert.match(replaceQuestion(design(3))!, /3 layers/);
  const first = design(3);
  rememberDesign(first);
  assert.equal(replacedCount(), 1);
  assert.equal(takeBackDesign(), first);
  assert.equal(takeBackDesign(), undefined);
});

test('templates, campaign designs and previs sketches ask before replacing (audit F-0021, F-0050)', () => {
  const src = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
  assert.match(src('../workspaces/DesignWorkspace.tsx'), /onClick=\{\(\) => void chooseTemplate\(entry\.id\)\}/);
  assert.match(src('../App.tsx'), /onOpenDesign=\{async \(design\)[\s\S]{0,300}replaceQuestion[\s\S]{0,300}rememberDesign/);
  assert.match(src('../workspaces/PrevisWorkspace.tsx'), /const replaced = [\s\S]{0,400}confirmAction/);
});
