import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCampaignPrompt, buildItemDesigns, isMade, itemProblems, itemsToMake, newCampaignItem, normalizeCampaigns, parseCampaignPlan, pictureRequest, picturesToPay, planCampaign, videoValues } from './campaign.ts';
import { validatePromoTemplate } from '../promo/promoSchema.ts';
import { checkContrast } from '../promo/promoContrast.ts';

const identity = { colours: { main: '#8A3B12', background: '#FFF7EE' }, tone: 'warm', bannedWords: ['cheap'] };
const reply = (items: unknown[]) => `Here it is:\n\`\`\`json\n${JSON.stringify({ items })}\n\`\`\``;
const PLAN = [
  { format: 'poster', headline: 'Cool water', line: 'All day', button: 'See it', picture: 'A bottle on a table', pages: [] },
  { format: 'carousel', headline: 'Why copper', picture: 'Copper sheets', pages: [{ headline: 'One', line: 'a' }, { headline: 'Two', line: 'b' }, { headline: 'Three', line: 'c' }] },
  { format: 'video', headline: 'Made by hand', picture: 'Hands', pages: [{ headline: 'P1' }, { headline: 'P2' }, { headline: 'P3' }, { headline: 'P4' }] },
  { format: 'billboard', headline: 'x' }, { format: 'poster', headline: 'One too many' },
];

test('the prompt carries the brand, the banned words and only the wanted items', () => {
  const prompt = buildCampaignPrompt({ brief: 'Copper bottles', language: 'Hindi', brand: 'Asha', identity, wanted: { poster: 2, video: 0 } });
  assert.match(prompt, /Brand: Asha/); assert.match(prompt, /warm/); assert.match(prompt, /cheap/); assert.match(prompt, /2 x "poster"/); assert.doesNotMatch(prompt, /"video" \(/); assert.match(prompt, /Hindi/);
});

test('the plan keeps what was asked for, leaves the rest out and says what is missing', () => {
  const { items, missing } = parseCampaignPlan(reply(PLAN), { poster: 1, carousel: 1, video: 1, story: 2 });
  assert.deepEqual(items.map((item) => item.format), ['poster', 'carousel', 'video']);
  assert.equal(items[2].pages.length, 3);
  assert.deepEqual(missing, ['2 x Story']);
  assert.deepEqual(parseCampaignPlan('sorry, no', { poster: 1 }).items, []);
  assert.equal(parseCampaignPlan(reply([{ format: 'post', headline: 'आज का विचार' }]), { post: 1 }).items[0].templateId, 'post-hindi');
});

test('planning again keeps the locked items, does not make them twice and asks nothing when all are locked', async () => {
  const locked = { ...newCampaignItem('poster', { headline: 'Keep me' }), locked: true };
  const request = { brief: 'Copper', language: 'English', brand: 'Asha', wanted: { poster: 2 } };
  let asked = '';
  const plan = await planCampaign(request, async (prompt) => { asked = prompt; return reply(PLAN); }, [locked]);
  assert.match(asked, /1 x "poster"/);
  assert.deepEqual(plan.items.map((item) => item.words.headline), ['Keep me', 'Cool water']);
  await planCampaign({ ...request, wanted: { poster: 1 } }, async () => { throw new Error('must not ask'); }, [locked]);
  await assert.rejects(planCampaign({ ...request, brief: ' ' }, async () => ''), /brief/);
  await assert.rejects(planCampaign({ ...request, wanted: { poster: 21 } }, async () => ''), /at most 20/);
});

test('an item with a number that is not in the brief, or a banned word, cannot be made', () => {
  const item = newCampaignItem('poster', { headline: 'Save 40% on cheap bottles' }, { picture: 'x' });
  assert.equal(itemProblems(item, 'Copper bottles', identity).length, 2);
  assert.deepEqual(itemProblems({ ...item, words: { ...item.words, headline: 'Save 40%' } }, 'We give 40 percent off', identity), []);
  assert.match(itemProblems(newCampaignItem('poster', { headline: '५० लोग' }, { picture: 'x' }), 'नया', undefined)[0], /"50"/);
  assert.match(itemProblems(newCampaignItem('poster', { headline: 'A' }), '', undefined)[0], /picture/);
});

test('only items that are not locked and not made are paid for; own pictures are free', () => {
  const items = [newCampaignItem('poster'), newCampaignItem('post', {}, { ownMediaId: 'm' }), newCampaignItem('story', {}, { locked: true }), newCampaignItem('thumbnail', {}, { mediaId: 'x' })];
  assert.equal(itemsToMake(items).length, 3);
  assert.equal(picturesToPay(items), 1);
  assert.equal(isMade({ ...items[0], designs: [] }), false);
  assert.deepEqual(pictureRequest(newCampaignItem('poster', {}, { picture: 'A bottle.' }), identity).aspectRatio, '3:4');
});

test('designs hold the words as text; a swipe post gives numbered pages', () => {
  const [poster, carousel] = parseCampaignPlan(reply(PLAN), { poster: 1, carousel: 1 }).items;
  assert.ok(buildItemDesigns(poster, { name: 'Asha', identity }, { url: 'x' })[0].elements.some((e) => e.text === 'Cool water'));
  const pages = buildItemDesigns(carousel, { name: 'Asha', identity });
  assert.equal(pages.length, 3);
  assert.ok(pages[1].elements.some((e) => e.text === '2 / 3'));
});

test('the short video template is valid and can be read with any brand colours', () => {
  const checked = validatePromoTemplate(JSON.parse(readFileSync('src/brand/campaignShort.json', 'utf8')));
  assert.equal(checked.ok, true, JSON.stringify(checked.problems));
  if (!checked.ok) return;
  const [item] = parseCampaignPlan(reply([PLAN[2]]), { video: 1 }).items;
  for (const brand of [undefined, identity, { colours: { main: '#FFE000', background: '#000000', text: '#111111' } }]) assert.deepEqual(checkContrast(checked.template, videoValues(item, brand)), []);
});

test('saved campaigns are read back; broken ones are left out', () => {
  const campaign = { id: 'c1', brief: 'b', language: 'Hindi', kitId: 'kit-a', approved: true, updatedAt: 'x', items: [newCampaignItem('poster', { headline: 'H' }), { format: 'nope' }] };
  const [back] = normalizeCampaigns(JSON.parse(JSON.stringify([campaign, null, { items: 3 }])));
  assert.equal(back.items.length, 1); assert.equal(back.language, 'Hindi'); assert.equal(back.approved, true);
  assert.deepEqual(normalizeCampaigns(undefined), []);
});
