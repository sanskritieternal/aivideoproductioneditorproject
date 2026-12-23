import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptCard, diffLines, makeProposal, openCards, refuseCard, sideBySide } from './changeCards.ts';
import { createBranch, deleteBranch, listBranches, proposalFromBranch, renameBranch, switchBranch } from './branches.ts';
import { restoreSnapshot, takeAutoSnapshot, takeSnapshot } from './versionHistory.ts';
import { proposeScriptPatch } from './aiCoWriter.ts';
import type { AuteurScriptState } from './types.ts';

const OLD = '[INTENT]\nमीरा अकेली है।\n\n[EXECUTION]\nS1 Mara walks.\n-> She stops.\n\nS2 Rain. (soft)\n\nS3 End.';
const NEW = '[INTENT]\nमीरा अकेली है, और डरी हुई।\n\n[EXECUTION]\nS1 Mara walks.\n-> She stops.\n-> She listens.\n\nS2 Rain. (soft)\n\nS3 The light goes out.\nS4 End.';

test('a proposal changes nothing by itself; every change is its own card', () => {
  const proposal = makeProposal(OLD, NEW, 'AI', 'x');
  assert.equal(proposal.cards.length, 3);
  assert.ok(proposal.cards.every((card) => card.status === 'open'));
  assert.deepEqual(proposal.cards[0].before, ['मीरा अकेली है।']);
  assert.deepEqual(proposal.cards[1], { ...proposal.cards[1], before: [], after: ['-> She listens.'] });
});

test('refusing all cards leaves the script alone; accepting all gives the proposed script, in any order', () => {
  for (const eol of ['\n', '\r\n']) {
    const old = OLD.replace(/\n/g, eol);
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0]]) {
      let text = old;
      let proposal = makeProposal(old, NEW, 'AI', 'x');
      for (const i of order) { const out = acceptCard(text, proposal, proposal.cards[i].id); assert.equal(out.error, undefined); text = out.text; proposal = out.proposal; }
      assert.equal(text, NEW.replace(/\n/g, eol));
      assert.equal(openCards(proposal).length, 0);
    }
  }
  let refused = makeProposal(OLD, NEW, 'AI', 'x');
  for (const card of refused.cards) refused = refuseCard(refused, card.id);
  const out = acceptCard(OLD, refused, refused.cards[0].id);
  assert.ok(out.error);
  assert.equal(out.text, OLD);
});

test('one accepted card changes only its own lines', () => {
  const proposal = makeProposal(OLD, NEW, 'AI', 'x');
  const out = acceptCard(OLD, proposal, proposal.cards[1].id);
  assert.equal(out.text, OLD.replace('-> She stops.', '-> She stops.\n-> She listens.'));
  assert.deepEqual(out.proposal.cards.map((c) => c.status), ['open', 'accepted', 'open']);
});

test("the writer's own edits after the proposal stay; a card about edited words is not applied", () => {
  const proposal = makeProposal(OLD, NEW, 'AI', 'x');
  const edited = `A new first line\n${OLD.replace('S3 End.', 'S3 My own end.')}`;
  const listens = acceptCard(edited, proposal, proposal.cards[1].id);
  assert.equal(listens.text, edited.replace('-> She stops.', '-> She stops.\n-> She listens.'));
  const end = acceptCard(edited, proposal, proposal.cards[2].id);
  assert.match(end.error!, /changed/);
  assert.equal(end.text, edited);
  assert.equal(end.proposal, proposal);
});

test('random proposals: accepting all cards always gives the proposed text', () => {
  let seed = 7;
  const rand = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 200; round += 1) {
    const lines = Array.from({ length: 2 + rand(12) }, () => ['', 'a', 'b', '-> c', 'S1 x'][rand(5)]);
    const next = lines.flatMap((line) => (rand(4) === 0 ? [] : rand(4) === 0 ? [line, `new ${rand(3)}`] : rand(5) === 0 ? [`changed ${rand(3)}`] : [line]));
    let text = lines.join('\n');
    let proposal = makeProposal(text, next.join('\n'), 'AI', '');
    for (const card of proposal.cards) { const out = acceptCard(text, proposal, card.id); assert.equal(out.error, undefined, JSON.stringify([lines, next])); text = out.text; proposal = out.proposal; }
    assert.equal(text, next.join('\n'));
  }
});

