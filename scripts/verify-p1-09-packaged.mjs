#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve(process.cwd(), 'release/win-unpacked/AI Video Production Editor.exe');
const profilePath = mkdtempSync(join(tmpdir(), 'avpe-p1-09-'));
const outputDir = resolve(process.cwd(), 'docs/ui-audit/results/p1-09-model-capabilities/packaged');
const screenshotDir = resolve(process.cwd(), 'docs/ui-audit/screenshots/p1-09-model-capabilities/packaged');
mkdirSync(outputDir, { recursive: true });
mkdirSync(screenshotDir, { recursive: true });

const inspectCase = async (app, page, { id, theme, width, height }) => {
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width, size.height), { width, height });
  await page.evaluate((nextTheme) => {
    localStorage.setItem('ui_theme_v1', nextTheme);
    localStorage.setItem('ui_mode_v1', 'pro');
    localStorage.setItem('studio_onboarding_completed_v1', 'true');
    localStorage.setItem('assistant_intro_v1', 'true');
    localStorage.setItem('startup_preferences_v1', JSON.stringify({ startupWorkspace: 'IMAGES', openLastProject: false }));
  }, theme);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-studio-action="workspace:image_gen"]').waitFor({ timeout: 60_000 });
  await page.locator('[data-studio-action="workspace:image_gen"]').evaluate((element) => element.click());
  const creativeLabel = page.getByText('Creative Engine', { exact: true });
  await creativeLabel.waitFor({ timeout: 30_000 });
  await creativeLabel.locator('..').locator('.app-input').click({ force: true });
  const imageStatusCount = await creativeLabel.locator('..').locator('.model-capability-status').count();

  await page.locator('[data-studio-action="workspace:video_gen"]').evaluate((element) => element.click());
  const videoLabel = page.getByText('Video Engine', { exact: true });
  await videoLabel.waitFor({ timeout: 30_000 });
  const videoOptions = await videoLabel.locator('..').locator('select option').evaluateAll((options) => options.map((option) => option.value));
  const videoStatus = await page.locator('.video-model-summary .model-capability-status').textContent();

  for (const action of ['workspace:project', 'workspace:nodes', 'workspace:avatar']) {
    await page.locator(`[data-studio-action="${action}"]`).first().evaluate((element) => element.click());
    await page.waitForTimeout(350);
  }
  await page.locator('.app-sidebar, .vside').getByText('Settings', { exact: true }).evaluate((element) => element.closest('button')?.click());
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.waitFor({ timeout: 30_000 });
  const details = dialog.locator('.model-capability-panel');
  await details.locator('summary').click({ force: true });
  const rows = details.locator('.model-capability-row');
  const rowCount = await rows.count();
  const statuses = await rows.locator('.model-capability-status').count();
  const entryPoints = {
    projectHub: await rows.filter({ hasText: 'project-hub' }).count(),
    nodes: await rows.filter({ hasText: 'nodes' }).count(),
    avatar: await rows.filter({ hasText: 'avatar-workspace' }).count(),
  };
  const layout = await dialog.evaluate((element) => ({ overflowX: element.scrollWidth - element.clientWidth, overflowY: element.scrollHeight - element.clientHeight }));
  await page.screenshot({ path: resolve(screenshotDir, `${id}.png`), fullPage: false });
  const failures = [];
  if (imageStatusCount < 40) failures.push('Image verification state is incomplete.');
  if (videoOptions.length < 40 || !videoOptions.includes('machgen-minimax-h3') || !videoOptions.includes('flux-3-t2v-fal')) failures.push('Video catalog options are incomplete.');
  if (videoStatus !== 'Output not yet verified') failures.push('Selected video verification state is missing.');
  if (rowCount < 70 || statuses !== rowCount) failures.push(`Shared record is incomplete (${rowCount}/${statuses}).`);
  if (!entryPoints.projectHub || !entryPoints.nodes || !entryPoints.avatar) failures.push('A required entry point is absent from the record.');
  if (layout.overflowX > 1) failures.push(`Settings overflows horizontally by ${layout.overflowX}px.`);
  return { id, theme, width, height, imageStatusCount, videoOptionCount: videoOptions.length, videoStatus, rowCount, statuses, entryPoints, layout, failures };
};

let app;
let report;
try {
  app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
  const page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  const results = [];
  results.push(await inspectCase(app, page, { id: 'desktop-light', theme: 'light', width: 1400, height: 900 }));
  results.push(await inspectCase(app, page, { id: 'minimum-dark', theme: 'dark', width: 683, height: 467 }));
  const failedChecks = results.filter((entry) => entry.failures.length).length;
  report = { generatedAt: new Date().toISOString(), executablePath, summary: { checks: results.length, failedChecks }, results };
  if (failedChecks) process.exitCode = 1;
} finally {
  if (app) await app.close();
  rmSync(profilePath, { recursive: true, force: true });
}

writeFileSync(resolve(outputDir, 'packaged-model-capabilities.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`P1-09 packaged model capabilities: ${report.summary.checks} checks, ${report.summary.failedChecks} failures`);
