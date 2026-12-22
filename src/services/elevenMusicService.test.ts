import assert from 'node:assert/strict';
import test from 'node:test';
import { buildElevenMusicBody, generateMusicWithElevenLabs } from './elevenMusicService.ts';
import { buildMusicInfo } from './musicInfo.ts';
import { UNKNOWN_PRICE, priceText } from './priceLine.ts';
import { summarizeUsage } from '../utils/usageCost.ts';
import { DEFAULT_COST_RATES, DEFAULT_MODEL_RATES } from '../data/defaultCostRates.ts';

test('a described song sends the prompt, its length in limits and always the model', () => {
  assert.deepEqual(buildElevenMusicBody(' calm piano ', { seconds: 45, instrumental: true }), { model_id: 'music_v2_5', prompt: 'calm piano', music_length_ms: 45000, force_instrumental: true });
  assert.deepEqual(buildElevenMusicBody('x', {}), { model_id: 'music_v2_5', prompt: 'x' });
  assert.equal((buildElevenMusicBody('x', { seconds: 1 }) as any).music_length_ms, 3000);
  assert.equal((buildElevenMusicBody('x', { seconds: 9999 }) as any).music_length_ms, 600000);
  assert.throws(() => buildElevenMusicBody('  '), /Describe the music/);
});

test('a song in parts sends only a plan: no prompt, length or instrumental beside it', () => {
  assert.deepEqual(buildElevenMusicBody('folk', { seconds: 60, instrumental: true, parts: [{ text: '[Verse]\nHello', seconds: 500, styles: ['soft', ' '], avoid: ['drums'] }, { text: 'End', seconds: 1 }] }), {
    model_id: 'music_v2_5',
    composition_plan: { chunks: [
      { text: '[Verse]\nHello', duration_ms: 120000, positive_styles: ['folk', 'soft'], negative_styles: ['drums'] },
      { text: 'End', duration_ms: 3000, positive_styles: ['folk'], negative_styles: [] },
    ] },
  });
  assert.throws(() => buildElevenMusicBody('', { parts: [{ text: 'a', seconds: 5 }, { text: ' ', seconds: 5 }] }), /part 2/);
});

test('one request is sent; the song keeps its real length, words and licence note', async () => {
  const calls: any[] = []; const used: any[] = [];
  const item = await generateMusicWithElevenLabs('folk', { parts: [{ text: 'La la', seconds: 10 }] }, {
    apiKey: 'test', toUrl: () => 'blob:x', measure: async () => 12, record: ((entry: any) => { used.push(entry); }) as any,
    fetch: (async (url: string, init: any) => { calls.push({ url, init }); return new Response(new Blob(['x']), { status: 200 }); }) as unknown as typeof fetch,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.elevenlabs.io/v1/music');
  assert.equal(calls[0].init.headers['xi-api-key'], 'test');
  assert.equal(item.duration, 12);
  assert.equal(item.musicInfo?.lyrics, 'La la');
  assert.match(item.musicInfo?.licenceNote ?? '', /ElevenLabs's own terms and your plan/);
  assert.deepEqual([used.length, used[0].model, used[0].units], [1, 'music_v2_5', 0.2]);
});

test('no key and a refusal are said in plain words, and nothing is counted', async () => {
  await assert.rejects(generateMusicWithElevenLabs('x', {}, { apiKey: '' }), /needs your ElevenLabs key/);
  const used: any[] = [];
  await assert.rejects(generateMusicWithElevenLabs('x', {}, { apiKey: 'abcd1234', record: ((entry: any) => { used.push(entry); }) as any, fetch: (async () => new Response('{"detail":{"message":"quota"}}', { status: 401 })) as unknown as typeof fetch }), /HTTP 401.*quota.*key ending …1234/);
  assert.equal(used.length, 0);
});

test('no price is invented, beside the button or in the ledger', () => {
  const rates = [...DEFAULT_MODEL_RATES, ...DEFAULT_COST_RATES];
  assert.equal(priceText({ provider: 'elevenlabs', kind: 'audio', model: 'music_v2_5', units: 1 }, rates), UNKNOWN_PRICE);
  const entry = { id: '1', createdAt: '', provider: 'elevenlabs' as const, model: 'music_v2_5', kind: 'audio' as const, units: 2, unitLabel: 'minute' as const };
  assert.equal(summarizeUsage([entry], rates).unpricedLines, 1);
  const own = { id: 'own', provider: 'elevenlabs' as const, model: 'music_v2_5', kind: 'audio' as const, unitCost: 0.5, unitLabel: 'minute' as const };
  assert.equal(summarizeUsage([entry], [...rates, own]).pricedTotal, 1, 'a price the user adds is used');
});

test('song details keep only text from the provider answer', () => {
  const info = buildMusicInfo({ provider: 'Sonauto', model: 'v3', lyrics: ' hey ', tags: ['pop', 3, ''] }, 'now');
  assert.deepEqual([info.lyrics, info.tags, info.madeAt], ['hey', ['pop'], 'now']);
  const bare = buildMusicInfo({ provider: 'Sonauto', model: 'v3', lyrics: null, tags: null });
  assert.equal('lyrics' in bare || 'tags' in bare, false);
});
