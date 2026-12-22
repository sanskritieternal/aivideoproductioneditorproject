import test from 'node:test';
import assert from 'node:assert/strict';
import {
  describeAgentError, isAssistantAgentProvider, listAssistantModels, listAssistantProviders, loadLastAssistantBackend, loadReportedAgentModels, resolveAssistantBackend,
  saveLastAssistantBackend, saveReportedAgentModels,
} from './assistantBackends.ts';

const agent = (id: string, patch: Record<string, unknown> = {}) => ({ id, label: id === 'codex' ? 'Codex' : 'Claude Code', installed: true, binary: 'x', version: '1', adapterAvailable: true, login: 'unknown', loginHint: 'Install it first.', running: false, ...patch }) as any;
const memory = () => { const data = new Map<string, string>(); return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } }; };

test('every provider is listed, and the ones that cannot run say why', () => {
  const providers = listAssistantProviders({ geminiReady: false, localReady: true, localModel: 'qwen3:8b', agents: [agent('claude-code'), agent('codex', { installed: false })] });
  // Claude Code and Codex count as local, with a model served on this computer; Gemini is the cloud API.
  assert.deepEqual(providers.map((provider) => [provider.id, provider.group, provider.available]), [['claude-code', 'local', true], ['codex', 'local', false], ['local', 'local', true], ['gemini', 'cloud', false]]);
  assert.equal(providers[1].hint, 'Install it first.');
  assert.equal(providers[2].label, 'Ollama / LM Studio');
  assert.match(providers[2].hint, /qwen3:8b/);
  assert.match(providers[3].hint, /Gemini API key/);
});

test('models: fixed lists first, replaced by what an agent reports', () => {
  assert.deepEqual(listAssistantModels('gemini').map((model) => model.id), ['', 'gemini-3.1-pro-preview', 'gemini-3.8-flash']);
  assert.deepEqual(listAssistantModels('local', { localModel: 'qwen3:8b' }), [{ id: '', label: 'Default (qwen3:8b)' }]);
  assert.deepEqual(listAssistantModels('claude-code').map((model) => model.id), ['', 'opus', 'sonnet', 'haiku']);
  assert.deepEqual(listAssistantModels('codex').map((model) => model.id), ['']);
  const reported = { codex: [{ value: 'default', name: 'Default' }, { value: 'gpt-x', name: 'GPT X' }] };
  assert.deepEqual(listAssistantModels('codex', { reported }), [{ id: '', label: 'Default' }, { id: 'gpt-x', label: 'GPT X' }]);
});

test('a conversation keeps its own choice; an untouched one follows the last choice, then what can run', () => {
  const agents = [agent('codex'), agent('claude-code', { login: 'signed-in' })];
  const noKey = listAssistantProviders({ geminiReady: false, localReady: false, agents });
  const withKey = listAssistantProviders({ geminiReady: true, localReady: false, agents });

  // Picked in this conversation: kept, even if that provider cannot run right now.
  assert.deepEqual(resolveAssistantBackend({ provider: 'gemini', providerChosen: true, model: 'gemini-3.8-flash' }, null, noKey, agents), { provider: 'gemini', model: 'gemini-3.8-flash' });
  assert.deepEqual(resolveAssistantBackend({ provider: 'codex' }, null, withKey, agents), { provider: 'codex', model: '' });

  // Untouched (older conversations all say "gemini"): no key means an agent, signed-in first.
  assert.deepEqual(resolveAssistantBackend({ provider: 'gemini' }, null, noKey, agents), { provider: 'claude-code', model: '' });
  assert.deepEqual(resolveAssistantBackend({ provider: 'gemini' }, null, withKey, agents), { provider: 'gemini', model: '' });

  // The last choice made anywhere seeds new conversations, unless it can no longer run.
  assert.deepEqual(resolveAssistantBackend({ provider: 'gemini' }, { provider: 'codex', model: 'gpt-x' }, withKey, agents), { provider: 'codex', model: 'gpt-x' });
  assert.deepEqual(resolveAssistantBackend(null, { provider: 'local', model: '' }, withKey, agents), { provider: 'gemini', model: '' });

  // Nothing can run: stay on Gemini so the missing-key message explains what to do.
  assert.deepEqual(resolveAssistantBackend(null, null, listAssistantProviders({ geminiReady: false, localReady: false, agents: [] })), { provider: 'gemini', model: '' });
});

test('the last choice and reported models survive a reload and ignore damaged data', () => {
  const storage = memory();
  assert.equal(loadLastAssistantBackend(storage), null);
  saveLastAssistantBackend(storage, { provider: 'claude-code', model: 'opus' });
  assert.deepEqual(loadLastAssistantBackend(storage), { provider: 'claude-code', model: 'opus' });
  saveReportedAgentModels(storage, { 'claude-code': [{ value: 'opus', name: 'Opus' }] });
  assert.deepEqual(loadReportedAgentModels(storage), { 'claude-code': [{ value: 'opus', name: 'Opus' }] });
  storage.setItem('assistant_last_backend_v1', '{"provider":"something-else"}');
  storage.setItem('assistant_agent_models_v1', 'not json');
  assert.equal(loadLastAssistantBackend(storage), null);
  assert.deepEqual(loadReportedAgentModels(storage), {});
});

test('an agent that is not signed in says so, with what to do', () => {
  const codex = { label: 'Codex', loginHint: 'Run `codex login` in a terminal once and sign in with your ChatGPT account.' };
  assert.equal(
    describeAgentError(new Error("Error invoking remote method 'localAgents:prompt': Error: Authentication required"), codex),
    'Codex is not signed in on this computer. Run `codex login` in a terminal once and sign in with your ChatGPT account.',
  );
  // Other failures keep their own text, minus the IPC wrapper.
  assert.equal(describeAgentError(new Error("Error invoking remote method 'localAgents:prompt': Error: Codex has no model matching \"haiku\"."), codex), 'Codex has no model matching "haiku".');
  assert.equal(describeAgentError('', null), 'The agent failed.');
});

test('a model the installed agent is too old for says how to carry on', () => {
  const claude = { label: 'Claude Code', loginHint: '' };
  const message = describeAgentError(new Error("Error invoking remote method 'localAgents:prompt': Error: Internal error: API Error: 400 Claude Code 2.1.241 does not support this model; version 2.1.290 or newer is required. Run 'claude update', then try again."), claude);
  assert.ok(message.startsWith('API Error: 400 Claude Code 2.1.241 does not support this model'));
  assert.ok(message.endsWith('pick another model in the Model dropdown.'));
});

test('Gemini CLI is a local agent provider with the same model rules as the other agents', () => {
  const providers = listAssistantProviders({ geminiReady: false, localReady: false, agents: [agent('gemini-cli', { label: 'Gemini CLI' })] });
  assert.deepEqual(providers.slice(0, 1).map((provider) => [provider.id, provider.group, provider.available]), [['gemini-cli', 'local', true]]);
  assert.equal(isAssistantAgentProvider('gemini-cli'), true);
  assert.deepEqual(listAssistantModels('gemini-cli').map((model) => model.id), ['']);
  assert.deepEqual(listAssistantModels('gemini-cli', { reported: { 'gemini-cli': [{ value: 'auto', name: 'Auto' }] } }).map((model) => model.id), ['', 'auto']);
});
