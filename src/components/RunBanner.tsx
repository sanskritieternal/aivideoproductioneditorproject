// Shown inside a project while a background run works on it (plan 109): what it is doing, its controls, and what needs a choice.
import React, { useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { useRuns } from '../hooks/useRemoteAutonomous';
import { samePath } from '../services/runEditor.ts';
import { RUN_STATUS, runActions, runProgress, runTitle, valueText, type RunView } from '../services/runView.ts';

const Choices: React.FC<{ run: RunView }> = ({ run }) => {
  const api = (window as any).electron.runs;
  const choose = async (conflictId: string, choice: 'mine' | 'generated') => {
    try {
      const answer = await api.resolve({ runId: run.runId, conflictId, choice });
      if (!answer.ok) notify('It changed again since this was shown. Look at it once more, then choose.', { tone: 'warning' });
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { tone: 'warning' });
    }
  };
  return (
    <ul className="mt-2 space-y-2">
      {(run.conflicts || []).map((conflict) => (
        <li key={conflict.id} className="rounded-lg border border-line p-2 text-sm">
          <p className="font-medium text-fg">{conflict.label}</p>
          <p className="text-fg-muted">Yours (now in the project): {valueText(conflict.mine)}</p>
          <p className="text-fg-muted">Generated: {valueText(conflict.generated)}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" className="app-button app-secondary" onClick={() => void choose(conflict.id, 'mine')}>Keep mine</button>
            <button type="button" className="app-button app-secondary" onClick={() => void choose(conflict.id, 'generated')}>Use the generated one</button>
          </div>
        </li>
      ))}
    </ul>
  );
};

const RunBanner: React.FC<{ projectPath: string | null }> = ({ projectPath }) => {
  const [open, setOpen] = useState(false);
  const runs = useRuns();
  const own = runs.filter((run) => samePath(run.projectPath, projectPath) && (!['finished', 'cancelled'].includes(run.status) || (run.conflicts || []).length));
  if (!own.length) return null;
  const api = (window as any).electron.runs;
  const act = (action: string, run: RunView, options?: unknown) => api.control({ action, runId: run.runId, options }).catch((error: Error) => notify(error.message, { tone: 'warning' }));
  const pause = (run: RunView) => {
    act('pause', run);
    if (run.jobs.some((job) => ['submitting', 'submitted'].includes(job.status))) notify('Pausing: the request already sent has to finish first (it may be charged). Its result is kept, then the run stops.', { tone: 'info' });
  };
  const cancel = async (run: RunView) => {
    if (await confirmAction('Nothing more is sent. What was already sent may still be charged, and a result that arrives is kept.', { title: 'Cancel this run?', confirmLabel: 'Cancel the run', cancelLabel: 'Keep running', danger: true })) act('cancel', run);
  };
  return (
    <div className="mx-4 mt-3 space-y-2" role="status">
      {own.map((run) => {
        const can = runActions(run);
        const changes = run.changes || [];
        const conflicts = (run.conflicts || []).length;
        return (
          <section key={run.runId} className="rounded-xl border border-line bg-surface p-3" aria-label={runTitle(run)}>
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm text-fg">{runTitle(run)}</strong>
              <span className="text-sm text-fg-muted">{RUN_STATUS[run.status] || run.status}{run.step ? ` · ${run.step}` : ''}{run.type !== 'autonomous' ? ` · ${runProgress(run)}` : ''}</span>
              <span className="flex-1" />
              {can.pause && <button type="button" className="app-button app-secondary" onClick={() => pause(run)}>Pause</button>}
              {can.resume && !changes.length && <button type="button" className="app-button app-primary" onClick={() => act('resume', run)}>Resume</button>}
              {can.cancel && <button type="button" className="app-button app-secondary" onClick={() => void cancel(run)}>Cancel…</button>}
              {conflicts > 0 && <button type="button" className="app-button app-secondary" aria-expanded={open} onClick={() => setOpen(!open)}>{conflicts} to review</button>}
            </div>
            {run.waitingReason && <p className="mt-1 text-sm text-fg">{run.waitingReason}</p>}
            {changes.length > 0 && (
              <div className="mt-2">
                <p className="text-sm text-fg-muted">The items you edited are held; the rest goes on. Pictures and clips already made are kept, so regenerate any that your edit changes.</p>
                {can.resume && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className="app-button app-primary" onClick={() => act('resume', run)}>Use my edits</button>
                    <button type="button" className="app-button app-secondary" onClick={() => act('resume', run, { inputs: 'keep' })}>Go on with what the run had</button>
                  </div>
                )}
              </div>
            )}
            {open && conflicts > 0 && <Choices run={run} />}
          </section>
        );
      })}
    </div>
  );
};

export default RunBanner;
