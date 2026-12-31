const test = require('node:test');
const assert = require('node:assert/strict');
const { installIpcSenderGuard } = require('./ipc-sender-guard');

test('IPC handlers accept only the Studio main frame', async () => {
  const handlers = new Map();
  const listeners = new Map();
  const ipc = {
    handle(channel, handler) { handlers.set(channel, handler); },
    on(channel, handler) { listeners.set(channel, handler); },
  };
  const frame = {};
  const contents = { mainFrame: frame, isDestroyed: () => false };
  installIpcSenderGuard(ipc, () => contents);
  ipc.handle('save', (_event, value) => value);
  let eventCount = 0;
  ipc.on('reply', () => { eventCount += 1; });
  const own = { sender: contents, senderFrame: frame };
  const subframe = { sender: contents, senderFrame: {} };
  const other = { sender: {}, senderFrame: frame };
  assert.equal(await handlers.get('save')(own, 'ok'), 'ok');
  assert.throws(() => handlers.get('save')(subframe, 'bad'));
  assert.throws(() => handlers.get('save')(other, 'bad'));
  listeners.get('reply')(own);
  listeners.get('reply')(subframe);
  assert.equal(eventCount, 1);
});

test('a background run window is trusted on its own main frame only', () => {
  const handlers = {};
  const ipcMain = { handle: (channel, handler) => { handlers[channel] = handler; }, on: () => {} };
  const run = { mainFrame: {} };
  require('./ipc-sender-guard').installIpcSenderGuard(ipcMain, () => null, (sender) => sender === run);
  ipcMain.handle('x', () => 'ok');
  assert.equal(handlers.x({ sender: run, senderFrame: run.mainFrame }), 'ok');
  assert.throws(() => handlers.x({ sender: run, senderFrame: {} }), /not from the Studio/);
  assert.throws(() => handlers.x({ sender: { mainFrame: null }, senderFrame: null }), /not from the Studio/);
});
