import './isolate-connect.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright-core';

const repoRoot = path.resolve(import.meta.dirname, '..');
const executablePath = path.join(repoRoot, 'node_modules', 'electron', 'dist', 'electron.exe');
const packagedAppPath = path.join(repoRoot, 'release', 'win-unpacked', 'resources', 'app.asar');
const sourceFixture = path.join(repoRoot, 'future-improve', 'p0-02-live-fixture');
const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-p0-02-packaged-'));
const projectFolder = path.join(tempRoot, 'damaged-project');
const recoveredCopyFolder = path.join(tempRoot, 'recovered-copy');
const profileFolder = path.join(tempRoot, 'electron-profile');
const mode = process.argv.includes('--save-copy') ? 'save-copy' : 'repair';
const launchEnv = {
  ...process.env,
  STUDIO_USER_DATA_DIR: profileFolder,
  STUDIO_PACKAGED_TEST: '1',
  ...(mode === 'save-copy' ? { STUDIO_TEST_PROJECT_FOLDER: recoveredCopyFolder } : {}),
};
delete launchEnv.ELECTRON_RUN_AS_NODE;

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');
const readCopies = async () => ({
  primary: await fs.readFile(path.join(projectFolder, 'project.json')),
  backup: await fs.readFile(path.join(projectFolder, 'project.backup.json')),
});

await fs.cp(sourceFixture, projectFolder, { recursive: true });
const before = await readCopies();
let app;
try {
  const launchOptions = {
    executablePath,
    args: [packagedAppPath],
    env: launchEnv,
    timeout: 60_000,
  };
  app = await electron.launch(launchOptions);
  let page = await app.firstWindow({ timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.electron?.project?.loadProject), null, { timeout: 60_000 });

  const recovered = await page.evaluate(async (folderPath) => {
    return window.electron.project.loadProject({ folderPath });
  }, projectFolder);
  assert.equal(recovered.recoveredFromBackup, true);
  assert.equal(recovered.recovery?.readOnlyUntilExplicitSave, true);
  assert.equal(recovered.project.name, 'P0-02 Recovery Fixture');
  assert.match(recovered.project.mediaItems[0].url, /^file:\/\/\//);
  const afterOpen = await readCopies();
  assert.equal(hash(afterOpen.primary), hash(before.primary), 'opening recovery must not change the damaged primary');
  assert.equal(hash(afterOpen.backup), hash(before.backup), 'opening recovery must not change the good backup');

  await page.evaluate(({ folderPath }) => {
    localStorage.setItem('studio_onboarding_completed_v1', 'true');
    localStorage.setItem('recent_projects_v1', JSON.stringify([{
      path: folderPath,
      name: 'P0-02 Recovery Fixture',
      lastOpened: new Date().toISOString(),
    }]));
  }, { folderPath: projectFolder });
  await app.close();
  app = await electron.launch(launchOptions);
  await app.firstWindow({ timeout: 60_000 });
  await new Promise((resolve) => setTimeout(resolve, 1_000));
  const windows = app.windows();
  page = windows.find((candidate) => candidate.url().includes('studio.html')) || windows[0];
  await page.waitForTimeout(1_000);
  let bodyText = await page.locator('body').innerText();
  if (bodyText.includes('Start Creating')) {
    const startControl = page.locator('button, a').filter({ hasText: 'Start Creating' }).first();
    if (await startControl.count() > 0) {
      await startControl.click();
    }
    await page.waitForTimeout(1_000);
    bodyText = await page.locator('body').innerText();
  }
  if (!bodyText.includes('P0-02 Recovery Fixture') && bodyText.includes('Switch project')) {
    await page.getByText('Switch project ›', { exact: true }).click();
    await page.waitForTimeout(500);
    bodyText = await page.locator('body').innerText();
  }
  if (!bodyText.includes('P0-02 Recovery Fixture')) {
    throw new Error(`Recent project card was not rendered. Visible UI: ${bodyText.slice(0, 1200)}`);
  }
  const dialogs = [];
  page.on('dialog', async (dialog) => {
    dialogs.push({ type: dialog.type(), message: dialog.message() });
    await dialog.accept();
  });
  await page.getByRole('button', { name: 'Open Project', exact: true }).click();
  const recoveryBanner = page.locator('[role="alert"]').filter({ hasText: 'Recovery mode:' });
  try {
    await recoveryBanner.waitFor({ timeout: 30_000 });
  } catch (error) {
    throw new Error(`Recovery banner was not shown. Dialogs: ${JSON.stringify(dialogs)} UI: ${(await page.locator('body').innerText()).slice(0, 1600)}`, { cause: error });
  }
  await page.getByRole('button', { name: 'Save recovered copy' }).waitFor();
  await page.getByRole('button', { name: 'Repair primary file' }).waitFor();
  await page.waitForTimeout(5_000);
  const afterUiOpen = await readCopies();
  assert.equal(hash(afterUiOpen.primary), hash(before.primary), 'UI recovery must not change the damaged primary');
  assert.equal(hash(afterUiOpen.backup), hash(before.backup), 'UI recovery must not change the good backup');

  if (mode === 'save-copy') {
    await page.getByRole('button', { name: 'Save recovered copy' }).click();
  } else {
    await page.getByRole('button', { name: 'Repair primary file' }).click();
  }
  await recoveryBanner.waitFor({ state: 'hidden', timeout: 30_000 });

  const originalAfterAction = await readCopies();
  const reopened = await page.evaluate(async (folderPath) => {
    return window.electron.project.loadProject({ folderPath });
  }, mode === 'save-copy' ? recoveredCopyFolder : projectFolder);
  assert.equal(reopened.recoveredFromBackup, false);
  assert.equal(reopened.project.name, 'P0-02 Recovery Fixture');
  assert.match(reopened.project.mediaItems[0].url, /^file:\/\/\//);

  if (mode === 'save-copy') {
    assert.equal(hash(originalAfterAction.primary), hash(before.primary), 'Save recovered copy must preserve the damaged primary');
    assert.equal(hash(originalAfterAction.backup), hash(before.backup), 'Save recovered copy must preserve the original backup');
    await fs.access(new URL(reopened.project.mediaItems[0].url));
  } else {
    assert.equal(JSON.parse(originalAfterAction.primary.toString('utf8')).name, 'P0-02 Recovery Fixture');
    assert.equal(hash(originalAfterAction.backup), hash(before.backup), 'repair must preserve the only known-good backup');
  }

  console.log(JSON.stringify({
    ok: true,
    packagedAppPath,
    recoverySource: recovered.recovery.source,
    mode,
    primaryUntouchedOnOpen: true,
    recoveryBannerVerified: true,
    recoveryAlertVerified: dialogs.some((item) => item.type === 'alert' && item.message.includes('Recovery mode')),
    autosaveStayedPaused: true,
    saveRecoveredCopyVerified: mode === 'save-copy',
    originalsPreservedOnSaveCopy: mode === 'save-copy',
    explicitRepairConfirmationVerified: mode === 'repair' && dialogs.some((item) => item.type === 'confirm' && item.message.includes('Repair project.json')),
    backupPreservedOnRepair: mode === 'repair',
    mediaReferenceAfterReopen: reopened.project.mediaItems[0].url,
  }, null, 2));
} finally {
  if (app) await app.close().catch(() => undefined);
  await fs.rm(tempRoot, { recursive: true, force: true });
}