test('the diff keeps line numbers of both sides', () => {
  assert.deepEqual(diffLines('a\nb\nc', 'a\nx\nc').map((r) => [r.kind, r.oldLine, r.newLine]), [['same', 1, 1], ['removed', 2, undefined], ['added', undefined, 2], ['same', 3, 3]]);
  assert.deepEqual(sideBySide('a\nb\nc', 'a\nx\ny\nc').map((r) => [r.left, r.right, r.same]), [['a', 'a', true], ['b', 'x', false], [undefined, 'y', false], ['c', 'c', true]]);
});

test('branches keep their own text, and changes come over as cards only', () => {
  const start: AuteurScriptState = { scriptText: OLD, savedDocuments: [], snapshots: [] };
  assert.deepEqual(listBranches(start).map((b) => b.name), ['Main']);
  let state = createBranch(start, 'Dark ending');
  const dark = state.activeBranchId!;
  state = { ...state, scriptText: NEW };
  state = switchBranch(state, 'main');
  assert.equal(state.scriptText, OLD);
  assert.equal(listBranches(state).find((b) => b.id === dark)!.scriptText, NEW);
  const proposal = proposalFromBranch(state, dark);
  assert.equal(state.scriptText, OLD);
  assert.equal(proposal.cards.length, 3);
  assert.equal(switchBranch(state, dark).scriptText, NEW);
  assert.equal(switchBranch({ ...state, proposal }, dark).proposal, undefined);
  assert.throws(() => createBranch(state, 'dark ENDING'), /already/);
  assert.throws(() => deleteBranch(state, 'main'), /Main/);
  assert.throws(() => deleteBranch(switchBranch(state, dark), dark), /Open another/);
  assert.deepEqual(listBranches(deleteBranch(renameBranch(state, dark, 'Night'), dark)).map((b) => b.id), ['main']);
  assert.equal(takeSnapshot(switchBranch(state, dark), 'manual').snapshots!.at(-1)!.branchName, 'Dark ending');
});

test('live edits make one automatic snapshot a minute, and an old state without the new fields still works', () => {
  const one = takeAutoSnapshot({ scriptText: 'a' });
  assert.equal(takeAutoSnapshot({ ...one, scriptText: 'b' }).snapshots!.length, 1);
  assert.equal(takeAutoSnapshot({ ...one, scriptText: 'b' }, 60_000, Date.now() + 61_000).snapshots!.length, 2);
  assert.equal(restoreSnapshot({ ...one, scriptText: 'b' }, one.snapshots![0].id).scriptText, 'a');
});

test('the co-writer may ask back once; with answers it must give a script', async () => {
  const previous = process.env.API_KEY;
  process.env.API_KEY = 'test-key';
  try {
    const prompts: string[] = [];
    const ask = async (prompt: string) => { prompts.push(prompt); return prompts.length === 1 ? '{"questions":["Day or night?",""]}' : JSON.stringify({ patchedText: NEW, summary: 's' }); };
    const first = await proposeScriptPatch(OLD, 'make it dark', ask);
    assert.ok(first.ok);
    assert.deepEqual('questions' in first && first.questions, ['Day or night?']);
    const second = await proposeScriptPatch(OLD, 'make it dark', ask, [{ question: 'Day or night?', answer: 'Night' }]);
    assert.ok('patchedText' in second && second.patchedText === NEW);
    assert.match(prompts[1], /Night/);
  } finally {
    if (previous === undefined) delete process.env.API_KEY; else process.env.API_KEY = previous;
  }
});
