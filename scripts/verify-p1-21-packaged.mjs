#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve('release/win-unpacked/AI Video Production Editor.exe');
if (!existsSync(executablePath)) throw new Error(`Packaged executable missing: ${executablePath}`);
const executableStat = statSync(executablePath);
const executableSha256 = createHash('sha256').update(readFileSync(executablePath)).digest('hex');
const root = mkdtempSync(join(tmpdir(), 'avpe-p1-21-'));
const profile = join(root, 'profile');
const projectPath = join(root, 'P1-21 Truthful Progress');
mkdirSync(join(projectPath, 'media', 'images'), { recursive: true });
mkdirSync(join(projectPath, 'media', 'videos'), { recursive: true });
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+3ZidWQAAAABJRU5ErkJggg==', 'base64');
writeFileSync(join(projectPath, 'media', 'images', 'frame.png'), pixel);
writeFileSync(join(projectPath, 'media', 'videos', 'shot-001.mp4'), Buffer.alloc(0));
const project = JSON.parse(readFileSync(resolve('future-improve/p0-02-live-fixture/project.backup.json'), 'utf8'));
project.name = 'P1-21 Truthful Progress';
project.storyBible = { ...project.storyBible, title: 'P1-21 Truthful Progress', moodboard: [{ id: 'look-1', url: 'media/images/frame.png', name: 'Look reference' }] };
project.projectHub = { shotPrompts: Array.from({ length: 190 }, (_, index) => ({
  shot: index + 1,
  sceneNumber: index < 95 ? 1 : 2,
  sceneShotNumber: index < 95 ? index + 1 : index - 94,
  sceneSlugline: index < 95 ? 'INT. STUDIO - DAY' : 'EXT. STREET - NIGHT',
  prompt: `Shot ${index + 1}`,
  description: `Shot ${index + 1}`,
  characters: [],
  environment: null,
  imagePath: 'media/images/frame.png',
  imageVersionPaths: ['media/images/frame.png'],
  ...(index === 0 ? { videoPath: 'media/videos/shot-001.mp4', videoVersionPaths: ['media/videos/shot-001.mp4'] } : {}),
})) };
project.mediaItems = [{ id: 'shot-one', name: 'Shot 1', type: 'video', path: 'media/videos/shot-001.mp4', source: 'generated', duration: 5 }];
project.timelineTracks = [{ id: 'video-1', type: 'video', name: 'Video 1', locked: false, muted: false, visible: true }];
project.timelineClips = [{ id: 'clip-one', mediaId: 'shot-one', trackId: 'video-1', start: 0, end: 5, duration: 5, sourceIn: 0, sourceOut: 5, speed: 1, effect: null }];
writeFileSync(join(projectPath, 'project.json'), `${JSON.stringify(project, null, 2)}\n`);
writeFileSync(join(projectPath, 'project.backup.json'), `${JSON.stringify(project, null, 2)}\n`);

const resultDir = resolve('docs/ui-audit/results/p1-21-progress/packaged');
const screenshotDir = resolve('docs/ui-audit/screenshots/p1-21-progress/packaged');
mkdirSync(resultDir, { recursive: true });
mkdirSync(screenshotDir, { recursive: true });
const discoveryPath = process.env.STUDIO_CONNECT_FILE;
const failures = [];
const snapshots = [];

