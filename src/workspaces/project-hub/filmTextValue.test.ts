import test from 'node:test';
import assert from 'node:assert/strict';
import { FILM_TEXT_GLOBAL, filmTextSelection, filmTextValue } from './filmTextValue.ts';

test('every kind of text choice survives the trip through a select value', () => {
  const choices = [
    { providerId: 'gemini-api' as const },
    { providerId: 'claude-code-agent' as const },
    { providerId: 'local-server' as const, modelId: 'qwen3.5:4b' },
    { providerId: 'local-server' as const, modelId: 'deepseek-chat', remoteProviderId: 'deepseek' },
    { providerId: 'local-server' as const, modelId: 'vendor/model:tag', remoteProviderId: 'ep-my-api' },
  ];
  for (const choice of choices) assert.deepEqual(filmTextSelection(filmTextValue(choice)), choice, JSON.stringify(choice));
});

test('no override reads as following the global choice', () => {
  assert.equal(filmTextValue(null), FILM_TEXT_GLOBAL);
  assert.equal(filmTextValue(undefined), FILM_TEXT_GLOBAL);
  assert.equal(filmTextSelection(FILM_TEXT_GLOBAL), null);
  assert.equal(filmTextSelection(''), null);
  assert.equal(filmTextSelection('nonsense'), null);
});
