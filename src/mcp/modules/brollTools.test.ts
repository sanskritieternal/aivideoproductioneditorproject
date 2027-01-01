import assert from 'node:assert/strict';
import test from 'node:test';
import { BROLL_TOOL_MODULE } from './brollTools.ts';

test('brollTools registers unique prefixed tools with valid schemas', () => {
  assert.equal(BROLL_TOOL_MODULE.id, 'broll');
  assert.ok(BROLL_TOOL_MODULE.tools.length >= 9);
  const names = BROLL_TOOL_MODULE.tools.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const tool of BROLL_TOOL_MODULE.tools) {
    assert.ok(tool.name.startsWith('broll_'), tool.name);
    assert.ok(tool.description.length > 10, tool.name);
    assert.equal(tool.parameters.type, 'object', tool.name);
  }
});