const connectToApp = async (pid) => {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    if (existsSync(discoveryPath)) {
      try {
        const info = JSON.parse(readFileSync(discoveryPath, 'utf8'));
        if (info.pid === pid && info.apiUrl && info.token) return info;
      } catch { /* retry the atomic discovery update */ }
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  throw new Error(`Studio discovery missing for PID ${pid}`);
};
const callTool = async (connection, name, args = {}) => {
  const response = await fetch(`${connection.apiUrl}/tools/${name}`, { method: 'POST', headers: { Authorization: `Bearer ${connection.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const body = await response.json();
  if (!response.ok || !body.ok) throw new Error(`${name}: ${body.error || response.statusText}`);
  return body.result;
};
const launch = async () => {
  const env = { ...process.env, STUDIO_USER_DATA_DIR: profile, STUDIO_PACKAGED_TEST: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({ executablePath, env, timeout: 60_000 });
  let page = await app.firstWindow({ timeout: 60_000 });
  await page.waitForTimeout(1200);
  page = app.windows().find((candidate) => candidate.url().includes('studio.html')) || page;
  const pid = await app.evaluate(() => process.pid);
  return { app, page, connection: await connectToApp(pid) };
};
const prepare = async (page, theme) => {
  await page.evaluate(({ projectPath, theme }) => {
    localStorage.setItem('ui_theme_v1', theme);
    localStorage.setItem('ui_mode_v1', 'pro');
    localStorage.setItem('studio_onboarding_completed_v1', 'true');
    localStorage.setItem('assistant_intro_v1', 'true');
    localStorage.setItem('assistant_coach_enabled_v1', 'false');
    localStorage.setItem('gemini_api_key', 'p1-21-fixture-key');
    localStorage.setItem('startup_preferences_v1', JSON.stringify({ startupWorkspace: 'PROJECT', openLastProject: false }));
    localStorage.setItem('recent_projects_v1', JSON.stringify([{ path: projectPath, name: 'P1-21 Truthful Progress', lastOpened: new Date().toISOString() }]));
    localStorage.setItem('studio_task_center_v2', JSON.stringify([{ id: 'old-interrupted', label: 'Old interrupted render', kind: 'video', status: 'interrupted', progress: .75, startedAt: Date.now() - 10000, updatedAt: Date.now() - 5000 }]));
  }, { projectPath, theme });
  await page.reload({ waitUntil: 'domcontentloaded' });
};
const openProject = async (page, connection) => {
  await page.locator('[data-studio-action="workspace:project"]').waitFor({ timeout: 60_000 });
  await callTool(connection, 'project_open', { folderPath: projectPath });
  await callTool(connection, 'project_open_phase', { phase: 'storyboard' });
  await page.locator('.project-hub__progress-grid').waitFor({ timeout: 30_000 });
};
const inspect = async (page, connection, id, expectedDelivery) => {
  const grid = page.locator('.project-hub__progress-grid');
  const text = await grid.innerText();
  const mcp = await callTool(connection, 'project_get_progress');
  if (!text.includes('Setup\n100%')) failures.push(`${id}: setup is not 100%`);
  if (!text.includes('Production\n1%') || !text.includes('1/190')) failures.push(`${id}: production is not truthful 1/190`);
  if (!text.includes(expectedDelivery)) failures.push(`${id}: delivery missing ${expectedDelivery}`);
  if (mcp.setup.percent !== 100 || mcp.production.percent !== 1 || mcp.production.completed !== 1 || mcp.production.total !== 190) failures.push(`${id}: MCP progress differs from Project Hub`);
  const all = page.locator('.scene-strip__chip').filter({ hasText: 'All' }).first();
  if (!(await all.innerText()).includes('190/190 framed')) failures.push(`${id}: Storyboard surface lacks truthful coverage`);
  const layout = await page.evaluate(() => ({ theme: document.body.dataset.theme || null, overflowX: document.documentElement.scrollWidth - innerWidth }));
  if (layout.overflowX > 2) failures.push(`${id}: horizontal overflow ${layout.overflowX}px`);
  snapshots.push({ id, text, mcp, layout });
  await page.screenshot({ path: resolve(screenshotDir, `${id}.png`) });
};
const setDelivery = async (page, status, progress, outputPath = null) => {
  await page.evaluate(({ status, progress, outputPath, timelineName }) => {
    const fallback = { version: 1, view: 'premiere', selectedDestination: 'media', enabledDestinations: { media: true, interchange: false, still: false, sequence: false, audio: false }, davinciKind: 'media', davinciTab: 'video', collapsed: {}, settings: {}, queue: [], runner: { active: false, jobIds: null, cancelRequested: false } };
    const current = JSON.parse(localStorage.getItem('avpe.exportPage.v1') || JSON.stringify(fallback));
    current.queue = [{ id: `delivery-${status}`, kind: 'media', label: 'Final delivery', fileName: 'final.mp4', timelineName, presetLabel: 'QA', settings: current.settings || {}, range: { start: 0, end: 5, duration: 5 }, stillTime: 0, status, progress, detail: status, outputPath, createdAt: Date.now() }];
    localStorage.setItem('avpe.exportPage.v1', JSON.stringify(current));
  }, { status, progress, outputPath, timelineName: projectPath.split(/[\\/]/).pop() });
};

let app;
try {
  let launched = await launch(); app = launched.app;
  await prepare(launched.page, 'dark');
  await openProject(launched.page, launched.connection);
  await inspect(launched.page, launched.connection, 'partial-dark', 'Delivery not started');
  const activityButton = launched.page.locator('button.toolbar-activity');
  await activityButton.click();
  const activityText = await launched.page.locator('.status-card--tasks').innerText();
  if (!activityText.includes('Old interrupted render') || !activityText.includes('Interrupted')) failures.push('Activity does not preserve the separate interrupted-job state');
  if (!(await launched.page.locator('.project-hub__progress-grid').innerText()).includes('Production\n1%')) failures.push('Activity state contaminated project production completion');
  await activityButton.click();
  await callTool(launched.connection, 'export_queue_add', { kind: 'media' });
  await inspect(launched.page, launched.connection, 'pending-dark', 'Delivery in progress');
  await setDelivery(launched.page, 'error', 0);
  await launched.page.reload({ waitUntil: 'domcontentloaded' });
  await openProject(launched.page, launched.connection);
  await inspect(launched.page, launched.connection, 'blocked-dark', 'Delivery needs attention');
  await setDelivery(launched.page, 'done', 100, join(projectPath, 'exports', 'final.mp4'));
  await launched.page.reload({ waitUntil: 'domcontentloaded' });
  await openProject(launched.page, launched.connection);
  await inspect(launched.page, launched.connection, 'complete-dark', 'Delivery created');
  await callTool(launched.connection, 'project_open', { folderPath: projectPath });
  await launched.page.locator('.project-hub__progress-grid').waitFor();
  if (!(await launched.page.locator('.project-hub__progress-grid').innerText()).includes('Production\n1%')) failures.push('reopen changed production denominator');
  await app.close(); app = null;

  launched = await launch(); app = launched.app;
  await prepare(launched.page, 'light');
  await openProject(launched.page, launched.connection);
  await launched.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1024, 700));
  await inspect(launched.page, launched.connection, 'restart-minimum-light', 'Delivery created');
  await launched.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(683, 467));
  await launched.page.waitForTimeout(300);
  const compactOverflow = await launched.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (compactOverflow > 2) failures.push(`restart-compact-150: horizontal overflow ${compactOverflow}px`);
  await launched.page.screenshot({ path: resolve(screenshotDir, 'restart-compact-light-150.png') });
  const delivery = launched.page.locator('.project-hub__progress-card').filter({ hasText: 'Delivery' });
  await delivery.focus(); await launched.page.keyboard.press('Enter');
  await launched.page.locator('[data-studio-action="workspace:export"][aria-current="page"]').waitFor({ timeout: 10_000 }).catch(() => failures.push('packaged Delivery keyboard action failed'));
} finally {
  if (app) await app.close().catch(() => undefined);
  writeFileSync(resolve(resultDir, 'packaged-progress.json'), `${JSON.stringify({ generatedAt: new Date().toISOString(), executablePath, executableSize: executableStat.size, executableModifiedAt: executableStat.mtime.toISOString(), executableSha256, summary: { checks: snapshots.length, failures: failures.length }, snapshots, failures }, null, 2)}\n`);
  rmSync(root, { recursive: true, force: true });
}
console.log(`P1-21 packaged progress: ${snapshots.length} states, ${failures.length} failures.`);
for (const failure of failures) console.error(failure);
if (failures.length) process.exitCode = 1;
