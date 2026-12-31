// Audit WP-36: code is not run for an agent without the user's yes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createCodeGate } = require('./code-run-approval');

test('an agent is asked about every time; the user once per folder, and always for an install', async () => {
  const approved = new Set();
  let asked = 0;
  let answer = true;
  const gate = createCodeGate({ ask: async () => { asked += 1; return answer; }, store: { isApproved: (l) => approved.has(l.cwd), approve: (l) => approved.add(l.cwd) } });
  const launch = { command: 'uv', args: ['run'], cwd: 'D:/repo' };
  assert.equal(await gate({ tool: 'CorridorKey', launch }), true);
  assert.equal(await gate({ tool: 'CorridorKey', launch }), true);
  assert.equal(asked, 1);
  await gate({ tool: 'CorridorKey', launch, byAgent: true });
  await gate({ tool: 'CorridorKey', launch, always: true });
  assert.equal(asked, 3);
  answer = false;
  assert.equal(await gate({ tool: 'CorridorKey', launch, byAgent: true }), false);
});
