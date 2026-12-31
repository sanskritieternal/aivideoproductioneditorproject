#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, release, tmpdir, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { expandP220Fixture, P2_20_FIXTURE_PROFILE } from './lib/p2-20-large-fixture.mjs';

const root = process.cwd();
const executablePath = resolve(root, 'release/win-unpacked/AI Video Production Editor.exe');
const sourceProject = resolve(process.env.P2_20_PROJECT || 'F:/ai-video-production-editor-qa/pipeline-audit-2026-11-06');
const outputDir = resolve(root, 'docs/ui-audit/results/p2-20-performance');
const reportLabel = String(process.env.P2_20_REPORT_LABEL || 'baseline').replace(/[^a-z0-9_-]/gi, '-');
const repetitions = Math.max(1, Math.min(10, Number(process.env.P2_20_REPETITIONS || 3)));
const workspaces = ['PROJECT', 'EDIT', 'NODES', 'MOODBOARD', 'SCENE_MAP'];
const discoveryPath = process.env.STUDIO_CONNECT_FILE;

if (!existsSync(executablePath)) throw new Error(`Build the Windows package first: ${executablePath}`);
if (!existsSync(join(sourceProject, 'project.json'))) throw new Error(`Large-project fixture is missing: ${sourceProject}`);
mkdirSync(outputDir, { recursive: true });

