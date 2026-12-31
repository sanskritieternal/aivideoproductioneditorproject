import React, { useState } from 'react';
import { forgetJob, type PendingJob } from '../services/providerJobLedger';
import { listUnfinishedJobs } from '../services/paidJobs';
import { fetchPaidJob } from '../services/paidJobFetch';
import { confirmAction, notify } from '../services/appDialogs';
import type { MediaItem } from '../types';

/** Jobs sent to a provider that the app is no longer waiting for. Nothing lands in the project without a press of Fetch. */
const UnfinishedJobs: React.FC<{ onFetched: (item: MediaItem) => void }> = ({ onFetched }) => {
  const [busy, setBusy] = useState('');
  const [, setRefresh] = useState(0);
  const jobs = listUnfinishedJobs();
  if (jobs.length === 0) return null;

  const fetchOne = async (job: PendingJob) => {
    setBusy(job.key);
    try {
      const outcome = await fetchPaidJob(job);
      if (outcome.item) onFetched(outcome.item);
      if (outcome.link) window.open(outcome.link, '_blank', 'noopener');
      notify(outcome.message, { tone: outcome.item || outcome.link ? 'success' : 'warning' });
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { tone: 'error' });
    } finally {
      setBusy('');
      setRefresh((n) => n + 1);
    }
  };
  const remove = async (job: PendingJob) => {
    if (!(await confirmAction('Remove this job from the list? The app will not be able to fetch its result afterwards.', { title: 'Remove job', confirmLabel: 'Remove', danger: true }))) return;
    forgetJob(job.key);
    setRefresh((n) => n + 1);
  };

  return (
    <div className="notice-log" aria-label="Unfinished paid jobs" data-testid="unfinished-jobs">
      <div className="status-card__head">
        <span className="status-card__title">Unfinished paid jobs</span>
        <span className="status-card__meta">Sent to a provider, result not received. Kept for a day.</span>
      </div>
      <ul className="task-list" role="list">
        {jobs.map((job) => (
          <li key={job.key} className="task-row task-row--interrupted">
            <div className="task-row__head">
              <span className="task-row__kind">{job.provider}</span>
              <span className="task-row__label" title={`${job.model} · job ${job.requestId}`}>{job.label || job.model}</span>
              <span className="task-row__time">{new Date(job.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              <button type="button" className="task-row__action" disabled={Boolean(busy)} onClick={() => void fetchOne(job)}>{busy === job.key ? 'Fetching…' : 'Fetch'}</button>
              <button type="button" className="task-row__action" onClick={() => void remove(job)} title="Remove" aria-label="Remove">×</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default UnfinishedJobs;
