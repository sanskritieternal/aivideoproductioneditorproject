import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOODS, acceptsCues, describeCues, audioTagsText, deliveryExpression, deliveryProsody, deliveryStyle, deliveryTags, describeDelivery, usesAudioTags, describeExpression, describeProsody, isMoodPhrase, mergeDelivery, moodProblem, readMood, withDelivery,
} from './voiceMood.ts';

const edge = { engine: 'edge', voice: 'hi-IN-SwaraNeural', rate: 0, pitch: 0, volume: 0 };

test('moods are read from words, with modifiers for the next mood word', () => {
  assert.deepEqual(readMood('worried'), { used: ['worried'], unknown: [], delta: { rate: 4, pitch: 3, volume: -8 }, expression: { stability: -0.1, style: 0.1 }, says: ['anxiously'], tags: ['worried'] });
  assert.deepEqual(readMood('Whispering').used, ['whisper']);
  assert.equal(readMood('very angry').delta.rate, 12, 'very: one and a half times');
  assert.equal(readMood('a bit tired').delta.rate, -10, 'a bit: half');
  assert.equal(readMood('very angry, a bit tired').delta.rate, 12 + -10);
  assert.deepEqual(readMood('sad and tired').used, ['sad', 'tired']);
  assert.deepEqual(readMood('sad, sad'), readMood('sad'), 'a mood named twice counts once');
  const unknown = readMood('mysterious but angry');
  assert.deepEqual([unknown.used, unknown.unknown], [['angry'], ['mysterious']]);
  assert.deepEqual(readMood('').used, []);
  assert.deepEqual(readMood('very').used, []);
});

test('a bare tag is a mood only when every word is a mood or a modifier', () => {
  assert.equal(isMoodPhrase('whispering'), true);
  assert.equal(isMoodPhrase('very angry'), true);
  assert.equal(isMoodPhrase('voice'), false);
  assert.equal(isMoodPhrase('angry dragon'), false);
  assert.equal(isMoodPhrase('very'), false);
  assert.equal(isMoodPhrase(''), false);
});

test('a mood the editor does not know is said in a sentence', () => {
  assert.equal(moodProblem('angry'), null);
  assert.match(String(moodProblem('mysterious')), /"mysterious" is not a mood the editor knows, so it changes nothing\. Known: whispering, shouting, angry/);
  assert.match(String(moodProblem('angry, mysterious')), /\(the rest is used\)/);
});

test('delivery adds speed, pitch and volume to the voice, within the engine\'s range', () => {
  assert.deepEqual(withDelivery(edge, { mood: 'whispering' }), { ...edge, rate: -10, pitch: -2, volume: -40 });
  assert.deepEqual(withDelivery({ ...edge, rate: 10, volume: -20 }, { mood: 'whispering' }), { ...edge, rate: 0, pitch: -2, volume: -50 }, 'volume stops at -50');
  assert.deepEqual(withDelivery(edge, { speed: 1.2 }), { ...edge, rate: 20 });
  assert.deepEqual(withDelivery(edge, { speed: 0.25 }), { ...edge, rate: -50 }, 'speed stops at -50%');
  assert.deepEqual(withDelivery(edge, { speed: 4 }), { ...edge, rate: 100 }, 'and at +100%');
  assert.deepEqual(withDelivery(edge, { mood: 'excited', speed: 1.1 }), { ...edge, rate: 25, pitch: 8, volume: 15 });
  assert.deepEqual(withDelivery({ ...edge, engine: 'azure' }, { mood: 'sad' }), { ...edge, engine: 'azure', rate: -15, pitch: -6, volume: -10 });
});

test('engines take only the controls they have, and the others get the settings back as they are', () => {
  const windows = { engine: 'windows', voice: 'Zira', rate: 0, pitch: 0, volume: 0 };
  assert.deepEqual(withDelivery(windows, { mood: 'whispering' }), { ...windows, rate: -10, volume: -40 }, 'no pitch on Windows');
  const minimax = { engine: 'minimax', voice: '', rate: 0, pitch: 0, volume: 0 };
  assert.deepEqual(withDelivery(minimax, { mood: 'whispering' }), { ...minimax, rate: -10 }, 'speed only');
  const local = { engine: 'local', voice: 'af_heart', rate: 0, pitch: 0, volume: 0 };
  assert.deepEqual(withDelivery(local, { mood: 'whispering' }), { ...local, rate: -10 }, 'the offline voice takes speed only');
  const gemini = { engine: 'gemini', voice: 'Kore', rate: 0, pitch: 0, volume: 0 };
  assert.deepEqual(withDelivery(gemini, { mood: 'whispering' }), { ...gemini, style: 'softly, in a whisper' }, 'Gemini is told how to say it; its controls stay as they are');
  assert.equal(withDelivery(gemini, { mood: 'mysterious' }), gemini, 'an unknown mood tells it nothing');
  assert.equal(withDelivery(gemini, { speed: 1.05 }), gemini, 'a speed only a little off normal says nothing');
  const eleven = { engine: 'elevenlabs', voice: 'abc', rate: 0, pitch: 0, volume: 0 };
  assert.deepEqual(withDelivery(eleven, { mood: 'angry', speed: 1.5 }), { ...eleven, expression: { rate: 20, stability: -0.2, style: 0.3 } }, 'ElevenLabs: its own speed, stability and style, and the speed stops at +20%');
  assert.equal(withDelivery(edge, undefined), edge);
  assert.equal(withDelivery(edge, {}), edge);
  assert.equal(withDelivery(edge, { mood: 'mysterious' }), edge, 'an unknown mood changes nothing');
  assert.equal(withDelivery(edge, { speed: 1 }), edge);
});

