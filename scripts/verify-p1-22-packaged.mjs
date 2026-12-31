#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const executablePath = resolve('release/win-unpacked/AI Video Production Editor.exe');
if (!existsSync(executablePath)) throw new Error(`Packaged executable missing: ${executablePath}`);
const executableStat = statSync(executablePath);
const executableSha256 = createHash('sha256').update(readFileSync(executablePath)).digest('hex');
const root = mkdtempSync(join(tmpdir(), 'avpe-p1-22-'));
const profile = join(root, 'profile');
const projectPath = join(root, 'P1-22 Café 東京');
const mediaDir = join(projectPath, 'media', 'images');
mkdirSync(mediaDir, { recursive: true });
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+3ZidWQAAAABJRU5ErkJggg==', 'base64');
const mediaPath = join(mediaDir, 'Café 東京 & frame.png');
writeFileSync(mediaPath, pixel);
const project = JSON.parse(readFileSync(resolve('future-improve/p0-02-live-fixture/project.backup.json'), 'utf8'));
project.name = 'P1-22 Café 東京';
project.mediaItems = [{ id: 'image-one', name: 'Café 東京 & frame.png', type: 'image', path: 'media/images/Café 東京 & frame.png', source: 'upload', duration: 8 }];
project.timelineTracks = [{ id: 'video-1', type: 'video', name: 'Video 1', isLocked: false, isMuted: false }];
project.timelineClips = [{ id: 'clip-one', mediaId: 'image-one', trackId: 'video-1', start: 1, end: 4, duration: 3, sourceIn: 2, sourceOut: 5, speed: 1, effect: null }];
writeFileSync(join(projectPath, 'project.json'), `${JSON.stringify(project, null, 2)}\n`);
writeFileSync(join(projectPath, 'project.backup.json'), `${JSON.stringify(project, null, 2)}\n`);

const resultDir = resolve('docs/ui-audit/results/p1-22-interchange/packaged');
const screenshotDir = resolve('docs/ui-audit/screenshots/p1-22-interchange/packaged');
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
      } catch { /* retry atomic discovery update */ }
    }
    await new Promise((done) => setTimeout(done, 100));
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
    localStorage.setItem('startup_preferences_v1', JSON.stringify({ startupWorkspace: 'EXPORT', openLastProject: false }));
    localStorage.setItem('recent_projects_v1', JSON.stringify([{ path: projectPath, name: 'P1-22 Café 東京', lastOpened: new Date().toISOString() }]));
  }, { projectPath, theme });
  await page.reload({ waitUntil: 'domcontentloaded' });
};
const inspectLayout = async (app, page, id, width, height, theme) => {
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setSize(size.width, size.height), { width, height });
  await page.evaluate((nextTheme) => localStorage.setItem('ui_theme_v1', nextTheme), theme);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-studio-action="workspace:export"]').first().waitFor({ timeout: 60_000 });
  await page.locator('[data-studio-action="workspace:export"]').first().click();
  await page.locator('[data-automation-id="export.destination.select.interchange"]').click();
  const text = await page.locator('body').innerText();
  if (!text.includes('FCPXML 1.10 (Final Cut Pro, Resolve)') || !text.includes('not Premiere Pro')) failures.push(`${id}: compatibility truth missing`);
  const layout = await page.evaluate(() => ({ theme: document.body.dataset.theme || null, overflowX: document.documentElement.scrollWidth - innerWidth }));
  if (layout.theme !== theme) failures.push(`${id}: theme mismatch ${layout.theme}`);
  if (layout.overflowX > 2) failures.push(`${id}: horizontal overflow ${layout.overflowX}px`);
  snapshots.push({ id, width, height, theme, layout });
  await page.screenshot({ path: resolve(screenshotDir, `${id}.png`) });
};

let app;
try {
  let launched = await launch(); app = launched.app;
  await prepare(launched.page, 'dark');
  await callTool(launched.connection, 'project_open', { folderPath: projectPath });
  await callTool(launched.connection, 'export_settings_set', { filename: 'P1-22 Café 東京', destinations: { media: false, interchange: true }, interchange: { formats: ['fcpxml', 'otio'] } });
  const options = await callTool(launched.connection, 'export_ai_options');
  const labels = options.interchangeFormats.map((entry) => entry.label);
  if (!labels.includes('FCPXML 1.10 (Final Cut Pro, Resolve)')) failures.push('MCP options retain the false Premiere claim');
  const generated = [];
  for (const format of ['fcpxml', 'otio']) {
    const result = await callTool(launched.connection, 'export_ai_interchange', { format, write: true, includeText: true });
    if (!result.path || !existsSync(result.path)) failures.push(`${format}: packaged MCP did not write a file`);
    if (!result.compatibility || !Array.isArray(result.compatibility.warnings)) failures.push(`${format}: compatibility report missing from MCP`);
    if ((result.compatibility?.blockers || []).length) failures.push(`${format}: unexpected blocker ${result.compatibility.blockers.join(' ')}`);
    generated.push({ format, path: result.path, bytes: result.bytes, note: result.note, compatibility: result.compatibility });
    if (format === 'fcpxml') {
      if (!result.text.includes('<fcpxml version="1.10">') || !result.text.includes('Café 東京 &amp; frame.png')) failures.push('FCPXML structure/Unicode validation failed');
      if (!result.note.includes('Not for Premiere Pro')) failures.push('FCPXML note omits Premiere limitation');
    } else {
      const parsed = JSON.parse(result.text);
      if (parsed.OTIO_SCHEMA !== 'Timeline.1' || parsed.tracks.children[0].children[1].name !== 'Café 東京 & frame.png') failures.push('OTIO structure/Unicode validation failed');
    }
  }
  snapshots.push({ id: 'generated', generated });
  await inspectLayout(launched.app, launched.page, 'desktop-dark', 1440, 900, 'dark');
  await inspectLayout(launched.app, launched.page, 'minimum-light', 1024, 700, 'light');
  // Export state deliberately batches localStorage writes for 250 ms; allow the
  // documented persistence boundary to flush before testing a real restart.
  await launched.page.waitForTimeout(500);
  await app.close(); app = null;

  launched = await launch(); app = launched.app;
  await prepare(launched.page, 'dark');
  await callTool(launched.connection, 'project_open', { folderPath: projectPath });
  const persisted = await callTool(launched.connection, 'export_settings_get');
  if (persisted.settings.filename !== 'P1-22 Café 東京' || !persisted.settings.interchange.formats.includes('fcpxml') || !persisted.settings.interchange.formats.includes('otio')) failures.push('interchange settings did not survive exact packaged-app restart');
  await inspectLayout(launched.app, launched.page, 'restart-compact-dark-150', 683, 467, 'dark');
  snapshots.push({ id: 'restart-persistence', filename: persisted.settings.filename, formats: persisted.settings.interchange.formats });
} finally {
  if (app) await app.close().catch(() => undefined);
  writeFileSync(resolve(resultDir, 'packaged-interchange.json'), `${JSON.stringify({ generatedAt: new Date().toISOString(), executablePath, executableSize: executableStat.size, executableModifiedAt: executableStat.mtime.toISOString(), executableSha256, summary: { checks: snapshots.length, failures: failures.length }, snapshots, failures }, null, 2)}\n`);
  rmSync(root, { recursive: true, force: true });
}
console.log(`P1-22 packaged interchange: ${snapshots.length} checks, ${failures.length} failures.`);
for (const failure of failures) console.error(failure);
if (failures.length) process.exitCode = 1;
