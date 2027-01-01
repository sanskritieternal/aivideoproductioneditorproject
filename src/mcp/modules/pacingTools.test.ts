import assert from 'node:assert/strict';
import test from 'node:test';
import { PACING_TOOL_MODULE } from './pacingTools.ts';

test('pacingTools registers analysis_compare_pace with valid schema', () => {
  assert.equal(PACING_TOOL_MODULE.id, 'pacing');
  const names = PACING_TOOL_MODULE.tools.map((t) => t.name);
  assert.deepEqual(names, ['analysis_compare_pace']);
  const tool = PACING_TOOL_MODULE.tools[0];
  assert.equal(tool.parameters.type, 'object');
  assert.ok(tool.description.includes('Free'));
  assert.deepEqual(tool.parameters.required, ['references']);
});
