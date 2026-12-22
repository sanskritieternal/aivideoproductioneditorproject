import React, { useMemo, useState } from 'react';
import { ReviewData, ShotPrompt, ShotTask, StoryBible } from '../types';
import { buildRequestsExport, buildRequestsReportHtml, missingShotAssets, requestDetailRows, setShotTaskStatus, summarizeRequests } from '../services/reviewLogic';
import { printHtml } from '../utils/helpers';
import { ActionBar, EmptyState } from '../components/calm/CalmParts';
import { REQUEST_FILTERS, countTasksByStatus, filterRequestsByStatus, type RequestsStatusFilter } from './requestsFilter';

interface RequestsWorkspaceProps {
  reviewData: ReviewData;
  setReviewData: React.Dispatch<React.SetStateAction<ReviewData>>;
  shotPrompts: ShotPrompt[];
  storyBible: StoryBible;
}

const RequestsWorkspace: React.FC<RequestsWorkspaceProps> = ({
  reviewData,
  setReviewData,
  shotPrompts,
  storyBible,
}) => {
  const changeRequests = reviewData.changeRequests ?? [];
  const shotTasks = reviewData.shotTasks ?? [];

  const requestSummaries = useMemo(
    () => summarizeRequests({ ...reviewData, changeRequests, shotTasks }, shotPrompts),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [changeRequests, shotPrompts, shotTasks],
  );

  const [statusFilter, setStatusFilter] = useState<RequestsStatusFilter>('all');
  const taskCounts = useMemo(() => countTasksByStatus(requestSummaries), [requestSummaries]);
  const visibleRequests = useMemo(() => filterRequestsByStatus(requestSummaries, statusFilter), [requestSummaries, statusFilter]);

  const shotByNumber = useMemo(() => {
    const map = new Map<number, ShotPrompt>();
    shotPrompts.forEach((shot) => map.set(shot.shot, shot));
    return map;
  }, [shotPrompts]);

  const handleUpdateTaskStatus = (taskId: string, status: ShotTask['status']) => {
    setReviewData((prev) => setShotTaskStatus(prev, taskId, status));
  };

  const handleExportJson = () => {
    const payload = buildRequestsExport(storyBible.title, requestSummaries);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `director-requests-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    const html = buildRequestsReportHtml(storyBible.title, requestSummaries);
    printHtml(html);
  };

  return (
    <div className="studio-workspace requests-workspace app-page-scroll h-full overflow-y-auto px-6 py-6">
      <ActionBar title="Artist Requests" hint="Changes the director asked for, one task per shot">
        <button className="app-button app-secondary" onClick={handleExportJson}>
          Export JSON
        </button>
        <button className="app-button app-secondary" onClick={handleExportPdf}>
          Export PDF
        </button>
      </ActionBar>

      <div className="st-filter" role="group" aria-label="Filter tasks by status">
        {REQUEST_FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            className={`ck-setup__chip${statusFilter === option.id ? ' ck-setup__chip--on' : ''}`}
            aria-pressed={statusFilter === option.id}
            onClick={() => setStatusFilter(option.id)}
          >
            <span>{option.label}</span>{taskCounts[option.id]}
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {requestSummaries.length === 0 && (
          <EmptyState title="No requests yet." text="Requests are created on the Director page." />
        )}
        {requestSummaries.length > 0 && visibleRequests.length === 0 && (
          <p className="text-sm text-fg-muted">No tasks with this status.</p>
        )}
        {visibleRequests.map((request) => (
          <div key={request.id} className="app-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">
                  {request.type} · {request.targetName} · {request.action}
                </div>
                {request.note && <div className="text-xs text-fg-muted mt-1">{request.note}</div>}
                {requestDetailRows(request).map((row) => <div key={row.label} className="text-xs text-fg mt-1"><span className="text-fg-muted">{row.label}:</span> {row.text}</div>)}
              </div>
              {request.affectedShots.length > 0 && (
                <div className="text-xs text-fg-muted">Shots: {request.affectedShots.join(', ')}</div>
              )}
            </div>
            <div className="mt-3 space-y-2">
              {request.tasks.length === 0 && (
                <p className="text-xs text-fg-muted">No tasks generated yet.</p>
              )}
              {request.tasks.map((task) => {
                const shot = shotByNumber.get(task.shotNumber);
                const missing = missingShotAssets(shot);
                return (
                  <div
                    key={task.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line-strong/20 p-2 text-xs text-fg-muted"
                  >
                    <div>
                      <span>Shot {task.shotNumber}</span>
                      {missing.length > 0 && (
                        <span className="ml-2 text-[10px] text-danger">Missing: {missing.join(', ')}</span>
                      )}
                    </div>
                    <select
                      className="app-select text-xs"
                      value={task.status}
                      onChange={(e) => handleUpdateTaskStatus(task.id, e.target.value as ShotTask['status'])}
                    >
                      <option value="open">open</option>
                      <option value="in_progress">in progress</option>
                      <option value="done">done</option>
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RequestsWorkspace;
