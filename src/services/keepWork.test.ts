import test from 'node:test';
import assert from 'node:assert/strict';
import { addFoundCards, keepReplacedCopy, keepShotCards } from './keepWork.ts';
import { answerConfirmation, chooseAction, getDialogState, subscribeDialogs } from './appDialogs.ts';
import { buildSceneWallFromProjectContext } from '../data/sceneWallTypes.ts';

test('cards that were there before a script analysis are never merged or dropped (F-0057)', () => {
  const card = (name: string, note = '') => ({ name, note });
  const current = [card('Kitchen - Day'), card('Kitchen - Night'), card('Meena'), card('Meena (wedding dress)')];
  const result = addFoundCards(current, [card('Kitchen', 'found'), card('Raja')], (item) => item.name.split(/ [-(]/)[0].toLowerCase(), (existing, find) => ({ ...existing, note: existing.note || find.note }));
  assert.deepEqual(result.map((item) => item.name), ['Kitchen - Day', 'Kitchen - Night', 'Meena', 'Meena (wedding dress)', 'Raja']);
});

test('a second analysis keeps the notes and shot cards on the Scene Wall (F-0096)', () => {
  const input = { scriptText: 'INT. KITCHEN - DAY\nShe cooks.', shotPrompts: [], references: [], enabled: true, contextEntries: [{ slugline: 'INT. KITCHEN - DAY', summary: 'AI summary', shotHints: ['AI hint'] }] };
  const first = buildSceneWallFromProjectContext({ ...input, existing: null } as any);
  const edited = { ...first, scenes: first.scenes.map((scene, i) => (i ? scene : { ...scene, notes: 'MY NOTES: keep red door', shotCards: [{ id: 'mine', code: 'X', title: 'My hand-made card', notes: '' }] })) };
  const second = buildSceneWallFromProjectContext({ ...input, existing: edited } as any);
  assert.equal(second.scenes[0].notes, 'MY NOTES: keep red door');
  assert.deepEqual(second.scenes[0].shotCards.map((card) => card.title), ['My hand-made card']);
  const card = (title: string) => ({ id: title, code: title, title, notes: '' });
  assert.deepEqual(keepShotCards([card('a')], [card('b'), card('c')]).map((item) => item.title), ['a', 'c']);
});

test('a question with three answers', async () => {
  const stop = subscribeDialogs(() => undefined);
  const ask = () => chooseAction('Outfits exist.', { confirmLabel: 'Replace', extraLabel: 'Add' });
  for (const [answer, expected] of [[[true], 'confirm'], [[true, 'extra'], 'extra'], [[false], 'cancel']] as const) {
    const pending = ask();
    const [question] = getDialogState().confirmations;
    assert.equal(question.extraLabel, 'Add');
    answerConfirmation(question.id, answer[0], answer[1]);
    assert.equal(await pending, expected);
  }
  stop();
});

test('what is replaced is kept as a dated file in the project', async () => {
  const written: any[] = [];
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { electron: { project: { saveProject: async () => ({ ok: true }), writeProjectFile: async (payload: any) => { written.push(payload); return { ok: true }; } } } } });
  try {
    const path = await keepReplacedCopy('F:/film', 'script', { script: 'old' }, new Date('2026-12-30T10:20:30Z'));
    assert.equal(path, 'history/replaced/script_2026-12-30T10-20-30.json');
    assert.equal(written[0].relativePath, path);
    assert.equal(await keepReplacedCopy(null, 'script', {}), null);
  } finally {
    if (before) Object.defineProperty(globalThis, 'window', before);
    else delete (globalThis as { window?: unknown }).window;
  }
});
