#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve(process.cwd(), 'release/win-unpacked/AI Video Production Editor.exe');
const profilePath = mkdtempSync(join(tmpdir(), 'avpe-p1-10-codex-'));
const outputDir = resolve(process.cwd(), 'docs/ui-audit/results/p1-10-text-pipeline/codex');
const screenshotDir = resolve(process.cwd(), 'docs/ui-audit/screenshots/p1-10-text-pipeline/codex');
mkdirSync(outputDir, { recursive: true });
mkdirSync(screenshotDir, { recursive: true });

const report = { generatedAt: new Date().toISOString(), executablePath, checks: {}, failures: [] };
let app;
try {
  app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
  const page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(() => {
    localStorage.setItem('ui_theme_v1', 'light');
    localStorage.setItem('ui_mode_v1', 'pro');
    localStorage.setItem('studio_onboarding_completed_v1', 'true');
    localStorage.setItem('assistant_intro_v1', 'true');
    localStorage.setItem('assistant_coach_enabled_v1', 'false');
    localStorage.setItem('startup_preferences_v1', JSON.stringify({ startupWorkspace: 'PROJECT', openLastProject: false }));
    localStorage.setItem('pipeline_text_provider_v2', JSON.stringify({ providerId: 'codex-agent' }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-studio-action="workspace:project"]').first().waitFor({ timeout: 60_000 });
  await page.locator('[data-studio-action="workspace:project"]').first().evaluate((element) => element.click());
  const scriptPhase = page.locator('.project-hub__phase-label').filter({ hasText: /^Script$/ }).first();
  await scriptPhase.click();
  const script = 'INT. OBSERVATORY - NIGHT\n\nMARA enters carrying a red lantern. Rain taps the glass dome.\n\nMARA\nThe signal is here.\n\nShe raises the lantern toward a blinking console.';
  const scriptEditor = page.locator('textarea[placeholder="INT. SCENE - DAY..."]');
  await scriptEditor.fill(script);
  await page.getByRole('button', { name: /Analyze Script/i }).click();
  await page.getByRole('button', { name: /Analyze Script/i }).waitFor({ state: 'hidden', timeout: 600_000 }).catch(() => {});
  report.checks.scriptAnalysisCompleted = await page.getByRole('button', { name: /Analyze Script/i }).count() === 0;
  if (!report.checks.scriptAnalysisCompleted) report.failures.push('Codex script analysis did not produce a visible result.');

  await page.getByText('Storyboard', { exact: true }).first().click();
  await page.getByText('Director', { exact: true }).last().click();
  const direct = page.getByRole('button', { name: /Auto-Direct Scenes/i });
  await direct.click();
  await page.getByRole('button', { name: /Apply to Storyboard/i }).waitFor({ timeout: 600_000 });
  report.checks.shotPlanGenerated = true;
  await page.getByRole('button', { name: /Apply to Storyboard/i }).click();
  const preview = page.getByRole('dialog', { name: 'Review shot-plan changes' });
  await preview.waitFor({ timeout: 30_000 });
  report.checks.validatedPreviewShown = (await preview.innerText()).includes('Apply validated plan');
  await preview.getByRole('button', { name: 'Apply validated plan' }).click();
  await preview.waitFor({ state: 'hidden', timeout: 30_000 });
  report.checks.shotPlanApplied = true;
  await page.screenshot({ path: resolve(screenshotDir, 'codex-production-output.png'), fullPage: false });
  if (!report.checks.validatedPreviewShown) report.failures.push('Codex plan skipped the validated preview.');
  if (!report.checks.shotPlanApplied) report.failures.push('Codex shot plan was not applied after confirmation.');
} catch (error) {
  report.failures.push(error instanceof Error ? error.message : String(error));
} finally {
  if (app) await app.close();
  rmSync(profilePath, { recursive: true, force: true });
}
report.generatedAt = new Date().toISOString();
writeFileSync(resolve(outputDir, 'codex-production-output.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`P1-10 Codex production output: ${report.failures.length} failures`);
if (report.failures.length) process.exitCode = 1;
