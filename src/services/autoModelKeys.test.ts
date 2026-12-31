// Audit WP-39 (F-0211): Auto picks only models with a key, and says which key is missing when there is none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickWithKeys, serviceForProvider } from './autoModelKeys.ts';
import { pickImageModel, pickVideoModel } from '../utils/modelAutoSelect.ts';

const videos = [
  { id: 'veo', provider: 'Replicate' }, { id: 'gemini-omni', provider: 'Google' },
  { id: 'seedance-25-i2v-fal', provider: 'FAL' }, { id: 'kling-v3-pro-i2v-fal', provider: 'FAL' }, { id: 'grok-video', provider: 'xAI' },
];
const shot = { description: 'A quiet valley at dawn', hasStartFrame: true };
const pick = (available: readonly string[]) => pickVideoModel(shot, available, 'seedance-25-i2v-fal');
const only = (...services: string[]) => ({ hasKey: (service: string) => services.includes(service) });

test('a user with only one key gets a model of that service', () => {
  assert.equal(pickWithKeys(videos, pick, 'video', only('replicate')).model, 'veo');
  assert.equal(pickWithKeys(videos, pick, 'video', only('gemini')).model, 'gemini-omni');
  assert.match(pickWithKeys(videos, pick, 'video', only('fal')).model, /-fal$/);
});

test('when no keyed model can do the shot it stops and names the keys', () => {
  assert.throws(() => pickWithKeys(videos, pick, 'video', only('xai')), /needs a key for .*Replicate.*Nothing was sent/);
});

test('hosted billing needs no key, and pictures use the same rule', () => {
  assert.ok(pickWithKeys(videos, pick, 'video', { ...only(), everyKeyIsThere: true }).model);
  const pictures = [{ id: 'seedream-v5-pro-fal', provider: 'fal' }, { id: 'gemini-flash', provider: 'Gemini' }];
  const chosen = pickWithKeys(pictures, (available) => pickImageModel({ description: 'A quiet valley' }, available, 'seedream-v5-pro-fal'), 'picture', only('gemini'));
  assert.equal(chosen.model, 'gemini-flash');
});

test('provider labels that name the maker map to the service that is paid', () => {
  assert.equal(serviceForProvider('Bytedance'), 'replicate');
  assert.equal(serviceForProvider('Gemini API'), 'gemini');
  assert.equal(serviceForProvider('FAL'), 'fal');
});
