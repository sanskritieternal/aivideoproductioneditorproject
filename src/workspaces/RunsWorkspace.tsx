import React, { useEffect, useState } from 'react';
import { ActionBar, EmptyState } from '../components/calm/CalmParts';
import { confirmAction, notify } from '../services/appDialogs';
import { pricePerItem } from '../services/batchEstimate';
import { JOB_STATUS, RUN_STATUS, runActions, runProgress, runTitle, sentCount, type RunView } from '../services/runView.ts';

interface RunsWorkspaceProps {
  openProject: (folder: string) => void;
}

/** Background runs of every project (plan 109). */
const RunsWorkspace: React.FC<RunsWorkspaceProps> = ({ openProject }) => {
  const api = (window as any).electron?.runs;
  const [runs, setRuns] = useState<RunView[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (!api) return;
    let alive = true;
    const load = () => api.list().then((list: RunView[]) => { if (alive) setRuns([...list].reverse()); }).catch(() => {});
    load();
    const unsubscribe = api.onChanged(load);
    return () => { alive = false; unsubscribe(); };
  }, [api]);

  const act = async (action: string, runId: string, options?: unknown) => {
    try {
      await api.control({ action, runId, options });
      setRuns([...(await api.list())].reverse());
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { tone: 'warning' });
    }
  };
  const cancel = async (run: RunView) => {
    if (await confirmAction('Items not yet sent are not made. What was already sent may still be charged, and a result that arrives is kept.', { title: 'Cancel this run?', confirmLabel: 'Cancel the run', cancelLabel: 'Keep running', danger: true })) await act('cancel', run.runId);
  };
  const retryUnknown = async (run: RunView) => {
    if (await confirmAction('These were sent, but the editor closed before the answer came. Sending them again may pay for them twice. Check your provider account first.', { title: 'Send them again?', confirmLabel: 'Send again', danger: true })) await act('retry', run.runId, { includeUnknown: true });
  };

  return (
    <div className="studio-workspace app-page-scroll h-full overflow-y-auto px-6 py-6">
      <ActionBar title="Runs" hint="Work running in the background, in every project" />
      {!api && <EmptyState title="Runs need the desktop app." text="In the browser, a batch runs on its own page." />}
      {api && runs.length === 0 && <EmptyState title="No runs yet." text="Start a batch on the Concept, Storyboard or Filming page. It keeps going when you open another project." />}
      <div className="mt-6 space-y-4">
        {runs.map((run) => {
          const can = runActions(run);
          const price = pricePerItem(run.provider);
          return (
            <section key={run.runId} className="rounded-xl border border-line bg-surface p-4" aria-label={runTitle(run)}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-base font-semibold text-fg">{runTitle(run)}</h2>
                <span className="text-sm text-fg-muted">{RUN_STATUS[run.status] || run.status}</span>
              </div>
              <p className="mt-1 text-sm text-fg-muted">
                {runProgress(run)}
                {run.provider ? ` · ${run.provider}` : ''}
                {price !== null && sentCount(run) > 0 ? ` · about $${(price * sentCount(run)).toFixed(2)} sent (estimate)` : ''}
              </p>
              {run.waitingReason && <p className="mt-1 text-sm text-fg">{run.waitingReason}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {can.pause && <button type="button" className="app-button app-secondary" onClick={() => void act('pause', run.runId)}>Pause</button>}
                {can.resume && <button type="button" className="app-button app-primary" onClick={() => void act('resume', run.runId)}>Resume</button>}
                {can.next && <button type="button" className="app-button app-secondary" onClick={() => void act('prioritize', run.runId)}>Run next</button>}
                {can.retry && <button type="button" className="app-button app-secondary" onClick={() => void act('retry', run.runId)}>Retry what failed</button>}
                {can.retryUnknown && <button type="button" className="app-button app-secondary" onClick={() => void retryUnknown(run)}>Send unknown ones again…</button>}
                {can.cancel && <button type="button" className="app-button app-secondary" onClick={() => void cancel(run)}>Cancel…</button>}
                {can.remove && <button type="button" className="app-button app-secondary" onClick={() => void act('remove', run.runId)}>Remove from list</button>}
                <button type="button" className="app-button app-secondary" onClick={() => openProject(run.projectPath)}>Open project</button>
                {run.type !== 'autonomous' && <button type="button" className="app-button app-secondary" aria-expanded={open === run.runId} onClick={() => setOpen(open === run.runId ? null : run.runId)}>Items</button>}
              </div>
              {open === run.runId && (
                <ul className="mt-3 space-y-1">
                  {run.jobs.map((job) => (
                    <li key={job.jobId} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-fg">{run.type === 'concept' || run.type === 'autonomous' ? job.label : `Shot ${job.itemId}`}</span>
                      <span className="text-fg-muted">{JOB_STATUS[job.status] || job.status}{job.attempts > 1 ? ` · try ${job.attempts}` : ''}{job.error ? ` · ${job.error}` : ''}</span>
                      {['waiting', 'blocked', 'ready', 'submitting', 'submitted'].includes(job.status) && can.cancel && (
                        <button type="button" className="app-button app-secondary" onClick={() => void act('cancelJob', run.runId, job.jobId)}>Stop</button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default RunsWorkspace;
