import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDay, formatDayTime } from './formatDay.ts';

test('a date reads day, month name, year', () => {
  const at = new Date(2026, 11, 23, 14, 5);
  assert.equal(formatDay(at), '23 Dec 2026');
  assert.equal(formatDayTime(at), '23 Dec 2026, 14:05');
});
