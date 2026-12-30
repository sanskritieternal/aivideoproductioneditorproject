const fs = require('fs/promises');
const path = require('path');
const { parseProjectJson } = require('./json-validate');
const { parseInWorker, stringifyAndWriteInWorker } = require('./json-worker-pool');
const { snapshotProjectText, DEFAULT_MIN_INTERVAL_MS } = require('./project-history');

const PROJECT_FILE_NAME = 'project.json';
const PROJECT_FILE_BACKUP_NAME = 'project.backup.json';
const PROJECT_FILE_TEMP_NAME = 'project.json.tmp';

const projectFilePath = (rootPath) => path.join(rootPath, PROJECT_FILE_NAME);
const projectBackupFilePath = (rootPath) => path.join(rootPath, PROJECT_FILE_BACKUP_NAME);
const projectTempFilePath = (rootPath) => path.join(rootPath, PROJECT_FILE_TEMP_NAME);

// A large project.json's JSON.parse/stringify is itself a single blocking call that
// setImmediate yields can't interrupt mid-call - see docs/bug-report-2026-11-13-veo-studio-
// session.md item 1. Doing the actual parse/stringify in a worker thread keeps that CPU work
// off the main process event loop; if the worker is unavailable or errors (including on a
// genuinely invalid file, which re-throws identically on the main thread), fall back to
// parsing/stringifying here so a dead worker never breaks loading or saving a project.
const parseProjectJsonAsync = async (raw, sourceLabel = PROJECT_FILE_NAME) => {
  try {
    return await parseInWorker(raw, sourceLabel);
  } catch (workerError) {
    if (workerError instanceof Error && workerError.message.startsWith(`Invalid JSON in ${sourceLabel}`)) throw workerError;
    console.warn(`[project-file-recovery] JSON worker parse of ${sourceLabel} failed (${workerError instanceof Error ? workerError.message : workerError}); parsing on the main thread instead.`);
    return parseProjectJson(raw, sourceLabel);
  }
};

const writeJsonFileAsync = async (filePath, value) => {
  try {
    await stringifyAndWriteInWorker(value, filePath);
  } catch (workerError) {
    console.warn(`[project-file-recovery] JSON worker write of ${filePath} failed (${workerError instanceof Error ? workerError.message : workerError}); writing on the main thread instead.`);
    await fs.writeFile(filePath, JSON.stringify(value, null, 2), 'utf8');
  }
};

const safeUnlink = async (targetPath) => {
  try {
    await fs.unlink(targetPath);
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error;
  }
};

const readValidFile = async (targetPath, label) => {
  const raw = await fs.readFile(targetPath, 'utf8');
  return { raw, project: await parseProjectJsonAsync(raw, label) };
};

// Yielding between heavy JSON.stringify/parse passes lets other pending IPC handlers
// (status polls, unrelated tool calls) run on the main process event loop instead of
// queuing behind one long uninterrupted synchronous stretch while a large project saves.
const yieldToEventLoop = () => new Promise((resolve) => setImmediate(resolve));

// The new file is renamed over the old one, so there is no moment with neither. Only if Windows refuses (the file
// is held by a scanner) is the old one removed first.
const moveOver = async (from, to) => {
  try {
    await fs.rename(from, to);
  } catch (error) {
    if (!['EPERM', 'EACCES', 'EEXIST', 'EBUSY'].includes(error && error.code)) throw error;
    await fs.rm(to, { force: true });
    await fs.rename(from, to);
  }
};

const writeTextAtomic = async (targetPath, payload, tempSuffix) => {
  const tempPath = `${targetPath}.${tempSuffix}.tmp`;
  try {
    await fs.writeFile(tempPath, payload, 'utf8');
    await yieldToEventLoop();
    await parseProjectJsonAsync(await fs.readFile(tempPath, 'utf8'), path.basename(tempPath));
    await moveOver(tempPath, targetPath);
  } finally {
    await safeUnlink(tempPath).catch(() => undefined);
  }
};

