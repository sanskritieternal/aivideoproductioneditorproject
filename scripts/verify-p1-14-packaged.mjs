#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve(process.cwd(), 'release/win-unpacked/AI Video Production Editor.exe');
const profilePath = mkdtempSync(join(tmpdir(), 'avpe-p1-14-'));
const outputDir = resolve(process.cwd(), 'docs/ui-audit/results/p1-14-video/packaged');
const screenshotDir = resolve(process.cwd(), 'docs/ui-audit/screenshots/p1-14-video/packaged');
mkdirSync(outputDir, { recursive: true });
mkdirSync(screenshotDir, { recursive: true });

const cases = [
  { id: 'desktop-dark', theme: 'dark', width: 1440, height: 900 },
  { id: 'minimum-light', theme: 'light', width: 1024, height: 700 },
];
let app;
let report;
try {
  app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
  const page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  const results = [];
  for (const testCase of cases) {
    await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width, size.height), testCase);
    await page.evaluate((theme) => {
      localStorage.setItem('ui_theme_v1', theme);
      localStorage.setItem('ui_mode_v1', 'pro');
      localStorage.setItem('studio_onboarding_completed_v1', 'true');
      localStorage.setItem('assistant_intro_v1', 'true');
      localStorage.setItem('recent_projects_v1', '[]');
    }, testCase.theme);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('[data-studio-action="workspace:video_gen"]').waitFor({ timeout: 60_000 });
    await page.locator('[data-studio-action="workspace:video_gen"]').evaluate((element) => element.click());
    await page.getByText('Video Engine', { exact: true }).waitFor({ timeout: 30_000 });
    const select = page.getByText('Video Engine', { exact: true }).locator('..').locator('select');
    const failures = [];
    const routes = [];
    for (const model of ['seedance-25-i2v-fal', 'kling-v3-pro-t2v-fal', 'aurora-fal', 'ltx-23-pro']) {
      await select.selectOption(model);
      await page.waitForTimeout(100);
      const summary = (await page.getByTestId('video-request-summary').innerText()).replace(/\s+/g, ' ');
      const aspectSelector = await page.getByTestId('video-aspect-ratio-controls').count() === 1;
      const controlled = await page.getByTestId('video-aspect-ratio-controlled').count() === 1;
      const expectedAspect = model === 'kling-v3-pro-t2v-fal' || model === 'ltx-23-pro';
      if (!summary.includes('Audio:') || !summary.includes('References:')) failures.push(`${model}: incomplete request summary`);
      if (aspectSelector !== expectedAspect || controlled === expectedAspect) failures.push(`${model}: format control does not match request`);
      routes.push({ model, summary, aspectSelector, controlled });
    }
    const layout = await page.evaluate(() => {
      const action = document.querySelector('.generation-action-bar');
      const workspace = document.querySelector('.studio-workspace');
      const actionStyle = action ? getComputedStyle(action) : null;
      return {
        documentOverflowX: document.documentElement.scrollWidth - innerWidth,
        actionPosition: actionStyle?.position || null,
        workspaceScrollable: Boolean(workspace && workspace.scrollHeight > workspace.clientHeight),
      };
    });
    if (layout.documentOverflowX > 2) failures.push(`horizontal overflow ${layout.documentOverflowX}px`);
    if (layout.actionPosition === 'sticky' || layout.actionPosition === 'fixed') failures.push('action area can cover workspace controls');
    await page.screenshot({ path: resolve(screenshotDir, `${testCase.id}.png`), fullPage: false });
    results.push({ ...testCase, routes, layout, failures });
  }
  report = { generatedAt: new Date().toISOString(), executablePath, summary: { checks: results.length, routes: results.length * 4, failedChecks: results.filter((entry) => entry.failures.length).length }, results };
  if (report.summary.failedChecks) process.exitCode = 1;
} finally {
  if (app) await app.close();
  rmSync(profilePath, { recursive: true, force: true });
}

writeFileSync(resolve(outputDir, 'packaged-video-ui.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`P1-14 packaged video UI: ${report.summary.checks} layouts, ${report.summary.routes} routes, ${report.summary.failedChecks} failures.`);
