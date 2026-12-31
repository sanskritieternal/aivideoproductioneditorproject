const test = require('node:test');
const assert = require('node:assert/strict');
const { createRunClose } = require('./run-close');

const setup = (choice, busy = true) => {
  const calls = [];
  let tray = null;
  const close = createRunClose({
    busy: () => busy,
    ask: async () => choice,
    hide: () => calls.push('hide'), show: () => calls.push('show'), close: () => calls.push('close'),
    makeTray: (menu) => { tray = menu; return { destroy: () => calls.push('tray gone') }; },
  });
  return { close, calls, tray: () => tray };
};

test('nothing running: the close goes on', () => {
  assert.equal(setup('keep', false).close.intercept(), false);
});

test('keep running hides the window; quitting from the tray then closes without asking again', async () => {
  const t = setup('keep');
  assert.equal(t.close.intercept(), true);
  await Promise.resolve();
  assert.deepEqual(t.calls, ['hide']);
  t.tray().quit();
  assert.deepEqual(t.calls, ['hide', 'tray gone', 'show', 'close']);
  assert.equal(t.close.intercept(), false);
});

test('cancel leaves it open; quit closes', async () => {
  const stay = setup('cancel');
  stay.close.intercept();
  await Promise.resolve();
  assert.deepEqual(stay.calls, []);
  const quit = setup('quit');
  quit.close.intercept();
  await Promise.resolve();
  assert.deepEqual(quit.calls, ['close']);
});
