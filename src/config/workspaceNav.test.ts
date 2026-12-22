import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The nav file imports icons (tsx), which the plain test runner cannot load, so groups and
// their items are read from its source, as in uiModesNavDrift.test.ts and singleSidebar.test.ts.
const source = readFileSync(new URL('./workspaceNav.ts', import.meta.url), 'utf8');

type ParsedGroup = { id: string; itemIds: string[] };

const parseGroups = (text: string): ParsedGroup[] => {
  const groups: ParsedGroup[] = [];
  const groupHeader = /id: '([A-Z0-9_]+)',\r?\n\s*name: '[^']*',\r?\n\s*description: '[^']*',\r?\n\s*icon: \w+,\r?\n\s*items: \[([\s\S]*?)\r?\n\s*\],/g;
  for (const match of text.matchAll(groupHeader)) {
    const itemIds = [...match[2].matchAll(/{ id: '([A-Z0-9_]+)'/g)].map((m) => m[1]);
    groups.push({ id: match[1], itemIds });
  }
  return groups;
};

const groups = parseGroups(source);

test('Scene Tools comes right after Script Generator', () => {
  const ids = groups.map((group) => group.id);
  const scriptGenIndex = ids.indexOf('SCRIPT_GENERATOR');
  assert.ok(scriptGenIndex >= 0, 'Script Generator group should exist');
  assert.equal(ids[scriptGenIndex + 1], 'SCENE_TOOLS');
});

test('Scene Tools holds exactly the four scene pages, in this order', () => {
  const sceneTools = groups.find((group) => group.id === 'SCENE_TOOLS');
  assert.ok(sceneTools, 'Scene Tools group should exist');
  assert.deepEqual(sceneTools!.itemIds, [
    'AUTEUR_SCRIPT_STUDIO',
    'CHOREOGRAPHY',
    'SCRIPT_CUE_TIMELINE',
    'SHOT_MANAGER',
  ]);
});

test('none of the four scene pages are left behind in another group', () => {
  const scenePageIds = new Set(['AUTEUR_SCRIPT_STUDIO', 'CHOREOGRAPHY', 'SCRIPT_CUE_TIMELINE', 'SHOT_MANAGER']);
  for (const group of groups) {
    if (group.id === 'SCENE_TOOLS') continue;
    for (const itemId of group.itemIds) {
      assert.ok(!scenePageIds.has(itemId), `${itemId} should not also appear in ${group.id}`);
    }
  }
});

test('each scene page appears exactly once across the whole nav', () => {
  const allItemIds = groups.flatMap((group) => group.itemIds);
  for (const id of ['AUTEUR_SCRIPT_STUDIO', 'CHOREOGRAPHY', 'SCRIPT_CUE_TIMELINE', 'SHOT_MANAGER']) {
    const count = allItemIds.filter((itemId) => itemId === id).length;
    assert.equal(count, 1, `${id} should appear exactly once, found ${count}`);
  }
});
