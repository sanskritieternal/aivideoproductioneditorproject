import React, { useSyncExternalStore } from 'react';
import UnfinishedJobs from './UnfinishedJobs';
import type { MediaItem } from '../types';
import { clearNoticeLog, getNoticeLog, subscribeNoticeLog } from '../services/appDialogs';
import { cancelTask, clearFinishedTasks, dismissTask, estimateProgress, type TaskRecord } from '../services/taskCenter';

const KIND_LABELS: Record<TaskRecord['kind'], string> = {
  image: 'Image',
  video: 'Video',
  audio: 'Audio',
  '3d': '3D',
  analysis: 'Analysis',
  upload: 'Upload',
  export: 'Export',
  agent: 'Agent',
  other: 'Task',
};

const STATUS_LABELS: Record<TaskRecord['status'], string> = {
  queued: 'Queued', running: 'Running', done: 'Succeeded', failed: 'Failed', cancelled: 'Cancelled', interrupted: 'Interrupted',
};

const formatElapsed = (task: TaskRecord) => {
  const end = task.finishedAt || Date.now();
  const seconds = Math.max(0, Math.round((end - task.startedAt) / 1000));
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
};

const ActivityCenter: React.FC<{ tasks: TaskRecord[]; onOpenTask?: (task: TaskRecord) => void; onFetched: (item: MediaItem) => void }> = ({ tasks, onOpenTask, onFetched }) => {
  const active = tasks.filter((task) => task.status === 'running' || task.status === 'queued');
  const finished = tasks.filter((task) => task.status !== 'running' && task.status !== 'queued');
  const log = useSyncExternalStore(subscribeNoticeLog, getNoticeLog, getNoticeLog);
  const recent = [...log].reverse().slice(0, 20);

  return (
    <section className="status-card status-card--tasks" aria-label="Tasks">
      <div className="status-card__head">
        <span className={`status-dot ${active.length > 0 ? 'status-dot--accent' : 'status-dot--muted'}`} />
        <span className="status-card__title">Tasks</span>
        <span className="status-card__meta">
          {active.length > 0 ? `${active.length} running` : finished.length > 0 ? 'Nothing running' : 'Generations and exports show up here'}
        </span>
        {finished.length > 0 && (
          <div className="status-card__actions">
            <button type="button" className="status-button" onClick={clearFinishedTasks}>Clear</button>
          </div>
        )}
      </div>
      {tasks.length > 0 && (
        <ul className="task-list" role="list">
          {[...active, ...finished].map((task) => {
            const isActive = task.status === 'running' || task.status === 'queued';
            const isIndeterminate = isActive && task.progress === null;
            const progress = isIndeterminate ? null : estimateProgress(task);
            return (
              <li key={task.id} className={`task-row task-row--${task.status}`}>
                <div className="task-row__head">
                  <span className="task-row__kind">{KIND_LABELS[task.kind]}</span>
                  <span className="task-row__label" title={task.label}>{task.label}</span>
                  <span className="task-row__provider">{STATUS_LABELS[task.status]}</span>
                  {task.provider && <span className="task-row__provider">{task.provider}</span>}
                  {task.modelId && <span className="task-row__provider" title="Effective model submitted for this job">{task.modelId}</span>}
                  {task.originLabel && <span className="task-row__provider" title={task.originLabel}>{task.originLabel}</span>}
                  <span className="task-row__time">{formatElapsed(task)}</span>
                  {isActive && task.cancel && (
                    <button type="button" className="task-row__action" onClick={() => cancelTask(task.id)} title={task.cancelLabel || 'Cancel'}>{task.cancelLabel || 'Cancel'}</button>
                  )}
                  {!isActive && (
                    <>
                      {(task.open || (task.workspaceId && onOpenTask)) && <button type="button" className="task-row__action" onClick={() => task.open ? task.open() : onOpenTask?.(task)} title="Open source">Open</button>}
                      {(task.status === 'failed' || task.status === 'interrupted') && task.retry && <button type="button" className="task-row__action" onClick={() => void task.retry?.()} title="Retry">Retry</button>}
                      <button type="button" className="task-row__action" onClick={() => dismissTask(task.id)} title="Dismiss" aria-label="Dismiss">×</button>
                    </>
                  )}
                </div>
                <div className="task-row__bar" role="progressbar" aria-label={isIndeterminate ? `${task.label}: in progress` : task.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress === null ? undefined : Math.round(progress * 100)}>
                  <span
                    className={`task-row__fill ${isIndeterminate ? 'task-row__fill--estimated' : ''}`}
                    style={{ width: progress === null ? '35%' : `${Math.round(progress * 100)}%` }}
                  />
                </div>
                {(task.message || task.error) && (
                  <div className={`task-row__message ${task.status === 'failed' || task.status === 'interrupted' ? 'task-row__message--error' : ''}`}>
                    {task.error || task.message}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <UnfinishedJobs onFetched={onFetched} />
      {recent.length > 0 && (
        <div className="notice-log" aria-label="Recent messages">
          <div className="status-card__head">
            <span className="status-card__title">Recent messages</span>
            <span className="status-card__meta">What the editor said, newest first</span>
            <div className="status-card__actions"><button type="button" className="status-button" onClick={clearNoticeLog}>Clear</button></div>
          </div>
          <ul className="task-list" role="list">
            {recent.map((entry) => (
              <li key={entry.id} className={`task-row task-row--${entry.tone === 'error' ? 'failed' : entry.tone === 'success' ? 'done' : 'queued'}`}>
                <div className="task-row__head">
                  <span className="task-row__kind">{entry.tone === 'error' ? 'Problem' : entry.tone === 'warning' ? 'Warning' : entry.tone === 'success' ? 'Done' : 'Note'}</span>
                  <span className="task-row__label" title={entry.message}>{entry.message}{entry.count > 1 ? ` (×${entry.count})` : ''}</span>
                  <span className="task-row__time">{new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

export default ActivityCenter;