// Same tmp-write/validate/rename atomicity as writeTextAtomic, but starting from the
// in-memory project object rather than an already-stringified string, so the stringify
// itself also runs through writeJsonFileAsync's worker thread instead of the main one.
const writeValueAtomic = async (targetPath, value, tempSuffix) => {
  const tempPath = `${targetPath}.${tempSuffix}.tmp`;
  try {
    await writeJsonFileAsync(tempPath, value);
    await yieldToEventLoop();
    await parseProjectJsonAsync(await fs.readFile(tempPath, 'utf8'), path.basename(tempPath));
    await moveOver(tempPath, targetPath);
  } finally {
    await safeUnlink(tempPath).catch(() => undefined);
  }
};

/**
 * Saves a project while retaining the last known-good primary as the backup.
 * A damaged primary never replaces an already valid backup.
 */
const writeProjectJsonNow = async (rootPath, project) => {
  const tempPath = projectTempFilePath(rootPath);
  const primaryPath = projectFilePath(rootPath);
  const backupPath = projectBackupFilePath(rootPath);

  try {
    await writeJsonFileAsync(tempPath, project);
    await yieldToEventLoop();
    await parseProjectJsonAsync(await fs.readFile(tempPath, 'utf8'), PROJECT_FILE_TEMP_NAME);

    let previousPrimary = null;
    try {
      previousPrimary = await readValidFile(primaryPath, PROJECT_FILE_NAME);
    } catch {
      // Missing or damaged primaries are not allowed to replace a good backup.
    }
    await yieldToEventLoop();
    if (previousPrimary) {
      await writeTextAtomic(backupPath, previousPrimary.raw, 'backup-write');
      // A restorable history beside the single backup: at most one compressed copy per interval, newest few kept.
      // A failure here must never stop the save itself.
      try {
        await snapshotProjectText(rootPath, previousPrimary.raw, { reason: 'auto', minIntervalMs: DEFAULT_MIN_INTERVAL_MS });
      } catch (historyError) {
        console.warn(`[project-file-recovery] history snapshot failed: ${historyError instanceof Error ? historyError.message : historyError}`);
      }
    }

    await moveOver(tempPath, primaryPath);

    // A new project has no previous generation, so seed its recovery copy.
    try {
      await readValidFile(backupPath, PROJECT_FILE_BACKUP_NAME);
    } catch {
      await writeValueAtomic(backupPath, project, 'backup-seed');
    }
  } finally {
    await safeUnlink(tempPath).catch(() => undefined);
  }
};

// One save of a folder at a time: two writers shared the temporary files and could leave no project.json (audit F-0439).
const writing = new Map();
const writeProjectJsonAtomic = (rootPath, project) => {
  const key = path.resolve(rootPath).toLowerCase();
  const run = (writing.get(key) || Promise.resolve()).catch(() => undefined).then(() => writeProjectJsonNow(rootPath, project));
  writing.set(key, run);
  const done = () => { if (writing.get(key) === run) writing.delete(key); };
  run.then(done, done);
  return run;
};

/** Reads only. Recovery never modifies either copy. */
const loadProjectJsonWithRecovery = async (rootPath) => {
  const primaryPath = projectFilePath(rootPath);
  const backupPath = projectBackupFilePath(rootPath);
  try {
    const { project } = await readValidFile(primaryPath, PROJECT_FILE_NAME);
    return { project, recovery: null };
  } catch (primaryError) {
    try {
      const { project } = await readValidFile(backupPath, PROJECT_FILE_BACKUP_NAME);
      return {
        project,
        recovery: {
          source: PROJECT_FILE_BACKUP_NAME,
          primaryError: primaryError instanceof Error ? primaryError.message : String(primaryError),
          readOnlyUntilExplicitSave: true,
        },
      };
    } catch (backupError) {
      const primaryReason = primaryError instanceof Error ? primaryError.message : String(primaryError);
      const backupReason = backupError instanceof Error ? backupError.message : String(backupError);
      throw new Error(`Failed to load project JSON. Primary: ${primaryReason}. Backup: ${backupReason}.`);
    }
  }
};

module.exports = {
  PROJECT_FILE_NAME,
  PROJECT_FILE_BACKUP_NAME,
  PROJECT_FILE_TEMP_NAME,
  projectFilePath,
  projectBackupFilePath,
  projectTempFilePath,
  parseProjectJson,
  parseProjectJsonAsync,
  writeProjectJsonAtomic,
  loadProjectJsonWithRecovery,
};
