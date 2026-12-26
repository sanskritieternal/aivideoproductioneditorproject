// Plan 108, stage 5: the story so far, carried looks, the model pass and the check against the story.
import assert from 'node:assert/strict';
import test from 'node:test';
import { newEpisode, newMember, newSeason, newSeries, looksInEpisode } from './series.ts';
import { askFacts, buildFactsQuestion, checkAgainstStory, endLooks, readFacts, rulesFacts, startLookFor, storySoFar, storySoFarText, withCarriedLooks } from './storyState.ts';
import type { CastMember, EpisodeAfter, Series, StateFact } from './types.ts';

const NOW = '2026-12-26T00:00:00.000Z';
const fact = (id: string, over: Partial<StateFact> & Pick<StateFact, 'kind' | 'text'>): StateFact => ({ id, subject: { castId: 'meera', label: 'Meera' }, verified: 'unchecked', ...over });
const after = (facts: StateFact[], over: Partial<EpisodeAfter> = {}): EpisodeAfter => ({ at: NOW, by: 'owner', facts, endLooks: [], checked: true, ...over });

const meera: CastMember = { ...newMember('character', 'Meera'), id: 'meera', looks: [{ id: 'day', name: 'Everyday' }, { id: 'hurt', name: 'Injured' }] };
const raja: CastMember = { ...newMember('character', 'Raja'), id: 'raja', looks: [{ id: 'r1', name: 'Plain' }] };
const shop: CastMember = { ...newMember('place', 'Sweet shop'), id: 'shop' };
const palace: CastMember = { ...newMember('place', 'Palace'), id: 'palace' };

const series = (episodes: Array<Partial<ReturnType<typeof newEpisode>>>, extra: Partial<Series> = {}): Series =>
  newSeries('S', { cast: [meera, raja, shop, palace], seasons: [newSeason(1, episodes.map((over, index) => newEpisode({ id: `e${index + 1}`, ...over })))], ...extra }, NOW);

test('later facts on the same subject and kind replace earlier ones; other kinds stay', () => {
  const s = series([
    { after: after([fact('a', { kind: 'location', text: 'at the shop' }), fact('b', { kind: 'injury', text: 'cut hand' })]) },
    { after: after([fact('c', { kind: 'location', text: 'at the palace' })]) },
    {},
  ]);
  const so = storySoFar(s, 'e3');
  assert.deepEqual(so.map((entry) => entry.text), ['cut hand', 'at the palace']);
  assert.deepEqual(storySoFar(s, 'e2').map((entry) => entry.text), ['at the shop', 'cut hand']);
  assert.deepEqual(storySoFar(s, 'e1'), [], 'the first episode has no story before it');
  assert.deepEqual(storySoFar(s, 'nope'), []);
});

test('a fact that ends something closes the earlier facts on the subject (a death closes all kinds, other endings their own kind)', () => {
  const s = series([
    { after: after([fact('a', { kind: 'location', text: 'at the shop' }), fact('s', { kind: 'secret', text: 'owns the shop' }), fact('k', { subject: { castId: 'raja', label: 'Raja' }, kind: 'location', text: 'in jail' })]) },
    { after: after([fact('d', { kind: 'status', text: 'Meera died', ends: true })]) },
    { after: after([fact('t', { kind: 'secret', text: 'the secret is told', ends: true, subject: { castId: 'raja', label: 'Raja' } })]) },
    {},
  ]);
  const so = storySoFar(s, 'e4');
  assert.deepEqual(so.map((entry) => entry.id), ['k', 'd', 't'], 'Meera: only the death is left; Raja: the location stays, the secret told is a fact of its own');
});

test('the ending of a secret closes secrets of that subject but not its other facts', () => {
  const s = series([
    { after: after([fact('k', { subject: { castId: 'raja', label: 'Raja' }, kind: 'location', text: 'in jail' }), fact('s', { subject: { castId: 'raja', label: 'Raja' }, kind: 'secret', text: 'is a prince' })]) },
    { after: after([fact('t', { subject: { castId: 'raja', label: 'Raja' }, kind: 'secret', text: 'he told everyone', ends: true })]) },
    {},
  ]);
  assert.deepEqual(storySoFar(s, 'e3').map((entry) => entry.id), ['k', 't']);
});

