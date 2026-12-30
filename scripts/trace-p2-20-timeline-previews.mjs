#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from 'playwright-core';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { expandP220Fixture, P2_20_FIXTURE_PROFILE } from './lib/p2-20-large-fixture.mjs';

const root = process.cwd();
const executablePath = resolve(root, 'release/win-unpacked/AI Video Production Editor.exe');
const sourceProject = resolve(process.env.P2_20_PROJECT || 'F:/ai-video-production-editor-qa/pipeline-audit-2026-11-06');
const discoveryPath = process.env.STUDIO_CONNECT_FILE;
const repetitions = Math.max(1, Math.min(5, Number(process.env.P2_20_REPETITIONS || 3)));
if (!existsSync(executablePath)) throw new Error(`Packaged app missing: ${executablePath}`);

const connectToApp = async (pid) => {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (existsSync(discoveryPath)) {
      try {
        const info = JSON.parse(readFileSync(discoveryPath, 'utf8'));
        if (info.pid === pid && info.apiUrl && info.token) return info;
      } catch { /* atomic discovery replacement */ }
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
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)];
const runRoot = mkdtempSync(join(tmpdir(), 'avpe-p2-20-preview-trace-'));
const rounds = [];

try {
  for (const mode of ['eager-legacy', 'viewport-windowed']) {
    for (let index = 0; index < repetitions; index += 1) {
      const profilePath = join(runRoot, `${mode}-profile-${index}`);
      const projectPath = join(runRoot, `${mode}-project-${index}`);
      mkdirSync(profilePath, { recursive: true });
      cpSync(sourceProject, projectPath, { recursive: true });
      expandP220Fixture(projectPath);
      let app;
      try {
        app = await electron.launch({ executablePath, args: [`--user-data-dir=${profilePath}`] });
        const page = await app.firstWindow({ timeout: 60_000 });
        await page.waitForLoadState('domcontentloaded');
        await page.evaluate(({ eager }) => {
          window.__P2_20_MOUNT_ALL_TIMELINE_MEDIA__ = eager;
          localStorage.setItem('ui_mode_v1', 'pro');
          localStorage.setItem('studio_onboarding_completed_v1', 'true');
          localStorage.setItem('assistant_intro_v1', 'true');
        }, { eager: mode === 'eager-legacy' });
        const pid = await app.evaluate(() => process.pid);
        const connection = await connectToApp(pid);
        await callTool(connection, 'project_open', { folderPath: projectPath });
        const openedAt = performance.now();
        await callTool(connection, 'workspace_open', { workspace: 'EDIT' });
        await page.locator('[data-timeline-clip-id]').nth(P2_20_FIXTURE_PROFILE.timelineClips - 1).waitFor({ state: 'attached', timeout: 60_000 });
        await page.waitForTimeout(3000);
        const processMetrics = await app.evaluate(({ app: electronApp }) => electronApp.getAppMetrics());
        const renderer = processMetrics.filter((metric) => metric.type === 'Tab' || metric.type === 'Renderer').sort((a, b) => (b.memory?.workingSetSize || 0) - (a.memory?.workingSetSize || 0))[0];
        rounds.push({ mode, index, elapsedMs: Math.round(performance.now() - openedAt), clipCount: await page.locator('[data-timeline-clip-id]').count(), videoElements: await page.locator('.tl-clip video').count(), rendererWorkingSetKb: renderer?.memory?.workingSetSize ?? null, processMetrics });
      } catch (error) {
        rounds.push({ mode, index, error: error instanceof Error ? error.stack || error.message : String(error) });
      } finally {
        if (app) await app.close().catch(() => undefined);
        rmSync(profilePath, { recursive: true, force: true });
        rmSync(projectPath, { recursive: true, force: true });
      }
    }
  }
  const successful = rounds.filter((round) => !round.error);
  const summarize = (mode) => {
    const values = successful.filter((round) => round.mode === mode);
    return {
      successful: values.length,
      failed: rounds.filter((round) => round.mode === mode && round.error).length,
      medianElapsedMs: values.length ? median(values.map((round) => round.elapsedMs)) : null,
      medianRendererWorkingSetKb: values.length ? median(values.map((round) => round.rendererWorkingSetKb).filter(Number.isFinite)) : null,
      medianVideoElements: values.length ? median(values.map((round) => round.videoElements)) : null,
    };
  };
  const report = { generatedAt: new Date().toISOString(), executablePath, sourceProject, fixture: P2_20_FIXTURE_PROFILE, repetitions, summary: { eagerLegacy: summarize('eager-legacy'), viewportWindowed: summarize('viewport-windowed') }, rounds };
  const output = resolve(root, 'docs/ui-audit/results/p2-20-performance/timeline-preview-before-after.json');
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`P2-20 timeline preview trace: eager ${report.summary.eagerLegacy.successful}/${repetitions}, windowed ${report.summary.viewportWindowed.successful}/${repetitions}.`);
  if (successful.length !== repetitions * 2) process.exitCode = 1;
} finally {
  rmSync(runRoot, { recursive: true, force: true });
}
