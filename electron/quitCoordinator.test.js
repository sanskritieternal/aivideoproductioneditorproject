const test = require('node:test');
const assert = require('node:assert/strict');
const { createQuitCoordinator } = require('./quitCoordinator');

/** Fake timers so the 8s wait doesn't actually slow the test suite down. */
const fakeClock = () => {
  const pending = new Map();
  let nextId = 1;
  return {
    setTimeoutFn: (fn, ms) => { const id = nextId++; pending.set(id, { fn, ms }); return id; },
    clearTimeoutFn: (id) => { pending.delete(id); },
    advance(ms) {
      for (const [id, entry] of [...pending.entries()]) {
        if (entry.ms <= ms) { pending.delete(id); entry.fn(); }
      }
    },
    pendingCount: () => pending.size,
  };
};

test('a normal close: requestSave fires, close is deferred, confirmReady performs it', () => {
  const clock = fakeClock();
  let saveRequested = 0;
  let closed = 0;
  const coordinator = createQuitCoordinator({
    requestSave: () => { saveRequested += 1; },
    performClose: () => { closed += 1; },
    setTimeoutFn: clock.setTimeoutFn,
    clearTimeoutFn: clock.clearTimeoutFn,
  });

  const proceedNow = coordinator.requestClose();
  assert.equal(proceedNow, false, 'the caller must preventDefault() and wait');
  assert.equal(saveRequested, 1);
  assert.equal(closed, 0, 'must not close before the renderer (or the timeout) says so');

  coordinator.confirmReady();
  assert.equal(closed, 1);
  assert.equal(clock.pendingCount(), 0, 'the timeout is cancelled once the renderer answers');
});

test('a hung or absent renderer: the timeout closes the window anyway instead of hanging forever', () => {
  const clock = fakeClock();
  let closed = 0;
  const coordinator = createQuitCoordinator({
    requestSave: () => {},
    performClose: () => { closed += 1; },
    setTimeoutFn: clock.setTimeoutFn,
    clearTimeoutFn: clock.clearTimeoutFn,
  });

  coordinator.requestClose();
  assert.equal(closed, 0);
  clock.advance(8000);
  assert.equal(closed, 1, 'the timeout must perform the close on its own');
  assert.equal(coordinator.isApproved(), true);
});

test('confirmReady arriving after the timeout already fired does not close a second time', () => {
  const clock = fakeClock();
  let closed = 0;
  const coordinator = createQuitCoordinator({
    requestSave: () => {},
    performClose: () => { closed += 1; },
    setTimeoutFn: clock.setTimeoutFn,
    clearTimeoutFn: clock.clearTimeoutFn,
  });

  coordinator.requestClose();
  clock.advance(8000);
  assert.equal(closed, 1);
  // A late confirmReady from the renderer must not perform a second close.
  coordinator.confirmReady();
  assert.equal(closed, 1);
});

test('the second close event (triggered by performClose itself) proceeds immediately, not re-armed', () => {
  const clock = fakeClock();
  let saveRequested = 0;
  const coordinator = createQuitCoordinator({
    requestSave: () => { saveRequested += 1; },
    performClose: () => { coordinator.requestClose(); }, // simulates win.close() re-firing 'close'
    setTimeoutFn: clock.setTimeoutFn,
    clearTimeoutFn: clock.clearTimeoutFn,
  });

  const proceedNow = coordinator.requestClose();
  assert.equal(proceedNow, false);
  coordinator.confirmReady();
  // performClose() re-entered requestClose(); since approved is already true by then, it must
  // return true (proceed) rather than asking the renderer to save a second time.
  assert.equal(saveRequested, 1, 'only ever asked the renderer to save once');
});

test('nothing to save: requestClose still defers once, but confirmReady right away closes promptly', () => {
  const clock = fakeClock();
  const events = [];
  const coordinator = createQuitCoordinator({
    requestSave: () => events.push('save'),
    performClose: () => events.push('close'),
    setTimeoutFn: clock.setTimeoutFn,
    clearTimeoutFn: clock.clearTimeoutFn,
  });

  coordinator.requestClose();
  coordinator.confirmReady();
  assert.deepEqual(events, ['save', 'close']);
});

test('a long save or an open question holds the close; cancel keeps the window (audit F-0090)', () => {
  const clock = fakeClock();
  let closed = 0;
  const coordinator = createQuitCoordinator({ requestSave: () => {}, performClose: () => { closed += 1; }, setTimeoutFn: clock.setTimeoutFn, clearTimeoutFn: clock.clearTimeoutFn });
  coordinator.requestClose();
  coordinator.keepWaiting();
  assert.equal(clock.pendingCount(), 1, 'one timeout, started again');
  coordinator.cancel();
  clock.advance(8000);
  assert.equal(closed, 0);
  assert.equal(coordinator.requestClose(), false, 'the next close asks again');
});