test('facts of an episode the owner did not confirm are kept and flagged; the text says so', () => {
  const s = series([{ number: 1, after: after([fact('a', { kind: 'injury', text: 'bandage on the left wrist' })], { checked: false }) }, { after: after([fact('b', { kind: 'location', text: 'at the shop' })]) }, {}] as never);
  const so = storySoFar(s, 'e3');
  assert.deepEqual(so.map((entry) => entry.unconfirmed), [true, false]);
  const text = storySoFarText(s, 'e3');
  assert.match(text, /Meera \(injury\): bandage on the left wrist \[episode 1\] \[not confirmed\]/);
  assert.doesNotMatch(text.split('\n')[1], /not confirmed/);
  assert.equal(storySoFarText(s, 'e1'), '');
  assert.equal(storySoFarText(s, 'e3', 20).split('\n').length, 1, 'the oldest lines go first when the text is too long');
  assert.match(storySoFarText(s, 'e3', 20), /at the shop/);
});

test('rulesFacts: cliffhanger, open secrets and the last chosen looks', () => {
  const s = series([{ cliffhanger: 'The door opens.', openSecrets: ['Meera owns the shop', '  '], looks: [{ castId: 'meera', lookId: 'day' }, { castId: 'meera', lookId: 'hurt', fromScene: 3 }] }]);
  const rules = rulesFacts(s, 'e1');
  assert.deepEqual(rules.facts.map((entry) => [entry.kind, entry.text]), [['cliffhanger', 'The door opens.'], ['secret', 'Meera owns the shop']]);
  assert.deepEqual(rules.endLooks, [{ castId: 'meera', lookId: 'hurt' }]);
  assert.deepEqual(rules.facts.map((entry) => entry.id), rulesFacts(s, 'e1').facts.map((entry) => entry.id), 'the ids do not change between runs');
  assert.deepEqual(rulesFacts(s, 'nope'), { facts: [], endLooks: [] });
  assert.deepEqual(endLooks(s, 'e1'), rules.endLooks);
});

test('startLookFor: the look a character ended the last episode in; the newest episode wins; saved end looks beat the rules', () => {
  const s = series([
    { looks: [{ castId: 'meera', lookId: 'hurt', fromScene: 2 }] },
    {},
    {},
  ]);
  assert.equal(startLookFor(s, 'e3', 'meera'), 'hurt', 'carried over an episode that changed nothing');
  assert.equal(startLookFor(s, 'e1', 'meera'), undefined);
  assert.equal(startLookFor(s, 'e3', 'raja'), undefined);
  assert.equal(startLookFor(s, 'e3', 'shop'), undefined, 'places do not carry a look');
  const saved = series([{ looks: [{ castId: 'meera', lookId: 'hurt' }], after: after([], { endLooks: [{ castId: 'meera', lookId: 'day' }] }) }, {}]);
  assert.equal(startLookFor(saved, 'e2', 'meera'), 'day');
  const gone = series([{ after: after([], { endLooks: [{ castId: 'meera', lookId: 'deleted-look' }] }) }, {}]);
  assert.equal(startLookFor(gone, 'e2', 'meera'), undefined);
});

test('withCarriedLooks adds the start look only when the owner chose none for scene 1; looksInEpisode then uses it', () => {
  const s = series([{ looks: [{ castId: 'meera', lookId: 'hurt' }] }, {}, { looks: [{ castId: 'meera', lookId: 'day' }] }, { looks: [{ castId: 'meera', lookId: 'day', fromScene: 4 }] }]);
  assert.deepEqual(withCarriedLooks(s, 'e2'), [{ castId: 'meera', lookId: 'hurt', fromScene: 1 }]);
  assert.deepEqual(withCarriedLooks(s, 'e3'), [{ castId: 'meera', lookId: 'day' }], 'the owner chose scene 1');
  assert.deepEqual(withCarriedLooks(s, 'e1'), s.seasons[0].episodes[0].looks);
  const e2 = s.seasons[0].episodes[1];
  assert.equal(looksInEpisode(meera, { ...e2, looks: withCarriedLooks(s, 'e2') })[0].look.id, 'hurt');
  // chosen only from scene 4 on, after e3 ended in the first look: nothing to carry, the default stands
  assert.deepEqual(withCarriedLooks(s, 'e4'), [{ castId: 'meera', lookId: 'day', fromScene: 4 }]);
  assert.deepEqual(withCarriedLooks(s, 'nope'), []);
  // the carried look is the same as the first look: nothing is added
  const same = series([{ looks: [{ castId: 'meera', lookId: 'day' }] }, {}]);
  assert.deepEqual(withCarriedLooks(same, 'e2'), []);
});

