#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = process.cwd();
const executablePath = resolve(root, 'release/win-unpacked/AI Video Production Editor.exe');
const sourceProject = resolve('F:/ai-video-production-editor-qa/pipeline-audit-2026-11-06/project.json');
const runRoot = mkdtempSync(join(tmpdir(), 'avpe-p1-12-'));
const outputDir = resolve(root, 'docs/ui-audit/results/p1-12-scene-wall');
const screenshotDir = resolve(root, 'docs/ui-audit/screenshots/p1-12-scene-wall/packaged');
mkdirSync(outputDir, { recursive: true });
mkdirSync(screenshotDir, { recursive: true });

const cases = [
  { id: 'desktop-light', theme: 'light', width: 1440, height: 900 },
  { id: 'compact-dark', theme: 'dark', width: 900, height: 620 },
];
const results = [];
const discoveryPath = process.env.STUDIO_CONNECT_FILE;

const connectToApp = async (pid) => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (existsSync(discoveryPath)) {
      try {
        const info = JSON.parse(readFileSync(discoveryPath, 'utf8'));
        if (info.pid === pid && info.apiUrl && info.token) return info;
      } catch { /* discovery is replaced atomically enough for the next retry */ }
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Packaged Studio discovery was not published for PID ${pid}.`);
};

const callTool = async (connection, name, args) => {
  const response = await fetch(`${connection.apiUrl}/tools/${name}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${connection.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args || {}),
  });
  const body = await response.json();
  if (!response.ok || !body.ok) throw new Error(`${name}: ${body.error || response.statusText}`);
  return body.result;
};

