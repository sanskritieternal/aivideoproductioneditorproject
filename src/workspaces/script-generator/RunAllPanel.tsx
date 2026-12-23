import React, { useRef, useState } from 'react';
import { approveStep, nextAction, parseStepId, runStepWithModel, unverifiedSourceCount, citedSourceCount } from '../../scriptgen/agentRoute.ts';
import { routeFor } from '../../scriptgen/aiRoute.ts';
import { runAll, type RunAllStopKind } from '../../scriptgen/runAll.ts';
import { repairRefusal, tidyCheck } from '../../scriptgen/runAllRepair.ts';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import type { Run } from '../../scriptgen/types.ts';
import type { Library } from './useLibrary';

/** The wizard step a refused approval belongs to, so the page can open it. */
const STEP_OF: Record<string, number> = { brief: 1, research: 2, bible: 3, script: 4, shots: 4, check: 5, extras: 6 };

type Props = { run: Run; library: Library; commit: (next: Run, immediate?: boolean) => void; onShowStep: (step: number) => void };

/**
 * "Run all" for a run set to it (APP-244): the app's model goes through the steps one after another and stops where you have to act: the research
 * sources (open and tick each one), an approval the app refuses, a model failure, Stop, and step 7 (the import into a project).
 */
export const RunAllPanel: React.FC<Props> = ({ run, library, commit, onShowStep }) => {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<{ kind: RunAllStopKind; text: string; target?: string } | null>(null);
  const stopped = useRef(false);
  const availability = getPipelineTextAvailability();
  const agentRoute = routeFor(library.settings) === 'mcp';
  const finished = nextAction(run, library.extras).action === 'done';
  const reason = agentRoute ? "This run is set to the agent route (Generator settings), where an agent answers the steps. Run all uses the app's own model." : !availability.available ? availability.reason : '';

  const go = async () => {
    stopped.current = false; setRunning(true); setResult(null); setProgress('Starting…');
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const done = await runAll(run, {
        next: (current) => nextAction(current, library.extras),
        draft: async (current, step) => (await runStepWithModel(askStructuredJson, current, parseStepId(step), library)).run,
        approve: (current, target) => approveStep(current, target, library).run,
        // A refusal with a repair (a shot prompt over 40 words) is repaired as the Fix all button would, and approved again (APP-291).
        repair: (current, target) => repairRefusal(askStructuredJson, current, target, library, (done, total, note) => setProgress(`Repairing ${done} of ${total}: ${note}`)),
        tidy: (current, target) => (target === 'check' ? tidyCheck(current, library) : Promise.resolve(null)),
        unticked: unverifiedSourceCount,
        cited: citedSourceCount,
        save: (current) => commit(current, true),
        cancelled: () => stopped.current,
        progress: setProgress,
      });
      commit(done.run, true);
      const step = done.stop.target ? STEP_OF[done.stop.target] : undefined;
      setResult(done.stop.kind === 'refused' && step ? { ...done.stop, text: `${done.stop.text} Step ${step} is open: read what it names, fix it, then press Run all again.` } : done.stop);
      if (done.stop.kind === 'research-tick') onShowStep(2);
      else if (done.stop.kind === 'refused' && step) onShowStep(step);
    } catch (error) {
      setResult({ kind: 'failed', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setRunning(false); setProgress('');
    }
  };

  return (
    <section className="sg-card" aria-label="Run all">
      {finished && !result ? <p className="sg-hint">✓ Run all: steps 1 to 6 are done.</p> : <>
      <div className="sg-editor__head">
        <h3>Run all</h3>
        <div className="sg-actions">
          <button type="button" className="app-button app-primary" disabled={running || finished || Boolean(reason)} title={reason || (finished ? 'Steps 1 to 6 are done' : '')} onClick={() => { void go(); }}>{running ? 'Running…' : 'Run all the steps'}</button>
          {running && <button type="button" className="app-button app-secondary" onClick={() => { stopped.current = true; setProgress('Stopping after this step…'); }}>Stop</button>}
        </div>
      </div>
      <p className="sg-hint" style={{ maxWidth: '70ch' }}>The model ({describePipelineTextSelection()}) drafts and approves steps 1 to 6, and saves each one.</p>
      <details className="sg-hint" style={{ maxWidth: '70ch' }}>
        <summary>Where it stops</summary>
        <ul className="sg-side-list">
          <li>Full research: at the sources, which you open and tick.</li>
          <li>When the app refuses an approval (over-long shot prompts and the like are repaired first).</li>
          <li>If the model fails.</li>
          <li>Before step 7, the import into a project.</li>
        </ul>
      </details>
      {reason && <p className="sg-warning" role="alert">{reason}</p>}
      {running && <p className="sg-notice" role="status">{progress}</p>}
      {result && <p className={result.kind === 'done' || result.kind === 'cancelled' ? 'sg-notice' : 'sg-warning'} role={result.kind === 'done' || result.kind === 'cancelled' ? 'status' : 'alert'}>{result.text}</p>}
      </>}
    </section>
  );
};

export default RunAllPanel;
