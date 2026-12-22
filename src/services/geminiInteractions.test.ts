import assert from 'node:assert/strict';
import test from 'node:test';
import { GEMINI_MODEL } from '../data/modelLifecycle.ts';
import { OMNI_DURATIONS, embeddingRequest, interactionMedia, nanoBanana3Request, omniSeconds, omniVideoRequest, speechRequest, speechWavBytes } from './geminiInteractions.ts';

test('Gemini Omni gets whole seconds from 3 to 15, the size and the start picture', () => {
  assert.deepEqual([omniSeconds(), omniSeconds(1), omniSeconds(7.4), omniSeconds(40), omniSeconds(Number.NaN)], [8, 3, 7, 15, 8]);
  assert.deepEqual([OMNI_DURATIONS[0], OMNI_DURATIONS.at(-1), OMNI_DURATIONS.length], [3, 15, 13]);
  assert.deepEqual(omniVideoRequest({ prompt: 'a cat', aspectRatio: '9:16', seconds: 6, resolution: '1080p', startImage: { base64: 'QUJD', mimeType: 'image/png' } }), {
    model: GEMINI_MODEL.video,
    input: [{ type: 'image', data: 'QUJD', mime_type: 'image/png' }, { type: 'text', text: 'a cat' }],
    response_format: { type: 'video', aspect_ratio: '9:16', duration: '6s', resolution: '1080p' },
  });
  assert.equal(omniVideoRequest({ prompt: 'a cat', aspectRatio: '16:9' }).input, 'a cat');
});

test('Nano Banana 3 is asked for a 1K picture unless another size is given', () => {
  assert.deepEqual(nanoBanana3Request({ prompt: 'a door', aspectRatio: '4:3' }).response_format, { type: 'image', aspect_ratio: '4:3', image_size: '1K' });
});

test('how a line is said travels beside the text, so it is never read aloud', () => {
  const styled = speechRequest({ text: 'I am home.', voice: 'Kore', style: ' very sadly ' });
  assert.deepEqual(styled.input[0].content, [{ type: 'text', text: 'I am home.', annotations: [{ type: 'speech_metadata', style: 'very sadly' }] }]);
  assert.deepEqual(speechRequest({ text: 'Hi', voice: 'Kore', style: ' ' }).input[0].content, [{ type: 'text', text: 'Hi' }]);
});

test('an answer is read from the shortcut field or from the steps, and an answer without media is null', () => {
  assert.deepEqual(interactionMedia({ output_video: { data: 'AA', mime_type: 'video/webm' } }, 'video'), { data: 'AA', mimeType: 'video/webm' });
  assert.deepEqual(interactionMedia({ steps: [{ type: 'thought', content: [{ type: 'image', data: 'no' }] }, { type: 'model_output', content: [{ type: 'text' }, { type: 'image', data: 'BB' }] }] }, 'image'), { data: 'BB', mimeType: 'image/png' });
  assert.equal(interactionMedia({ status: 'failed' }, 'audio'), null);
  assert.equal(interactionMedia(undefined, 'audio'), null);
});

test('headerless speech gets a WAV header; a WAV file is left as it is', () => {
  const wav = speechWavBytes(new Uint8Array([1, 2, 3, 4]));
  assert.equal(wav.length, 48);
  assert.equal(new TextDecoder().decode(wav.subarray(0, 4)), 'RIFF');
  assert.equal(new DataView(wav.buffer).getUint32(24, true), 24000);
  assert.equal(speechWavBytes(wav), wav);
});

test('Embedding 2 is told the task in the text; Embedding 1 in its own field; the caller\'s contents stay unchanged', () => {
  const contents = [{ role: 'user' as const, parts: [{ inlineData: { data: 'x' } }, { text: 'a red car' }] }];
  const second = embeddingRequest(GEMINI_MODEL.embedding, contents, 'RETRIEVAL_QUERY', 768);
  assert.equal(second.contents[0].parts[1].text, 'task: search result | query: a red car');
  assert.deepEqual(second.config, { outputDimensionality: 768 });
  assert.equal(contents[0].parts[1].text, 'a red car');
  assert.deepEqual(embeddingRequest(GEMINI_MODEL.embeddingText, contents, 'RETRIEVAL_DOCUMENT', 768).config, { taskType: 'RETRIEVAL_DOCUMENT', outputDimensionality: 768 });
});
