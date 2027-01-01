import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateQcGate } from './qcGate.ts';

test('evaluateQcGate reports ready with warnings, blocks on blockers, and deduplicates by id', () => {
  const clean = evaluateQcGate([]);
  assert.equal(clean.ready, true);
  assert.match(clean.summary, /Ready to deliver/);

  const report = evaluateQcGate([
    { id: 'w1', domain: 'audio', severity: 'warning', message: 'Loudness -16 LUFS' },
    { id: 'w1', domain: 'audio', severity: 'warning', message: 'Duplicate' },
    { id: 'b1', domain: 'export', severity: 'blocker', message: 'Missing codec' },
    { id: 'i1', domain: 'review', severity: 'info', message: 'Draft review open' },
  ]);
  assert.equal(report.ready, false);
  assert.equal(report.blockers.length, 1);
  assert.equal(report.warnings.length, 1);
  assert.equal(report.infos.length, 1);
  assert.equal(report.countsByDomain.audio, 1);
  assert.match(report.summary, /Blocked by 1 critical issue/);
});
