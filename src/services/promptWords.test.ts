import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptPromptForModel } from './promptStyle.ts';

const image = (text: string) => adaptPromptForModel('gemini-2.5-flash-image', text, { kind: 'image', aspectRatio: '16:9' });
const kling = (text: string) => adaptPromptForModel('kling-v2.1', text, { kind: 'video', aspectRatio: '16:9' });

test('story sentences with without, no one or never stay in the prompt (audit F-0447)', () => {
  for (const line of [
    'Without a word, she turns and walks to the door.',
    'No one notices the boy as he slips away.',
    'He walks into the room without any hurry, smiling at his mother.',
    'Never before has the village seen such rain.',
  ]) {
    for (const out of [image(line), kling(line)]) {
      assert.ok(out.includes(line.replace(/\.$/, '')), `${line} -> ${out}`);
      assert.doesNotMatch(out, /Avoid:/);
    }
  }
  assert.match(image('A herb garden at dawn, soft mist, no people, no text.'), /Avoid: people, text\./);
  assert.match(image('A kite over a field. No watermark, no logos or captions.'), /Avoid: watermark, logos, captions\./);
});

test('a sentence that describes a subject is kept even when it names a framing word (audit F-0449)', () => {
  const line = 'The old man sits in a vertical frame of light from the doorway.';
  for (const out of [image(line), kling(line)]) assert.ok(out.includes('The old man sits'), out);
  assert.doesNotMatch(image('A girl by the well. Vertical 9:16 framing with safe headroom.'), /headroom/);
});

test('a spoken line is not turned into lettering on the picture (audit F-0448)', () => {
  assert.doesNotMatch(image('Close-up of Ravi at the door. DIALOGUE: Ravi says: "Come home, Amma."'), /only text shown/);
  assert.match(image('A shop front. The sign says "Open".'), /only text shown is exactly "Open"/);
});
