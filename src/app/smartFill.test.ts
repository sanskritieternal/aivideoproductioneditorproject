import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSmartFillGapLabel,
  buildSmartFillPrompt,
  formatSmartFillTimecode,
  summarizeSmartFillText,
  type SmartFillGap,
} from './smartFill.ts';

const sampleGap: SmartFillGap = {
  id: 'gap-1',
  trackId: 'v1',
  trackLabel: 'V1',
  start: 12.34,
  end: 15.84,
  duration: 3.5,
  prevLabel: 'Mina opens door',
  nextLabel: 'Harbor at dawn',
};

test('formatSmartFillTimecode formats MM:SS.t accurately', () => {
  assert.equal(formatSmartFillTimecode(0), '00:00.0');
  assert.equal(formatSmartFillTimecode(12.34), '00:12.3');
  assert.equal(formatSmartFillTimecode(65.96), '01:06.0');
});

test('summarizeSmartFillText collapses whitespace and truncates cleanly', () => {
  assert.equal(summarizeSmartFillText('   ', 'fallback'), 'fallback');
  assert.equal(summarizeSmartFillText('a   b\nc', 'fallback'), 'a b c');
  assert.equal(summarizeSmartFillText('abcdefghij', 'fallback', 7), 'abcd...');
});

test('buildSmartFillGapLabel and buildSmartFillPrompt include context and style guidance', () => {
  assert.equal(buildSmartFillGapLabel(sampleGap), 'V1 | 00:12.3-00:15.8 | 3.5s | Mina opens door -> Harbor at dawn');
  const prompt = buildSmartFillPrompt({ gap: sampleGap, fillStyle: 'cutaway', projectTitle: 'Dawn' });
  assert.match(prompt, /cutaway insert/i);
  assert.match(prompt, /about 3\.5 seconds/);
  assert.match(prompt, /Project title: Dawn\./);
  assert.match(prompt, /Mina opens door/);
});
