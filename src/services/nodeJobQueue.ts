import type { NodeJobRecord, NodeJobStatus, NodeJobStep } from '../types';

export const NODE_JOB_HISTORY_LIMIT = 50;

const STATUSES = new Set<NodeJobStatus>(['queued', 'running', 'completed', 'failed', 'cancelled', 'interrupted']);
const asText = (value: unknown) => typeof value === 'string' ? value : '';
const isStatus = (value: unknown): value is NodeJobStatus => typeof value === 'string' && STATUSES.has(value as NodeJobStatus);

const normalizeStep = (value: unknown, index: number): NodeJobStep | null => {
  if (!value || typeof value !== 'object') return null;
  const step = value as Partial<NodeJobStep>;
  if (!asText(step.nodeId)) return null;
  return {
    id: asText(step.id) || `step-${index + 1}`,
    nodeId: asText(step.nodeId),
    label: asText(step.label) || asText(step.nodeId),
    status: isStatus(step.status) ? step.status : 'interrupted',
    detail: asText(step.detail),
    ...(asText(step.outputMediaId) ? { outputMediaId: asText(step.outputMediaId) } : {}),
  };
};

export const normalizeNodeJobs = (value: unknown): NodeJobRecord[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw, index): NodeJobRecord[] => {
    if (!raw || typeof raw !== 'object') return [];
    const job = raw as Partial<NodeJobRecord>;
    const id = asText(job.id);
    const createdAt = asText(job.createdAt);
    if (!id || !createdAt || !isStatus(job.status)) return [];
    const steps = Array.isArray(job.steps)
      ? job.steps.map(normalizeStep).filter((step): step is NodeJobStep => Boolean(step))
      : [];
    return [{
      id,
      graphFingerprint: asText(job.graphFingerprint),
      status: job.status,
      createdAt,
      updatedAt: asText(job.updatedAt) || createdAt,
      ...(asText(job.startedAt) ? { startedAt: asText(job.startedAt) } : {}),
      ...(asText(job.completedAt) ? { completedAt: asText(job.completedAt) } : {}),
      executionMode: job.executionMode === 'local' || job.executionMode === 'cloud' ? job.executionMode : 'hybrid',
      kind: job.kind === 'finish' ? 'finish' : 'graph',
      ...(job.boxResults && typeof job.boxResults === 'object' ? { boxResults: Object.fromEntries(Object.entries(job.boxResults).filter(([, id]) => typeof id === 'string')) } : {}),
      steps,
      outputMediaIds: Array.isArray(job.outputMediaIds) ? job.outputMediaIds.filter((item): item is string => typeof item === 'string') : [],
      sourceMediaIds: Array.isArray(job.sourceMediaIds) ? job.sourceMediaIds.filter((item): item is string => typeof item === 'string') : [],
      textOutputs: Array.isArray(job.textOutputs) ? job.textOutputs.filter((item): item is { id: string; model: string; text: string } => Boolean(item && typeof item.id === 'string' && typeof item.model === 'string' && typeof item.text === 'string')) : [],
      ...(asText(job.error) ? { error: asText(job.error) } : {}),
      ...(asText(job.retryOf) ? { retryOf: asText(job.retryOf) } : {}),
    }];
  }).slice(0, NODE_JOB_HISTORY_LIMIT);
};

export const recoverInterruptedNodeJobs = (jobs: NodeJobRecord[], now = new Date().toISOString()): NodeJobRecord[] =>
  jobs.map((job) => {
    if (job.status !== 'queued' && job.status !== 'running') return job;
    return {
      ...job,
      status: 'interrupted',
      updatedAt: now,
      completedAt: now,
      error: 'This job stopped before it finished (the app or the project was closed). Nothing was automatically resubmitted. Review the routes, then retry explicitly.',
      steps: job.steps.map((step) => step.status === 'queued' || step.status === 'running'
        ? { ...step, status: 'interrupted', detail: 'Interrupted; not automatically resubmitted.' }
        : step),
    };
  });

export const createNodeJob = (input: {
  id: string;
  graphFingerprint: string;
  executionMode: NodeJobRecord['executionMode'];
  steps: Array<Pick<NodeJobStep, 'id' | 'nodeId' | 'label' | 'detail'>>;
  now?: string;
  retryOf?: string;
}): NodeJobRecord => {
  const now = input.now || new Date().toISOString();
  return {
    id: input.id,
    graphFingerprint: input.graphFingerprint,
    status: 'queued',
    createdAt: now,
    updatedAt: now,
    executionMode: input.executionMode,
    kind: 'graph',
    steps: input.steps.map((step) => ({ ...step, status: 'queued' })),
    outputMediaIds: [],
    ...(input.retryOf ? { retryOf: input.retryOf } : {}),
  };
};

export const updateNodeJob = (
  jobs: NodeJobRecord[],
  jobId: string,
  patch: Partial<NodeJobRecord>,
  now = new Date().toISOString(),
): NodeJobRecord[] => jobs.map((job) => job.id === jobId ? { ...job, ...patch, id: job.id, createdAt: job.createdAt, updatedAt: now } : job).slice(0, NODE_JOB_HISTORY_LIMIT);

export const canRetryNodeJob = (job: NodeJobRecord) => job.status === 'failed' || job.status === 'cancelled' || job.status === 'interrupted';

export const canCancelNodeJob = (job: NodeJobRecord) => job.status === 'queued' || job.status === 'running';

/**
 * Resume (audit D-019): what an earlier failed, cancelled or interrupted run already finished. A retry of the unchanged graph keeps those
 * results and runs only the rest, so finished (and billed) work is not paid for twice. A step counts as finished when it completed and
 * its picture or clip is still there (`stillExists`) or it produced text.
 */
export const finishedSteps = (
  sourceJob: NodeJobRecord,
  stillExists: (mediaId: string) => boolean,
): { nodeIds: Set<string>; outputMediaIds: string[]; textOutputs: NonNullable<NodeJobRecord['textOutputs']> } => {
  const nodeIds = new Set<string>();
  const outputMediaIds: string[] = [];
  const textOutputs: NonNullable<NodeJobRecord['textOutputs']> = [];
  const texts = sourceJob.textOutputs ?? [];
  for (const step of sourceJob.steps) {
    if (step.status !== 'completed') continue;
    if (step.outputMediaId) {
      if (!stillExists(step.outputMediaId)) continue;
      nodeIds.add(step.nodeId);
      if (!outputMediaIds.includes(step.outputMediaId)) outputMediaIds.push(step.outputMediaId);
      continue;
    }
    const text = texts.find((entry) => entry.id.endsWith(`-${step.nodeId}`));
    if (text) { nodeIds.add(step.nodeId); textOutputs.push(text); }
  }
  return { nodeIds, outputMediaIds, textOutputs };
};
