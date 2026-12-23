import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReopeningDatabase } from './idbReopen.ts';

const fakes = () => {
  const made: Array<{ closed: boolean; onclose?: () => void }> = [];
  const open = async () => {
    const db = {
      closed: false,
      transaction() {
        if (this.closed) throw Object.assign(new Error('The database connection is closing.'), { name: 'InvalidStateError' });
        return { from: made.indexOf(this) };
      },
      close() { this.closed = true; },
    };
    made.push(db);
    return db as unknown as IDBDatabase;
  };
  return { made, open };
};
const which = async (transaction: IDBTransaction) => (transaction as unknown as { from: number }).from;

test('one connection is kept', async () => {
  const { made, open } = fakes();
  const run = createReopeningDatabase(open);
  await run('runs', 'readonly', which);
  await run('runs', 'readwrite', which);
  assert.equal(made.length, 1);
});

test('a connection the browser closed is opened again', async () => {
  const { made, open } = fakes();
  const run = createReopeningDatabase(open);
  await run('runs', 'readonly', which);
  made[0].closed = true;
  made[0].onclose?.();
  assert.equal(await run('runs', 'readonly', which), 1);
});

test('a closed connection is replaced even before the browser said so', async () => {
  const { made, open } = fakes();
  const run = createReopeningDatabase(open);
  await run('runs', 'readonly', which);
  made[0].closed = true;
  assert.equal(await run('runs', 'readwrite', which), 1);
});

test('a failed open is not kept', async () => {
  let calls = 0;
  const { open } = fakes();
  const run = createReopeningDatabase(() => (calls++ === 0 ? Promise.reject(new Error('no space')) : open()));
  await assert.rejects(run('runs', 'readonly', which), /no space/);
  assert.equal(await run('runs', 'readonly', which), 0);
});
