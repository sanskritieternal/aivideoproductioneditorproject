import assert from 'node:assert/strict';
import test from 'node:test';
import { PUBLISH_TOOL_MODULE } from './publishTools.ts';

test('publishTools registers unique tools with valid schemas', () => {
  assert.ok(PUBLISH_TOOL_MODULE.id.length > 0);
  assert.ok(PUBLISH_TOOL_MODULE.tools.length > 0);
  const names = PUBLISH_TOOL_MODULE.tools.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const tool of PUBLISH_TOOL_MODULE.tools) {
    assert.ok(tool.description.length > 10, tool.name);
    assert.equal(tool.parameters.type, 'object', tool.name);
  }
});
