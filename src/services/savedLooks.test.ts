import test from 'node:test';
import assert from 'node:assert/strict';
import { FILM_LOOKS } from '../data/filmLookData.ts';
import { cleanLook, deleteNamedLook, isLookEmpty, listNamedLooks, listRecentLooks, lookKey, recordRecentLook, saveNamedLook, MAX_RECENT_LOOKS } from './savedLooks.ts';

const memory = () => { const data = new Map<string, string>(); return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } }; };
const complete = FILM_LOOKS.filter((entry) => entry.type === 'complete');
const film = (index: number) => ({ primaryId: complete[index].id, intensity: 60 });

test('a look is empty only when it has no art style and no film look', () => {
  assert.equal(isLookEmpty({ visualStyle: '  ', filmLook: {} }), true);
  assert.equal(isLookEmpty({ visualStyle: 'Oil paint' }), false);
  assert.equal(isLookEmpty({ visualStyle: '', filmLook: film(0) }), false);
  assert.equal(isLookEmpty({ visualStyle: '', filmLook: { primaryId: complete[0].id, intensity: 0 } }), true);
});

test('a saved look drops the lock so it can be edited in the next project', () => {
  const clean = cleanLook({ visualStyle: ' Anime ', filmLook: { ...film(0), locked: true, lockedPrompt: 'frozen text' } });
  assert.equal(clean.visualStyle, 'Anime');
  assert.equal(clean.filmLook.locked, undefined);
  assert.equal(clean.filmLook.lockedPrompt, undefined);
  assert.equal(clean.filmLook.primaryId, complete[0].id);
});

test('named looks: save, replace under the same name, delete, and refuse empty or nameless', () => {
  const store = memory();
  assert.equal(saveNamedLook('', { visualStyle: 'x' }, store).ok, false);
  assert.equal(saveNamedLook('Empty', { visualStyle: '', filmLook: {} }, store).ok, false);
  const first = saveNamedLook('Warm cartoon', { visualStyle: 'Cartoon', filmLook: film(0) }, store);
  assert.ok(first.ok && !first.replaced);
  const second = saveNamedLook('warm CARTOON', { visualStyle: 'Cartoon v2' }, store);
  assert.ok(second.ok && second.replaced);
  assert.equal(listNamedLooks(store).length, 1);
  assert.equal(listNamedLooks(store)[0].look.visualStyle, 'Cartoon v2');
  deleteNamedLook(listNamedLooks(store)[0].id, store);
  assert.deepEqual(listNamedLooks(store), []);
});

test('recent looks: newest first, the same look moves to the front, at most five, empty ignored', () => {
  const store = memory();
  for (let i = 0; i < 7; i += 1) recordRecentLook({ visualStyle: `Style ${i}` }, store);
  let recent = listRecentLooks(store);
  assert.equal(recent.length, MAX_RECENT_LOOKS);
  assert.equal(recent[0].look.visualStyle, 'Style 6');
  recordRecentLook({ visualStyle: 'style 4 ' }, store);
  recent = listRecentLooks(store);
  assert.equal(recent.length, MAX_RECENT_LOOKS);
  assert.equal(recent[0].look.visualStyle, 'style 4');
  assert.equal(recent.filter((entry) => entry.look.visualStyle.toLowerCase() === 'style 4').length, 1);
  recordRecentLook({ visualStyle: '', filmLook: {} }, store);
  assert.equal(listRecentLooks(store).length, MAX_RECENT_LOOKS);
});

test('the same look has the same key, and different looks differ', () => {
  assert.equal(lookKey({ visualStyle: 'A', filmLook: film(0) }), lookKey({ visualStyle: ' a ', filmLook: { ...film(0), locked: true } }));
  assert.notEqual(lookKey({ visualStyle: 'A', filmLook: film(0) }), lookKey({ visualStyle: 'A', filmLook: film(1) }));
});

test('broken stored data gives an empty list, not a crash', () => {
  const store = memory();
  store.setItem('saved_looks_v1', '{not json');
  store.setItem('recent_looks_v1', '[1,null,{"look":5}]');
  assert.deepEqual(listNamedLooks(store), []);
  assert.deepEqual(listRecentLooks(store), []);
});
