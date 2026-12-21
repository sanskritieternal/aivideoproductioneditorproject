import test from 'node:test';
import assert from 'node:assert/strict';
import { EXTRA_KINDS, checksFor, formSections, hasForm, sectionKey } from './extraBuilder.ts';
import { SOCIAL_EXTRAS, SOCIAL_EXTRA_GROUPS } from './socialExtras.ts';
import { addSocialExtrasIfNeeded } from './seed.ts';
import { createMemoryBackend, createScriptGenStore } from './store.ts';
import { EMPTY_SETTINGS } from './types.ts';

test('the twelve ready-made extras have unique ids, a form, and sections the builder accepts', () => {
  assert.equal(SOCIAL_EXTRAS.length, 12);
  assert.equal(new Set(SOCIAL_EXTRAS.map((extra) => extra.id)).size, 12);
  const kinds = EXTRA_KINDS.map((entry) => entry.kind);
  for (const extra of SOCIAL_EXTRAS) {
    assert.ok(hasForm(extra), `${extra.id} has a form`);
    assert.ok(extra.name.trim() && extra.purpose.trim() && extra.limits.length > 0, extra.id);
    const keys = extra.sections.map((section) => sectionKey(section.name));
    assert.equal(new Set(keys).size, keys.length, `${extra.id} has unique section keys`);
    for (const section of formSections(extra)) {
      assert.ok(kinds.includes(section.kind), `${extra.id}/${section.name} kind`);
      assert.ok(section.rules.trim().length > 20, `${extra.id}/${section.name} has rules for the model`);
      for (const check of section.checks ?? []) assert.ok(checksFor(section.kind).includes(check), `${extra.id}/${section.name} check ${check}`);
      if (section.kind === 'text' || section.kind === 'list' || section.kind === 'options') assert.ok((section.max ?? 0) > 0, `${extra.id}/${section.name} has a limit`);
      if (section.kind === 'list' || section.kind === 'options') assert.ok((section.count ?? 0) >= 2 || section.kind === 'list', `${extra.id}/${section.name} count`);
      if (section.kind === 'choice') assert.ok((section.choices ?? []).length >= 2, `${extra.id}/${section.name} choices`);
    }
  }
});

test('the limits written into the extras are the ones the app has on record', () => {
  const byId = new Map(SOCIAL_EXTRAS.map((extra) => [extra.id, extra]));
  const max = (id: string, name: string) => formSections(byId.get(id)!).find((section) => section.name === name)!.max;
  assert.equal(max('x-post', 'Posts'), 280);
  assert.equal(max('threads-post', 'Posts'), 500);
  assert.equal(max('youtube-shorts', 'Titles'), 100);
  assert.equal(max('blog-article', 'SEO title'), 60);
  assert.equal(max('newsletter', 'Subject lines'), 60);
  assert.ok(max('tiktok', 'Caption')! <= 2200 && max('instagram-reels', 'Caption')! <= 2200);
  assert.ok(max('linkedin-post', 'Post')! <= 3000);
  // the app does not claim to have re-checked them
  assert.ok(SOCIAL_EXTRAS.every((extra) => extra.checkedOn === ''));
});

test('the groups name every extra once', () => {
  const ids = SOCIAL_EXTRA_GROUPS.flatMap((group) => group.ids);
  assert.deepEqual([...ids].sort(), SOCIAL_EXTRAS.map((extra) => extra.id).sort());
});

test('a Library made before them gets the extras once, and a deleted one is not brought back', async () => {
  const store = createScriptGenStore(createMemoryBackend());
  await store.saveSettings(EMPTY_SETTINGS());
  assert.equal(await addSocialExtrasIfNeeded(store), 12);
  assert.equal((await store.extras.list()).length, 12);
  assert.equal(await addSocialExtrasIfNeeded(store), 0);
  await store.extras.remove('telegram');
  assert.equal(await addSocialExtrasIfNeeded(store), 0);
  assert.equal((await store.extras.list()).length, 11);
});

test('an extra with the same id is left as the user has it', async () => {
  const store = createScriptGenStore(createMemoryBackend());
  await store.saveSettings(EMPTY_SETTINGS());
  await store.extras.put({ ...SOCIAL_EXTRAS[0], purpose: 'My own words', edited: true });
  assert.equal(await addSocialExtrasIfNeeded(store), 11);
  assert.equal((await store.extras.get(SOCIAL_EXTRAS[0].id))?.purpose, 'My own words');
});