const runRoot = mkdtempSync(join(tmpdir(), 'avpe-p2-20-baseline-'));
const rounds = [];
const percentile = (values, fraction) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * fraction)))] || 0;
};
const summary = (values) => ({
  count: values.length,
  minMs: Math.round(Math.min(...values)),
  medianMs: Math.round(percentile(values, 0.5)),
  p90Ms: Math.round(percentile(values, 0.9)),
  maxMs: Math.round(Math.max(...values)),
});
const connectToApp = async (pid) => {
  for (let attempt = 0; attempt < 150; attempt += 1) {
    if (existsSync(discoveryPath)) {
      try {
        const info = JSON.parse(readFileSync(discoveryPath, 'utf8'));
        if (info.pid === pid && info.apiUrl && info.token) return info;
      } catch { /* discovery is replaced atomically; retry */ }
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
const captureMemory = async (app, page) => ({
  main: await app.evaluate(() => ({ memory: process.memoryUsage(), cpu: process.getCPUUsage() })),
  renderer: await page.evaluate(() => ({
    jsHeap: performance.memory ? {
      usedJSHeapSize: performance.memory.usedJSHeapSize,
      totalJSHeapSize: performance.memory.totalJSHeapSize,
      jsHeapSizeLimit: performance.memory.jsHeapSizeLimit,
    } : null,
    nodes: document.getElementsByTagName('*').length,
  })),
});

try {
  for (let index = 0; index < repetitions; index += 1) {
    const profilePath = join(runRoot, `profile-${index}`);
    const projectPath = join(runRoot, `project-${index}`);
    mkdirSync(profilePath, { recursive: true });
    cpSync(sourceProject, projectPath, { recursive: true });
    const expandedFixture = expandP220Fixture(projectPath);
    let app;
    try {
      const launchedAt = performance.now();
      app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
      const page = await app.firstWindow({ timeout: 60_000 });
      await page.waitForLoadState('domcontentloaded');
      await page.evaluate(({ projectPath }) => {
        localStorage.setItem('ui_mode_v1', 'pro');
        localStorage.setItem('ui_theme_v1', 'dark');
        localStorage.setItem('studio_onboarding_completed_v1', 'true');
        localStorage.setItem('assistant_intro_v1', 'true');
        localStorage.setItem('assistant_coach_enabled_v1', 'false');
        localStorage.setItem('startup_preferences_v1', JSON.stringify({ startupWorkspace: 'PROJECT', openLastProject: false }));
        localStorage.setItem('recent_projects_v1', JSON.stringify([{ path: projectPath, name: 'P2-20 large fixture', lastOpened: new Date().toISOString() }]));
      }, { projectPath });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('[data-studio-action="workspace:project"]').first().waitFor({ timeout: 60_000 });
      const usableMs = performance.now() - launchedAt;
      const mainPid = await app.evaluate(() => process.pid);
      const connection = await connectToApp(mainPid);
      const openedAt = performance.now();
      await callTool(connection, 'project_open', { folderPath: projectPath });
      const projectOpenMs = performance.now() - openedAt;
      const workspaceSwitches = [];
      for (const workspace of workspaces) {
        const startedAt = performance.now();
        await callTool(connection, 'workspace_open', { workspace });
        await page.waitForTimeout(150);
        workspaceSwitches.push({ workspace, elapsedMs: Math.round(performance.now() - startedAt) });
      }
      await callTool(connection, 'workspace_open', { workspace: 'EDIT' });
      const timeline = page.locator('.tl-scroll').first();
      await timeline.waitFor({ timeout: 30_000 });
      const timelineClipCount = await page.locator('[data-timeline-clip-id]').count();
      const timelineScrollStarted = performance.now();
      await timeline.evaluate(async (element) => {
        element.scrollLeft = element.scrollWidth;
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      const timelineScrollMs = performance.now() - timelineScrollStarted;
      const lastTimelineClip = page.locator('[data-timeline-clip-id]').last();
      const timelineClipBox = await lastTimelineClip.boundingBox();
      if (!timelineClipBox) throw new Error('Last large-fixture timeline clip is not visible after end scroll.');
      const timelineSelectStarted = performance.now();
      await page.mouse.click(timelineClipBox.x + timelineClipBox.width / 2, timelineClipBox.y + timelineClipBox.height / 2);
      await page.waitForFunction(() => document.querySelector('[data-timeline-clip-id].tl-clip--selected') !== null);
      const timelineSelectMs = performance.now() - timelineSelectStarted;
      const afterTimeline = await captureMemory(app, page);

      await callTool(connection, 'workspace_open', { workspace: 'MOODBOARD' });
      const moodStage = page.locator('.mood-stage').first();
      await moodStage.waitFor({ timeout: 30_000 });
      const moodboardItemCount = await page.locator('[data-moodboard-item-id]').count();
      const firstMoodboardItem = page.locator('[data-moodboard-item-id]').first();
      const moodboardItemBox = await firstMoodboardItem.boundingBox();
      if (!moodboardItemBox) throw new Error('First large-fixture moodboard item is not visible.');
      const moodboardSelectStarted = performance.now();
      await page.mouse.click(moodboardItemBox.x + moodboardItemBox.width / 2, moodboardItemBox.y + moodboardItemBox.height / 2);
      await page.waitForFunction(() => document.querySelector('[data-moodboard-item-id].mood-item--selected') !== null);
      const moodboardSelectMs = performance.now() - moodboardSelectStarted;
      const moodboardPanStarted = performance.now();
      await moodStage.dispatchEvent('wheel', { deltaX: 900, deltaY: 600, ctrlKey: false });
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const moodboardPanMs = performance.now() - moodboardPanStarted;
      const afterMoodboard = await captureMemory(app, page);
      const largeInteractions = {
        timeline: { clipCount: timelineClipCount, scrollMs: Math.round(timelineScrollMs), selectMs: Math.round(timelineSelectMs), memory: afterTimeline },
        moodboard: { itemCount: moodboardItemCount, panMs: Math.round(moodboardPanMs), selectMs: Math.round(moodboardSelectMs), memory: afterMoodboard },
      };
      await page.waitForTimeout(2000);
      const settled = await captureMemory(app, page);
      await app.evaluate(() => process.getCPUUsage());
      await page.waitForTimeout(3000);
      const idleCpu = await app.evaluate(() => process.getCPUUsage());
      const savedAt = performance.now();
      await callTool(connection, 'project_save', {});
      const projectSaveMs = performance.now() - savedAt;
      const reopenedAt = performance.now();
      await callTool(connection, 'project_open', { folderPath: projectPath });
      const projectReopenMs = performance.now() - reopenedAt;
      await app.close(); app = null;

      const warmLaunchedAt = performance.now();
      app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
      const warmPage = await app.firstWindow({ timeout: 60_000 });
      await warmPage.waitForLoadState('domcontentloaded');
      await warmPage.locator('[data-studio-action="workspace:project"]').first().waitFor({ timeout: 60_000 });
      const warmUsableMs = performance.now() - warmLaunchedAt;
      rounds.push({ index, fixture: expandedFixture, usableMs: Math.round(usableMs), warmUsableMs: Math.round(warmUsableMs), projectOpenMs: Math.round(projectOpenMs), projectSaveMs: Math.round(projectSaveMs), projectReopenMs: Math.round(projectReopenMs), workspaceSwitches, largeInteractions, settled, idleCpu });
    } catch (error) {
      rounds.push({ index, error: error instanceof Error ? error.stack || error.message : String(error) });
    } finally {
      if (app) await app.close().catch(() => undefined);
    }
  }

  const successful = rounds.filter((round) => !round.error);
  const report = {
    generatedAt: new Date().toISOString(),
    executablePath,
    sourceProject,
    fixture: successful.length ? {
      profile: P2_20_FIXTURE_PROFILE,
      projectBytes: readFileSync(join(sourceProject, 'project.json')).byteLength,
      shotCount: JSON.parse(readFileSync(join(sourceProject, 'project.json'), 'utf8')).projectHub?.shotPrompts?.length || 0,
    } : null,
    environment: {
      platform: process.platform,
      arch: process.arch,
      osRelease: release(),
      node: process.version,
      cpu: cpus()[0]?.model || 'unknown',
      logicalCpus: cpus().length,
      totalMemoryBytes: totalmem(),
      repetitions,
    },
    summary: successful.length ? {
      successful: successful.length,
      failed: rounds.length - successful.length,
      startupToUsable: summary(successful.map((round) => round.usableMs)),
      warmStartupToUsable: summary(successful.map((round) => round.warmUsableMs)),
      projectOpen: summary(successful.map((round) => round.projectOpenMs)),
      projectSave: summary(successful.map((round) => round.projectSaveMs)),
      projectReopen: summary(successful.map((round) => round.projectReopenMs)),
      largeInteractions: {
        timelineScroll: summary(successful.map((round) => round.largeInteractions.timeline.scrollMs)),
        timelineSelect: summary(successful.map((round) => round.largeInteractions.timeline.selectMs)),
        moodboardPan: summary(successful.map((round) => round.largeInteractions.moodboard.panMs)),
        moodboardSelect: summary(successful.map((round) => round.largeInteractions.moodboard.selectMs)),
      },
      idleMainCpuPercent: {
        min: Math.min(...successful.map((round) => round.idleCpu.percentCPUUsage)),
        median: percentile(successful.map((round) => round.idleCpu.percentCPUUsage), 0.5),
        max: Math.max(...successful.map((round) => round.idleCpu.percentCPUUsage)),
      },
      workspaceSwitch: Object.fromEntries(workspaces.map((workspace) => [workspace, summary(successful.flatMap((round) => round.workspaceSwitches.filter((entry) => entry.workspace === workspace).map((entry) => entry.elapsedMs)))])),
    } : { successful: 0, failed: rounds.length },
    rounds,
  };
  writeFileSync(resolve(outputDir, `${reportLabel}.json`), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`P2-20 ${reportLabel}: ${report.summary.successful} successful, ${report.summary.failed} failed.`);
  if (report.summary.failed) process.exitCode = 1;
} finally {
  rmSync(runRoot, { recursive: true, force: true });
}

