# Edit, Trim and desktop transition planning

**Result — reproduced a difference in exported transition plans.** On an eight-second video followed by a second shot, a half-second outgoing Cross Fade originally belongs at eight seconds. Splitting at four seconds in Edit creates an additional transition at the new cut. Trim preserves just the original. Fade to Black behaves similarly. With no transition both operations agree. This is a result from the actual pure functions. Pixel output, the editor UI, interchange exports and a packaged desktop render remain unverified.

| Input | Edit output from desktop planner | Trim output from desktop planner |
|---|---|---|
| No transition | No holds or fades | No holds or fades |
| Cross Fade | Outgoing holds of 0.25 s at both cuts, 0.5 s fade-ins on clips starting at 4 and 8 s | Outgoing hold of 0.25 s at original cut, 0.5 s fade-in on clip starting at 8 s |
| Fade to Black | 0.5 s fade-outs on clips ending at 4 and 8 s | 0.5 s fade-out only on clip ending at 8 s |

For each input, both paths preserved the locked audio partner, the untouched source array, the expected nine-second source split and the retimed right-side keyframe. A separate queue check preserved the settings independently and resolved the 0–11 s range. The job keys printed below contain no clips or sequence revision. This does not demonstrate a wrong render. The dispatch site reads live data and deliberately uses the current kit at `src/workspaces/ExportWorkspace.tsx:427`. Offer a pinned revision for approvals while keeping deliberate live exports available.

## Implementation evidence

* `src/App.tsx:6074` calls the Edit path. `src/workspaces/edit-pro/editOps.ts:288` calls the split at line 33, which copies properties to both halves. Timing normalization at `src/App.tsx:4611` spreads the clip.
* `src/workspaces/TrimWorkspace.tsx:251` calls `src/workspaces/cut-pro/editOps.ts:391`. Its split at line 197 deletes the outgoing transition on the new left half.
* `electron/ffmpeg-handler.js:1265` calls the planner in `electron/export-extras.js:94`. This probe passes synthetic visual entries straight to the planner without file decoding. `src/workspaces/export-pro/exportState.ts:113` creates the queue records.
* Keep separate selection policies. Share boundary ownership, add these three fixtures to both suites and compare final frames in a future disposable-project desktop run. Require no extra transition at a newly introduced cut unless explicitly chosen.

## Reproduction

Ran under Node 24.15.0 from the repository root on 2026-12-29. PowerShell passes this inline script on standard input. No fixture files, account access, provider calls or rendering are needed.

```powershell
@'
import assert from 'node:assert/strict';
import { splitLinkedClips } from './src/workspaces/edit-pro/editOps.ts';
import { bladeAt } from './src/workspaces/cut-pro/editOps.ts';
import { createDefaultExportState, createJobs } from './src/workspaces/export-pro/exportState.ts';
import extras from './electron/export-extras.js';

const tracks = [
  {id:'V', type:'video', isLocked:false},
  {id:'A', type:'audio', isLocked:true}
];
const base = {id:'shot', mediaId:'master', trackId:'V', start:0, end:8,
  speed:2, sourceIn:1, sourceOut:17, duration:16, keyframes:[{id:'k',time:9}]};
const audio = {...base, id:'audio', trackId:'A'};
const next = {id:'next', mediaId:'other', trackId:'V', start:8, end:11};
const state = createDefaultExportState();
const queue = () => createJobs(state, {timelineDuration:11, stillTime:0,
  timelineName:'Probe', now:1, makeId:()=>'probe'});
for (const type of [null,'Cross Fade','Fade to Black']) {
  const source = [{...base, ...(type && {transitionOut:{type,duration:0.5}})}, audio, next];
  const saved = structuredClone(source);
  const edit = splitLinkedClips(source,'shot',4,()=>'right',
    {linked:true,lockedTrackIds:new Set(['A'])});
  const trim = bladeAt(source,tracks,4,()=>'right').clips;
  assert.deepEqual(source,saved);
  for (const [operation, clips] of [['EDIT',edit],['TRIM',trim]]) {
    assert.deepEqual(clips.filter(c=>c.trackId==='A'),[audio]);
    const video = clips.filter(c=>c.trackId==='V').sort((a,b)=>a.start-b.start);
    assert.equal(video[0].sourceOut,9);
    assert.equal(video[1].sourceIn,9);
    assert.equal(video[1].keyframes[0].time,1);
    const plan = extras.planTransitions(video.map(clip=>({clip,start:clip.start,end:clip.end})));
    console.log(type||'No transition',operation,
      JSON.stringify(plan.map(p=>[p.start,p.holdAfter,p.fadeIn,p.fadeOut])));
  }
}
const [job] = queue();
const originalWidth = job.settings.video.width;
state.settings.video.width = 888;
assert.equal(job.settings.video.width,originalWidth);
console.log('Captured settings independently', job.range, Object.keys(job).join(','));

'@ | node --no-warnings --input-type=module -
```

Each array row contains clip start, hold after, fade in and fade out, in seconds. Observed output follows.

```text
No transition EDIT [[0,0,0,0],[4,0,0,0],[8,0,0,0]]
No transition TRIM [[0,0,0,0],[4,0,0,0],[8,0,0,0]]
Cross Fade EDIT [[0,0.25,0,0],[4,0.25,0.5,0],[8,0,0.5,0]]
Cross Fade TRIM [[0,0,0,0],[4,0.25,0,0],[8,0,0.5,0]]
Fade to Black EDIT [[0,0,0,0.5],[4,0,0,0.5],[8,0,0,0]]
Fade to Black TRIM [[0,0,0,0],[4,0,0,0.5],[8,0,0,0]]
Captured settings independently { start: 0, end: 11, duration: 11 } id,kind,interchangeFormat,label,fileName,timelineName,presetLabel,settings,range,stillTime,status,progress,detail,outputPath,createdAt
```

