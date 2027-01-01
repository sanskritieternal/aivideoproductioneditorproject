# Bulk queue isolation and migration probe

**Observed in a simulated environment.** Node 24.15.0, Windows PowerShell, repository working tree. The test imported the actual TypeScript queue store and runner, with synthetic prompts, Map-backed storage, fake project file I/O, a deferred media result and a throwing transport stub. No editor, real folder, credential, provider call or paid generation was involved. Restart means module state reset using the existing test hook with the same storage contents. The original test files were untouched.

| Scenario | Expected invariant | Observed | Result |
|---|---|---|---|
| Control, successful first migration | One row remains after restart | Legacy copy removed, one row visible before and after restart | Pass |
| First migration write rejects | The source copy survives for retry | Warning logged, legacy copy removed, one row visible, zero after restart | Fail |
| Stop A, bind B, then resolve A | No result delivered to the active B media callback | Callback fired with A's output while bound to B. Runner counted one done and reported stopped. A's saved row remained running. B's queue remained empty | Fail at callback boundary |
| Slow A read resolves after B opens | B remains empty | Current binding was B with one row from A | Fail |

The Node command exited successfully because it collected observations. The failures above compare those observations with data ownership requirements. No React render or actual cross-project save was performed. The result proves that the callback fires with the wrong binding and that stale rows enter memory. Persisting a foreign asset in a real project remains a downstream risk.

## Source and remediation

`src/services/bulkQueue.ts:332` absorbs a failed write before the migration logic at `src/services/bulkQueue.ts:374` removes the source. `src/services/bulkQueue.ts:359` awaits reads without invalidating obsolete bindings before committing the results. `src/App.tsx:8349` requests stop on a switch. `src/services/bulkQueueRunner.ts:85` lets submitted work finish, and `src/services/bulkQueueRunner.ts:191` invokes the media callback. The application handler at `src/App.tsx:10527` adds media by ID. See [Bulk queue](modules/BULK_QUEUE.md) for the P0 release gate.

## Reproduction with synthetic fixtures

From the repository root, pass the following JavaScript to `node --no-warnings --input-type=module -` on stdin. It does not need a running application. The synthetic URLs and folder names are in-memory labels.

```js
import * as queue from './src/services/bulkQueue.ts';
import * as runner from './src/services/bulkQueueRunner.ts';
globalThis.fetch = () => {throw new Error("Transport disabled");};
const deferred = () => {let resolve; const promise = new Promise(r=>{resolve=r}); return {promise,resolve};};
const project = () => {const files=new Map(); return {files,read:async key=>files.get(key)??null,write:async(key,data)=>{files.set(key,data)}}};
for (const failing of [false,true]) {
 const mem=new Map();
 const storage = {getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
 queue.resetBulkQueueForTests(storage);
 queue.addBulkPrompts([{prompt:'synthetic'}]);
 await queue.flushBulkQueue();
 const folder = project();
 if(failing){folder.write=async()=>{throw new Error('fixture rejects first write');};}
 const before=mem.has(queue.BULK_QUEUE_STORAGE_KEY);
 await queue.bindBulkQueueToProject('A',folder);
 const after=mem.has(queue.BULK_QUEUE_STORAGE_KEY);
 const rowsNow=queue.getBulkQueue().rows.length;
 queue.resetBulkQueueForTests(storage);
 await queue.bindBulkQueueToProject('A',projectFromFiles(folder.files));
 console.log(JSON.stringify({test:'migration',failing,before,after,rowsNow,rowsAfterRestart:queue.getBulkQueue().rows.length}));
}
function projectFromFiles(files){const p=project();for (const [k,v] of files)p.files.set(k,v);return p;}
queue.resetBulkQueueForTests();
runner.resetBulkRunnerForTests();
const a=project(), b=project();
await queue.bindBulkQueueToProject('A',a);
queue.addBulkPrompts([{prompt:'synthetic'}]);
const started=deferred(), item=deferred(), results=[];
const running=runner.runBulkQueue({generate:async()=>{started.resolve();return item.promise;},addMedia:media=>results.push({bound:queue.getBoundBulkQueueFolder(),id:media.id})});
await started.promise;
runner.stopBulkQueue();
await queue.bindBulkQueueToProject('B',b);
item.resolve({id:'take-from-A',type:'video',url:'memory:fixture',name:'synthetic.mp4',duration:4});
const result=await running;
console.log(JSON.stringify({test:'late',results,result,rowsB:queue.getBulkQueue().rows.length,rowsA:JSON.parse(a.files.get('bulk-queue.json')).rows.map(r=>r.status)}));
queue.resetBulkQueueForTests();
runner.resetBulkRunnerForTests();
const slow=deferred(), slowStarted=deferred();
const readA=queue.bindBulkQueueToProject('A',{read:async()=>{slowStarted.resolve();return slow.promise;},write:async()=>{}});
await slowStarted.promise;
await queue.bindBulkQueueToProject('B',b);
slow.resolve(a.files.get('bulk-queue.json'));
await readA;
console.log(JSON.stringify({test:'out-of-order-read',bound:queue.getBoundBulkQueueFolder(),rows:queue.getBulkQueue().rows.length}));
queue.resetBulkQueueForTests();
```