for (const testCase of cases) {
  const profilePath = join(runRoot, `profile-${testCase.id}`);
  const projectPath = join(runRoot, `project-${testCase.id}`);
  mkdirSync(profilePath, { recursive: true });
  mkdirSync(projectPath, { recursive: true });
  copyFileSync(sourceProject, join(projectPath, 'project.json'));
  cpSync(join(resolve(sourceProject, '..'), 'media'), join(projectPath, 'media'), { recursive: true });
  let app;
  try {
    app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
    const page = await app.firstWindow({ timeout: 30_000 });
    await page.waitForLoadState('domcontentloaded');
    const mainPid = await app.evaluate(() => process.pid);
    const connection = await connectToApp(mainPid);
    await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width, size.height), testCase);
    await page.evaluate(({ theme, projectPath }) => {
      localStorage.clear();
      localStorage.setItem('ui_theme_v1', theme);
      localStorage.setItem('ui_mode_v1', 'pro');
      localStorage.setItem('studio_onboarding_completed_v1', 'true');
      localStorage.setItem('assistant_intro_v1', 'true');
      localStorage.setItem('assistant_coach_enabled_v1', 'false');
      localStorage.setItem('startup_preferences_v1', JSON.stringify({ startupWorkspace: 'PROJECT', openLastProject: false }));
      localStorage.setItem('recent_projects_v1', JSON.stringify([{ path: projectPath, name: 'P1-12 QA', lastOpened: new Date().toISOString() }]));
    }, { theme: testCase.theme, projectPath });
    await page.reload({ waitUntil: 'domcontentloaded' });
    const dialogs = [];
    page.on('dialog', async (dialog) => { dialogs.push(`${dialog.type()}: ${dialog.message()}`); await dialog.dismiss(); });
    await page.locator('[data-studio-action="workspace:project"]').first().waitFor({ timeout: 60_000 });
    const openResult = await callTool(connection, 'project_open', { folderPath: projectPath });
    const phaseResult = await callTool(connection, 'project_open_phase', { phase: 'scene_wall' });
    await page.waitForTimeout(1000);
    writeFileSync(resolve(outputDir, `debug-open-${testCase.id}.txt`), `${JSON.stringify({ openResult, phaseResult, dialogs }, null, 2)}\n\n${await page.locator('body').innerText()}`);
    await page.getByRole('heading', { name: 'Scene Wall (Pro)' }).waitFor({ timeout: 30_000 });
    writeFileSync(resolve(outputDir, `debug-${testCase.id}.txt`), await page.locator('body').innerText());

    const phase = page.locator('main').filter({ hasText: 'Scene Wall (Pro)' }).first();
    const activeText = await phase.getByText(/active scenes/).first().innerText();
    const filter = phase.getByLabel('Filter scenes by status');
    await filter.selectOption('parked');
    const parkedVisible = await phase.getByText('Parked / Omitted', { exact: true }).count();
    await filter.selectOption('active');
    const moveEarlier = phase.getByRole('button', { name: 'Move earlier' });
    const moveLater = phase.getByRole('button', { name: 'Move later' });
    const keyboardControls = await moveEarlier.count() === 1 && await moveLater.count() === 1;
    const syncButton = phase.getByRole('button', { name: 'Sync Storyboard + Concept' });
    await syncButton.click();
    const syncStatus = phase.getByRole('status');
    await syncStatus.waitFor({ timeout: 30_000 });
    const syncText = await syncStatus.innerText();
    const selector = phase.getByLabel('Move scene to reel');
    const originalReel = await selector.inputValue();
    const reelOptions = await selector.locator('option').evaluateAll((options) => options.map((option) => ({ value: option.value, label: option.textContent || '' })));
    const targetReel = reelOptions.find((option) => option.value !== originalReel && option.value !== '__parked__')?.value;
    const targetReelIndex = reelOptions.findIndex((option) => option.value === targetReel);
    const selectedSceneCode = await phase.getByLabel('Scene Code').inputValue();
    const originalSlugline = await phase.getByLabel('Slugline').inputValue();
    const persistedSlugline = `${originalSlugline} — दृश्य QA`;
    await selector.selectOption('__parked__');
    await phase.getByText(/13 active scenes|11 active scenes|12 active scenes/).first().waitFor({ timeout: 10_000 }).catch(() => {});
    await selector.selectOption(originalReel);
    let dragMoved = false;
    if (targetReel) {
      const selectedCard = phase.locator('div[draggable="true"]').filter({ hasText: selectedSceneCode }).first();
      const boardColumns = phase.locator('div[style*="grid-template-columns"] > div');
      const dataTransfer = await page.evaluateHandle(() => new DataTransfer());
      await selectedCard.dispatchEvent('dragstart', { dataTransfer });
      await boardColumns.nth(targetReelIndex).dispatchEvent('dragover', { dataTransfer });
      await boardColumns.nth(targetReelIndex).dispatchEvent('drop', { dataTransfer });
      await selectedCard.dispatchEvent('dragend', { dataTransfer });
      dragMoved = await selector.inputValue() === targetReel;
    }
    await phase.getByLabel('Slugline').fill(persistedSlugline);
    await page.keyboard.press('Control+S');
    await page.waitForTimeout(1200);

    // Reload the same folder through the packaged app to prove the native move and
    // Unicode edit were serialized, not merely held in React state.
    await callTool(connection, 'project_open', { folderPath: projectPath });
    await callTool(connection, 'project_open_phase', { phase: 'scene_wall' });
    await page.getByRole('heading', { name: 'Scene Wall (Pro)' }).waitFor({ timeout: 30_000 });
    const reopenedPhase = page.locator('main').filter({ hasText: 'Scene Wall (Pro)' }).first();
    const reopenedSelector = reopenedPhase.getByLabel('Move scene to reel');
    const persistedReel = await reopenedSelector.inputValue();
    const persistedEdit = await reopenedPhase.getByLabel('Slugline').inputValue();

    const boardScroll = await reopenedPhase.locator('div.overflow-x-auto.overflow-y-auto').first().evaluate((element) => {
      const before = element.scrollLeft;
      element.scrollLeft = Math.min(300, element.scrollWidth - element.clientWidth);
      return { overflowX: element.scrollWidth - element.clientWidth, before, after: element.scrollLeft };
    });
    const layout = await page.evaluate(() => ({
      bodyTheme: document.body.dataset.theme || null,
      overflowX: document.documentElement.scrollWidth - innerWidth,
    }));
    await page.screenshot({ path: resolve(screenshotDir, `${testCase.id}.png`), fullPage: false });
    const failures = [];
    if (!/12 active scenes · 4 parked/.test(activeText)) failures.push(`Unexpected scene count: ${activeText}`);
    if (!parkedVisible) failures.push('Parked filter did not expose the parked section.');
    if (!keyboardControls) failures.push('Keyboard-accessible move controls are missing.');
    if (targetReel && !dragMoved) failures.push('Native card drag did not move the scene to the target reel.');
    if (targetReel && persistedReel !== targetReel) failures.push(`Dragged reel did not persist after reopen: ${persistedReel}.`);
    if (persistedEdit !== persistedSlugline) failures.push('Unicode slugline edit did not persist after reopen.');
    if (!/Synchronized 12 scenes and 190 storyboard shots/.test(syncText)) failures.push(`Unexpected sync state: ${syncText}`);
    if (layout.bodyTheme !== testCase.theme) failures.push(`Theme mismatch: ${layout.bodyTheme}`);
    if (layout.overflowX > 2) failures.push(`Document overflows by ${layout.overflowX}px.`);

    await app.close(); app = null;
    const saved = JSON.parse(readFileSync(join(projectPath, 'project.json'), 'utf8'));
    const savedWall = saved.sceneWall;
    if (savedWall.scenes.filter((scene) => !scene.parked).length !== 12) failures.push('Saved project does not contain 12 active scenes.');
    if (savedWall.scenes.filter((scene) => scene.parked).length !== 4) failures.push('Saved project does not contain four parked cards.');
    if (new Set(savedWall.scenes.flatMap((scene) => scene.linkedShotNumbers || [])).size !== 190) failures.push('Saved project does not retain 190 shot links.');
    if ((savedWall.syncReport?.unmatchedShotNumbers?.length || 0) !== 0) failures.push('Saved project reports unmatched shots.');

    results.push({ ...testCase, activeText, syncText, parkedVisible: Boolean(parkedVisible), keyboardControls, dragMoved, persistedReel, persistedEdit, boardScroll, layout, saved: { active: savedWall.scenes.filter((scene) => !scene.parked).length, parked: savedWall.scenes.filter((scene) => scene.parked).length, linkedShots: new Set(savedWall.scenes.flatMap((scene) => scene.linkedShotNumbers || [])).size }, failures });
  } catch (error) {
    results.push({ ...testCase, failures: [error instanceof Error ? error.stack || error.message : String(error)] });
  } finally {
    if (app) await app.close().catch(() => {});
  }
}

const report = { generatedAt: new Date().toISOString(), executablePath, sourceProject, summary: { checks: results.length, failedChecks: results.filter((entry) => entry.failures.length).length }, results };
writeFileSync(resolve(outputDir, 'packaged-scene-wall.json'), `${JSON.stringify(report, null, 2)}\n`);
rmSync(runRoot, { recursive: true, force: true });
console.log(`P1-12 packaged Scene Wall: ${report.summary.checks} checks, ${report.summary.failedChecks} failures`);
if (report.summary.failedChecks) process.exitCode = 1;