// ---- the model pass --------------------------------------------------------------------------------------------------------------

const SCRIPT = 'INT. SWEET SHOP - NIGHT\nMEERA: I will never sell this shop.\nShe wraps a bandage on her left wrist.';

test('buildFactsQuestion needs a script and puts the story so far and the script in the prompt', () => {
  const s = series([{ script: SCRIPT }, { script: '' }]);
  const { prompt, schema } = buildFactsQuestion(s, 'e1');
  assert.match(prompt, /I will never sell this shop/);
  assert.match(prompt, /Cast: Meera, Raja, Sweet shop, Palace/);
  assert.ok(schema);
  assert.throws(() => buildFactsQuestion(s, 'e2'), /script/);
  assert.throws(() => buildFactsQuestion(s, 'nope'), /not in the series/);
});

test('readFacts: a fact keeps a quote only when the line is in the script; the others are marked', () => {
  const s = series([{ script: SCRIPT }]);
  const answer = JSON.stringify({ facts: [
    { subject: 'meera', kind: 'injury', text: 'Her left wrist is bandaged.', quote: 'She wraps a bandage on her left wrist.' },
    { subject: 'Meera', kind: 'secret', text: 'She will keep the shop.', quote: 'MEERA: I never ever sell this shop.' },
    { subject: 'The old king', kind: 'bogus', text: 'He is far away.', quote: '' },
    { subject: 'x', kind: 'status', text: '', quote: 'nothing' },
  ] });
  const facts = readFacts(s, 'e1', `Here you go:\n${answer}`);
  assert.equal(facts.length, 3);
  assert.equal(facts[0].quote, 'She wraps a bandage on her left wrist.');
  assert.equal(facts[0].subject.castId, 'meera');
  assert.equal(facts[0].quoteMissing, undefined);
  assert.equal(facts[1].quote, undefined);
  assert.equal(facts[1].quoteMissing, true);
  assert.equal(facts[2].kind, 'world', 'a kind that does not exist becomes world');
  assert.equal(facts[2].subject.castId, undefined);
  assert.ok(facts.every((entry) => entry.verified === 'unchecked'));
  assert.throws(() => readFacts(s, 'e1', 'not json'), /did not answer/);
});

test('askFacts joins the free facts with the model facts and does not repeat a free fact', async () => {
  const s = series([{ script: SCRIPT, cliffhanger: 'The door opens at midnight.' }]);
  const after = await askFacts(s, 'e1', async () => JSON.stringify({ facts: [
    { subject: 'Where the last episode stopped', kind: 'cliffhanger', text: 'duplicate of the rule', quote: SCRIPT.split('\n')[0] },
    { subject: 'Meera', kind: 'injury', text: 'bandage', quote: 'She wraps a bandage on her left wrist.' },
  ] }), NOW);
  assert.equal(after.by, 'model');
  assert.equal(after.checked, false);
  assert.deepEqual(after.facts.map((entry) => entry.kind), ['cliffhanger', 'injury']);
  assert.equal(after.facts[0].text, 'The door opens at midnight.');
});

// ---- the check ---------------------------------------------------------------------------------------------------------------------

const deadMeera = after([fact('d', { kind: 'status', text: 'Meera died in the fire', ends: true })]);

test('a character who is gone for good speaks: found in both script forms, once for each scene; a flashback is allowed', () => {
  const s = series([
    { after: deadMeera },
    { script: 'INT. SHOP - DAY\nMEERA: Hello again.\nRAJA: Who are you?\n\nINT. PALACE - DAY\nMeera: I am back.\nMEERA: Still here.\n\nRAJA\nHush.\n\nMEERA (V.O.)\nI see you.' },
  ]);
  const found = checkAgainstStory(s, 'e2');
  assert.deepEqual(found.map((entry) => [entry.level, entry.place]), [['must', 'Scene 1'], ['must', 'Scene 2']]);
  assert.equal(found[0].evidence, 'MEERA: Hello again.');
  assert.match(found[0].effect, /episode 1: Meera died in the fire/);
  // The one in screenplay form is a speaker too.
  const alone = series([{ after: deadMeera }, { script: 'INT. A - DAY\nMEERA (V.O.)\nI see you.' }]);
  assert.equal(checkAgainstStory(alone, 'e2').length, 1);
  const flash = series([{ after: deadMeera }, { script: 'INT. A - DAY\nRAJA: Alone.\n=== PART: Memory ===\nINT. B - DAY\nMEERA: Remember me?', parts: [{ id: 'm', title: 'Memory', kind: 'chapter', flashback: true }] }]);
  assert.deepEqual(checkAgainstStory(flash, 'e2'), []);
  const notFlash = series([{ after: deadMeera }, { script: flash.seasons[0].episodes[1].script }]);
  assert.equal(checkAgainstStory(notFlash, 'e2').length, 1);
});

