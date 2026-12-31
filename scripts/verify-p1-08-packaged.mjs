#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve(process.cwd(), 'release/win-unpacked/AI Video Production Editor.exe');
const profilePath = mkdtempSync(join(tmpdir(), 'avpe-p1-08-'));
const outputDir = resolve(process.cwd(), 'docs/ui-audit/results/p1-08-agent/packaged');
mkdirSync(outputDir, { recursive: true });
const stamp = '2026-11-11T00:00:00.000Z';
const approval = { id: 'approval-packaged', capabilityId: 'set_project_phase', reason: 'Approval must survive a packaged-app restart.', createdAt: stamp, taskId: 'task-awaiting', requestedBy: { id: 'qa', name: 'QA Director' } };

const openAssistant = async (page) => {
  await page.locator('[data-studio-action="workspace:ai_assistant"]').first().waitFor({ timeout: 30_000 });
  await page.locator('[data-studio-action="workspace:ai_assistant"]').first().click();
  const surface = page.locator('[data-assistant-surface="workspace"]');
  await surface.waitFor({ state: 'attached' });
  await page.waitForTimeout(250);
  if (await page.getByTitle('Hide activity').count()) await page.getByTitle('Hide activity').click({ force: true });
  await surface.waitFor();
  return surface;
};

