// Background runs in the app (plan 109): the hidden window of each run, the messages between the editor, the scheduler and
// those windows, and the copy of the project a run works from. The run window never writes project.json.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { createRunStore } = require('./run-store');
const { createRunEngine } = require('./run-engine');
const { withShotIds } = require('./run-model');

const READY_TIMEOUT_MS = 120_000;
const ASK_TIMEOUT_MS = 10 * 60_000;

const createRunHost = ({ app, ipcMain, createWorkerWindow, editorWindow, projectFile, log = () => {} }) => {
  const store = createRunStore(path.join(app.getPath('userData'), 'runs'));
  const windows = new Map(); // webContents id -> runId
  const waiting = new Map(); // callId -> {resolve, reject, sender}
  let calls = 0;

  const call = (webContents, channel, payload, timeoutMs) => new Promise((resolve, reject) => {
    calls += 1;
    const callId = calls;
    const timer = timeoutMs ? setTimeout(() => { waiting.delete(callId); reject(new Error('No answer in time.')); }, timeoutMs) : null;
    const done = (fn) => (value) => { if (timer) clearTimeout(timer); waiting.delete(callId); fn(value); };
    waiting.set(callId, { resolve: done(resolve), reject: done(reject), sender: webContents.id });
    webContents.send(channel, { callId, ...payload });
  });

  const lost = (senderId, reason) => { for (const entry of [...waiting.values()]) if (entry.sender === senderId) entry.reject(new Error(reason)); };

  const worker = (run) => {
    let win = null;
    let ready = null;
    // The window reads the project as it is when it starts, and keeps that copy.
    const takeSnapshot = () => fs.copyFileSync(projectFile(run.projectPath), path.join(app.getPath('userData'), 'runs', run.runId, 'snapshot.json'));
    const open = () => (ready ||= new Promise((resolve, reject) => {
      if (run.type === 'autonomous') takeSnapshot();
      win = createWorkerWindow(run.runId);
      const id = win.webContents.id;
      windows.set(id, run.runId);
      const timer = setTimeout(() => reject(new Error('The run window did not start.')), READY_TIMEOUT_MS);
      ready = resolve;
      win.webContents.once('did-fail-load', (_event, _code, description) => { clearTimeout(timer); reject(new Error(description)); });
      win.webContents.on('render-process-gone', (_event, details) => lost(id, `The run window stopped (${details.reason}).`));
      win.on('closed', () => { windows.delete(id); lost(id, 'The run window was closed.'); });
      waiting.set(`ready-${id}`, { sender: id, resolve: () => { clearTimeout(timer); waiting.delete(`ready-${id}`); resolve(win); }, reject: (error) => { clearTimeout(timer); reject(error); } });
    }));
    return {
      execute: async (job, { onRequest }) => {
        const target = await open();
        target.webContents.onRequest = onRequest;
        return call(target.webContents, 'runs:execute', { jobId: job.jobId, itemId: job.itemId });
      },
      cancel: (job) => { if (win && !win.isDestroyed()) win.webContents.send('runs:abort', { jobId: job.jobId, itemId: job.itemId }); },
      pause: (job) => { if (win && !win.isDestroyed()) win.webContents.send('runs:pauseRequest', { jobId: job.jobId }); },
      close: () => { if (win && !win.isDestroyed()) win.destroy(); },
    };
  };

  /** A question for the editor window, which holds the spending limits and the open project. */
  const askEditor = async (kind, payload) => {
    const editor = editorWindow();
    if (!editor || editor.isDestroyed()) throw new Error('The editor window is closed.');
    return call(editor.webContents, 'runs:ask', { kind, ...payload }, ASK_TIMEOUT_MS);
  };
  const about = (run) => ({ runId: run.runId, projectId: run.projectId, projectPath: run.projectPath, type: run.type, provider: run.provider });

  const engine = createRunEngine({
    store,
    worker,
    lanes: (kind) => laneCounts[kind] || 1,
    permit: async (run, job) => {
      // A whole-project run is checked at each of its own requests, inside its window.
      if (run.type === 'autonomous') return { ok: true };
      try { return await askEditor('permit', { run: about(run), itemId: job.itemId }); }
      catch (error) { return { ok: false, reason: error.message }; }
    },
    apply: (run, job) => {
      // The folder could hold another project by now.
      if (JSON.parse(fs.readFileSync(projectFile(run.projectPath), 'utf8')).projectId !== run.projectId) throw new Error('This folder now holds a different project.');
      return askEditor('apply', { run: about(run), outputs: job.outputs });
    },
    onChange: (run) => { const editor = editorWindow(); if (editor && !editor.isDestroyed()) editor.webContents.send('runs:changed', run); },
  });
  const laneCounts = { image: 2, video: 1 };

  const fromWorker = (event) => windows.has(event.sender.id);
  const fromEditor = (event) => { const editor = editorWindow(); return Boolean(editor && !editor.isDestroyed() && editor.webContents.id === event.sender.id); };
  const editorOnly = (handler) => (event, payload) => { if (!fromEditor(event)) throw new Error('Only the editor window controls runs.'); return handler(payload || {}); };

  ipcMain.on('runs:workerReady', (event) => waiting.get(`ready-${event.sender.id}`)?.resolve());
  ipcMain.on('runs:answer', (event, { callId, value, error }) => {
    const entry = waiting.get(callId);
    if (!entry || entry.sender !== event.sender.id) return;
    if (error) entry.reject(new Error(error)); else entry.resolve(value);
  });
  const own = (event) => { const run = store.get(windows.get(event.sender.id) || ''); if (!run) throw new Error('This window has no run.'); return run; };
  /** What the run has made so far goes into its project; what the project holds now comes back. */
  ipcMain.handle('runs:publish', async (event, { base, made }) => {
    const run = own(event);
    if (JSON.parse(fs.readFileSync(projectFile(run.projectPath), 'utf8')).projectId !== run.projectId) throw new Error('This folder now holds a different project.');
    const answer = await askEditor('merge', { run: about(run), base, made });
    if (answer.conflicts.length) {
      engine.note(run.runId, (current) => ({ conflicts: [...current.conflicts.filter((entry) => !answer.conflicts.some((next) => next.id === entry.id)), ...answer.conflicts] }));
    }
    // What the run works from, for "keep the run's inputs".
    store.saveFile(run.runId, 'state', made);
    return answer;
  });
  ipcMain.on('runs:progress', (event, { step, changes }) => {
    if (!fromWorker(event)) return;
    engine.note(windows.get(event.sender.id), () => ({ ...(step !== undefined ? { step: String(step) } : {}), ...(changes ? { changes } : {}) }));
  });
  ipcMain.handle('runs:resolve', editorOnly(async ({ runId, conflictId, choice }) => {
    const run = store.get(runId);
    const chosen = run?.conflicts.find((entry) => entry.id === conflictId);
    if (!chosen) return { ok: true };
    if (choice === 'generated') {
      const answer = await askEditor('resolve', { run: about(run), conflict: chosen });
      if (!answer.ok) {
        engine.note(runId, (current) => ({ conflicts: current.conflicts.map((entry) => (entry.id === conflictId ? { ...entry, mine: answer.current } : entry)) }));
        return { ok: false };
      }
    }
    engine.note(runId, (current) => ({ conflicts: current.conflicts.filter((entry) => entry.id !== conflictId) }));
    return { ok: true };
  }));
  ipcMain.on('runs:spent', (event, spent) => {
    const editor = editorWindow();
    const run = store.get(windows.get(event.sender.id) || '');
    if (run?.type !== 'autonomous') return;
    if (typeof run.options?.runBudget === 'number') engine.note(run.runId, (current) => ({ options: { ...current.options, runBudget: Math.max(0, current.options.runBudget - (Number(spent?.cost) || 0)) } }));
    if (editor && !editor.isDestroyed()) editor.webContents.send('runs:spent', { ...spent, projectPath: run.projectPath });
  });
  ipcMain.on('runs:request', (event, request) => { if (fromWorker(event)) event.sender.onRequest?.(request); });
  ipcMain.handle('runs:workerInfo', async (event) => {
    const runId = windows.get(event.sender.id);
    const run = runId && store.get(runId);
    if (!run) throw new Error('This window has no run.');
    const session = run.type === 'autonomous' ? await askEditor('session', { run: about(run) }).catch(() => null) : null;
    return { ...about(run), session, options: run.options, state: store.readFile(runId, 'state'), jobs: run.jobs.map((job) => ({ jobId: job.jobId, itemId: job.itemId, outputs: job.outputs })) };
  });

  ipcMain.handle('runs:start', editorOnly(({ projectPath: asked, projectName, type, items, provider, options }) => {
    // Saved settings are kept under the folder's own spelling, so the run uses that one.
    const projectPath = path.resolve(asked);
    let text = fs.readFileSync(projectFile(projectPath), 'utf8');
    let project = JSON.parse(text);
    // A project not saved since ids were added gets its own now, and so does a shot written without one.
    const named = withShotIds(project, () => crypto.randomUUID().replace(/-/g, '').slice(0, 16));
    if (!project.projectId || named) {
      project = named || project;
      project = { ...project, projectId: project.projectId || crypto.randomUUID() };
      text = JSON.stringify(project, null, 2);
      fs.writeFileSync(projectFile(projectPath), text);
    }
    const { projectId } = project;
    const run = engine.start({ projectId, projectPath, projectName, type, items, provider, options });
    fs.writeFileSync(path.join(app.getPath('userData'), 'runs', run.runId, 'snapshot.json'), text);
    return run;
  }));
  ipcMain.handle('runs:list', editorOnly(() => engine.list()));
  ipcMain.handle('runs:control', editorOnly(({ action, runId, options }) => {
    if (!['pause', 'resume', 'cancel', 'cancelJob', 'retry', 'remove', 'prioritize'].includes(action)) throw new Error('Unknown action.');
    return engine[action](runId, options);
  }));
  ipcMain.on('runs:lanes', (event, counts) => {
    if (!fromEditor(event)) return;
    for (const kind of ['image', 'video']) if (Number.isInteger(counts?.[kind])) laneCounts[kind] = Math.max(1, Math.min(10, counts[kind]));
    // The editor window is up: give it anything it has not taken yet.
    void engine.applyPending().then(() => engine.tick());
  });

  return {
    engine,
    isWorker: (webContents) => windows.has(webContents.id),
    /** The project as it was when the run of this window started. */
    snapshotFor: (webContents) => {
      const runId = windows.get(webContents.id);
      const run = runId && store.get(runId);
      return run ? { folderPath: run.projectPath, file: path.join(app.getPath('userData'), 'runs', runId, 'snapshot.json') } : null;
    },
    recover: () => { try { store.recover(); } catch (error) { log(`runs: recovery failed ${error.message}`); } },
  };
};

module.exports = { createRunHost };
