// The field roundtrip (the check behind "a new field of Project work reaches the Script Generator without anyone looking").
// fieldGuide.ts makes the build fail when a field of Project work has no decision. This test makes sure that a decision of `written` is true:
// the 3D cartoon fixture (every field filled) is written as a package, the checker accepts it, the importer reads it back, and every field the
// guide calls written has a value on the saved project. A field marked written that the importer drops (APP-964: audioPolicy) fails here.
// Adding a field: decide it in fieldGuide.ts; if it is `written`, write it, read it back, and give it a value in cartoonFixture.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyProjectPackage, parseProjectPackage } from '../services/projectPackage.ts';
import { cartoonContext, cartoonRun } from './cartoonFixture.ts';
import { checkProject } from './checker/index.ts';
import { FIELD_GUIDES, REFERENCE_GUIDE, SHOT_GUIDE, STORY_GUIDE, WORLD_GUIDE, type Entry } from './fieldGuide.ts';
import { packageOf } from './shots.ts';

/** Written fields the fixture cannot show, each with the reason and the tracker row. Keep this list short; it only goes down. */
const KNOWN_GAPS: Record<string, string> = {
  'story.styleReferences': 'GEN-054: the app keeps pictures; the bible line is for reference only (owner decision 2026-12-20)',
  'story.directorPersonaPrompt': 'written only when the persona is a custom one; the fixture uses a stock persona',
  'story.directorPersonas': 'custom personas are a Director World list; the fixture has none',
  'story.directorPersonaPresets': 'custom persona stacks are a Director World list; the fixture has none',
  'story.commercialSubject': 'only for a commercial film',
  'story.publishDetails': 'made by the extras step of the wizard (YouTube metadata), not by the package files of this fixture',
  'story.extraDocuments': 'made by the extras step of the wizard, not by the package files of this fixture',
  'world.mapLegend': 'world lists a kids film does not need', 'world.factionsSummary': 'world lists a kids film does not need', 'world.glossary': 'world lists a kids film does not need',
  'world.mapRegions': 'world lists a kids film does not need', 'world.factions': 'world lists a kids film does not need', 'world.environments': 'world lists a kids film does not need',
  'world.lookStyleIds': 'world lists a kids film does not need', 'world.customLooks': 'world lists a kids film does not need',
};

const filled = (value: unknown): boolean => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0)
  && !(typeof value === 'object' && !Array.isArray(value) && Object.keys(value as object).length === 0);

test('every field the field guide calls written reaches the saved project when the full cartoon package is imported', () => {
  const run = cartoonRun();
  const files = packageOf(run);
  const checked = checkProject(files, cartoonContext());
  assert.deepEqual(checked.errors, [], 'the checker accepts the fixture package');
  assert.equal(checked.shots, 15, 'fifteen shots of 8 seconds are 120 seconds');
  const parsed = parseProjectPackage([
    { name: '1_Brief.md', text: files.brief }, { name: '2_Research.md', text: files.research }, { name: '3_Production_Bible.md', text: files.bible },
    { name: '4_Script.txt', text: files.script }, { name: '5_Shots.md', text: files.shots },
  ]);
  assert.deepEqual(parsed.warnings, [], 'the importer has nothing to say about the fixture package');
  const result = applyProjectPackage({ storyBible: { title: '', logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as never, references: [], shotPrompts: [], sceneWall: null } as never, parsed, { now: () => 1 });
  assert.deepEqual(result.report.skipped, [], 'nothing was left out on apply');
  const state = result.state as unknown as { storyBible: Record<string, unknown>; references: Array<Record<string, unknown>>; shotPrompts: Array<Record<string, unknown>> };
  const world = (state.storyBible.worldbuilding ?? {}) as Record<string, unknown>;
  const tables: Array<[string, Record<string, Entry>, Array<Record<string, unknown>>]> = [
    ['shot', SHOT_GUIDE, state.shotPrompts],
    ['reference', REFERENCE_GUIDE, state.references],
    ['story', STORY_GUIDE, [state.storyBible]],
    ['world', WORLD_GUIDE, [world]],
  ];
  const lost: string[] = [];
  for (const [name, guide, rows] of tables) {
    for (const [key, entry] of Object.entries(guide)) {
      if (entry.how !== 'written') continue;
      const gap = KNOWN_GAPS[`${name}.${key}`];
      const has = rows.some((row) => filled(row[key]));
      if (gap && has) lost.push(`${name}.${key} is in KNOWN_GAPS but now arrives; remove it from the list`);
      if (!gap && !has) lost.push(`${name}.${key} is marked written but has no value on the saved project (write it, read it back, and give it a value in cartoonFixture.ts)`);
    }
  }
  assert.deepEqual(lost, []);
  assert.ok(Object.keys(FIELD_GUIDES).length >= 12, 'every table of the guide is known');
});
