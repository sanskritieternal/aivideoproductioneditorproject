import React from 'react';
import type {
  StudioAgentApprovalBundle,
  StudioAgentCapabilityId,
  StudioAgentApprovalMode,
  StudioAgentTask,
  StudioAgentTaskStep,
} from '../types';
import type { StudioAgentRuntimeState } from '../hooks/useStudioAgentRuntime';

type StudioAgentStripProps = {
  state: StudioAgentRuntimeState;
  activeTask?: StudioAgentTask | null;
  approvalBundle?: StudioAgentApprovalBundle | null;
  selectedClipId?: string | null;
  showQuickActions?: boolean;
  onExecute: (
    capabilityId: StudioAgentCapabilityId,
    input: Record<string, unknown>,
  ) => Promise<unknown>;
  onResumeTaskQueue?: () => Promise<unknown>;
  onApprovePending?: () => Promise<unknown>;
  onRejectPending?: () => unknown;
  mode?: 'agent' | 'manual';
  approvalMode?: StudioAgentApprovalMode;
  yielded?: boolean;
  yieldReason?: string | null;
  originLabel?: string | null;
  onYield?: () => unknown;
  onStop?: () => unknown;
  onModeChange?: (mode: 'agent' | 'manual') => unknown;
  onApprovalModeChange?: (mode: StudioAgentApprovalMode) => unknown;
  controlActive?: boolean;
};

export const STUDIO_AGENT_STATUS_STYLES: Record<
  StudioAgentRuntimeState['status'],
  { dot: string; chip: string; label: string }
> = {
  idle: { dot: 'status-dot--muted', chip: '', label: 'Idle' },
  planning: { dot: 'status-dot--accent', chip: 'status-chip--accent', label: 'Planning' },
  awaiting_approval: { dot: 'status-dot--warm', chip: 'status-chip--warm', label: 'Needs approval' },
  acting: { dot: 'status-dot--accent', chip: 'status-chip--accent', label: 'Working' },
  verifying: { dot: 'status-dot--warm', chip: 'status-chip--warm', label: 'Verifying' },
  completed: { dot: 'status-dot--success', chip: 'status-chip--success', label: 'Verified' },
  error: { dot: 'status-dot--danger', chip: 'status-chip--danger', label: 'Needs review' },
};

const STATUS_STYLES = STUDIO_AGENT_STATUS_STYLES;

const TASK_STEP_STYLES: Record<
  StudioAgentTaskStep['status'],
  { chip: string; label: string }
> = {
  pending: { chip: '', label: 'Queued' },
  running: { chip: 'status-chip--accent', label: 'Running' },
  completed: { chip: 'status-chip--success', label: 'Done' },
  blocked: { chip: 'status-chip--warm', label: 'Blocked' },
  failed: { chip: 'status-chip--danger', label: 'Retry' },
  cancelled: { chip: 'status-chip--danger', label: 'Stopped' },
};

