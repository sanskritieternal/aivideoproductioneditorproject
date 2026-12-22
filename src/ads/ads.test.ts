import assert from 'node:assert/strict';
import test from 'node:test';
import { adKey, addHooks, addScripts, adPrompt, adProblems, adsToMake, buildScriptsPrompt, chosenAds, claimsOf, cleanAdSet, confirmClaim, keptAction, newAdSet, removeClaim, removeReference, sentencesOf, shownAction, soundsLikeCustomer } from './adRules.ts';
import { runAds } from './adRun.ts';
import type { AdSet } from './adTypes.ts';

const picture = (id: string, kind: 'product' | 'presenter' | 'place' | 'other', name: string, more = {}) => ({ id, kind, name, url: 'data:image/png;base64,AA==', ...more });
const base = (): AdSet => ({
  ...newAdSet(), product: 'Copper bottle', facts: 'Made from pure copper. Holds 950 ml.',
  references: [picture('p', 'product', 'Copper bottle'), picture('a', 'presenter', 'Asha', { who: 'synthetic' }), picture('k', 'place', 'Morning kitchen'), picture('r', 'presenter', 'Ravi', { who: 'agreed', person: 'Ravi K' })],
  hooks: [{ id: 'h1', text: 'Is your bottle hiding something?' }, { id: 'h2', text: 'Look at this copper.' }],
  picks: [adKey('h1', 'demo', 'a'), adKey('h1', 'demo', 'r'), adKey('h2', 'unboxing', 'r')],
});
const reply = JSON.stringify({
  ads: [{ id: 'h1|demo', action: '@presenter stands in @place and holds up @product', rest: 'This one is pure copper. It keeps water cool till evening. See it on our site.' }, { id: 'h2|unboxing', action: '@presenter opens a box and lifts out @product.', rest: 'It holds 950 ml. See it on our site.' }, { id: 'x|demo', action: 'no', rest: '' }],
  sentences: [{ text: 'This one is pure copper.', claim: 'Made from pure copper' }, { text: 'It keeps water cool till evening.', claim: 'Keeps water cool till evening' }, { text: 'It holds 950 ml.', claim: '' }, { text: 'See it on our site.', claim: '' }],
});
const written = () => { const set = { ...base(), notes: { 'is your bottle hiding something': '', 'look at this copper': '' } }; return addScripts(set, ['h1|demo', 'h2|unboxing'], reply).set; };
const model = { references: 9, label: 'Model' };

