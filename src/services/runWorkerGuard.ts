// A background run window shares the app's saved settings with the editor window. It may read them, but what it changes stays
// in its own memory (plan 109). The one exception is the list of sent provider jobs, which must survive for recovery.
import { JOB_LEDGER_KEY } from './providerJobLedger.ts';

export const runIdFromLocation = (search: string): string | null => new URLSearchParams(search).get('run');

export const isolateStorage = (prototype: Storage, shared: Storage, keep: string[] = [JOB_LEDGER_KEY]): void => {
  const { getItem, setItem, removeItem } = prototype;
  const own = new Map<string, string | null>();
  const passes = (storage: Storage, key: string) => storage !== shared || keep.includes(key);
  prototype.getItem = function (key: string) {
    return !passes(this, key) && own.has(key) ? own.get(key)! : getItem.call(this, key);
  };
  prototype.setItem = function (key: string, value: string) {
    if (passes(this, key)) setItem.call(this, key, value);
    else own.set(key, String(value));
  };
  prototype.removeItem = function (key: string) {
    if (passes(this, key)) removeItem.call(this, key);
    else own.set(key, null);
  };
  prototype.clear = function () {};
};