let app;
let report;
try {
  app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
  let page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(({ stamp, approval }) => {
    const threads = [['awaiting', 'Awaiting approval'], ['yielded', 'Yielded run']];
    const makeTask = (key, status, stepStatus, detail) => ({ id: `task-${key}`, title: `Packaged ${key}`, goal: 'Verify packaged handoff', agent: 'automation', status, policy: 'approval_required', originProjectId: 'p1-08-packaged', originThreadId: `thread-${key}`, steps: [{ id: `step-${key}`, title: 'Open Storyboard', status: stepStatus, capabilityId: 'set_project_phase', policy: 'approval_required', input: { phase: 'storyboard' }, detail, updatedAt: stamp }], approvalRequest: key === 'awaiting' ? approval : null, createdAt: stamp, updatedAt: stamp, resultSummary: detail });
    const awaiting = makeTask('awaiting', 'awaiting_approval', 'blocked', 'Waiting for approval.');
    const yielded = makeTask('yielded', 'queued', 'pending', 'Paused for manual control.');
    localStorage.setItem('studio_onboarding_completed_v1', 'true');
    localStorage.setItem('ui_mode_v1', 'pro'); localStorage.setItem('ui_theme_v1', 'light');
    localStorage.setItem('assistant_intro_v1', 'true'); localStorage.setItem('assistant_coach_enabled_v1', 'false');
    localStorage.setItem('assistant_unsaved_project_id_v1', 'p1-08-packaged');
    localStorage.setItem('startup_preferences_v1', JSON.stringify({ startupWorkspace: 'PROJECT', studioAgentMode: 'agent', studioAgentApprovalMode: 'important_only' }));
    localStorage.setItem('assistant_conversations_v1', JSON.stringify({ version: 1, legacyMessages: [], projects: { 'p1-08-packaged': { id: 'p1-08-packaged', label: 'Untitled project', activeThreadId: 'thread-awaiting', threads: threads.map(([key, title]) => ({ id: `thread-${key}`, projectId: 'p1-08-packaged', title, provider: 'gemini', mode: 'chat', createdAt: stamp, updatedAt: stamp, messages: [], draft: '', attachments: [], scrollTop: 0, archived: false, agentSessionIds: {} })) } } }));
    localStorage.setItem('studio_agent_handoff_v1', JSON.stringify({ version: 1, contexts: {
      'p1-08-packaged::thread-awaiting': { projectId: 'p1-08-packaged', threadId: 'thread-awaiting', tasks: [awaiting], activeTaskId: awaiting.id, approvalBundle: { id: 'bundle', taskId: awaiting.id, title: awaiting.title, createdAt: stamp, approvedAt: stamp, autoApproveRemaining: true }, yielded: false, yieldReason: null, pendingApproval: approval, pendingInput: { phase: 'storyboard' }, updatedAt: stamp },
      'p1-08-packaged::thread-yielded': { projectId: 'p1-08-packaged', threadId: 'thread-yielded', tasks: [yielded], activeTaskId: yielded.id, approvalBundle: null, yielded: true, yieldReason: 'Manual workspace switch detected. Studio Agent yielded control.', pendingApproval: null, pendingInput: null, updatedAt: stamp },
    } }));
  }, { stamp, approval });
  await page.reload({ waitUntil: 'domcontentloaded' });
  let surface = await openAssistant(page);
  const beforeRestart = await surface.locator('[aria-label="Studio Agent"]').getByText(/Approval requested:/).count();
  await app.close(); app = null;

  app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
  page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  surface = await openAssistant(page);
  const card = surface.locator('[aria-label="Studio Agent"]');
  const afterRestart = await card.getByText(/Approval requested:/).count();
  const approvalScope = await card.getByText(/Approval scope:/).count();
  await card.getByRole('button', { name: 'Reject' }).click({ force: true });
  await page.waitForTimeout(100);
  const rejectedStatus = await card.getAttribute('data-agent-task-status');

  await surface.getByLabel('Current conversation').selectOption('thread-yielded');
  await page.waitForFunction(() => document.querySelector('[data-assistant-surface="workspace"] [aria-label="Studio Agent"]')?.getAttribute('data-agent-yielded') === 'true');
  const origin = await card.getByText(/Origin:/).textContent();
  const resume = await card.getByRole('button', { name: 'Resume Agent' }).count();
  await card.getByRole('button', { name: 'Stop run' }).click({ force: true });
  await page.waitForTimeout(100);
  const stoppedStatus = await card.getAttribute('data-agent-task-status');
  await card.getByRole('button', { name: 'Manual only' }).click({ force: true });
  await card.getByRole('button', { name: 'Every action' }).click({ force: true });
  const persistedSettings = await page.evaluate(() => JSON.parse(localStorage.getItem('startup_preferences_v1') || '{}'));

  await page.getByRole('button', { name: 'Quick popup' }).click({ force: true });
  const popup = page.locator('[data-assistant-surface="popup"]'); await popup.waitFor();
  const popupStatus = await popup.locator('[aria-label="Studio Agent"]').getAttribute('data-agent-task-status');
  const popupControls = await popup.locator('[aria-label="Studio Agent"]').getByRole('group', { name: 'Studio Agent mode' }).count();
  const layout = await page.locator('.assistant-drawer').evaluate((drawer) => ({ overflowX: drawer.scrollWidth - drawer.clientWidth, overflowY: drawer.scrollHeight - drawer.clientHeight }));
  const failures = [];
  if (!beforeRestart || !afterRestart || !approvalScope) failures.push('pending approval/scope did not survive full restart');
  if (rejectedStatus !== 'failed') failures.push('reject did not fail safely');
  if (!origin?.includes('Yielded run') || !resume || stoppedStatus !== 'cancelled') failures.push('yield/resume/stop state was incorrect');
  if (persistedSettings.studioAgentMode !== 'manual' || persistedSettings.studioAgentApprovalMode !== 'every_action') failures.push('mode/approval settings did not persist');
  if (popupStatus !== 'cancelled' || !popupControls || layout.overflowX > 1 || layout.overflowY > 1) failures.push('popup continuity/layout failed');
  report = { generatedAt: new Date().toISOString(), executablePath, summary: { checks: 5, failedChecks: failures.length }, checks: { beforeRestart, afterRestart, approvalScope, rejectedStatus, origin, resume, stoppedStatus, persistedSettings, popupStatus, popupControls, layout }, failures };
  if (failures.length) process.exitCode = 1;
} finally {
  if (app) await app.close();
  rmSync(profilePath, { recursive: true, force: true });
}

writeFileSync(resolve(outputDir, 'packaged-agent-handoff.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`P1-08 packaged Studio Agent: ${report.summary.checks} checks, ${report.summary.failedChecks} failures`);
