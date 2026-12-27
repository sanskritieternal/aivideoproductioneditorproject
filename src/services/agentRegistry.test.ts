import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_AGENTS, BUILT_IN_AGENTS, CANDIDATE_AGENTS, agentCheckSteps, agentById, isSafeCommandName } from './agentRegistry.ts';

test('the three built-in agents offer the jobs they really do, and candidates offer none until checked', () => {
  assert.deepEqual(BUILT_IN_AGENTS.map((entry) => entry.id), ['claude-code', 'codex', 'gemini-cli']);
  assert.deepEqual(agentById('claude-code')?.jobs, { text: true, pictures: true, insideEditor: true });
  assert.equal(agentById('codex')?.jobs.pictures, false);
  for (const entry of CANDIDATE_AGENTS) {
    assert.equal(entry.builtIn, false);
    assert.deepEqual(entry.jobs, { text: false, pictures: false, insideEditor: false }, entry.label);
    assert.equal(entry.textProviderId, undefined);
  }
  assert.equal(new Set(ALL_AGENTS.map((entry) => entry.id)).size, ALL_AGENTS.length);
});

test('every candidate records how it starts as an agent and how to install it, and its command is safe to look for', () => {
  for (const entry of CANDIDATE_AGENTS) {
    assert.ok(entry.acp, entry.label);
    assert.equal(isSafeCommandName(entry.command), true, entry.label);
    assert.ok(entry.acp.install.length > 0, entry.label);
    for (const arg of entry.acp.args) assert.match(arg, /^[a-z-]+$/, entry.label);
  }
  assert.deepEqual(agentById('qwen-code')?.acp?.args, ['--acp']);
  assert.deepEqual(agentById('kimi-cli')?.acp?.args, ['acp']);
});

test('only a plain command name may be looked for on the path', () => {
  for (const good of ['claude', 'cursor-agent', 'qwen', 'tool_2', 'a.b']) assert.equal(isSafeCommandName(good), true, good);
  for (const bad of ['', 'rm -rf /', '../x', 'a b', 'a;b', '-x', 'x'.repeat(41), 'C:\\tool.exe']) assert.equal(isSafeCommandName(bad), false, bad);
});

test('a check never shows a step it did not run as passed', () => {
  assert.deepEqual(agentCheckSteps(null).map((step) => step.state), ['not-run', 'not-run', 'not-run', 'not-run']);
  assert.deepEqual(agentCheckSteps(true).map((step) => step.state), ['pass', 'not-run', 'not-run', 'not-run']);
  assert.deepEqual(agentCheckSteps(false).map((step) => step.state), ['fail', 'not-run', 'not-run', 'not-run']);
});
