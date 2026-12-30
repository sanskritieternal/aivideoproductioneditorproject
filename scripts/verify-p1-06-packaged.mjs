#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const executablePath = resolve(process.cwd(), 'release/win-unpacked/AI Video Production Editor.exe');
const profilePath = 'D:\\ai-video-editor-p1-06-packaged-profile';
const outputDir = resolve(process.cwd(), 'docs/ui-audit/results/p1-06-assistant/packaged');
mkdirSync(profilePath, { recursive: true });
mkdirSync(outputDir, { recursive: true });

const app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
let report;
try {
  const page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(() => {
    localStorage.setItem('studio_onboarding_completed_v1', 'true');
    localStorage.setItem('ui_mode_v1', 'pro');
    localStorage.setItem('ui_theme_v1', 'light');
    localStorage.setItem('assistant_coach_enabled_v1', 'false');
    const stamp = new Date().toISOString();
    localStorage.setItem('assistant_unsaved_project_id_v1', 'p1-06-packaged');
    localStorage.setItem('assistant_conversations_v1', JSON.stringify({ version: 1, legacyMessages: [], projects: { 'p1-06-packaged': { id: 'p1-06-packaged', label: 'Untitled project', activeThreadId: 'p1-06-thread', threads: [{ id: 'p1-06-thread', projectId: 'p1-06-packaged', title: 'Packaged surface check', provider: 'gemini', mode: 'chat', createdAt: stamp, updatedAt: stamp, messages: [], draft: 'Packaged P1-06 shared draft', attachments: [], scrollTop: 0, archived: false, agentSessionIds: {} }] } } }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const nav = page.locator('[data-studio-action="workspace:ai_assistant"]').first();
  await nav.waitFor({ timeout: 30_000 });
  await nav.click();
  await page.locator('[data-assistant-surface="workspace"]').waitFor();
  const workspaceDraft = await page.locator('[data-assistant-surface="workspace"] textarea[aria-label="Assistant message"]').inputValue();
  await page.getByRole('button', { name: 'Quick popup' }).click();
  await page.locator('[data-assistant-surface="popup"]').waitFor();
  const popupDraft = await page.locator('[data-assistant-surface="popup"] textarea[aria-label="Assistant message"]').inputValue();
  const responsive = await page.evaluate(() => document.readyState === 'complete' && Boolean(document.querySelector('.assistant-drawer')));
  report = {
    generatedAt: new Date().toISOString(),
    executablePath,
    summary: { checks: 4, failedChecks: 0 },
    checks: { workspaceAvailable: true, workspaceDraft, popupDraft, sharedDraft: workspaceDraft === popupDraft, popupResponsive: responsive },
  };
  if (!report.checks.sharedDraft || !responsive) {
    report.summary.failedChecks += Number(!report.checks.sharedDraft) + Number(!responsive);
    process.exitCode = 1;
  }
} finally {
  await app.close();
}

writeFileSync(resolve(outputDir, 'packaged-assistant.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`P1-06 packaged Assistant: ${report.summary.checks} checks, ${report.summary.failedChecks} failures`);
