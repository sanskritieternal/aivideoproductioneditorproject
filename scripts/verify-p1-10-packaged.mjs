#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve(process.cwd(), 'release/win-unpacked/AI Video Production Editor.exe');
const profilePath = mkdtempSync(join(tmpdir(), 'avpe-p1-10-'));
const outputDir = resolve(process.cwd(), 'docs/ui-audit/results/p1-10-text-pipeline/packaged');
const screenshotDir = resolve(process.cwd(), 'docs/ui-audit/screenshots/p1-10-text-pipeline/packaged');
mkdirSync(outputDir, { recursive: true });
mkdirSync(screenshotDir, { recursive: true });
const fixture = JSON.stringify({ analysis: { mood: 'Tense', visualTheme: 'Natural', pacing: 'Measured', keySymbols: [] }, shots: [{ shotNumber: 1, sceneNumber: 1, sceneShotNumber: 1, description: 'Hero enters', prompt: 'Wide hero entrance', characters: ['Hero'] }] });

const inspectCase = async (app, page, testCase) => {
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width, size.height), testCase);
  await page.evaluate(({ theme }) => {
    localStorage.setItem('ui_theme_v1', theme);
    localStorage.setItem('ui_mode_v1', 'pro');
    localStorage.setItem('studio_onboarding_completed_v1', 'true');
    localStorage.setItem('assistant_intro_v1', 'true');
    localStorage.setItem('assistant_coach_enabled_v1', 'false');
    localStorage.setItem('startup_preferences_v1', JSON.stringify({ startupWorkspace: 'PROJECT', openLastProject: false }));
    localStorage.setItem('pipeline_text_provider_v2', JSON.stringify({ providerId: 'gemini-api' }));
  }, testCase);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-studio-action="workspace:project"]').first().waitFor({ timeout: 60_000 });
  await page.locator('[data-studio-action="workspace:project"]').first().evaluate((element) => element.click());
  const scriptPhase = page.locator('.project-hub__phase-label').filter({ hasText: /^Script$/ }).first();
  if (await scriptPhase.count()) await scriptPhase.click();
  try {
    await page.getByText('Text: Global', { exact: true }).waitFor({ timeout: 15_000 });
  } catch (error) {
    writeFileSync(resolve(outputDir, `debug-${testCase.id}.txt`), await page.locator('body').innerText());
    throw error;
  }
  await page.getByText('Text: Global', { exact: true }).click();
  const projectSelect = page.getByLabel('Project text provider');
  const projectOptions = await projectSelect.locator('option').allTextContents();
  await projectSelect.selectOption('codex-agent');
  const projectText = await projectSelect.locator('..').innerText();

  await page.locator('.app-sidebar, .vside').getByText('Settings', { exact: true }).evaluate((element) => element.closest('button')?.click());
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByText('Local agents', { exact: true }).first().click();
  const global = settings.getByLabel('Pipeline text provider');
  const globalOptions = await global.locator('option').allTextContents();
  const codexInstalled = !(await global.locator('option[value="codex-agent"]').isDisabled());
  const layout = await settings.evaluate((element) => ({ overflowX: element.scrollWidth - element.clientWidth }));
  const close = settings.getByRole('button', { name: /close/i }).first();
  if (await close.count()) await close.click(); else await page.keyboard.press('Escape');

  await page.getByText('Storyboard', { exact: true }).first().click();
  await page.getByText('Director', { exact: true }).last().click();
  const fileInput = page.locator('input[accept*="application/json"]');
  await fileInput.setInputFiles({ name: 'qa-plan.json', mimeType: 'application/json', buffer: Buffer.from(fixture) });
  await page.getByRole('button', { name: /Apply to Storyboard|Apply to .*scene/i }).click();
  const preview = page.getByRole('dialog', { name: 'Review shot-plan changes' });
  await preview.waitFor({ timeout: 20_000 });
  const previewText = await preview.innerText();
  await page.screenshot({ path: resolve(screenshotDir, `${testCase.id}.png`), fullPage: false });
  const failures = [];
  if (projectOptions.length !== 4 || globalOptions.length !== 3) failures.push('Provider choices are incomplete.');
  if (!projectText.includes('subscription-agent') || !projectText.includes('No automatic paid fallback')) failures.push('Project agent identity or no-fallback note is missing.');
  if (!codexInstalled) failures.push('Packaged app did not detect the installed Codex CLI.');
  if (!previewText.includes('Nothing changes until') || !previewText.includes('Apply validated plan')) failures.push('Validated plan preview is incomplete.');
  if (layout.overflowX > 1) failures.push(`Settings overflows by ${layout.overflowX}px.`);
  return { ...testCase, projectOptions, globalOptions, codexInstalled, layout, previewVisible: true, failures };
};

let app;
let report;
try {
  app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
  const page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  const results = [
    await inspectCase(app, page, { id: 'desktop-light', theme: 'light', width: 1400, height: 900 }),
    await inspectCase(app, page, { id: 'minimum-dark', theme: 'dark', width: 683, height: 467 }),
  ];
  const failedChecks = results.filter((entry) => entry.failures.length).length;
  report = { generatedAt: new Date().toISOString(), executablePath, summary: { checks: results.length, failedChecks }, results };
  if (failedChecks) process.exitCode = 1;
} finally {
  if (app) await app.close();
  rmSync(profilePath, { recursive: true, force: true });
}
writeFileSync(resolve(outputDir, 'packaged-text-pipeline.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`P1-10 packaged text pipeline: ${report.summary.checks} checks, ${report.summary.failedChecks} failures`);
