// Audit WP-41 (F-0111, F-0112, F-0116): one turn at a time, and an attached picture goes where the user chose or nowhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./AIAssistant.tsx', import.meta.url), 'utf8');

test('a second turn cannot start while one runs', () => {
  assert.match(source, /e\?\.preventDefault\(\);[\s\S]{0,200}if \(isLoading\) return;/);
});

test('an agent is never sent a request with the picture silently left out', () => {
  assert.match(source, /if \(isAgentBackend && image\) \{\s+notify\(/);
});

test('the local model gets the picture itself, and Stop is shown for every provider', () => {
  assert.match(source, /if \(image && !images\) \{\s+const responseText = await analyzeImage/);
  assert.doesNotMatch(source, /\{isAgentBackend && <button[^\n]+Stop/);
});
