import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDIO_ROLES,
  routeTaskToRole,
  scheduleSupervisorTasks,
  taskNeedsApproval,
  type SupervisorTask,
} from './agentSupervisor.ts';

test('defines all 10 studio roles and routes capabilities deterministically', () => {
  assert.equal(STUDIO_ROLES.length, 10);
  assert.equal(routeTaskToRole('dialogue'), 'scriptwriter');
  assert.equal(routeTaskToRole('lighting'), 'cinematographer');
  assert.equal(routeTaskToRole('stripboard'), 'production_manager');
  assert.equal(routeTaskToRole('delivery_check'), 'quality_reviewer');
  assert.equal(routeTaskToRole('unknown_custom_cap'), 'director');
});

test('scheduleSupervisorTasks enforces dependencies and human approval checkpoints', () => {
  const tasks: SupervisorTask[] = [
    { id: 't1', title: 'Write scene 1', capability: 'script', status: 'completed' },
    { id: 't2', title: 'Generate storyboard', capability: 'storyboard', dependsOn: ['t1'], paid: true, status: 'pending' },
    { id: 't3', title: 'Check continuity', capability: 'continuity', dependsOn: ['t2'], status: 'pending' },
    { id: 't4', title: 'Build call sheet', capability: 'call_sheet', dependsOn: ['t1'], status: 'pending' },
  ];

  const scheduled = scheduleSupervisorTasks(tasks);
  assert.equal(scheduled.find((t) => t.id === 't2')?.assignedRole, 'storyboard_artist');
  assert.equal(scheduled.find((t) => t.id === 't2')?.status, 'awaiting_approval');
  assert.equal(scheduled.find((t) => t.id === 't3')?.status, 'pending');
  assert.equal(scheduled.find((t) => t.id === 't4')?.status, 'ready');

  assert.equal(taskNeedsApproval({ capability: 'script', paid: false, destructive: false }), false);
  assert.equal(taskNeedsApproval({ capability: 'script', paid: true, approved: false }), true);
  assert.equal(taskNeedsApproval({ capability: 'script', paid: true, approved: true }), false);
});
