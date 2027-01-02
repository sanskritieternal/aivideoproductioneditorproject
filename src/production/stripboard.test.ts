import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCallSheetSummary, buildStripboard, type BreakdownScene } from './stripboard.ts';

test('stripboard groups scenes by location, setting, and time and builds call sheet summary', () => {
  const scenes: BreakdownScene[] = [
    { sceneNumber: 3, title: 'Rooftop chase', setting: 'EXT', time: 'NIGHT', location: 'Tower', characters: ['Maya', 'Ravi'], estimatedMinutes: 45, props: ['Flashlight'] },
    { sceneNumber: 1, title: 'Morning coffee', setting: 'INT', time: 'DAY', location: 'Cafe', characters: ['Maya'], estimatedMinutes: 20, props: ['Cup'] },
    { sceneNumber: 5, title: 'Rooftop reveal', setting: 'EXT', time: 'NIGHT', location: 'Tower', characters: ['Maya'], estimatedMinutes: 30, props: ['Map', 'Flashlight'] },
  ];

  const groups = buildStripboard(scenes);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].location, 'Cafe');
  assert.deepEqual(groups[1].sceneNumbers, [3, 5]);
  assert.equal(groups[1].totalMinutes, 75);
  assert.deepEqual(groups[1].props, ['Flashlight', 'Map']);

  const sheet = buildCallSheetSummary(scenes);
  assert.equal(sheet.totalScenes, 3);
  assert.equal(sheet.totalMinutes, 95);
  assert.deepEqual(sheet.uniqueLocations, ['Cafe', 'Tower']);
  assert.equal(sheet.castCalls[0].character, 'Maya');
  assert.deepEqual(sheet.castCalls[0].scenes, [1, 3, 5]);
  assert.equal(sheet.castCalls[0].totalMinutes, 95);
});
