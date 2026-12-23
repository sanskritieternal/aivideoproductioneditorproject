/** Eval: checks a clip against the script as a grid (kinds by beats), keeps the results and compares two of them. */
import React, { useMemo, useState } from 'react';
import { PriceLine } from '../../components/PriceLine';
import { GEMINI_MODEL } from '../../data/modelLifecycle.ts';
import { planAnalysisRoute, readAnalysisRouteState } from '../../services/analysisRouting.ts';
import { RECIPE_PARTS } from '../customRecipes.ts';
import { CELL_LABELS, compareRuns, expectedCells, MAX_EVAL_CELLS, runScore, setCell } from '../evalGrid.ts';
import type { EvalCell, EvalCellStatus, EvalRun } from '../types.ts';
import { when } from './parts';
import type { AuteurStudio } from './useAuteurStudio';

export const EVAL_MODELS = [{ id: GEMINI_MODEL.textFlash, label: 'Gemini Flash (quick)' }, { id: GEMINI_MODEL.textPro, label: 'Gemini Pro (careful)' }];
const TONE: Record<EvalCellStatus, string> = { done: 'border-success text-success', partly: 'border-warn text-warn', missing: 'border-danger text-danger', unchecked: 'border-line text-fg-subtle' };

const Grid: React.FC<{ cells: EvalCell[]; chosen: string; onChoose: (key: string) => void; changes?: Map<string, string> }> = ({ cells, chosen, onChoose, changes }) => {
  const beats = [...new Set(cells.map((cell) => cell.beat))];
  const tracks = RECIPE_PARTS.filter((part) => cells.some((cell) => cell.track === part.id));
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-1 text-sm">
        <thead><tr><th scope="col" className="text-left text-xs text-fg-muted">Kind</th>{beats.map((beat) => <th key={beat} scope="col" className="min-w-[92px] text-left text-xs text-fg-muted">Beat {beat}</th>)}</tr></thead>
        <tbody>{tracks.map((track) => (
          <tr key={track.id}><th scope="row" className="whitespace-nowrap pr-2 text-left text-xs font-semibold text-fg">{track.label}</th>
            {beats.map((beat) => {
              const cell = cells.find((entry) => entry.beat === beat && entry.track === track.id);
              const key = `${beat}:${track.id}`;
              if (!cell) return <td key={key} className="text-center text-fg-subtle" title="The script asks for nothing here">–</td>;
              return <td key={key}><button type="button" aria-pressed={chosen === key} title={cell.wanted} onClick={() => onChoose(chosen === key ? '' : key)} className={`w-full rounded border bg-card px-2 py-1.5 text-left text-xs font-semibold ${TONE[cell.status]} ${chosen === key ? 'ring-2 ring-accent' : ''}`}>{CELL_LABELS[cell.status]}{cell.byHand ? ' ✎' : ''}{changes?.has(key) ? <span className="block font-normal">{changes.get(key)}</span> : null}</button></td>;
            })}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
};

const nameOf = (run: EvalRun) => `${run.clipName}, ${when(run.createdAt)}${run.branchName ? `, ${run.branchName}` : ''}`;

export const EvalView: React.FC<{ studio: AuteurStudio; model: string; onModel: (id: string) => void }> = ({ studio, model, onModel }) => {
  const { state, parsed, video } = studio;
  const runs = state.evalRuns ?? [];
  const [address, setAddress] = useState('');
  const [skipped, setSkipped] = useState<number[]>([]);
  const [runId, setRunId] = useState('');
  const [otherId, setOtherId] = useState('');
  const [cellKey, setCellKey] = useState('');
  const beats = parsed.executionStates.map((entry) => entry.index).filter((beat) => !skipped.includes(beat));
  const asked = useMemo(() => expectedCells(parsed, beats), [parsed, skipped]); // eslint-disable-line react-hooks/exhaustive-deps
  const route = planAnalysisRoute('deep', readAnalysisRouteState(), model);
  const run = runs.find((entry) => entry.id === runId) ?? runs[0];
  const other = runs.find((entry) => entry.id === otherId && entry.id !== run?.id);
  const diff = run && other ? compareRuns(other, run) : null;
  const changes = diff ? new Map(diff.cells.filter((cell) => cell.change === 'better' || cell.change === 'worse').map((cell) => [`${cell.beat}:${cell.track}`, `${cell.change === 'better' ? '▲ was' : '▼ was'} ${CELL_LABELS[cell.before].toLowerCase()}`])) : undefined;
  const cell = run?.cells.find((entry) => `${entry.beat}:${entry.track}` === cellKey);
  const score = run ? runScore(run) : null;
  const stop = !video ? 'Load a clip first.' : !route.ready ? route.reason : !asked.length ? 'The chosen beats ask for nothing to check.' : asked.length > MAX_EVAL_CELLS ? `Choose fewer beats: ${asked.length} items, at most ${MAX_EVAL_CELLS}.` : '';

  return (
    <div className="space-y-4">
      <section aria-label="Check a clip" className="space-y-3 rounded-xl border border-line bg-panel p-4">
        <h2 className="text-sm font-semibold text-fg">Check a clip</h2>
        <div className="flex flex-wrap items-center gap-2">
          <label className="app-button app-secondary cursor-pointer focus-within:ring-2">Choose a video file<input type="file" accept="video/*" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) studio.setVideo({ url: URL.createObjectURL(file), name: file.name, own: true, durationSec: 0 }); event.target.value = ''; }} /></label>
          <input type="url" className="app-input min-w-[200px] flex-1 text-sm" aria-label="Video address" placeholder="https://example.com/clip.mp4" value={address} onChange={(event) => setAddress(event.target.value)} />
          <button type="button" className="app-button app-secondary" disabled={!address.trim()} onClick={() => studio.say(() => studio.loadVideoUrl(address))}>Load address</button>
        </div>
        {video ? <><p className="text-xs text-fg-muted">{video.name}</p><video src={video.url} controls className="max-h-[300px] w-full rounded-lg bg-inset" onLoadedMetadata={(event) => { const seconds = event.currentTarget.duration; if (Number.isFinite(seconds) && seconds !== video.durationSec) studio.setVideo({ ...video, durationSec: seconds }); }} /></> : null}
        <fieldset><legend className="mb-1 text-xs text-fg-muted">Beats that this clip should show ({asked.length} things to check)</legend>
          <div className="flex flex-wrap gap-3">{parsed.executionStates.map((entry) => <label key={entry.index} className="flex items-center gap-1.5 text-sm text-fg"><input type="checkbox" checked={!skipped.includes(entry.index)} onChange={() => setSkipped((now) => (now.includes(entry.index) ? now.filter((beat) => beat !== entry.index) : [...now, entry.index]))} />Beat {entry.index}</label>)}</div>
        </fieldset>
        <div className="flex flex-wrap items-center gap-2">
          <select className="app-select text-sm" aria-label="Model" value={model} onChange={(event) => onModel(event.target.value)}>{EVAL_MODELS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select>
          <button type="button" className="app-button app-primary" disabled={Boolean(stop) || Boolean(studio.busy)} onClick={() => studio.say(async () => { setRunId((await studio.checkClip(model, beats)).id); setCellKey(''); })}>Check this clip</button>
          <PriceLine ask={{ provider: 'gemini', kind: 'analysis', model, units: 1 }} />
          {stop ? <span className="text-xs text-warn">{stop}</span> : null}
        </div>
      </section>

      {run ? (
        <section aria-label="Results" className="space-y-3 rounded-xl border border-line bg-panel p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 text-xs text-fg-muted">Result<select className="app-select mt-1 block max-w-full text-sm text-fg" value={run.id} onChange={(event) => { setRunId(event.target.value); setCellKey(''); }}>{runs.map((entry) => <option key={entry.id} value={entry.id}>{nameOf(entry)}</option>)}</select></label>
            <label className="min-w-0 text-xs text-fg-muted">Compare with<select className="app-select mt-1 block max-w-full text-sm text-fg" value={other?.id ?? ''} disabled={runs.length < 2} onChange={(event) => setOtherId(event.target.value)}><option value="">Nothing</option>{runs.filter((entry) => entry.id !== run.id).map((entry) => <option key={entry.id} value={entry.id}>{nameOf(entry)}</option>)}</select></label>
            <button type="button" className="app-button app-quiet" onClick={() => { studio.commit({ ...studio.latest.current, evalRuns: runs.filter((entry) => entry.id !== run.id) }); setRunId(''); }}>Delete this result</button>
          </div>
          <p className="text-sm text-fg">{score === null ? 'Nothing was checked.' : `${score}% of the checked things are done.`}{diff ? ` ${diff.better} better, ${diff.worse} worse than the other result.${diff.different ? ` ${diff.different} not compared, because the script changed.` : ''}` : ''}</p>
          {run.mainProblem ? <p className="text-sm text-fg"><strong>Repair first:</strong> {run.mainProblem}</p> : null}
          <Grid cells={run.cells} chosen={cellKey} onChoose={setCellKey} changes={changes} />
          {cell ? (
            <div className="space-y-2 rounded-lg border border-line bg-card p-3 text-sm text-fg">
              <p><strong>The script asks:</strong> {cell.wanted}</p>
              <p><strong>The model says:</strong> {cell.note || 'No note.'}{cell.atSec !== undefined ? ` At ${cell.atSec.toFixed(1)} s.` : ''}</p>
              <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-fg-muted">Correct it:</span>{(['done', 'partly', 'missing'] as const).map((status) => <button key={status} type="button" aria-pressed={cell.status === status} className={`app-button ${cell.status === status ? 'app-primary' : 'app-secondary'}`} onClick={() => studio.commit({ ...studio.latest.current, evalRuns: setCell(studio.latest.current.evalRuns, run.id, cell.beat, cell.track, status) })}>{CELL_LABELS[status]}</button>)}</div>
            </div>
          ) : <p className="text-xs text-fg-muted">Click a cell to read the note or to correct it. The model can be wrong.</p>}
        </section>
      ) : <p className="text-sm text-fg-muted">No results yet.</p>}
    </div>
  );
};
