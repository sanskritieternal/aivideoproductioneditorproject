#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve(process.cwd(), 'release/win-unpacked/AI Video Production Editor.exe');
const profilePath = mkdtempSync(join(tmpdir(), 'avpe-p1-07-'));
const outputDir = resolve(process.cwd(), 'docs/ui-audit/results/p1-07-assistant/packaged');
mkdirSync(outputDir, { recursive: true });

let report;
const app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
try {
  const page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(() => {
    const stamp = new Date().toISOString();
    localStorage.setItem('studio_onboarding_completed_v1', 'true');
    localStorage.setItem('ui_mode_v1', 'pro');
    localStorage.setItem('ui_theme_v1', 'light');
    localStorage.setItem('assistant_coach_enabled_v1', 'false');
    localStorage.setItem('assistant_intro_v1', 'true');
    localStorage.setItem('assistant_unsaved_project_id_v1', 'packaged-project');
    localStorage.setItem('assistant_messages_v2', JSON.stringify([{ id: 'legacy', role: 'user', text: 'Packaged legacy message', createdAt: stamp }]));
    localStorage.setItem('assistant_draft_v1', 'Packaged legacy draft');
    localStorage.setItem('assistant_conversations_v1', JSON.stringify({ version: 1, legacyMessages: [{ id: 'legacy', role: 'user', text: 'Packaged legacy message', createdAt: stamp }], legacyDraft: 'Packaged legacy draft', projects: { 'packaged-project': { id: 'packaged-project', label: 'Untitled project', activeThreadId: 'thread-1', threads: [{ id: 'thread-1', projectId: 'packaged-project', title: 'Packaged primary', provider: 'gemini', mode: 'chat', createdAt: stamp, updatedAt: stamp, messages: [], draft: 'Primary draft', attachments: [], scrollTop: 0, archived: false, agentSessionIds: {} }, { id: 'thread-2', projectId: 'packaged-project', title: 'Packaged second', provider: 'codex', mode: 'thinking', createdAt: stamp, updatedAt: stamp, messages: [], draft: 'Second draft', attachments: [], scrollTop: 0, archived: false, agentSessionIds: {} }] } } }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-studio-action="workspace:ai_assistant"]').first().click();
  const surface = page.locator('[data-assistant-surface="workspace"]');
  await surface.waitFor({ timeout: 30_000 });
  const select = surface.getByLabel('Current conversation');
  const threadCount = await select.locator('option').count();
  const primaryDraft = await surface.getByLabel('Assistant message').inputValue();
  await select.selectOption('thread-2');
  const secondDraft = await surface.getByLabel('Assistant message').inputValue();
  page.once('dialog', (dialog) => dialog.accept());
  await surface.getByText(/Legacy shared chat/).click();
  await surface.getByRole('button', { name: 'Import into this project' }).click();
  const importedDraft = await surface.getByLabel('Assistant message').inputValue();
  const importedThread = await select.locator('option:checked').textContent();
  await page.getByRole('button', { name: 'Quick popup' }).click();
  const popup = page.locator('[data-assistant-surface="popup"]');
  await popup.waitFor();
  const popupDraft = await popup.getByLabel('Assistant message').inputValue();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-studio-action="workspace:ai_assistant"]').first().click();
  const reloaded = page.locator('[data-assistant-surface="workspace"]');
  await reloaded.waitFor();
  const persistedThread = await reloaded.getByLabel('Current conversation').locator('option:checked').textContent();
  const persistedDraft = await reloaded.getByLabel('Assistant message').inputValue();
  const legacyPreserved = await page.evaluate(() => Boolean(localStorage.getItem('assistant_messages_v2')) && localStorage.getItem('assistant_draft_v1') === 'Packaged legacy draft');
  const checks = { threadCount, primaryDraft, secondDraft, importedDraft, importedThread, popupDraft, persistedThread, persistedDraft, legacyPreserved };
  const failures = [];
  if (threadCount !== 2) failures.push('two seeded conversations were not available');
  if (primaryDraft !== 'Primary draft' || secondDraft !== 'Second draft') failures.push('thread drafts were not isolated');
  if (importedDraft !== 'Packaged legacy draft' || importedThread !== 'Imported legacy shared chat' || !legacyPreserved) failures.push('legacy recovery failed');
  if (popupDraft !== importedDraft) failures.push('popup and workspace diverged');
  if (persistedThread !== importedThread || persistedDraft !== importedDraft) failures.push('packaged relaunch persistence failed');
  report = { generatedAt: new Date().toISOString(), executablePath, summary: { checks: 5, failedChecks: failures.length }, checks, failures };
  if (failures.length) process.exitCode = 1;
} finally {
  await app.close();
  rmSync(profilePath, { recursive: true, force: true });
}

writeFileSync(resolve(outputDir, 'packaged-assistant-conversations.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`P1-07 packaged Assistant conversations: ${report.summary.checks} checks, ${report.summary.failedChecks} failures`);
