import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun } from './brief.ts';
import { contextFromLibrary } from './checker/index.ts';
import { checkText, duplicateRun, filterRuns, importedText, runCheck, runState, stepLabel, stepReached } from './runList.ts';
import { EMPTY_SETTINGS, type Run } from './types.ts';

const library = { niches: [], structures: [], styles: [], frameRules: EMPTY_SETTINGS().frameRules };
const make = (topic: string, approved: number[] = [], niche = 'General'): Run => ({ ...createRun(topic, niche, 'step-by-step', library, new Date('2026-12-02T10:00:00Z')), approved });

test('where a run is: the last step approved, in words and as a number', () => {
  assert.equal(stepLabel([]), 'Brief (draft)');
  assert.equal(stepLabel([1, 2, 3, 4, 5]), 'Package approved, import next');
  assert.equal(stepLabel([1, 2, 3, 4, 5, 6, 7]), 'Imported into a project');
  assert.equal(stepReached([]), 0);
  assert.equal(stepReached([1, 2, 5]), 5);
});

test('the state of a run: draft, in progress, package approved, imported', () => {
  assert.equal(runState(make('a')), 'draft');
  assert.equal(runState(make('a', [1, 2])), 'working');
  assert.equal(runState(make('a', [1, 2, 3, 4, 5])), 'package');
  assert.equal(runState(make('a', [1, 2, 3, 4, 5, 7])), 'imported');
});

test('the check column is empty until the script and shots are approved, and never throws', () => {
  const ctx = contextFromLibrary({ niches: [], structures: [], settings: { frameRules: EMPTY_SETTINGS().frameRules } });
  assert.equal(runCheck(make('a', [1, 2, 3]), ctx), null);
  assert.equal(checkText(null), '—');
  const rough = runCheck(make('a', [1, 2, 3, 4]), ctx);
  assert.ok(rough === null || (typeof rough.errors === 'number' && typeof rough.warnings === 'number'));
  assert.equal(checkText({ errors: 0, warnings: 3 }), '3 warnings');
  assert.equal(checkText({ errors: 1, warnings: 1 }), '1 error, 1 warning');
  assert.equal(checkText({ errors: 0, warnings: 0 }), 'No problems');
});

test('imported column', () => {
  assert.equal(importedText(make('a')), 'No');
  assert.equal(importedText({ projectImport: { at: 'x', projectName: 'Why Kites Fly', shots: 9, scenes: 4, references: 5, scriptWords: 100 } }), 'Yes, in Why Kites Fly');
});

test('filters: search in name and topic, niche, state', () => {
  const runs = [make('Why kites fly', [1], 'Sanatan'), make('Honey bees', [], 'General'), make('Kite festival', [1, 2, 3, 4, 5, 7], 'Sanatan')];
  runs[0].brief.niche = 'Sanatan'; runs[2].brief.niche = 'Sanatan'; runs[1].brief.niche = 'General';
  const base = { search: '', niche: 'all', state: 'all' as const };
  assert.equal(filterRuns(runs, base).length, 3);
  assert.deepEqual(filterRuns(runs, { ...base, search: 'KITE' }).map((run) => run.topic), ['Why kites fly', 'Kite festival']);
  assert.equal(filterRuns(runs, { ...base, niche: 'General' }).length, 1);
  assert.deepEqual(filterRuns(runs, { ...base, state: 'imported' }).map((run) => run.topic), ['Kite festival']);
  assert.equal(filterRuns(runs, { search: 'kite', niche: 'Sanatan', state: 'working' }).length, 1);
});

test('duplicating a run: new id and name, same content, not imported, and the copy is independent', () => {
  const original = make('Why kites fly', [1, 2, 3, 4, 5, 6, 7]);
  original.projectImport = { at: 'x', projectName: 'P', shots: 1, scenes: 1, references: 1, scriptWords: 1 };
  const copy = duplicateRun(original, new Date('2026-12-03T10:00:00Z'));
  assert.notEqual(copy.id, original.id);
  assert.equal(copy.name, 'Why kites fly copy');
  assert.equal(copy.topic, original.topic);
  assert.deepEqual(copy.approved, [1, 2, 3, 4, 5, 6]);
  assert.equal(copy.projectImport, null);
  copy.brief.topic = 'changed';
  assert.notEqual(original.brief.topic, 'changed');
  assert.equal(original.projectImport?.projectName, 'P');
});