test('nothing is found when nobody is gone, the same episode holds the death, or the text only names the dead', () => {
  const s = series([{ after: after([fact('i', { kind: 'injury', text: 'hurt' })]) }, { script: 'INT. A - DAY\nMEERA: I am here.' }]);
  assert.deepEqual(checkAgainstStory(s, 'e2'), []);
  const same = series([{ script: 'INT. A - DAY\nMEERA: I am here.', after: deadMeera }]);
  assert.deepEqual(checkAgainstStory(same, 'e1'), []);
  const named = series([{ after: deadMeera }, { script: 'INT. A - DAY\nRAJA: We miss Meera so much.' }]);
  assert.deepEqual(checkAgainstStory(named, 'e2'), []);
  assert.deepEqual(checkAgainstStory(named, 'nope'), []);
  const revived = series([{ after: deadMeera }, { after: after([fact('r', { kind: 'status', text: 'alive after all' })]) }, { script: 'INT. A - DAY\nMEERA: Hello.' }]);
  assert.deepEqual(checkAgainstStory(revived, 'e3'), []);
});

test('a character in two places in the same scene', () => {
  const s = series([{ script: 'INT. SWEET SHOP - DAY\nMeera stands at the Sweet shop counter.\nMeera sits in the Palace and laughs.\n\nINT. PALACE - DAY\nMeera waits in the Palace.' }]);
  const found = checkAgainstStory(s, 'e1');
  assert.equal(found.length, 1);
  assert.equal(found[0].place, 'Scene 1');
  assert.match(found[0].effect, /Meera is in 2 places/);
  const phone = series([{ script: 'INT. SWEET SHOP - DAY\nMeera is at the Sweet shop and calls the king.\nMeera hears him in the Palace.' }]);
  assert.deepEqual(checkAgainstStory(phone, 'e1'), [], 'a phone call is not counted');
  const moves = series([{ script: 'INT. SWEET SHOP - DAY\nMeera is at the Sweet shop.\n\nINT. PALACE - DAY\nMeera is in the Palace.' }]);
  assert.deepEqual(checkAgainstStory(moves, 'e1'), [], 'two scenes are two times');
});

test('a secret that must stay open is told: from the plan and from the story so far', () => {
  const s = series([
    { after: after([fact('s', { subject: { label: 'The king' }, kind: 'secret', text: 'the king is the thief' })]) },
    { openSecrets: ['Meera owns the sweet shop'], script: 'INT. SHOP - DAY\nRAJA: Meera, you secretly own the sweet shop!\nMEERA: Keep quiet.\nRAJA: And the king is the thief, I saw it.' },
  ]);
  const found = checkAgainstStory(s, 'e2');
  assert.equal(found.length, 2);
  assert.ok(found.every((entry) => entry.level === 'must' && entry.place === 'Scene 1'));
  assert.match(found[0].effect, /plan of this episode/);
  assert.match(found[1].effect, /story so far/);
  const quiet = series([{ openSecrets: ['Meera owns the sweet shop'], script: 'INT. SHOP - DAY\nRAJA: Nice sweets.\nMEERA: Take some.' }]);
  assert.deepEqual(checkAgainstStory(quiet, 'e1'), []);
  const told = series([{ after: after([fact('s', { kind: 'secret', text: 'the king is the thief' }), fact('t', { kind: 'secret', text: 'everyone knows', ends: true })]) }, { script: 'INT. A - DAY\nRAJA: The king is the thief.' }]);
  assert.deepEqual(checkAgainstStory(told, 'e2'), [], 'a secret that was told is not open any more');
});
