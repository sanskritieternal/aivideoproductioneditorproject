import assert from 'node:assert/strict';
import test from 'node:test';
import { MULTICAM_TOOL_MODULE } from './multicamTools.ts';

test('multicamTools registers unique tools with valid schemas', () => {
  assert.ok(MULTICAM_TOOL_MODULE.id.length > 0);
  assert.ok(MULTICAM_TOOL_MODULE.tools.length > 0);
  const names = MULTICAM_TOOL_MODULE.tools.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const tool of MULTICAM_TOOL_MODULE.tools) {
    assert.ok(tool.description.length > 10, tool.name);
    assert.equal(tool.parameters.type, 'object', tool.name);
  }
});