const StudioAgentStrip: React.FC<StudioAgentStripProps> = ({
  state,
  activeTask,
  approvalBundle,
  selectedClipId,
  showQuickActions = true,
  onExecute,
  onResumeTaskQueue,
  onApprovePending,
  onRejectPending,
  mode = 'manual',
  approvalMode = 'important_only',
  yielded = false,
  yieldReason,
  originLabel,
  onYield,
  onStop,
  onModeChange,
  onApprovalModeChange,
  controlActive = false,
}) => {
  const statusMeta = STATUS_STYLES[state.status];
  const isBusy =
    state.status === 'planning'
    || state.status === 'acting'
    || state.status === 'verifying';
  const nextTaskStep = activeTask?.steps.find((step) => (
    step.status === 'pending'
    || step.status === 'blocked'
    || step.status === 'failed'
    || step.status === 'cancelled'
  )) || null;
  const activeStep = activeTask?.steps.find((step) => step.status === 'running') || nextTaskStep;
  const taskIsOpen = Boolean(activeTask && activeTask.status !== 'completed' && activeTask.status !== 'cancelled');
  const quickActions: Array<{
    key: string;
    label: string;
    capabilityId: StudioAgentCapabilityId;
    input: Record<string, unknown>;
    disabled?: boolean;
  }> = [
    {
      key: 'workspace-project',
      label: 'Project Hub',
      capabilityId: 'navigate_workspace',
      input: { workspace: 'PROJECT' },
    },
    {
      key: 'phase-storyboard',
      label: 'Storyboard',
      capabilityId: 'set_project_phase',
      input: { phase: 'storyboard' },
    },
    {
      key: 'phase-filming',
      label: 'Filming',
      capabilityId: 'set_project_phase',
      input: { phase: 'filming' },
    },
    {
      key: 'phase-review',
      label: 'Review Phase',
      capabilityId: 'set_project_phase',
      input: { phase: 'review' },
    },
    {
      key: 'workspace-edit',
      label: 'Edit',
      capabilityId: 'navigate_workspace',
      input: { workspace: 'EDIT' },
    },
    {
      key: 'clip-focus',
      label: 'Focus Clip',
      capabilityId: 'select_timeline_clip',
      input: { clipId: selectedClipId || '' },
      disabled: !selectedClipId,
    },
  ];

  return (
    <section className="status-card status-card--agent" aria-label="Studio Agent" data-agent-status={state.status} data-agent-task-status={activeTask?.status || 'none'} data-agent-yielded={yielded ? 'true' : 'false'} data-agent-control-active={controlActive ? 'true' : 'false'}>
      <div className="status-card__head">
        <span className={`status-dot ${statusMeta.dot}`} />
        <span className="status-card__title">Studio Agent</span>
        <span className={`status-chip ${statusMeta.chip}`}>{statusMeta.label}</span>
        <span className={`status-chip ${mode === 'agent' ? 'status-chip--accent' : ''}`}>{mode === 'agent' ? 'Agent mode' : 'Manual only'}</span>
        {controlActive && <span className="status-chip status-chip--accent">Assistant control active</span>}
        <span className="status-chip">Approvals: {approvalMode === 'every_action' ? 'every action' : 'important decisions'}</span>
        {state.capabilityTitle && (
          <span className="status-card__meta">{state.capabilityTitle}</span>
        )}
        {activeTask && (
          <span className="status-chip">Queue {activeTask.status.replace(/_/g, ' ')}</span>
        )}
        {approvalBundle && (
          <span className="status-chip status-chip--success">Approved remaining run</span>
        )}
        <div className="status-card__actions">
          {showQuickActions && quickActions.map((action) => (
            <button
              key={action.key}
              type="button"
              disabled={isBusy || action.disabled}
              onClick={() => {
                void onExecute(action.capabilityId, action.input);
              }}
              data-studio-action={`studio-agent:${action.key}`}
              className="status-button"
            >
              {action.label}
            </button>
          ))}
          {activeTask && activeTask.status !== 'completed' && !state.pendingApproval && (
            <button
              type="button"
              disabled={isBusy && !yielded}
              onClick={() => {
                void onResumeTaskQueue?.();
              }}
              data-studio-action="studio-agent:resume-queue"
              className="status-button status-button--accent"
            >
              {yielded ? 'Resume Agent' : activeTask.status === 'cancelled' || activeTask.status === 'failed' ? 'Retry Run' : 'Resume Run'}
            </button>
          )}
          {state.pendingApproval && (
            <>
              <button
                type="button"
                onClick={() => {
                  void onApprovePending?.();
                }}
                data-studio-action="studio-agent:approve"
                className="status-button status-button--success"
              >
                {activeTask ? 'Approve Run' : 'Approve'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onRejectPending?.();
                }}
                data-studio-action="studio-agent:reject"
                className="status-button status-button--danger"
              >
                Reject
              </button>
            </>
          )}
          {(isBusy || taskIsOpen) && !yielded && onYield && (
            <button type="button" onClick={() => onYield()} data-studio-action="studio-agent:yield" className="status-button">Take control</button>
          )}
          {(isBusy || taskIsOpen || state.pendingApproval) && onStop && (
            <button type="button" onClick={() => onStop()} data-studio-action="studio-agent:stop" className="status-button status-button--danger">Stop run</button>
          )}
        </div>
      </div>
      <div className="status-card__body">
        {(onModeChange || onApprovalModeChange) && (
          <div className="status-card__controls" aria-label="Studio Agent controls">
            {onModeChange && <div className="status-card__control-group" role="group" aria-label="Studio Agent mode">
              <button type="button" aria-pressed={mode === 'agent'} onClick={() => onModeChange('agent')} className="status-button">Agent mode</button>
              <button type="button" aria-pressed={mode === 'manual'} onClick={() => onModeChange('manual')} className="status-button">Manual only</button>
            </div>}
            {onApprovalModeChange && <div className="status-card__control-group" role="group" aria-label="Studio Agent approval scope">
              <button type="button" aria-pressed={approvalMode === 'important_only'} onClick={() => onApprovalModeChange('important_only')} className="status-button">Important decisions</button>
              <button type="button" aria-pressed={approvalMode === 'every_action'} onClick={() => onApprovalModeChange('every_action')} className="status-button">Every action</button>
            </div>}
          </div>
        )}
        <div className="status-card__text">{state.detail}</div>
        {originLabel && <div className="status-card__note">Origin: {originLabel}</div>}
        {activeStep && <div className="status-card__note">Current step: {activeStep.title} · {activeStep.status.replace(/_/g, ' ')}</div>}
        {yielded && <div className="status-card__note status-card__note--attention">Manual control active. {yieldReason || 'The Studio Agent yielded control.'}</div>}
        {state.pendingApproval && <div className="status-card__note status-card__note--attention">Approval requested: {state.pendingApproval.reason}</div>}
        {approvalBundle && <div className="status-card__note">Approval scope: remaining steps in “{approvalBundle.title}” are approved, except when Every action is selected.</div>}
        {activeTask && (
          <div className="status-task">
            <div className="status-task__head">
              <div className="min-w-0">
                <div className="status-task__title">{activeTask.title}</div>
                <div className="status-card__note">{activeTask.resultSummary || 'Queue ready.'}</div>
              </div>
              <div className="status-card__note">
                {nextTaskStep ? `Next: ${nextTaskStep.title}` : 'All queued steps are complete.'}
              </div>
            </div>
            <div className="status-task__steps">
              {activeTask.steps.map((step) => {
                const stepMeta = TASK_STEP_STYLES[step.status];
                return (
                  <div key={step.id} className="status-task__step">
                    <div className="min-w-0">
                      <div className="status-task__step-title">{step.title}</div>
                      <div className="status-card__note">
                        {step.detail || (step.status === 'pending' ? 'Waiting for its turn in the run.' : 'No detail yet.')}
                      </div>
                    </div>
                    <span className={`status-chip ${stepMeta.chip}`}>{stepMeta.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default StudioAgentStrip;
