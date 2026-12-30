// Audit WP-36: a model cannot approve its own step, and agent calls are marked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentCalling, modelMayApprove, noteUserMessage, userMessageSerial, withAgentCall } from './agentCall.ts';
import { isSecretKey } from './secretStorage.ts';

test('approval needs a message from the user after the request', async () => {
  const askedAt = userMessageSerial();
  assert.equal(modelMayApprove(askedAt), false);
  assert.equal(modelMayApprove(null), false);
  noteUserMessage();
  assert.equal(modelMayApprove(askedAt), true);
  assert.equal(await withAgentCall(() => agentCalling()), true);
  assert.equal(agentCalling(), false);
});

test('every key slot is kept encrypted', () => {
  for (const name of ['gemini_api_key', 'azure_speech_key', 'voice_studio_server_key_v1', 'huggingface_api_key']) assert.equal(isSecretKey(name), true, name);
});
