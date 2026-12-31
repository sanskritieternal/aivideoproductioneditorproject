#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const root = process.cwd();
const executablePath = process.env.P1_13_EXECUTABLE ? resolve(process.env.P1_13_EXECUTABLE) : null;
const runKind = process.env.P1_13_RUN_KIND || (executablePath ? 'packaged' : 'development');
const sourceRoot = resolve('F:/ai-video-production-editor-qa/pipeline-audit-2026-11-06');
const sourceProject = join(sourceRoot, 'project.json');
const outputDir = resolve(root, 'output/pdf');
const resultDir = resolve(root, 'docs/ui-audit/results/p1-13-storyboard-pdf');
const runRoot = mkdtempSync(join(tmpdir(), 'avpe-p1-13-'));
const discoveryPath = process.env.STUDIO_CONNECT_FILE;
mkdirSync(outputDir, { recursive: true });
mkdirSync(resultDir, { recursive: true });

const source = JSON.parse(readFileSync(sourceProject, 'utf8'));
const allShots = source.projectHub?.shotPrompts || [];
if (allShots.length < 24) throw new Error('P1-13 fixture requires at least 24 storyboard shots.');

const cases = [
  { id: 'single-shot', count: 1, theme: 'light' },
  { id: 'twelve-shots', count: 12, theme: 'light' },
  { id: 'large-uneven', count: 24, theme: 'dark', mutate: (shots) => {
    shots[3].description = `${shots[3].description || ''}\n${'Uneven narrative detail. '.repeat(80)}`;
    shots[7].motionPrompt = 'Measured camera motion. '.repeat(120);
  } },
  { id: 'unicode-missing-media', count: 3, theme: 'dark', mutate: (shots) => {
    shots.forEach((shot, index) => {
      shot.imageUrl = '';
      shot.sketchUrl = '';
      shot.imagePath = '';
      shot.sketchPath = '';
      shot.imageVersions = [];
      shot.imageVersionPaths = [];
      shot.description = `दृश्य ${index + 1} — القاهرة — 東京 — café. ${shot.description || ''}`;
      shot.prompt = `Unicode prompt ${index + 1}: दृश्य, العربية, 日本語, español.`;
    });
  } },
];

const connectToApp = async (pid) => {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (existsSync(discoveryPath)) {
      try {
        const info = JSON.parse(readFileSync(discoveryPath, 'utf8'));
        if (info.pid === pid && info.apiUrl && info.token) return info;
      } catch { /* retry atomic discovery replacement */ }
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Studio discovery was not published for PID ${pid}.`);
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

const waitForFile = async (filePath) => {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    if (existsSync(filePath)) return;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Timed out waiting for ${filePath}.`);
};

let app;
const results = [];
try {
  const profilePath = join(runRoot, 'profile');
  app = await electron.launch(executablePath
    ? { executablePath, args: [`--user-data-dir=${profilePath}`] }
    : { args: ['.'], env: { ...process.env, ELECTRON_USER_DATA_DIR: profilePath, STUDIO_PACKAGED_TEST: '1' } });
  const page = await app.firstWindow({ timeout: 30_000 });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForFunction(() => location.href !== 'about:blank' && location.protocol !== 'data:', undefined, { timeout: 30_000 });
  await page.locator('[data-studio-action="workspace:project"]').first().waitFor({ timeout: 60_000 });
  const mainPid = await app.evaluate(() => process.pid);
  const connection = await connectToApp(mainPid);

  for (const testCase of cases) {
    const projectPath = join(runRoot, `project-${testCase.id}`);
    mkdirSync(projectPath, { recursive: true });
    symlinkSync(join(sourceRoot, 'media'), join(projectPath, 'media'), 'junction');
    const fixture = structuredClone(source);
    fixture.name = `P1-13 ${testCase.id}`;
    fixture.storyBible = { ...fixture.storyBible, title: `P1-13 ${testCase.id}` };
    fixture.projectHub = { ...fixture.projectHub, shotPrompts: structuredClone(allShots.slice(0, testCase.count)) };
    fixture.sceneWall = null;
    testCase.mutate?.(fixture.projectHub.shotPrompts);
    writeFileSync(join(projectPath, 'project.json'), `${JSON.stringify(fixture, null, 2)}\n`);

    await page.evaluate((theme) => {
      localStorage.setItem('ui_theme_v1', theme);
      localStorage.setItem('ui_mode_v1', 'pro');
      localStorage.setItem('studio_onboarding_completed_v1', 'true');
    }, testCase.theme);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('[data-studio-action="workspace:project"]').first().waitFor({ timeout: 60_000 });
    const renderedTheme = await page.evaluate(() => document.body.dataset.theme || null);
    if (renderedTheme !== testCase.theme) throw new Error(`${testCase.id}: expected ${testCase.theme} theme, received ${renderedTheme}.`);
    await callTool(connection, 'project_open', { folderPath: projectPath });
    await callTool(connection, 'project_open_phase', { phase: 'storyboard' });
    const outputPath = join(outputDir, `p1-13-${runKind === 'development' ? '' : `${runKind}-`}${testCase.id}.pdf`);
    rmSync(outputPath, { force: true });
    await app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    }, outputPath);
    const exportButton = page.getByRole('button', { name: 'Export PDF' });
    await exportButton.waitFor({ timeout: 30_000 });
    await exportButton.click();
    await waitForFile(outputPath);
    results.push({ ...testCase, outputPath, projectPath, renderedTheme });
  }
} finally {
  if (app) await app.close().catch(() => {});
  rmSync(runRoot, { recursive: true, force: true });
}

writeFileSync(join(resultDir, `generated-pdfs-${runKind}.json`), `${JSON.stringify({ generatedAt: new Date().toISOString(), runKind, executablePath, results }, null, 2)}\n`);
console.log(`P1-13 ${runKind} generated ${results.length} storyboard PDFs.`);
