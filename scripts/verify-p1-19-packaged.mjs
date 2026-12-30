#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve('release/win-unpacked/AI Video Production Editor.exe');
const qaRoot = resolve('tmp/p1-19-packaged');
const profile = resolve(qaRoot, 'profile');
rmSync(qaRoot, { recursive: true, force: true }); mkdirSync(profile, { recursive: true });
const resultDir = resolve('docs/ui-audit/results/p1-19-scribe/packaged');
const screenshotDir = resolve('docs/ui-audit/screenshots/p1-19-scribe/packaged');
mkdirSync(resultDir, { recursive: true }); mkdirSync(screenshotDir, { recursive: true });
const tempShotDir = mkdtempSync(join(tmpdir(), 'p1-19-packaged-shots-'));
const env = { ...process.env, STUDIO_USER_DATA_DIR: profile, STUDIO_PACKAGED_TEST: '1' };
delete env.ELECTRON_RUN_AS_NODE;
const failures = [];
let app;
const windowOf = async () => { const first = await app.firstWindow({ timeout: 60000 }); await first.waitForTimeout(1200); return app.windows().find((candidate) => candidate.url().includes('studio.html')) || first; };
const openSettings = async (page) => {
  const button = page.locator('button[title="Settings & API keys"]');
  await button.waitFor({ timeout: 45000 }); await button.evaluate((element) => element.click());
  await page.locator('[data-automation-id="settings.ai.tab.defaults"]').click({ timeout: 30000 });
  await page.getByTestId('transcription-provider-setting').waitFor({ timeout: 30000 });
};
try {
  app = await electron.launch({ executablePath, env, timeout: 60000 });
  let page = await windowOf();
  await page.evaluate(() => {
    localStorage.setItem('studio_onboarding_completed_v1', 'true'); localStorage.setItem('assistant_intro_v1', 'true');
    localStorage.setItem('ui_mode_v1', 'pro'); localStorage.setItem('ui_theme_v1', 'dark');
    localStorage.setItem('elevenlabs_api_key', 'packaged-qa-placeholder');
  });
  await page.reload({ waitUntil: 'domcontentloaded' }); await openSettings(page);
  const field = page.getByTestId('transcription-provider-setting');
  await field.locator('select').selectOption('elevenlabs-scribe-v3');
  if (!(await field.innerText()).includes('Configured for release-gate evaluation')) failures.push('packaged evaluation readiness missing');
  if ((await page.locator('body').innerText()).includes('packaged-qa-placeholder')) failures.push('credential leaked in packaged UI');
  await field.screenshot({ path: resolve(tempShotDir, 'desktop-dark-setting.png') });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForTimeout(500);
  if ((await page.evaluate(() => localStorage.getItem('transcription_provider_v1'))) !== 'elevenlabs-scribe-v3') failures.push('Scribe preference did not save');
  await app.close(); app = null;

  app = await electron.launch({ executablePath, env, timeout: 60000 }); page = await windowOf();
  await openSettings(page);
  if ((await page.getByTestId('transcription-provider-setting').locator('select').inputValue()) !== 'elevenlabs-scribe-v3') failures.push('Scribe preference did not survive restart');
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.evaluate(() => localStorage.setItem('ui_theme_v1', 'light')); await page.reload({ waitUntil: 'domcontentloaded' }); await openSettings(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (overflow > 2) failures.push(`packaged minimum horizontal overflow ${overflow}px`);
  await page.getByTestId('transcription-provider-setting').screenshot({ path: resolve(tempShotDir, 'minimum-light-restart-setting.png') });
  const asar = readFileSync(resolve('release/win-unpacked/resources/app.asar'));
  for (const marker of ['scribe_v3', 'transcription_provider_v1', 'ElevenLabs Scribe v3']) if (!asar.includes(Buffer.from(marker))) failures.push(`packaged bundle missing ${marker}`);
  const report = { generatedAt: new Date().toISOString(), executablePath, summary: { checks: 2, failures: failures.length }, savedProvider: 'elevenlabs-scribe-v3', restartProvider: await page.getByTestId('transcription-provider-setting').locator('select').inputValue(), overflow, failures };
  writeFileSync(resolve(resultDir, 'packaged-model.json'), JSON.stringify(report, null, 2) + '\n');
  copyFileSync(resolve(tempShotDir, 'desktop-dark-setting.png'), resolve(screenshotDir, 'desktop-dark-setting.png'));
  copyFileSync(resolve(tempShotDir, 'minimum-light-restart-setting.png'), resolve(screenshotDir, 'minimum-light-restart-setting.png'));
  console.log(`P1-19 packaged Scribe: 2 sessions, ${failures.length} failures.`);
  for (const failure of failures) console.error(failure);
  if (failures.length) process.exitCode = 1;
} finally {
  if (app) await app.close().catch(() => undefined);
  rmSync(tempShotDir, { recursive: true, force: true });
}
