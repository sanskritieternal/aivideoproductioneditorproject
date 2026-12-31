#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve(process.cwd(), 'release/win-unpacked/AI Video Production Editor.exe');
const profilePath = mkdtempSync(join(tmpdir(), 'avpe-p1-11-'));
const outputDir = resolve(process.cwd(), 'docs/ui-audit/results/p1-11-provider-output/packaged');
const screenshotDir = resolve(process.cwd(), 'docs/ui-audit/screenshots/p1-11-provider-output/packaged');
mkdirSync(outputDir, { recursive: true });
mkdirSync(screenshotDir, { recursive: true });
const cases = [
  { id: 'desktop-light', theme: 'light', width: 1400, height: 900 },
  { id: 'minimum-dark', theme: 'dark', width: 683, height: 467 },
];
const results = [];
let app;
try {
  app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
  const page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  for (const testCase of cases) {
    await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width, size.height), testCase);
    await page.evaluate(({ theme }) => {
      localStorage.clear();
      localStorage.setItem('ui_theme_v1', theme);
      localStorage.setItem('ui_mode_v1', 'pro');
      localStorage.setItem('studio_onboarding_completed_v1', 'true');
      localStorage.setItem('assistant_intro_v1', 'true');
      localStorage.setItem('assistant_coach_enabled_v1', 'false');
      localStorage.setItem('startup_preferences_v1', JSON.stringify({ startupWorkspace: 'WORLD_GEN', openLastProject: false }));
    }, testCase);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('[data-studio-action="workspace:world_gen"]').waitFor({ timeout: 60_000 });
    for (const action of ['workspace:project', 'workspace:image_gen', 'workspace:video_gen', 'workspace:nodes', 'workspace:avatar', 'workspace:world_gen', 'workspace:sound']) {
      const button = page.locator(`[data-studio-action="${action}"]`).first();
      if (await button.count()) { await button.evaluate((element) => element.click()); await page.waitForTimeout(100); }
    }
    await page.locator('[data-studio-action="workspace:world_gen"]').click();
    const worldNotice = page.getByText('Add your World Labs API key in Settings to generate worlds.', { exact: true });
    await worldNotice.waitFor({ timeout: 20_000 });
    await page.getByPlaceholder('Describe the world, atmosphere, and key landmarks...').fill('QA world that must not be submitted without a key');
    await page.getByRole('button', { name: 'Generate World' }).click();
    const worldBlocked = await worldNotice.count() > 0;

    await page.locator('[data-studio-action="workspace:avatar"]').click();
    const voiceInput = page.getByPlaceholder('Type voiceover text to auto-generate audio...');
    await voiceInput.fill('Provider verification test');
    await page.getByRole('button', { name: 'Generate Voiceover' }).click();
    const voiceFailure = page.getByText(/Voiceover generation failed: ElevenLabs API Key is missing/i);
    await voiceFailure.waitFor({ timeout: 20_000 });

    await page.locator('.app-sidebar, .vside').getByText('Settings', { exact: true }).evaluate((element) => element.closest('button')?.click());
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    const panel = dialog.locator('.model-capability-panel');
    await panel.locator('summary').click();
    const rows = panel.locator('.model-capability-row');
    const rowCount = await rows.count();
    const runtimeStateCount = await panel.locator('.model-capability-row[data-runtime-availability]').count();
    const liveWithoutEvidence = await panel.locator('.model-capability-row[data-output-gate="live-output-verified"][data-has-evidence="false"]').count();
    const fixtureTested = await panel.locator('.model-capability-row[data-output-gate="fixture-tested"]').count();
    const customVideoGate = await rows.filter({ hasText: 'Custom self-hosted video' }).first().getAttribute('data-output-gate');
    const blockedRows = panel.locator('.model-capability-row[data-output-gate="blocked-provider-configuration"]');
    const blockedVoice = await blockedRows.filter({ hasText: 'Eleven Multilingual v2' }).count();
    const blockedWorld = await blockedRows.filter({ hasText: /World Labs|Marble/ }).count();
    const blocked3d = await blockedRows.filter({ hasText: /Hunyuan3D|Rodin 2.5|Trellis 2/ }).count();
    const layout = await dialog.evaluate((element) => ({ overflowX: element.scrollWidth - element.clientWidth }));
    const failures = [];
    if (!worldBlocked) failures.push('World generation did not stop clearly without configuration.');
    if (!(await voiceFailure.count())) failures.push('Voice generation did not show a recoverable missing-key error.');
    if (rowCount < 180) failures.push(`Only ${rowCount} routes were registered in the packaged app.`);
    if (runtimeStateCount !== rowCount) failures.push('One or more packaged routes lack configuration readiness.');
    if (liveWithoutEvidence) failures.push(`${liveWithoutEvidence} live-output claims have no evidence.`);
    if (!fixtureTested) failures.push('Fixture-tested routes are not distinguished.');
    if (!blockedVoice || !blockedWorld || blocked3d < 3) failures.push('Voice, world, or 3D blocked states are missing.');
    if (layout.overflowX > 1) failures.push(`Settings overflows horizontally by ${layout.overflowX}px.`);
    await page.screenshot({ path: resolve(screenshotDir, `${testCase.id}.png`), fullPage: false });
    results.push({ ...testCase, rowCount, runtimeStateCount, liveWithoutEvidence, fixtureTested, customVideoGate, blockedVoice, blockedWorld, blocked3d, worldBlocked, voiceBlocked: true, layout, failures });
    const close = dialog.getByRole('button', { name: /close/i }).first();
    if (await close.count()) await close.click(); else await page.keyboard.press('Escape');
  }
} finally {
  if (app) await app.close();
  rmSync(profilePath, { recursive: true, force: true });
}
const failedChecks = results.filter((entry) => entry.failures.length).length;
const report = { generatedAt: new Date().toISOString(), executablePath, summary: { checks: results.length, failedChecks }, results };
writeFileSync(resolve(outputDir, 'packaged-provider-output.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`P1-11 packaged provider output: ${results.length} checks, ${failedChecks} failures`);
if (failedChecks) process.exitCode = 1;
