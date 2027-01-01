import assert from 'node:assert/strict';
import test from 'node:test';
import { LAYER_SPLIT_TOOL_MODULE } from './layerSplitTools.ts';

test('layerSplitTools registers unique prefixed tools with valid schemas', () => {
  assert.equal(LAYER_SPLIT_TOOL_MODULE.id, 'layersplit');
  assert.ok(LAYER_SPLIT_TOOL_MODULE.tools.length > 0);
  const names = LAYER_SPLIT_TOOL_MODULE.tools.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  for (const tool of LAYER_SPLIT_TOOL_MODULE.tools) {
    assert.ok(tool.name.includes('_'), tool.name);
    assert.ok(tool.description.length > 10, tool.name);
    assert.equal(tool.parameters.type, 'object', tool.name);
  }
});
