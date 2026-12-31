#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from "playwright-core";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ffmpegPath = require("ffmpeg-static").replace(
  "app.asar",
  "app.asar.unpacked",
);
const executablePath = resolve(
  "release/win-unpacked/AI Video Production Editor.exe",
);
const root = mkdtempSync(join(tmpdir(), "avpe-p1-17-packaged-"));
const projectPath = join(root, "project");
const profile = join(root, "profile");
mkdirSync(join(projectPath, "media", "videos"), { recursive: true });
const first = join(projectPath, "media", "videos", "one.mp4");
const second = join(projectPath, "media", "videos", "two.mp4");
for (const [target, args] of [
  [
    first,
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=red:s=320x240:d=1:r=24",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=1",
      "-shortest",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      first,
    ],
  ],
  [
    second,
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=640x360:d=1:r=30",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      second,
    ],
  ],
]) {
  const result = spawnSync(ffmpegPath, args);
  if (result.status) throw new Error(`fixture failed ${result.stderr}`);
}
const project = JSON.parse(
  readFileSync(
    resolve("future-improve/p0-02-live-fixture/project.backup.json"),
    "utf8",
  ),
);
project.name = "P1-17 Packaged Nodes";
project.mediaItems = [
  {
    id: "video-one",
    name: "One",
    type: "video",
    path: "media/videos/one.mp4",
    source: "generated",
    duration: 1,
  },
  {
    id: "video-two",
    name: "Two",
    type: "video",
    path: "media/videos/two.mp4",
    source: "generated",
    duration: 1,
  },
];
const now = new Date().toISOString();
project.nodeGraph = {
  nodes: [],
  edges: [],
  executionMode: "local",
  safetyMode: "review",
  jobs: [
    {
      id: "interrupted-source",
      graphFingerprint: "fixture",
      kind: "graph",
      status: "running",
      createdAt: now,
      updatedAt: now,
      startedAt: now,
      executionMode: "local",
      steps: [
        {
          id: "s1",
          nodeId: "video-1",
          label: "Fixture video outputs",
          status: "running",
          detail: "Running before restart",
          outputMediaId: "video-one",
        },
      ],
      outputMediaIds: ["video-one", "video-two"],
    },
  ],
};
writeFileSync(
  join(projectPath, "project.json"),
  JSON.stringify(project, null, 2),
);
writeFileSync(
  join(projectPath, "project.backup.json"),
  JSON.stringify(project, null, 2),
);
const resultDir = resolve("docs/ui-audit/results/p1-17-nodes/packaged");
const screenshotDir = resolve("docs/ui-audit/screenshots/p1-17-nodes/packaged");
mkdirSync(resultDir, { recursive: true });
mkdirSync(screenshotDir, { recursive: true });
const env = {
  ...process.env,
  STUDIO_USER_DATA_DIR: profile,
  STUDIO_PACKAGED_TEST: "1",
};
delete env.ELECTRON_RUN_AS_NODE;
let app;
let report;
const openProject = async (page) => {
  await page.waitForTimeout(1200);
  let body = await page.locator("body").innerText();
  if (body.includes("Start Creating")) {
    const start = page
      .locator("button, a")
      .filter({ hasText: "Start Creating" })
      .first();
    if (await start.count()) await start.click();
    await page.waitForTimeout(600);
    body = await page.locator("body").innerText();
  }
  if (
    !body.includes("P1-17 Packaged Nodes") &&
    body.includes("Switch project")
  ) {
    await page.getByText("Switch project ›", { exact: true }).click();
    await page.waitForTimeout(400);
  }
  if (
    !(await page.locator("body").innerText()).includes("P1-17 Packaged Nodes")
  )
    throw new Error(
      `Project card missing at ${page.url()}: ${(await page.locator("body").innerText()).slice(0, 1000)}`,
    );
  const title = page.getByText("P1-17 Packaged Nodes", { exact: true }).first();
  const card = title.locator(
    'xpath=ancestor::*[.//button[normalize-space()="Open Project"]][1]',
  );
  const open = card.getByRole("button", { name: "Open Project", exact: true });
  if (!(await open.count()))
    throw new Error("Target project Open Project button missing.");
  await open.click();
  try {
    await page
      .locator('[data-studio-action="workspace:nodes"]')
      .waitFor({ timeout: 30000 });
  } catch (error) {
    throw new Error(
      `Project did not open: ${(await page.locator("body").innerText()).slice(0, 1400)}`,
      { cause: error },
    );
  }
  await page
    .locator('[data-studio-action="workspace:nodes"]')
    .evaluate((el) => el.click());
  await page.getByText("Node Space", { exact: true }).waitFor();
};
try {
  app = await electron.launch({ executablePath, env, timeout: 60000 });
  let page = await app.firstWindow({ timeout: 60000 });
  await page.waitForTimeout(1200);
  page =
    app
      .windows()
      .find((candidate) => candidate.url().includes("studio.html")) || page;
  await page.waitForLoadState("domcontentloaded");
  await page.evaluate(
    ({ projectPath }) => {
      localStorage.setItem("studio_onboarding_completed_v1", "true");
      localStorage.setItem("assistant_intro_v1", "true");
      localStorage.setItem("ui_mode_v1", "pro");
      localStorage.setItem("ui_theme_v1", "dark");
      localStorage.setItem(
        "autosave_settings_v1",
        JSON.stringify({
          enabled: true,
          debounceMs: 3000,
          minIntervalMs: 15000,
          recoverOnCrash: true,
        }),
      );
      localStorage.setItem(
        "recent_projects_v1",
        JSON.stringify([
          {
            path: projectPath,
            name: "P1-17 Packaged Nodes",
            lastOpened: new Date().toISOString(),
          },
        ]),
      );
    },
    { projectPath },
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  const proMode = page.getByRole("button", { name: "Pro", exact: true });
  if (await proMode.count()) await proMode.click();
  await openProject(page);
  const failures = [];
  const queue = page.getByTestId("node-job-queue");
  let queueText = await queue.innerText();
  if (!queueText.includes("interrupted"))
    failures.push("running job did not recover as interrupted");
  if (!queueText.includes("Nothing was automatically resubmitted"))
    failures.push("restart safety copy missing");
  const retry = queue.getByRole("button", { name: "Prepare retry" });
  if (!(await retry.count())) failures.push("safe retry control missing");
  else {
    await retry.click();
    if (
      !(await page.locator(".node-workspace").innerText()).includes(
        "earlier graph revision",
      )
    )
      failures.push("retry did not reject a mismatched graph");
  }
  const finishButton = page.getByRole("button", { name: "Finish 2 videos" });
  if (!(await finishButton.isEnabled()))
    failures.push("native finish unavailable for saved outputs");
  else {
    await finishButton.click();
    await page
      .waitForFunction(
        () => {
          const text =
            document.querySelector('[data-testid="node-job-queue"]')
              ?.textContent || "";
          return text.includes("Native finish") && text.includes("completed");
        },
        null,
        { timeout: 60000 },
      )
      .catch(() => failures.push("native finish did not complete"));
    const openOutput = queue
      .getByRole("button", { name: "Open output" })
      .first();
    if (!(await openOutput.count())) failures.push("output navigation missing");
    else {
      await openOutput.click();
      if (
        !(await page.locator(".node-workspace").innerText()).includes(
          "Opened output",
        )
      )
        failures.push("output navigation did not restore the saved output");
    }
  }
  const outputDir = join(projectPath, "exports", "nodes");
  const outputExists =
    existsSync(outputDir) &&
    readdirSync(outputDir).some((name) =>
      /^nodes-finished-\d+\.mp4$/.test(name),
    );
  if (!outputExists) failures.push("finished output missing on disk");
  await page.waitForTimeout(18000);
  const saved = await page.evaluate(
    async (path) => window.electron.project.loadProject({ folderPath: path }),
    projectPath,
  );
  const savedJobs = saved.project.nodeGraph?.jobs || [];
  if (
    !savedJobs.some(
      (job) => job.kind === "finish" && job.status === "completed",
    )
  )
    failures.push("completed finish not persisted");
  if (!savedJobs.some((job) => job.status === "interrupted"))
    failures.push("interrupted recovery not persisted");
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.setSize(1440, 900),
  );
  await page.screenshot({ path: join(screenshotDir, "desktop-dark.png") });
  await page.evaluate(() => localStorage.setItem("ui_theme_v1", "light"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await openProject(page);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.setSize(1024, 700),
  );
  queueText = await page.getByTestId("node-job-queue").innerText();
  if (!queueText.includes("Native finish") || !queueText.includes("completed"))
    failures.push("completed finish missing after reopen");
  const layout = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth - innerWidth,
  }));
  if (layout.overflowX > 2)
    failures.push(`horizontal overflow ${layout.overflowX}px`);
  await page.screenshot({
    path: join(screenshotDir, "minimum-light-reopen.png"),
  });
  report = {
    generatedAt: new Date().toISOString(),
    executablePath,
    summary: { checks: 2, failures: failures.length },
    outputExists,
    savedJobCount: savedJobs.length,
    layout,
    failures,
  };
  if (failures.length) process.exitCode = 1;
} finally {
  if (app) await app.close().catch(() => undefined);
  rmSync(root, { recursive: true, force: true });
}
writeFileSync(
  join(resultDir, "packaged-nodes.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(
  `P1-17 packaged Nodes: 2 layouts, ${report.summary.failures} failures.`,
);
if (report.summary.failures) console.error(report.failures);
