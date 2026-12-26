/** Stage and camera scores of a place (plan 108, stage 8): a 3D scene, model files by path and score templates kept on a place of the world book. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';
import { attachStage, addScoreTemplate, removeScoreTemplate, removeStage, replaceStage, stageEntries, stageFromProject, stageIntoProject } from './placeStage';
import { extrasOf } from './projectExtras';
import { sceneFromText, sizeLine } from './stageUi';

export const PlaceStagePanel: React.FC<Pick<StepProps, 'series' | 'change' | 'project'>> = ({ series, change, project }) => {
  const places = useMemo(() => stageEntries(series), [series]);
  const [picked, setPicked] = useState('');
  const entryId = places.find((place) => place.id === picked)?.id ?? places[0]?.id ?? '';
  const place = places.find((entry) => entry.id === entryId);
  const stage = entryId ? series.worldbook.stages?.[entryId] : undefined;
  const extras = extrasOf(project);
  const state = extras.stage?.state;
  const saved = state?.choreography.savedScores ?? [];
  const [scoreId, setScoreId] = useState('');
  const [missing, setMissing] = useState<Record<string, boolean | null>>({});
  const file = useRef<HTMLInputElement>(null);
  const say = (problem: unknown) => notify(problem instanceof Error ? problem.message : String(problem), { tone: 'error' });
  const run = (work: (entry: typeof series) => typeof series) => { void change((entry) => { try { return work(entry); } catch (problem) { say(problem); return entry; } }); };

  // A model file is saved by path. Is it still there? Without a way to look, the answer is "not known", never "missing".
  useEffect(() => {
    const check = extras.fileExists;
    let live = true;
    setMissing({});
    if (!stage || !check) return undefined;
    stage.models.forEach((model) => { void check(model.path).then((found) => { if (live) setMissing((now) => ({ ...now, [model.path]: !found })); }).catch(() => undefined); });
    return () => { live = false; };
  }, [stage, extras.fileExists]);

  if (!places.length) return <Panel title="Stage and camera scores of a place"><p className="text-xs text-fg-muted">Add a place or a setting to the world book first. A stage can be kept on a map place or on a setting.</p></Panel>;

  const fromProject = () => {
    if (!state) return;
    run((entry) => (stage ? replaceStage(entry, entryId, { scene: stageFromProject(state).scene, models: stageFromProject(state).models }) : attachStage(entry, entryId, stageFromProject(state, saved.map((score) => score.id)))));
    notify(stage ? 'The stage of this place now has the scene of the open project. Its models were updated; its scores stayed.' : 'The scene of the open project is kept on this place.', { tone: 'success' });
  };
  const fromFile = async (picked: File | undefined) => {
    if (!picked) return;
    try {
      const scene = sceneFromText(await picked.text());
      run((entry) => (stage ? replaceStage(entry, entryId, { scene }) : attachStage(entry, entryId, { scene })));
    } catch (problem) { say(problem); }
    if (file.current) file.current.value = '';
  };
  const takeOut = async () => {
    if (!(await confirmAction(`Remove the stage of "${place?.name}" from the series? The 3D scene, the model paths and the scores kept here are deleted. Projects that already have it keep their copy.`, { confirmLabel: 'Remove the stage', danger: true }))) return;
    run((entry) => removeStage(entry, entryId));
  };
  const putIn = () => {
    if (!stage || !state || !extras.stage?.apply) return;
    const result = stageIntoProject(stage, place?.name ?? 'Stage', state);
    extras.stage.apply(result);
    notify(`${result.note}${result.scoresAdded.length ? ` Scores added: ${result.scoresAdded.join(', ')}.` : ''}`, { tone: result.sceneApplied ? 'success' : 'warning' });
  };
  const size = stage ? sizeLine(stage.bytes) : null;
  return (
    <Panel title="Stage and camera scores of a place" end={<span className="text-xs text-fg-muted">{Object.keys(series.worldbook.stages ?? {}).length} of {places.length} places have a stage</span>}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-fg-muted">Place
          <select className="app-select mt-1 block text-sm text-fg" value={entryId} onChange={(event) => { setPicked(event.target.value); setScoreId(''); }}>
            {places.map((entry) => <option key={entry.id} value={entry.id}>{entry.name || 'Unnamed'} ({entry.kind === 'region' ? 'place' : 'setting'}){series.worldbook.stages?.[entry.id] ? ' - has a stage' : ''}</option>)}
          </select>
        </label>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(event) => { void fromFile(event.target.files?.[0]); }} />
      </div>
      {!stage && <p className="text-xs text-fg-muted">This place has no stage. Attach the 3D scene of the open project, or load a scene file. Episodes that use this place then get the stage when they are sent.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="app-button app-secondary" disabled={!state} title={state ? '' : 'The open project\'s 3D scene is not reachable from this page. Load a scene file instead.'} onClick={fromProject}>{stage ? 'Save this stage to the series place' : 'Attach a stage from the open project'}</button>
        <button type="button" className="app-button app-secondary" onClick={() => file.current?.click()}>{stage ? 'Replace with a scene file' : 'Attach a scene file'}</button>
        {stage && <button type="button" className="app-button app-secondary" disabled={!extras.stage?.apply} title={extras.stage?.apply ? '' : 'The open project cannot be changed from here yet. Sending an episode puts the stage in.'} onClick={putIn}>Put into the open project</button>}
        {stage && <button type="button" className="app-button app-quiet text-danger" onClick={() => { void takeOut(); }}>Remove stage</button>}
      </div>
      {!state && <p className="text-[11px] text-fg-muted">The open project's Set Design scene and score library are not available to this page, so use a scene file here.</p>}
      {stage && size && (
        <div className="space-y-3 text-sm">
          <p className={size.near ? 'text-warn' : 'text-fg-muted'}>Scene: {size.text}. {size.near ? 'It is close to the limit. Remove objects, or keep big model files on disk.' : ''}</p>
          <div>
            <h4 className="mb-1 text-xs font-semibold text-fg">Model files (kept by path, not inside the series)</h4>
            {stage.models.length === 0 ? <p className="text-xs text-fg-muted">No model files.</p> : (
              <ul className="space-y-1">{stage.models.map((model) => (
                <li key={model.path} className="flex flex-wrap items-center gap-2 text-xs"><span className="text-fg">{model.name}</span><code className="break-all text-fg-muted">{model.path}</code>
                  {missing[model.path] === true && <span className="text-danger">Missing file: it is not at this path on this computer.</span>}
                  {missing[model.path] === false && <span className="text-success">Found</span>}
                  {missing[model.path] === undefined && !extras.fileExists && <span className="text-fg-muted">Not checked from this page</span>}
                </li>))}
              </ul>
            )}
          </div>
          <div>
            <h4 className="mb-1 text-xs font-semibold text-fg">Camera scores (templates, for example "council scene blocking")</h4>
            {stage.scores.length === 0 ? <p className="text-xs text-fg-muted">No scores yet.</p> : (
              <ul className="space-y-1">{stage.scores.map((score) => (
                <li key={score.id} className="flex flex-wrap items-center gap-2 text-xs"><span className="text-fg">{score.name}</span><span className="text-fg-muted">{score.text.split('\n').length} lines</span>
                  <button type="button" className="app-button app-quiet text-danger" onClick={() => run((entry) => removeScoreTemplate(entry, entryId, score.id))}>Remove</button></li>))}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="text-xs text-fg-muted">Add from the project's saved scores
                <select className="app-select mt-1 block text-sm text-fg" value={scoreId} disabled={!saved.length} onChange={(event) => setScoreId(event.target.value)}>
                  <option value="">{saved.length ? 'Choose a score' : 'No saved scores reachable'}</option>
                  {saved.map((score) => <option key={score.id} value={score.id}>{score.name}</option>)}
                </select>
              </label>
              <button type="button" className="app-button app-secondary" disabled={!scoreId} onClick={() => { const score = saved.find((entry) => entry.id === scoreId); if (score) { run((entry) => addScoreTemplate(entry, entryId, { name: score.name, text: score.scoreText })); setScoreId(''); } }}>Add the score</button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
};
