import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteNamedLook, listNamedLooks, saveNamedLook, addOwnStyle } from './savedLooks.ts';

const storeWith = (data: Record<string, unknown>) => {
  const map = new Map(Object.entries(data).map(([k, v]) => [k, JSON.stringify(v)]));
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
};
const old = [{ id: 'custom-1', label: 'Ink', prompt: 'ink wash', image: 'data:x', isCustom: true }];

test('own styles join the saved looks once, keep their id and picture, and the old list stays', () => {
  const store = storeWith({ custom_style_presets: old });
  assert.deepEqual(listNamedLooks(store).map((l) => [l.id, l.name, l.look.visualStyle, l.image]), [['custom-1', 'Ink', 'ink wash', 'data:x']]);
  deleteNamedLook('custom-1', store);
  assert.deepEqual(listNamedLooks(store), []);
  assert.equal(JSON.parse(store.getItem('custom_style_presets')!).length, 1);
});

test('a saved look with the same name is not overwritten by an own style', () => {
  const store = storeWith({ custom_style_presets: old, saved_looks_v1: [{ id: 'look-9', name: 'ink', look: { visualStyle: 'oil', filmLook: {} }, savedAt: '' }] });
  assert.deepEqual(listNamedLooks(store).map((l) => [l.name, l.look.visualStyle]), [['ink', 'oil'], ['Ink (style)', 'ink wash']]);
  addOwnStyle('Ink', 'charcoal', 'data:y', store);
  assert.deepEqual(listNamedLooks(store).map((l) => l.name), ['ink', 'Ink (style)', 'Ink 2']);
});

test('saving a look over one that has a picture keeps the picture', () => {
  const store = storeWith({ custom_style_presets: old });
  saveNamedLook('Ink', { visualStyle: 'ink, darker' }, store);
  assert.equal(listNamedLooks(store)[0].image, 'data:x');
});
