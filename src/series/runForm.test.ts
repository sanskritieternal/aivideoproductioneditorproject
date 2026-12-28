import test from 'node:test';
import assert from 'node:assert/strict';
import { getForm, patchForm, subscribeForm } from './runForm.ts';

test('what is typed on the Season run page stays when the page is left and shown again (APP-1137)', () => {
  assert.deepEqual(getForm('s1'), { picked: [], writeMissing: false, pause: null, cap: '' });
  let heard = 0;
  const stop = subscribeForm(() => { heard += 1; });
  patchForm('s1', { picked: ['e1', 'e2'], cap: '60' });
  patchForm('s1', { pause: 'never' });
  assert.deepEqual(getForm('s1'), { picked: ['e1', 'e2'], writeMissing: false, pause: 'never', cap: '60' });
  assert.equal(heard, 2);
  assert.equal(getForm('s2').cap, '', 'another series has its own form');
  stop();
});
