#!/usr/bin/env node
import './isolate-connect.mjs';
import { _electron as electron } from "playwright-core";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const executablePath = resolve(
  "release/win-unpacked/AI Video Production Editor.exe",
);
const root = mkdtempSync(join(tmpdir(), "avpe-p1-18-packaged-"));
const profile = join(root, "profile");
mkdirSync(profile, { recursive: true });
const resultDir = resolve("docs/ui-audit/results/p1-18-provider/packaged");
const screenshotDir = resolve(
  "docs/ui-audit/screenshots/p1-18-provider/packaged",
);
mkdirSync(resultDir, { recursive: true });
mkdirSync(screenshotDir, { recursive: true });
const env = {
  ...process.env,
  STUDIO_USER_DATA_DIR: profile,
  STUDIO_PACKAGED_TEST: "1",
};
delete env.ELECTRON_RUN_AS_NODE;
const failures = [];
let app;
const windowOf = async () => {
  let page = await app.firstWindow({ timeout: 60000 });
  await page.waitForTimeout(1000);
  return (
    app
      .windows()
      .find((candidate) => candidate.url().includes("studio.html")) || page
  );
};
const openSettings = async (page) => {
  const button = page.locator('button[title="Settings & API keys"]');
  await button.evaluate((element) => element.click());
  await page.locator('[data-automation-id="settings.ai.tab.defaults"]').click({ timeout: 30000 });
  await page
    .getByTestId("preferred-provider-settings")
    .waitFor({ timeout: 30000 });
};
try {
  app = await electron.launch({ executablePath, env, timeout: 60000 });
  let page = await windowOf();
  await page.evaluate(() => {
    localStorage.setItem("studio_onboarding_completed_v1", "true");
    localStorage.setItem("assistant_intro_v1", "true");
    localStorage.setItem("ui_mode_v1", "pro");
    localStorage.setItem("ui_theme_v1", "dark");
    localStorage.setItem("replicate_api_key", "packaged-qa-placeholder");
    localStorage.setItem(
      "ai_provider_defaults_v1",
      JSON.stringify({
        text: "gemini",
        image: "gemini",
        video: "gemini",
        voice: "elevenlabs",
        music: "sonauto-v3",
      }),
    );
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await openSettings(page);
  const panel = page.getByTestId("preferred-provider-settings");
  await panel.locator("select").selectOption("replicate");
  const map = page.getByTestId("preferred-provider-map");
  if ((await map.locator(".model-capability-row").count()) !== 9)
    failures.push("packaged task map incomplete");
  const text = await map.innerText();
  if (!text.includes("replicate"))
    failures.push("packaged preview did not resolve Replicate");
  if (text.includes("packaged-qa-placeholder"))
    failures.push("credential leaked into packaged preview");
  const apply = page.locator("label.settings-check input[type=checkbox]").first();
  await apply.uncheck();
  if ((await map.locator('[data-preferred-status="overridden"]').count()) !== 9)
    failures.push("Apply to new projects off did not preserve every workflow choice");
  await apply.check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForTimeout(500);
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("app_wide_provider_preference_v1") || "{}"),
  );
  if (saved.provider !== "replicate")
    failures.push("preference did not save in packaged app");
  await page.screenshot({ path: resolve(screenshotDir, "desktop-dark.png") });
  await app.close();
  app = null;
  app = await electron.launch({ executablePath, env, timeout: 60000 });
  page = await windowOf();
  await openSettings(page);
  if (
    (await page
      .getByTestId("preferred-provider-settings")
      .locator("select")
      .inputValue()) !== "replicate"
  )
    failures.push("preference did not survive packaged restart");
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.evaluate(() => localStorage.setItem("ui_theme_v1", "light"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await openSettings(page);
  if ((await page.getByTestId("preferred-provider-map").count()) !== 1)
    failures.push("map missing after packaged restart");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  if (overflow > 2)
    failures.push(`packaged minimum horizontal overflow ${overflow}px`);
  await page.screenshot({
    path: resolve(screenshotDir, "minimum-light-restart.png"),
  });
  const report = {
    generatedAt: new Date().toISOString(),
    executablePath,
    summary: { checks: 2, failures: failures.length },
    savedPreference: saved.provider,
    restartPreference: await page
      .getByTestId("preferred-provider-settings")
      .locator("select")
      .inputValue(),
    overflow,
    failures,
  };
  writeFileSync(
    resolve(resultDir, "packaged-provider.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    `P1-18 packaged provider: 2 layouts, ${failures.length} failures.`,
  );
  if (failures.length) {
    for (const failure of failures) console.error(failure);
    process.exitCode = 1;
  }
} finally {
  if (app) await app.close().catch(() => undefined);
  rmSync(root, { recursive: true, force: true });
}