test('deliveries merge: moods add up, the later speed wins', () => {
  assert.deepEqual(mergeDelivery({ mood: 'sad' }, { mood: 'tired', speed: 0.9 }), { mood: 'sad, tired', speed: 0.9 });
  assert.deepEqual(mergeDelivery({ mood: 'sad', speed: 1.2 }, { speed: 0.9 }), { mood: 'sad', speed: 0.9 });
  assert.equal(mergeDelivery(undefined, undefined), undefined);
  assert.deepEqual(mergeDelivery({ mood: 'sad' }, undefined), { mood: 'sad' });
  assert.deepEqual(deliveryProsody({ mood: 'sad', speed: 1.1 }), { rate: -5, pitch: -6, volume: -10 });
  assert.deepEqual(deliveryProsody(undefined), { rate: 0, pitch: 0, volume: 0 });
});

test('a delivery is described for people, with what the engine does with it', () => {
  assert.equal(describeProsody({ rate: -10, pitch: -2, volume: -40 }), 'speed -10%, pitch -2 Hz, volume -40%');
  assert.equal(describeProsody({ rate: 0, pitch: 0, volume: 0 }), '');
  assert.equal(describeDelivery({ mood: 'whispering' }, 'edge'), 'whispering: speed -10%, pitch -2 Hz, volume -40%');
  assert.equal(describeDelivery({ mood: 'whispering' }, 'windows'), 'whispering: speed -10%, volume -40%');
  assert.match(describeDelivery({ mood: 'whispering' }, 'gemini'), /^whispering: Gemini is told to say it softly, in a whisper \(an instruction in front of the line/);
  assert.equal(describeDelivery({ mood: 'mysterious' }, 'gemini'), 'mysterious: no change for this voice');
  assert.match(describeDelivery({ mood: 'whispering' }, 'custom'), /^whispering: speed -10%/, 'the other engines are described as before');
  assert.equal(describeDelivery({ mood: 'whispering' }, 'elevenlabs'), 'whispering: speed -10%, stability +0.15');
  assert.equal(describeDelivery({ mood: 'excited' }, 'elevenlabs'), 'excited: speed +15%, stability -0.25, style +0.35');
  assert.equal(describeDelivery({ mood: 'mysterious' }, 'elevenlabs'), 'mysterious: no change for this voice');
  assert.equal(describeDelivery({ speed: 1.2 }, 'edge'), 'speed 1.2×: speed +20%');
  assert.equal(describeDelivery({ mood: 'mysterious' }, 'edge'), 'mysterious: no change for this voice');
  assert.equal(describeDelivery(undefined, 'edge'), '');
});

test('every mood word belongs to one mood only', () => {
  const seen = new Map<string, string>();
  for (const [id, entry] of Object.entries(MOODS)) {
    for (const word of entry.words) {
      assert.equal(seen.get(word), undefined, `"${word}" is in ${seen.get(word)} and ${id}`);
      seen.set(word, id);
    }
  }
});

test('an ElevenLabs voice gets changes to its own speed, stability and style, never pitch or volume', () => {
  const eleven = { engine: 'elevenlabs', voice: 'abc', rate: 0, pitch: 0, volume: 0 };
  assert.deepEqual(withDelivery(eleven, { mood: 'excited' }), { ...eleven, expression: { rate: 15, stability: -0.25, style: 0.35 } });
  assert.deepEqual(withDelivery(eleven, { mood: 'very angry' }), { ...eleven, expression: { rate: 12, stability: -0.3, style: 0.45 } });
  assert.deepEqual((withDelivery(eleven, { mood: 'angry, excited, afraid, shouting' }) as typeof eleven & { expression: unknown }).expression, { rate: 20, stability: -0.85, style: 1 }, 'style stops at +1');
  assert.deepEqual(withDelivery(eleven, { mood: 'slowly' }), { ...eleven, expression: { rate: -25, stability: 0, style: 0 } });
  assert.deepEqual(withDelivery(eleven, { speed: 0.5 }), { ...eleven, expression: { rate: -30, stability: 0, style: 0 } }, 'speed stops at -30% (0.7)');
  assert.equal(withDelivery(eleven, { speed: 1 }), eleven, 'nothing asked, nothing changed');
  assert.equal(withDelivery(eleven, { mood: 'mysterious' }), eleven);
  assert.equal((withDelivery({ ...eleven, rate: 30 }, { mood: 'calm' }) as { rate: number }).rate, 30, 'the page\'s own speed setting is left alone: only the change is carried');
  assert.deepEqual(deliveryExpression({ mood: 'sad', speed: 1.1 }), { rate: -5, stability: -0.1, style: 0.1 });
  assert.deepEqual(deliveryExpression(undefined), { rate: 0, stability: 0, style: 0 });
  assert.equal(describeExpression({ rate: 0, stability: 0, style: 0 }), '');
});

test('Gemini is told how to say a line: moods as phrases, strength words in front, a speed written out', () => {
  assert.equal(deliveryStyle(undefined), '');
  assert.equal(deliveryStyle({}), '');
  assert.equal(deliveryStyle({ mood: 'sad' }), 'sadly');
  assert.equal(deliveryStyle({ mood: 'very sad' }), 'very sadly');
  assert.equal(deliveryStyle({ mood: 'a bit tired' }), 'slightly wearily');
  assert.equal(deliveryStyle({ mood: 'angry, tired' }), 'angrily and wearily');
  assert.equal(deliveryStyle({ mood: 'whispering' }), 'softly, in a whisper');
  assert.equal(deliveryStyle({ mood: 'mysterious' }), '', 'a word that is not a mood tells it nothing');
  assert.equal(deliveryStyle({ speed: 1.2 }), 'quickly');
  assert.equal(deliveryStyle({ speed: 1.5 }), 'very quickly');
  assert.equal(deliveryStyle({ speed: 0.8 }), 'slowly');
  assert.equal(deliveryStyle({ speed: 0.6 }), 'very slowly');
  assert.equal(deliveryStyle({ speed: 1.1 }), '');
  assert.equal(deliveryStyle({ speed: Number.NaN }), '');
  assert.equal(deliveryStyle({ mood: 'angry', speed: 1.3 }), 'angrily and quickly');
  assert.equal(deliveryStyle({ mood: 'fast', speed: 1.3 }), 'quickly', 'a mood that already says it is quick is not told twice');
  assert.equal(deliveryStyle({ mood: 'tired', speed: 1.3 }), 'wearily and quickly');
  for (const id of Object.keys(MOODS)) assert.ok(MOODS[id].say.length > 0 && !/[:\n]/.test(MOODS[id].say), id + ' has a phrase that cannot break the "Say …:" form');
});

test('what Gemini is sent is the line told how to be said, or the line alone', () => {
});

test('Eleven v3 and the later models are directed with audio tags, the others with stability and style', () => {
  for (const model of ['eleven_v3', 'eleven_v4', 'eleven_v3_alpha', 'ELEVEN_V3', ' eleven_v3 ', 'eleven_v10']) assert.equal(usesAudioTags(model), true, model);
  for (const model of ['', undefined, 'eleven_multilingual_v2', 'eleven_flash_v2_5', 'eleven_turbo_v2', 'eleven_monolingual_v1', 'eleven_v2', 'v3', 'eleven_v3x', 'my_eleven_v3']) assert.equal(usesAudioTags(model), false, String(model));
});

test('moods and a speed become audio tags in brackets, with strength words where they fit', () => {
  assert.equal(deliveryTags(undefined), '');
  assert.equal(deliveryTags({}), '');
  assert.equal(deliveryTags({ mood: 'whispering' }), '[whispers]');
  assert.equal(deliveryTags({ mood: 'shouting' }), '[shouts]');
  assert.equal(deliveryTags({ mood: 'very whispering' }), '[whispers]', 'a verb has no "very"');
  assert.equal(deliveryTags({ mood: 'very sad' }), '[very sad]');
  assert.equal(deliveryTags({ mood: 'a bit tired' }), '[slightly tired]');
  assert.equal(deliveryTags({ mood: 'angry, tired' }), '[angry] [tired]');
  assert.equal(deliveryTags({ mood: 'tender' }), '[gently]');
  assert.equal(deliveryTags({ mood: 'afraid' }), '[scared]');
  assert.equal(deliveryTags({ mood: 'mysterious' }), '', 'a word that is not a mood is not a tag');
  assert.equal(deliveryTags({ speed: 1.3 }), '[quickly]');
  assert.equal(deliveryTags({ speed: 1.5 }), '[very quickly]');
  assert.equal(deliveryTags({ speed: 0.8 }), '[slowly]');
  assert.equal(deliveryTags({ speed: 1.05 }), '');
  assert.equal(deliveryTags({ mood: 'angry', speed: 1.3 }), '[angry] [quickly]');
  assert.equal(deliveryTags({ mood: 'fast', speed: 1.3 }), '[quickly]', 'not told twice');
  for (const id of Object.keys(MOODS)) assert.match(MOODS[id].tag, /^[a-z]+$/, id + ' is one plain word, so it cannot break the bracket');
  assert.equal(audioTagsText('Get out.', '[angry] [quickly]'), '[angry] [quickly] Get out.');
  assert.equal(audioTagsText('Get out.', ''), 'Get out.');
  assert.equal(audioTagsText('Get out.', undefined), 'Get out.');
});

test('an Eleven v3 voice is given tags; another ElevenLabs model keeps its speed, stability and style; no mood changes nothing', () => {
  const v3 = { engine: 'elevenlabs', voice: 'abc', rate: 0, pitch: 0, volume: 0, model: 'eleven_v3' };
  assert.deepEqual(withDelivery(v3, { mood: 'whispering' }), { ...v3, style: '[whispers]' });
  assert.equal(withDelivery(v3, { mood: 'mysterious' }), v3);
  assert.equal(withDelivery(v3, undefined), v3);
  const v2 = { ...v3, model: 'eleven_multilingual_v2' };
  assert.deepEqual(withDelivery(v2, { mood: 'angry' }), { ...v2, expression: { rate: 8, stability: -0.2, style: 0.3 } });
  const unset = { engine: 'elevenlabs', voice: 'abc', rate: 0, pitch: 0, volume: 0 };
  assert.ok((withDelivery(unset, { mood: 'angry' }) as { expression?: unknown }).expression, 'the default model keeps the settings');
  assert.equal((withDelivery(v3, { mood: 'angry' }) as { expression?: unknown }).expression, undefined, 'v3 takes no stability or style');
});

test('what a v3 line is told is described for people, and the other models are described as before', () => {
  assert.match(describeDelivery({ mood: 'whispering' }, 'elevenlabs', 'eleven_v3'), /^whispering: Eleven v3 is sent the audio tags \[whispers\] in front of the line/);
  assert.equal(describeDelivery({ mood: 'mysterious' }, 'elevenlabs', 'eleven_v3'), 'mysterious: no change for this voice');
  assert.equal(describeDelivery({ mood: 'whispering' }, 'elevenlabs', 'eleven_multilingual_v2'), 'whispering: speed -10%, stability +0.15');
  assert.equal(describeDelivery({ mood: 'whispering' }, 'elevenlabs'), 'whispering: speed -10%, stability +0.15');
});

test('only Eleven v3 and the later ElevenLabs models act on sound cues', () => {
  assert.equal(acceptsCues({ engine: 'elevenlabs', model: 'eleven_v3' }), true);
  assert.equal(acceptsCues({ engine: 'elevenlabs', model: 'eleven_v4' }), true);
  assert.equal(acceptsCues({ engine: 'elevenlabs', model: 'eleven_v4_turbo' }), true);
  assert.equal(acceptsCues({ engine: 'elevenlabs', model: 'eleven_multilingual_v2' }), false);
  assert.equal(acceptsCues({ engine: 'elevenlabs', model: '' }), false, 'the account default is not assumed to be v3');
  assert.equal(acceptsCues({ engine: 'elevenlabs' }), false);
  assert.equal(acceptsCues({ engine: 'gemini', model: 'eleven_v3' }), false, 'only ElevenLabs takes them');
  assert.equal(acceptsCues({ engine: 'edge' }), false);
  assert.equal(acceptsCues(undefined), false);
});

test('what a voice did with the cues of a line is one sentence', () => {
  assert.equal(describeCues([], 'elevenlabs', 'eleven_v3'), '');
  assert.equal(describeCues(undefined, 'edge'), '');
  assert.equal(describeCues(['sighs', 'laughs', 'sighs'], 'elevenlabs', 'eleven_v3'), 'Sound cues [sighs] [laughs]: sent to Eleven v3 where they stand (it acts on them as it sees fit)');
  assert.equal(describeCues(['sighs'], 'elevenlabs', 'eleven_multilingual_v2'), 'Sound cues [sighs]: left out, this voice does not act on them (Eleven v3 does)');
  assert.match(describeCues(['laughs'], 'edge'), /left out/);
  assert.equal(describeCues(['  ', ''], 'elevenlabs', 'eleven_v3'), '');
});
