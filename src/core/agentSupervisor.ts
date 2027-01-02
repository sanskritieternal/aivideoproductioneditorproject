/**
 * 10-Role Multi-Agent Studio Supervisor Contract (PKG-24a).
 *
 * Pure TypeScript orchestrator definition covering the 10 professional studio roles,
 * deterministic task-to-role routing, human-approval checkpoint gates for paid or
 * destructive actions, and dependency-aware task ordering.
 */

export type StudioRoleId =
  | 'director'
  | 'cinematographer'
  | 'scriptwriter'
  | 'storyboard_artist'
  | 'production_designer'
  | 'continuity_supervisor'
  | 'video_editor'
  | 'sound_designer'
  | 'quality_reviewer'
  | 'production_manager';

export type StudioRole = {
  id: StudioRoleId;
  label: string;
  capabilities: readonly string[];
  requiresApprovalByDefault: boolean;
};

export const STUDIO_ROLES: readonly StudioRole[] = [
  { id: 'director', label: 'AI Director', capabilities: ['plan', 'creative_review', 'shot_list', 'treatment'], requiresApprovalByDefault: false },
  { id: 'cinematographer', label: 'AI Cinematographer', capabilities: ['camera', 'lens', 'lighting', 'blocking'], requiresApprovalByDefault: false },
  { id: 'scriptwriter', label: 'AI Scriptwriter', capabilities: ['script', 'dialogue', 'story_structure', 'rewrite'], requiresApprovalByDefault: false },
  { id: 'storyboard_artist', label: 'AI Storyboard Artist', capabilities: ['storyboard', 'keyframe', 'image_gen'], requiresApprovalByDefault: true },
  { id: 'production_designer', label: 'AI Production Designer', capabilities: ['world', 'set_design', 'props', 'outfit'], requiresApprovalByDefault: false },
  { id: 'continuity_supervisor', label: 'AI Continuity Supervisor', capabilities: ['continuity', 'character_identity', 'wardrobe_check'], requiresApprovalByDefault: false },
  { id: 'video_editor', label: 'AI Video Editor', capabilities: ['timeline', 'trim', 'assembly', 'pacing'], requiresApprovalByDefault: false },
  { id: 'sound_designer', label: 'AI Sound Designer', capabilities: ['voice', 'music', 'sfx', 'mix'], requiresApprovalByDefault: true },
  { id: 'quality_reviewer', label: 'AI Quality Reviewer', capabilities: ['qc', 'delivery_check', 'evaluation'], requiresApprovalByDefault: false },
  { id: 'production_manager', label: 'AI Production Manager', capabilities: ['schedule', 'budget', 'stripboard', 'call_sheet'], requiresApprovalByDefault: false },
] as const;

export type SupervisorTaskStatus = 'pending' | 'awaiting_approval' | 'ready' | 'running' | 'completed' | 'failed';

export type SupervisorTask = {
  id: string;
  title: string;
  capability: string;
  assignedRole?: StudioRoleId;
  dependsOn?: readonly string[];
  paid?: boolean;
  destructive?: boolean;
  approved?: boolean;
  status: SupervisorTaskStatus;
};

const ROLE_BY_ID = new Map<StudioRoleId, StudioRole>(STUDIO_ROLES.map((r) => [r.id, r]));

export const routeTaskToRole = (capability: string): StudioRoleId => {
  const cap = capability.trim().toLowerCase();
  const match = STUDIO_ROLES.find((role) => role.capabilities.includes(cap));
  return match ? match.id : 'director';
};

export const taskNeedsApproval = (task: Pick<SupervisorTask, 'assignedRole' | 'capability' | 'paid' | 'destructive' | 'approved'>): boolean => {
  if (task.approved) return false;
  if (task.paid || task.destructive) return true;
  const roleId = task.assignedRole ?? routeTaskToRole(task.capability);
  return Boolean(ROLE_BY_ID.get(roleId)?.requiresApprovalByDefault);
};

export const scheduleSupervisorTasks = (tasks: SupervisorTask[]): SupervisorTask[] => {
  const completed = new Set(tasks.filter((t) => t.status === 'completed').map((t) => t.id));
  return tasks.map((task) => {
    const assignedRole = task.assignedRole ?? routeTaskToRole(task.capability);
    if (task.status === 'completed' || task.status === 'running' || task.status === 'failed') {
      return { ...task, assignedRole };
    }
    const depsMet = (task.dependsOn ?? []).every((depId) => completed.has(depId));
    if (!depsMet) {
      return { ...task, assignedRole, status: 'pending' };
    }
    const status: SupervisorTaskStatus = taskNeedsApproval({ ...task, assignedRole })
      ? 'awaiting_approval'
      : 'ready';
    return { ...task, assignedRole, status };
  });
};
