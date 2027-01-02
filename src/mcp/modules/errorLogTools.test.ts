import test from 'node:test';
import assert from 'node:assert/strict';
import { clearErrorLog, recordError } from '../../services/errorLog.ts';
import { activityInbox } from '../../core/activityInbox.ts';
import { ERROR_LOG_TOOL_MODULE } from './errorLogTools.ts';

test('error_log_list and error_log_summary read recorded errors and mirror into activityInbox', async () => {
  clearErrorLog();
  activityInbox.clear();

  recordError({ source: 'Video', reason: 'Timeout reaching provider api_key=sk_test_12345678901234567890' });
  recordError({ source: 'Storyboard', reason: 'Missing reference image' });

  const listTool = ERROR_LOG_TOOL_MODULE.tools.find((t) => t.name === 'error_log_list')!;
  const summaryTool = ERROR_LOG_TOOL_MODULE.tools.find((t) => t.name === 'error_log_summary')!;
  const dummyCtx = {} as never;

  const list = await listTool.handler({ source: 'video', limit: 10 }, dummyCtx) as {
    ok: boolean; total: number; entries: Array<{ source: string; reason: string }>;
  };
  assert.equal(list.ok, true);
  assert.equal(list.total, 1);
  assert.equal(list.entries[0].source, 'Video');
  assert.ok(!list.entries[0].reason.includes('12345678901234567890'), 'secret must be redacted');

  const summary = await summaryTool.handler({}, dummyCtx) as {
    ok: boolean; total: number; bySource: Record<string, number>; inbox: { errors: number; total: number };
  };
  assert.equal(summary.ok, true);
  assert.equal(summary.total, 2);
  assert.equal(summary.bySource.Video, 1);
  assert.equal(summary.bySource.Storyboard, 1);
  assert.equal(summary.inbox.errors, 2);

  clearErrorLog();
  activityInbox.clear();
});
