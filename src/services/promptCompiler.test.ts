import test from 'node:test';
import assert from 'node:assert/strict';
import { compilePrompt, diffCompiledPrompts, promptVersionHash } from './promptCompiler.ts';
import { structurePromptForModel } from '../utils/modelPromptGuides.ts';

test('the sections keep the order the page wrote them in; the model recipe is the one that orders', () => {
  const brief = { style: 'film noir', shot: 'close-up', lighting: 'hard side light', subject: 'a detective lights a cigarette', camera: '85mm lens' };
  const kept = structurePromptForModel('flux-2', brief, 'image', { keepOrder: true, appendDefaultStyle: false });
  assert.match(kept.prompt, /^film noir.*close-up.*hard side light.*detective.*85mm/);
  const guided = structurePromptForModel('flux-2', brief, 'image', { appendDefaultStyle: false });
  // without keepOrder the guide still puts the subject where its own order wants it (unchanged behaviour for other callers)
  assert.ok(guided.prompt.length > 0);
});

test('compilePrompt returns one prompt, the text before the recipe, and what each stage did', () => {
  const result = compilePrompt({
    modelId: 'flux-2', modelLabel: 'Flux 2', structure: true, appendDefaultStyle: false,
    brief: { style: 'film noir', shot: 'close-up', lighting: 'hard side light', subject: 'a detective lights a cigarette', camera: '85mm lens' },
    ctx: { kind: 'image', aspectRatio: '16:9' },
  });
  assert.ok(result.prompt.includes('detective'));
  assert.ok(result.prepared.includes('film noir'));
  assert.deepEqual(result.provenance.map((entry) => entry.stage), ['sections', 'recipe']);
  assert.match(result.provenance[0].detail, /order they were written/);
  assert.ok(result.family.length > 0);
});

test('with structure off the text is only joined, and a format suffix and negatives still arrive once', () => {
  const result = compilePrompt({
    modelId: 'some-unknown-video-model', structure: false, brief: 'a quiet street at dawn', formatSuffix: 'anamorphic look', negative: 'text overlay',
    ctx: { kind: 'video', aspectRatio: '16:9' },
  });
  assert.equal(result.prepared, 'a quiet street at dawn. anamorphic look');
  assert.equal((result.prompt.match(/anamorphic look/g) || []).length, 1);
  assert.equal((result.prompt.match(/text overlay/gi) || []).length, 1, 'the negative is added once, in the way this model takes negatives');
  assert.equal(result.provenance[0].detail, 'Text joined as written (smart structure is off)');
  // a model whose recipe takes no negatives drops them there, and the stage says negatives were handled
  const flux = compilePrompt({ modelId: 'flux-2', structure: false, brief: 'a quiet street', negative: 'text overlay', ctx: { kind: 'image' } });
  assert.ok(!/text overlay/i.test(flux.prompt));
});

test('a model whose guide ignores audio cues says so once, in the notes', () => {
  const result = compilePrompt({
    modelId: 'flux-2', modelLabel: 'Flux 2', structure: true, appendDefaultStyle: false,
    brief: { subject: 'a bell rings', audio: 'a deep bell toll' },
    ctx: { kind: 'image' },
  });
  assert.equal(result.notes.filter((note) => /ignores audio cues/.test(note)).length, 1);
  assert.ok(!result.prompt.includes('deep bell toll'));
});

test('promptVersionHash is deterministic and diffCompiledPrompts reports added/removed words', () => {
  const h1 = promptVersionHash('Wide shot of Mina in the rain');
  const h2 = promptVersionHash('  Wide shot of Mina in the rain  ');
  assert.equal(h1, h2);
  assert.match(h1, /^p_[0-9a-f]{8}$/);
  assert.deepEqual(diffCompiledPrompts('Wide shot of Mina', 'Wide shot of Mina'), {
    changed: false,
    beforeHash: promptVersionHash('Wide shot of Mina'),
    afterHash: promptVersionHash('Wide shot of Mina'),
    addedWords: [],
    removedWords: [],
  });
  const diff = diffCompiledPrompts('Wide shot of Mina in rain', 'Close-up of Mina in fog');
  assert.equal(diff.changed, true);
  assert.notEqual(diff.beforeHash, diff.afterHash);
  assert.deepEqual(diff.addedWords.sort(), ['close', 'fog', 'up']);
  assert.deepEqual(diff.removedWords.sort(), ['rain', 'shot', 'wide']);
});