test('sentences are cut at the ends of sentences, not inside numbers', () => {
  assert.deepEqual(sentencesOf('It costs 9.50 today. Is it new? हाँ, यह नया है। Yes'), ['It costs 9.50 today.', 'Is it new?', 'हाँ, यह नया है।', 'Yes']);
});
test('the grid gives the ads in order and forgets presenters that are gone', () => {
  const set = base();
  assert.equal(chosenAds(set).length, 3);
  assert.deepEqual(chosenAds(removeReference(set, 'r')), ['h1|demo|a']);
});
test('picture names follow the presenter and come back as names that fit all', () => {
  const set = written();
  assert.equal(shownAction(set, 'h1|demo|r', set.scripts['h1|demo'].action), '@image4 stands in @image3 and holds up @image1');
  assert.equal(keptAction(set, 'h1|demo|r', '@image4 smiles at @image1'), '@presenter smiles at @product');
  assert.match(buildScriptsPrompt(set, ['h1|demo']), /h1\|demo/);
});
test('every claim must be answered; a fact in the user’s own words is still asked', () => {
  let set = written();
  assert.deepEqual(claimsOf(set).map((claim) => claim.text), ['Made from pure copper', 'Keeps water cool till evening']);
  assert.ok(adProblems(set, model).some((line) => /2 claims need/.test(line)));
  set = confirmClaim(set, claimsOf(set)[0]);
  set = removeClaim(set, claimsOf(set)[1]);
  assert.equal(set.scripts['h1|demo'].rest, 'This one is pure copper. See it on our site.');
  assert.deepEqual(adProblems(set, model), []);
});
test('a number the user never gave stays a claim, whatever the model says', () => {
  const set = written();
  const next = addScripts(set, ['h2|unboxing'], JSON.stringify({ ads: [{ id: 'h2|unboxing', action: '@presenter shows @product', rest: 'It lasts 40 years.' }], sentences: [{ text: 'It lasts 40 years.', claim: '' }] })).set;
  const claim = claimsOf(next).find((entry) => entry.sentences.includes('It lasts 40 years.'));
  assert.deepEqual(claim?.notInFacts, ['40']);
});
test('a sentence the user edits is asked again', () => {
  let set: AdSet = { ...written(), seconds: 10 };
  for (const claim of claimsOf(set)) set = confirmClaim(set, claim);
  assert.deepEqual(adProblems(set, model), []);
  set = { ...set, scripts: { ...set.scripts, 'h1|demo': { ...set.scripts['h1|demo'], rest: 'It heals you.' } } };
  assert.ok(adProblems(set, model).some((line) => /1 claim needs/.test(line)));
});
test('removing a claim that is the hook takes the hook and its ads away', () => {
  let set = written();
  set = { ...set, notes: { ...set.notes, 'look at this copper': 'It is copper' } };
  set = removeClaim(set, claimsOf(set).find((claim) => claim.text === 'It is copper')!);
  assert.deepEqual(set.hooks.map((hook) => hook.id), ['h1']);
  assert.equal(set.scripts['h2|unboxing'], undefined);
});
test('an AI presenter cannot speak as a customer; a real person who agreed can, once it is confirmed', () => {
  assert.ok(soundsLikeCustomer('I stopped buying plastic.'));
  assert.ok(soundsLikeCustomer('मैंने इसे खरीदा।'));
  assert.ok(!soundsLikeCustomer('I will show you how it works.'));
  let set = written();
  set = { ...set, seconds: 10, hooks: [{ id: 'h1', text: 'I stopped buying plastic.' }, set.hooks[1]] };
  for (const claim of claimsOf(set)) set = confirmClaim(set, claim);
  assert.ok(adProblems(set, model).some((line) => /sounds like a customer/.test(line)));
  assert.deepEqual(adProblems({ ...set, picks: [adKey('h1', 'demo', 'r')] }, model), []);
});
test('a presenter without an answer, or who did not agree, stops the run', () => {
  const set = written();
  for (const who of [undefined, 'not-agreed'] as const) assert.ok(adProblems({ ...set, references: set.references.map((entry) => (entry.id === 'a' ? { ...entry, who } : entry)) }, model).some((line) => line.startsWith('Asha:')));
});
test('too many pictures and too many words are said before anything is sent', () => {
  const set = written();
  assert.ok(adProblems(set, { references: 2, label: 'Small' }).some((line) => /takes 2 pictures/.test(line)));
  assert.ok(adProblems({ ...set, seconds: 4 }, model).some((line) => /too long for 4 s/.test(line)));
});
test('the video words name the pictures in the order they are sent', () => {
  const set = written();
  const prompt = adPrompt(set, 'h1|demo|r', (index) => `@Image${index + 1}`);
  assert.match(prompt, /@Image2 stands in @Image3 and holds up @Image1\./);
  assert.match(prompt, /say in English: "Is your bottle hiding something\? This one is pure copper\./);
  assert.ok(!/@presenter|@product|@place/.test(prompt));
});
test('new hooks are added once and never over the limit', () => {
  const set = addHooks(base(), '{"hooks":[{"text":"Look at this copper","claim":""},{"text":"What is in your water?","claim":""}]}');
  assert.equal(set.hooks.length, 3);
  assert.equal(set.notes['what is in your water'], '');
  assert.throws(() => addHooks(set, '{"hooks":[]}'), /no new hooks/);
});
test('an ad that is made is not made again until its words, length or model change', () => {
  const set = written();
  const promptOf = (ad: string) => adPrompt(set, ad, (index) => `@Image${index + 1}`);
  const take = { id: 't', ad: 'h1|demo|a', prompt: promptOf('h1|demo|a'), model: 'm', modelLabel: 'M', seconds: 8, cost: '', mediaName: '' };
  assert.equal(adsToMake({ ...set, takes: [take] }, 'm', promptOf).length, 2);
  assert.equal(adsToMake({ ...set, takes: [take] }, 'other', promptOf).length, 3);
  assert.equal(adsToMake({ ...set, takes: [take], seconds: 10 }, 'm', promptOf).length, 3);
});
test('a run makes two at a time, goes on after a failure and starts nothing after Stop', async () => {
  let now = 0; let most = 0; const done: string[] = []; const failed: string[] = [];
  const make = async (ad: string) => { now += 1; most = Math.max(most, now); await new Promise((resolve) => setTimeout(resolve, 5)); now -= 1; if (ad === 'b') throw new Error('no'); return ad; };
  await runAds(['a', 'b', 'c', 'd'], { make, onDone: (ad) => done.push(ad), onFail: (ad) => failed.push(ad), stopped: () => false });
  assert.deepEqual([most, done, failed], [2, ['a', 'c', 'd'], ['b']]);
  let count = 0;
  await runAds(['a', 'b', 'c', 'd'], { make: async (ad) => { count += 1; return ad; }, onDone: () => undefined, onFail: () => undefined, stopped: () => count >= 2 });
  assert.equal(count, 2);
});
test('a saved set comes back whole, and rubbish does not', () => {
  assert.equal(cleanAdSet({}), null);
  assert.deepEqual(cleanAdSet({ id: 'x', hooks: null })?.hooks, []);
});
