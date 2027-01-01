import assert from 'node:assert/strict';
import test from 'node:test';
import { CHARACTER_CHAT_TOOL_MODULE } from './characterChatTools.ts';

test('characterChatTools registers unique tools with valid schemas', () => {
  assert.ok(CHARACTER_CHAT_TOOL_MODULE.id.length > 0);
  assert.ok(CHARACTER_CHAT_TOOL_MODULE.tools.length > 0);
  const names = CHARACTER_CHAT_TOOL_MODULE.tools.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const tool of CHARACTER_CHAT_TOOL_MODULE.tools) {
    assert.ok(tool.description.length > 10, tool.name);
    assert.equal(tool.parameters.type, 'object', tool.name);
  }
});
