
const { app, BrowserWindow, shell, ipcMain, dialog, powerSaveBlocker, utilityProcess, session, safeStorage, Menu, Tray } = require('electron');
// Windows' native window-occlusion tracking has a known Chromium/Electron bug
// where it can wrongly decide this window is occluded (e.g. after a
// minimize/restore or GPU process hiccup) and the renderer stops submitting
// frames to the compositor: the window stays solid black and unresponsive to
// repaint even though its renderer process is alive and responsive. Must be
// set before app is ready.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
// A minimized window must keep running timers and network calls: long render batches depend on it.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
// Isolated profiles keep packaged recovery/release checks away from a user's live Studio data.
if (process.env.STUDIO_USER_DATA_DIR) {
  app.setPath('userData', require('path').resolve(process.env.STUDIO_USER_DATA_DIR));
}
// A second main process cannot safely share Chromium's settings database.
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}
let studioWindow = null;
let revealStudio = () => {};
// Every renderer-facing IPC handler, including handlers registered by modules,
// must originate from the Studio main frame. Helper and provider windows are untrusted.
require('./ipc-sender-guard').installIpcSenderGuard(ipcMain, () => studioWindow?.webContents, (sender) => Boolean(runHost?.isWorker(sender)));
app.on('second-instance', () => {
  if (!studioWindow || studioWindow.isDestroyed()) return createWindow();
  revealStudio();
  if (studioWindow.isMinimized()) studioWindow.restore();
  studioWindow.show();
  studioWindow.focus();
});
const path = require('path');
const fs = require('fs/promises');
const fsSync = require('fs');

// Lightweight, always-on diagnostics log so a renderer crash/hang is
// diagnosable after the fact even when the app was launched by double-click
// (no attached console to read console.error from).
const diagnosticsLogPath = path.join(app.getPath('userData'), 'diagnostics.log');
require('./diagnostics-log').rotateIfLarge(diagnosticsLogPath);
const { captureHangStack } = require('./hang-stack');
const writeDiagnostics = (line) => {
  try {
    fsSync.appendFileSync(diagnosticsLogPath, `[${new Date().toISOString()}] ${line}\n`);
  } catch {
    // Best-effort only; never let logging itself crash the app.
  }
};
const logProcessMetrics = (tag) => {
  try {
    const metrics = app.getAppMetrics().map((m) => {
      const mb = (bytes) => (typeof bytes === 'number' ? `${Math.round(bytes / 1024 / 1024)}MB` : 'n/a');
      return `pid=${m.pid} type=${m.type} cpu=${m.cpu?.percentCPUUsage?.toFixed(1) ?? 'n/a'}% workingSet=${mb(m.memory?.workingSetSize ? m.memory.workingSetSize * 1024 : undefined)} privateBytes=${mb(m.memory?.privateBytes ? m.memory.privateBytes * 1024 : undefined)}`;
    });
    writeDiagnostics(`${tag} metrics:\n  ${metrics.join('\n  ')}`);
  } catch (err) {
    writeDiagnostics(`${tag} metrics: failed to collect (${err?.message || err})`);
  }
};
const { pathToFileURL } = require('url');
const { watchPageLoad } = require('./page-load-watch');
const { writeProjectAssetIfChanged } = require('./project-asset-writer');
const { downloadWebPicture } = require('./web-picture');
const { copyProjectAsset } = require('./project-asset-copy');
const {
  PROJECT_FILE_NAME,
  parseProjectJsonAsync,
  projectFilePath,
  projectBackupFilePath,
  writeProjectJsonAtomic,
  loadProjectJsonWithRecovery,
} = require('./project-file-recovery');
const { shutdownJsonWorker } = require('./json-worker-pool');
const comfyLaunchApproval = require('./comfyui-launch-approval');
const { createCodeGate } = require('./code-run-approval');
const { sensitiveReadReason } = require('./sensitive-paths');
const { createSecretStore } = require('./secret-store');
const { listProjectSnapshots, readProjectSnapshot, snapshotProjectText } = require('./project-history');
const { resolveProjectPath, toFileUrl } = require('./projectPaths');
const { createQuitCoordinator } = require('./quitCoordinator');
const { createDevServerLoader } = require('./dev-server-loader');
const { unsafeToTrashReason, knownFolders, foreignEntries } = require('./trash-guard');
const { duplicateProjectFolder } = require('./project-duplicate');
const { createRecentProjectsStore } = require('./recent-projects-store');
const { redactSecrets } = require('./redactSecrets');
const { spawn } = require('child_process');
const { renderTimeline, prepareVideoProxy, resolveSourcePath, ffmpegBinaryPath } = require('./ffmpeg-handler');
const { removeOldProxyFiles } = require('./proxy-remake');
const { finishNodeVideos, cancelNodeFinish } = require('./nodes-finishing');
const { registerFxBakeIpc } = require('./fx-bake');
const { registerOfxIpc } = require('./ofx/registerOfxIpc');
const { registerMediaBrowseIpc } = require('./media-browse');
const {
  ensureAudioMasteringEnvironment,
  probeAudioMasteringEnvironment,
  runAudioMasteringProcess,
} = require('./audio-mastering-runtime');
const {
  ensureMatcheringEnvironment,
  probeMatcheringEnvironment,
  runAudioRemasterProcess,
} = require('./audio-remaster-runtime');
const {
  probeCorridorKeyEnvironment,
  runCorridorKeyProcess,
  setupCorridorKeyEnvironment,
} = require('./corridor-key-runtime');
const {
  probeSurfaceMapEnvironment,
  runSurfaceMapProcess,
  setupSurfaceMapEnvironment,
} = require('./surface-map-runtime');
const fontList = require('font-list');
const midjourneyAgent = require('./midjourney-agent');
const localAgents = require('./local-agents');
const localOnly = require('./local-only');
const { withProjectId } = require('./project-id');
const { createRunHost } = require('./run-host');
const { createRunClose } = require('./run-close');
const studioMcp = require('./studio-mcp-server');
const agentConnect = require('./agent-connect');
const localAi = require('./local-ai');
const { setKeySource, startSecureNetworkProxy, setApprovedHosts, addApprovedHost, listApprovedHosts, isAllowedHost, normalizeApprovedHost } = require('./secure-network-proxy');
const { safeExternalUrl, isStudioNavigation } = require('./navigation-guard');
let secureNetworkProxy = null;

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
  try { writeDiagnostics(`uncaughtException: ${error && error.stack ? error.stack : String(error)}`); } catch { /* ignore */ }
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
  try { writeDiagnostics(`unhandledRejection: ${reason && reason.stack ? reason.stack : String(reason)}`); } catch { /* ignore */ }
});

const PROJECT_FOLDERS = [
  'media/images',
  'media/images/references',
  'media/images/avatars',
  'media/images/storyboards',
  'media/videos',
  'media/videos/storyboards',
  'media/audio',
  'scripts',
  'exports',
];

const ensureProjectFolders = async (rootPath) => {
  await Promise.all(
    PROJECT_FOLDERS.map((folder) => fs.mkdir(path.join(rootPath, folder), { recursive: true }))
  );
};

// Background runs (plan 109). A run window is the same app, hidden, working on the project as it was when the run started.
let runHost = null;
const fromRunWindow = (event) => Boolean(runHost && runHost.isWorker(event.sender));
const createWorkerWindow = (runId) => {
  const win = new BrowserWindow({
    show: false, width: 1400, height: 900,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true, backgroundThrottling: false },
  });
  const url = new URL(studioWindow.webContents.getURL());
  url.search = `?run=${runId}`;
  url.hash = '';
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  void win.loadURL(url.toString()).catch((error) => writeDiagnostics(`run window: ${error.message}`));
  return win;
};

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0f1115', // Match --app-bg so resizes never flash a foreign colour
    // macOS: hide the title bar and let the toolbar host the traffic lights (Finder/Xcode style).
    ...(process.platform === 'darwin'
      ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 18 } }
      : {}),
    // Window/taskbar icon (Windows/Linux; macOS uses the bundle icon). public/ is copied to dist/ by Vite.
    // Windows draws the taskbar button from this: a multi-size .ico is the format it handles reliably.
    icon: path.join(__dirname, app.isPackaged ? '../dist' : '../public', process.platform === 'win32' ? 'app-icon.ico' : 'app-icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      // Audit F-002: stated outright. Electron already sandboxes a renderer without Node integration; the preload only uses contextBridge, ipcRenderer and webUtils, which a sandboxed preload may use.
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      // Agents (Claude Code, Codex) drive the editor while it sits minimized behind their own
      // window. With throttling on, a minimized editor stopped answering tool calls altogether:
      // every call sat until the 15-minute timeout, and resumed the moment the window was restored.
      backgroundThrottling: false,
    },
  });

  // Remove the default menu bar for a cinematic look
  studioWindow = win;

  // Ask the renderer to save before the window actually closes; see quitCoordinator.js.
  const quitCoordinator = createQuitCoordinator({
    requestSave: () => win.webContents.send('app:beforeClose'),
    performClose: () => { if (!win.isDestroyed()) win.close(); },
  });
  ipcMain.removeAllListeners('app:readyToClose');
  ipcMain.on('app:readyToClose', () => quitCoordinator.confirmReady());
  // A long save, or a question to the user, holds the timeout: see quitCoordinator.js.
  ipcMain.removeAllListeners('app:stillClosing');
  ipcMain.on('app:stillClosing', () => quitCoordinator.keepWaiting());
  ipcMain.removeAllListeners('app:closeCancelled');
  // Runs still working: ask whether they go on behind a tray icon (plan 109).
  const runClose = createRunClose({
    busy: () => Boolean(runHost?.engine.busy()),
    ask: async () => {
      const { response } = await dialog.showMessageBox(win, {
        type: 'question', buttons: ['Keep running in the background', 'Quit', 'Cancel'], defaultId: 0, cancelId: 2, noLink: true,
        message: 'Runs are still working.',
        detail: 'Keep them running behind an icon near the clock, or quit. After quitting they show as interrupted, and nothing more is sent until you resume them.',
      });
      return ['keep', 'quit', 'cancel'][response] || 'cancel';
    },
    hide: () => win.hide(),
    show: () => { if (!win.isDestroyed()) { win.show(); win.focus(); } },
    close: () => { if (!win.isDestroyed()) win.close(); },
    makeTray: ({ open, quit }) => {
      const tray = new Tray(path.join(__dirname, app.isPackaged ? '../dist' : '../public', process.platform === 'win32' ? 'app-icon.ico' : 'app-icon.png'));
      tray.setToolTip('Video editor: runs are working');
      tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Open the editor', click: open }, { label: 'Quit', click: quit }]));
      tray.on('click', open);
      return tray;
    },
  });
  revealStudio = runClose.reveal;
  ipcMain.on('app:closeCancelled', () => { runClose.reset(); quitCoordinator.cancel(); });
  ipcMain.removeHandler('app:askClose');
  ipcMain.handle('app:askClose', async (_event, { message, detail }) => {
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Save', 'Close anyway', 'Cancel'], defaultId: 0, cancelId: 2, noLink: true,
      message: String(message || ''), detail: String(detail || ''),
    });
    return ['save', 'close', 'cancel'][response] || 'cancel';
  });
  win.on('close', (event) => {
    if (runClose.intercept() || !quitCoordinator.requestClose()) event.preventDefault();
  });

  win.on('closed', () => {
    studioWindow = null;
    // Hidden helper windows must not keep the Windows/Linux app and its
    // settings database alive after the studio window is closed.
    if (process.platform !== 'darwin') app.quit();
  });
  win.setMenuBarVisibility(false);
  // The default menu keeps Ctrl+W (close the window) and Ctrl+R (reload) active while hidden, which drops work (audit F-0047).
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'toggleDevTools' }, { role: 'togglefullscreen' }] },
  ]));

  // If the renderer process dies (crash, OOM-kill, etc.) Electron leaves the
  // BrowserWindow on screen with no content process feeding it frames, which
  // looks like a solid black, totally unresponsive window. Detect that and
  // recover instead of leaving the user with a dead window (project state is
  // autosaved to disk, so a reload is safe).
  let crashDialogOpen = false;
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error(`Renderer process gone (reason: ${details.reason}, exitCode: ${details.exitCode}).`);
    writeDiagnostics(`render-process-gone reason=${details.reason} exitCode=${details.exitCode}`);
    logProcessMetrics('render-process-gone (post-crash)');
    if (win.isDestroyed()) return;
    // A renderer that crashes again right after a reload (a crash loop) must
    // not stack a second native dialog on top of the first - that left the
    // window in a broken, frameless, fully black state with no way to
    // recover short of killing the process.
    if (crashDialogOpen) return;
    crashDialogOpen = true;
    dialog
      .showMessageBox(win, {
        type: 'error',
        title: 'AI Video Production Editor',
        message: 'The editor stopped responding and had to recover.',
        detail: `Reason: ${details.reason}. Your project autosaves to disk, so recent work should be safe. Reload the editor now?`,
        buttons: ['Reload', 'Quit'],
        defaultId: 0,
        cancelId: 0,
      })
      .then(({ response }) => {
        crashDialogOpen = false;
        if (win.isDestroyed()) return;
        if (response === 1) {
          app.quit();
          return;
        }
        win.reload();
      })
      .catch(() => {
        crashDialogOpen = false;
      });
  });

  let unresponsiveDialogOpen = false;
  win.on('unresponsive', () => {
    writeDiagnostics('window unresponsive');
    logProcessMetrics('unresponsive');
    captureHangStack(win.webContents, writeDiagnostics).catch(() => {});
    if (unresponsiveDialogOpen || win.isDestroyed()) return;
    unresponsiveDialogOpen = true;
    dialog
      .showMessageBox(win, {
        type: 'warning',
        title: 'AI Video Production Editor',
        message: 'The editor is not responding.',
        detail: 'It may still recover on its own. You can keep waiting or reload now; your project autosaves to disk.',
        buttons: ['Keep waiting', 'Reload'],
        defaultId: 0,
        cancelId: 0,
      })
      .then(({ response }) => {
        unresponsiveDialogOpen = false;
        if (response === 1 && !win.isDestroyed()) win.reload();
      })
      .catch(() => {
        unresponsiveDialogOpen = false;
      });
  });
  win.on('responsive', () => {
    unresponsiveDialogOpen = false;
  });

  // Renderer console warnings/errors in the moments before a crash (e.g. an
  // uncaught exception or an OOM warning from Chromium) are otherwise lost
  // with the dead renderer. Keep a rolling tail of them on disk.
  const LEVEL_NAMES = ['verbose', 'info', 'warning', 'error'];
  win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level < 2) return; // only warnings (2) and errors (3)
    writeDiagnostics(`renderer console ${LEVEL_NAMES[level] || level}: ${redactSecrets(message)} (${sourceId}:${line})`);
  });

  // Sample process memory periodically so a crash can be correlated against
  // a memory climb (e.g. during heavy generation/autosave) rather than only
  // seeing the single data point at the moment of death.
  const metricsInterval = setInterval(() => logProcessMetrics('periodic'), 60_000);
  win.on('closed', () => clearInterval(metricsInterval));

  win.webContents.session.setPermissionRequestHandler((contents, permission, callback, details) => {
    const fromStudio = contents === win.webContents;
    const audioOnly = permission === 'media' && Array.isArray(details.mediaTypes)
      && details.mediaTypes.length > 0 && details.mediaTypes.every((type) => type === 'audio');
    callback(fromStudio && (audioOnly || permission === 'clipboard-sanitized-write'));
  });

  const resetZoom = () => {
    if (win.isDestroyed()) return;
    win.webContents.setZoomFactor(1);
    win.webContents.setZoomLevel(0);
  };

  // Prevent accidental pinch-zoom from leaving the UI huge.
  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
  win.webContents.on('zoom-changed', resetZoom);

  // Ctrl +, - and 0 are left to the pages, which have their own zoom with them (audit F-0427): the application menu has
  // no zoom items, so the window itself does not zoom. A pinch is still stopped.
  win.webContents.on('before-input-event', (event, input) => {
    const isPinchGesture =
      input.type === 'gesturePinchBegin' ||
      input.type === 'gesturePinchUpdate' ||
      input.type === 'gesturePinchEnd';

    if (isPinchGesture) {
      event.preventDefault();
      resetZoom();
    }
  });

  // In production, load the built index.html
  // In development, load the Vite dev server
  const isDev = !app.isPackaged && process.env.STUDIO_PACKAGED_TEST !== '1';

  const devServerCandidates = [
    process.env.ELECTRON_START_URL,
    process.env.VITE_DEV_SERVER_URL,
    'http://localhost:5173/studio.html',
    'http://127.0.0.1:5173/studio.html',
    'http://localhost:5174/studio.html',
    'http://127.0.0.1:5174/studio.html',
  ].filter(Boolean);

  const showDevServerHelp = () => {
    const message = `
      <html>
        <body style="background:#0b0f19;color:#e5e7eb;font-family:system-ui;padding:24px;">
          <h2>Dev server not reachable</h2>
          <p>Electron is still trying and opens the editor as soon as the Vite dev server answers.</p>
          <p>If it does not:</p>
          <ul>
            <li>Run <code>npm run electron:dev</code> (recommended)</li>
            <li>Or start Vite on port 5173</li>
          </ul>
        </body>
      </html>
    `;
    return win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(message)}`);
  };

  if (isDev) {
    const devServer = createDevServerLoader({ win, urls: devServerCandidates, showHelp: showDevServerHelp });
    // A load that fails later (a reload while the dev server restarts) starts the tries again. -3 is a load that
    // another one replaced, which is not a failure.
    win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3 || devServer.isLoading()) return;
      console.error(`did-fail-load (${errorCode}) ${errorDescription} for ${validatedURL}`);
      void devServer.load();
    });
    void devServer.load();
    win.webContents.openDevTools(); // Open DevTools to see errors
  } else {
    // A failed load is tried again and a slow one is written to the log (APP-567).
    const stopWatching = watchPageLoad({
      webContents: win.webContents,
      load: () => (win.isDestroyed() ? undefined : win.loadFile(path.join(__dirname, '../dist/studio.html'))),
      log: writeDiagnostics,
    });
    win.on('closed', stopWatching);
  }

  win.webContents.on('did-finish-load', resetZoom);
  win.on('focus', resetZoom);

  win.webContents.on('will-navigate', (event, url) => {
    if (isStudioNavigation(url, win.webContents.getURL())) return;
    event.preventDefault();
    const external = safeExternalUrl(url);
    if (external) void shell.openExternal(external);
  });

  // External links belong in the system browser; never create a second privileged window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    const external = safeExternalUrl(url);
    if (external) void shell.openExternal(external);
    return { action: 'deny' };
  });
}

// A new project created without an explicit folder (e.g. by the agent) had nowhere to
// autosave to until the user picked one, so a crash before that pick lost all of its
// work. This gives it a real folder on disk right away.
ipcMain.handle('project:defaultProjectsRoot', async () => path.join(app.getPath('documents'), 'AI Video Projects'));

ipcMain.handle('project:selectFolder', async () => {
  if (process.env.STUDIO_PACKAGED_TEST === '1' && process.env.STUDIO_TEST_PROJECT_FOLDER) {
    return path.resolve(process.env.STUDIO_TEST_PROJECT_FOLDER);
  }
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory', 'createDirectory'],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle('project:selectFile', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [
      { name: 'Project Files', extensions: ['json'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
});

ipcMain.handle('project:probe', async (_event, { folderPath }) => {
  // A project that only has its backup left is still a project: it can be recovered, and must not be written over.
  const exists = fsSync.existsSync(projectFilePath(folderPath)) || fsSync.existsSync(projectBackupFilePath(folderPath));
  return { exists };
});

ipcMain.handle('project:init', async (_event, { folderPath }) => {
  localAgents.noteProjectFolder(folderPath);
  await ensureProjectFolders(folderPath);
  return { ok: true };
});

ipcMain.handle('project:save', async (event, { folderPath, project, assets, expect }) => {
  // A run window never writes the project: its results reach it through the editor window.
  if (fromRunWindow(event)) return { ok: true, missing: [] };
  localAgents.noteProjectFolder(folderPath);
  await ensureProjectFolders(folderPath);

  if (Array.isArray(assets)) {
    for (const asset of assets) {
      const targetPath = resolveProjectPath(folderPath, asset.relativePath);
      await assertNotSensitivePath(targetPath);
      if (asset.copyFrom) {
        await assertNotSensitivePath(asset.copyFrom);
        if (await copyProjectAsset(asset.copyFrom, targetPath) === 'missing') writeDiagnostics(`save: source file missing for ${asset.relativePath}`);
        continue;
      }
      await writeProjectAssetIfChanged(targetPath, asset.data, asset.encoding || 'utf8');
    }
  }

  await writeProjectJsonAtomic(folderPath, withProjectId(projectFilePath(folderPath), project));
  // Files the project points at that this save did not write: say which are no longer there.
  const missing = [];
  for (const relativePath of Array.isArray(expect) ? expect : []) {
    try { await fs.access(resolveProjectPath(folderPath, relativePath)); } catch { missing.push(relativePath); }
  }
  return { ok: true, missing };
});

ipcMain.handle('project:downloadPicture', async (_event, { url }) => {
  const { bytes, mime } = await downloadWebPicture(String(url || ''));
  return { data: bytes, mime };
});

// API keys and cloud tokens, encrypted with the OS credential store (see secret-store.js). The page loads them once at start.
let secretStore = null;
const secrets = () => {
  if (!secretStore) secretStore = createSecretStore({ safeStorage, filePath: path.join(app.getPath('userData'), 'secrets.json') });
  return secretStore;
};
ipcMain.handle('secrets:available', async () => secrets().available());
// managedActive is set once at start-up, so the page cannot switch managed mode off and then read the keys in the same run.
ipcMain.handle('secrets:loadAll', async () => keyInjection.secretsForPage(secrets().loadAll(), managedActive));
ipcMain.handle('secrets:set', async (event, { name, value }) => { if (fromRunWindow(event) || keyInjection.isPlaceholder(value)) return { ok: true }; secrets().set(name, value); if (typeof refreshManagedCache === 'function') refreshManagedCache(); return { ok: true }; });
ipcMain.handle('secrets:remove', async (event, { name }) => { if (fromRunWindow(event)) return { ok: true }; secrets().remove(name); if (typeof refreshManagedCache === 'function') refreshManagedCache(); return { ok: true }; });
ipcMain.handle('secrets:migrate', async (event, { secrets: entries }) => { if (fromRunWindow(event)) return 0; const stored = secrets().migrate(Object.fromEntries(Object.entries(entries ?? {}).filter(([, value]) => !keyInjection.isPlaceholder(value)))); if (typeof refreshManagedCache === 'function') refreshManagedCache(); return stored; });

// Managed keys (key-injection.js): opt-in, takes effect after a restart. The page then holds a placeholder and this process swaps in the key.
const keyInjection = require('./key-injection');
const managedModePath = () => path.join(app.getPath('userData'), 'managed-keys.json');
let managedSecretCache = null;
let managedActive = false;
const managedSecret = (name) => {
  if (!managedSecretCache) managedSecretCache = secrets().loadAll();
  return managedSecretCache[name];
};
const refreshManagedCache = () => { managedSecretCache = null; };
ipcMain.handle('secrets:managedInfo', async () => ({ enabled: keyInjection.readMode(managedModePath()) && secrets().available(), requested: keyInjection.readMode(managedModePath()), names: keyInjection.managedNames(), placeholder: keyInjection.PLACEHOLDER }));
const confirmManagedOff = async () => {
  const options = {
    type: 'warning', buttons: ['Keep keys out of the page', 'Turn it off'], defaultId: 0, cancelId: 0, noLink: true,
    title: 'Turn off managed keys?', message: 'Turn off "Keep provider keys out of the page"?',
    detail: 'After the next restart the page can read your provider keys again. If you did not ask for this, keep it on.',
  };
  const answer = await (studioWindow && !studioWindow.isDestroyed() ? dialog.showMessageBox(studioWindow, options) : dialog.showMessageBox(options));
  return answer.response === 1;
};
ipcMain.handle('secrets:setManaged', async (event, { enabled }) => { if (fromRunWindow(event)) throw new Error('Managed key settings cannot be changed from a background run window.'); return keyInjection.changeMode({ filePath: managedModePath(), enabled: enabled === true, active: managedActive, confirm: confirmManagedOff }); });
ipcMain.on('secrets:changed', () => refreshManagedCache());
const startKeyInjection = () => {
  if (!keyInjection.readMode(managedModePath()) || !secrets().available()) return;
  // Every https request of the page goes through the local request bridge (secure-network-proxy.js), which swaps the placeholder for the key.
  setKeySource(managedSecret);
  managedActive = true;
  writeDiagnostics('managed keys on');
};

// Media health (see project-media.js): what is unused, what is missing, what is a copy; cleanup moves files to <project>/.trash and can be undone.
const projectMedia = require('./project-media');
const readSavedProject = async (folderPath) => JSON.parse(await fs.readFile(projectFilePath(folderPath), 'utf8'));
ipcMain.handle('project:mediaScan', async (_event, { folderPath }) => projectMedia.scanProjectMedia(folderPath, await readSavedProject(folderPath)));
ipcMain.handle('project:mediaCleanup', async (_event, { folderPath, paths }) => projectMedia.moveMediaToTrash(folderPath, Array.isArray(paths) ? paths.map(String) : [], await readSavedProject(folderPath)));
ipcMain.handle('project:mediaTrashList', async (_event, { folderPath }) => projectMedia.listTrash(folderPath));
ipcMain.handle('project:mediaRestore', async (_event, { folderPath, stamp }) => projectMedia.restoreFromTrash(folderPath, String(stamp)));
ipcMain.handle('project:mediaRelinkSearch', async (_event, { folderPath, searchFolder }) => {
  let root = typeof searchFolder === 'string' && searchFolder ? searchFolder : null;
  if (!root) {
    const picked = await dialog.showOpenDialog({ title: 'Folder to search for the missing files', properties: ['openDirectory'] });
    if (picked.canceled || !picked.filePaths.length) return { cancelled: true, matches: [] };
    root = picked.filePaths[0];
  }
  const report = await projectMedia.scanProjectMedia(folderPath, await readSavedProject(folderPath));
  return { cancelled: false, searchFolder: root, matches: await projectMedia.findRelinkCandidates(root, report.missing) };
});
ipcMain.handle('project:mediaRelinkApply', async (_event, { folderPath, pairs }) => {
  const done = [];
  const failed = [];
  for (const pair of Array.isArray(pairs) ? pairs : []) {
    try { done.push(await projectMedia.relinkFile(folderPath, String(pair.path), String(pair.found))); } catch (error) { failed.push({ path: String(pair.path), error: error instanceof Error ? error.message : String(error) }); }
  }
  return { done, failed };
});

// Restorable history of project.json (see project-history.js). Reads and writes only inside the project folder.
ipcMain.handle('project:historyList', async (_event, { folderPath }) => listProjectSnapshots(folderPath));

ipcMain.handle('project:historySnapshot', async (event, { folderPath, reason, minIntervalMs }) => {
  if (fromRunWindow(event)) return { ok: true, snapshot: null };
  const raw = await fs.readFile(projectFilePath(folderPath), 'utf8');
  await parseProjectJsonAsync(raw, PROJECT_FILE_NAME);
  const entry = await snapshotProjectText(folderPath, raw, { reason: typeof reason === 'string' ? reason : 'manual', minIntervalMs: Math.max(0, Math.min(Number(minIntervalMs) || 0, 24 * 60 * 60 * 1000)) });
  return { ok: true, snapshot: entry };
});

ipcMain.handle('project:historyRestore', async (_event, { folderPath, file }) => {
  const raw = await readProjectSnapshot(folderPath, file);
  const restored = await parseProjectJsonAsync(raw, String(file));
  // Keep what is there now, so a restore can itself be undone.
  try {
    const current = await fs.readFile(projectFilePath(folderPath), 'utf8');
    await parseProjectJsonAsync(current, PROJECT_FILE_NAME);
    await snapshotProjectText(folderPath, current, { reason: 'before-restore' });
  } catch {
    // A missing or damaged current file has nothing worth keeping; the backup copy still exists.
  }
  await writeProjectJsonAtomic(folderPath, withProjectId(projectFilePath(folderPath), restored));
  return { ok: true };
});

ipcMain.handle('project:load', async (event, { folderPath, listing }) => {
  // Reading another project to list its pictures does not make it the agents' folder (audit F-0465).
  if (!listing) localAgents.noteProjectFolder(folderPath);
  const snapshot = runHost?.snapshotFor(event.sender);
  const { project, recovery } = snapshot && path.resolve(snapshot.folderPath) === path.resolve(folderPath)
    ? { project: JSON.parse(await fs.readFile(snapshot.file, 'utf8')), recovery: null }
    : await loadProjectJsonWithRecovery(folderPath);

  const mediaItems = (project.mediaItems || []).map((item) => ({
    ...item,
    url: item.path ? toFileUrl(folderPath, item.path) : '',
  }));

  const references = (project.references || []).map((ref) => ({
    ...ref,
    imageUrl: ref.imagePath ? toFileUrl(folderPath, ref.imagePath) : null,
  }));

  const storyBible = project.storyBible
    ? {
      ...project.storyBible,
      posterUrl: project.storyBible.posterUrl && !/^https?:|^data:|^file:/.test(project.storyBible.posterUrl)
        ? toFileUrl(folderPath, project.storyBible.posterUrl)
        : project.storyBible.posterUrl,
    }
    : project.storyBible;

  return {
    project: {
      ...project,
      storyBible,
      mediaItems,
      references,
    },
    recoveredFromBackup: Boolean(recovery),
    recovery,
  };
});

ipcMain.handle('project:stat', async (_event, { folderPath }) => {
  try {
    const stats = await fs.stat(projectFilePath(folderPath));
    return { exists: true, mtimeMs: stats.mtimeMs, size: stats.size };
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { exists: false };
    }
    throw error;
  }
});

ipcMain.handle('project:readProjectFile', async (_event, { folderPath, relativePath }) => {
  const targetPath = resolveProjectPath(folderPath, relativePath);
  await assertNotSensitivePath(targetPath);
  try {
    const data = await fs.readFile(targetPath);
    return data;
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
});

ipcMain.handle('project:writeProjectFile', async (_event, { folderPath, relativePath, data, encoding }) => {
  const targetPath = resolveProjectPath(folderPath, relativePath);
  await assertNotSensitivePath(targetPath);
  const normalizedRelativePath = String(relativePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const resolvedEncoding = encoding || 'utf8';
  if (normalizedRelativePath === PROJECT_FILE_NAME && resolvedEncoding === 'utf8' && typeof data === 'string') {
    const parsedProject = await parseProjectJsonAsync(data, PROJECT_FILE_NAME);
    await writeProjectJsonAtomic(folderPath, parsedProject);
    return { ok: true };
  }
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, data, resolvedEncoding);
  return { ok: true };
});

// A file on disk is copied into the project here: a large video read into the page can't be turned into text (audit F-0036).
ipcMain.handle('project:copyProjectFile', async (_event, { folderPath, relativePath, sourcePath }) => {
  const targetPath = resolveProjectPath(folderPath, relativePath);
  await assertNotSensitivePath(targetPath);
  await assertNotSensitivePath(sourcePath);
  if (await copyProjectAsset(sourcePath, targetPath) === 'missing') throw new Error('The file to copy was not found.');
  return { ok: true };
});

ipcMain.handle('project:deleteProjectFile', async (_event, { folderPath, relativePath }) => {
  const targetPath = resolveProjectPath(folderPath, relativePath);
  await assertNotSensitivePath(targetPath);
  try {
    await fs.unlink(targetPath);
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { ok: true };
    }
    throw error;
  }
  return { ok: true };
});

ipcMain.handle('project:trashFolder', async (event, { folderPath }) => {
  if (!folderPath || typeof folderPath !== 'string') {
    throw new Error('A project folder path is required.');
  }
  // A remembered project folder that is simply gone already (moved/deleted
  // outside the app) isn't an error - there's nothing to trash, so say so
  // distinctly and let the caller drop the stale entry instead of refusing.
  try {
    await fs.access(folderPath);
  } catch {
    return { ok: true, alreadyGone: true };
  }
  // A project can sit in a broad folder (a drive, the home folder, the folder the editor is
  // installed in). Removing that "project" would take everything else in it along.
  const unsafe = unsafeToTrashReason(folderPath, [
    { path: process.execPath, label: 'the editor itself' },
    { path: app.getAppPath(), label: 'the editor itself' },
    { path: app.getPath('userData'), label: "the editor's own data" },
    { path: app.getPath('home'), label: 'your user folder' },
    ...knownFolders(app),
  ]);
  if (unsafe) throw new Error(unsafe);
  // Sanity-check it's actually a project folder before trashing it - this is
  // a destructive action triggered from a list of remembered paths, so a
  // stale/corrupted entry must never end up deleting an unrelated directory.
  try {
    await fs.access(path.join(folderPath, PROJECT_FILE_NAME));
  } catch {
    throw new Error('That folder does not look like a project (no project.json found).');
  }
  // Other files in the folder would be moved along with the project: say which, and ask.
  const others = foreignEntries(await fs.readdir(folderPath), PROJECT_FOLDERS);
  if (others.length) {
    const answer = await dialog.showMessageBox(BrowserWindow.fromWebContents(event.sender), {
      type: 'warning', buttons: ['Cancel', 'Move everything'], defaultId: 0, cancelId: 0, noLink: true,
      title: 'Other files in this folder',
      message: 'This folder also holds files that are not part of the project. They would be moved with it.',
      detail: `${others.slice(0, 12).join('\n')}${others.length > 12 ? `\nand ${others.length - 12} more` : ''}`,
    });
    if (answer.response !== 1) throw new Error('Nothing was deleted. Use "Remove from list" to keep the files.');
  }
  // shell.trashItem() is documented to use the OS recycle bin, but verified
  // (2026-11-16) to sometimes delete the folder outright on this platform
  // without erroring - the item never showed up in the Recycle Bin afterward.
  // Move it into our own recovery folder instead, which we fully control and
  // can guarantee is recoverable regardless of OS/shell trash quirks.
  const trashRoot = path.join(app.getPath('userData'), 'DeletedProjects');
  await fs.mkdir(trashRoot, { recursive: true });
  const baseName = path.basename(folderPath.replace(/[/\\]+$/, ''));
  const destination = path.join(trashRoot, `${baseName}-${Date.now()}`);
  try {
    await fs.rename(folderPath, destination);
  } catch (error) {
    if (error && error.code === 'EXDEV') {
      // Cross-device (different drive) - rename can't move it atomically.
      await fs.cp(folderPath, destination, { recursive: true });
      await fs.rm(folderPath, { recursive: true, force: true });
    } else {
      throw error;
    }
  }
  return { ok: true, movedTo: destination };
});

// A fast, read-only summary of a project's progress for list/table views that
// show several projects at once - reads project.json directly and checks the
// raw imagePath/videoPath fields rather than going through the full
// loadProjectFromFolder path (which resolves every asset to a file:// URL and
// builds media maps - unnecessary work when all a table row needs is counts).
ipcMain.handle('project:statSummary', async (_event, { folderPath }) => {
  let raw;
  try {
    raw = await fs.readFile(path.join(folderPath, PROJECT_FILE_NAME), 'utf8');
  } catch {
    return null;
  }
  let data;
  try {
    data = await parseProjectJsonAsync(raw, PROJECT_FILE_NAME);
  } catch {
    return null;
  }
  const hasValue = (value) => typeof value === 'string' && value.trim().length > 0;
  const shots = (data.projectHub && Array.isArray(data.projectHub.shotPrompts)) ? data.projectHub.shotPrompts : [];
  const shotsFramed = shots.filter((shot) => hasValue(shot && shot.imagePath)).length;
  const shotsFilmed = shots.filter((shot) => hasValue(shot && shot.videoPath)).length;
  const references = Array.isArray(data.references) ? data.references : [];
  const referencesWithImage = references.filter((reference) => hasValue(reference && reference.imagePath)).length;
  const timelineClipsCount = Array.isArray(data.timelineClips) ? data.timelineClips.length : 0;
  // Cheap yes/no facts for the Series timeline (plan 108). A fact that cannot be read cheaply is left out, so the page shows 'unknown', never 'not started'.
  const bible = data.storyBible && typeof data.storyBible === 'object' ? data.storyBible : null;
  const world = bible && bible.worldbuilding && typeof bible.worldbuilding === 'object' ? bible.worldbuilding : null;
  const hasScript = bible ? hasValue(bible.script) : undefined;
  const hasWorld = world ? ['mapRegions', 'factions', 'environments', 'glossary'].some((key) => Array.isArray(world[key]) && world[key].length > 0) : undefined;
  // The usage ledger in groups (plan 108 follow-up). Entries carry units, not prices, and this process cannot import the app's price code,
  // so the page prices the groups with the project's own rates. Failed and cancelled attempts stay separate: their charge is not known.
  const ledger = data.usageLedger && Array.isArray(data.usageLedger.entries) ? data.usageLedger.entries : [];
  const groupMap = new Map();
  for (const entry of ledger) {
    if (!entry || typeof entry !== 'object') continue;
    const units = Number(entry.units);
    const key = [entry.provider, entry.model || '', entry.kind, entry.unitLabel, entry.outcome || ''].join('|');
    const group = groupMap.get(key) || { provider: String(entry.provider || ''), model: entry.model ? String(entry.model) : undefined, kind: String(entry.kind || ''), unitLabel: String(entry.unitLabel || ''), outcome: entry.outcome ? String(entry.outcome) : undefined, units: 0, count: 0 };
    group.units += Number.isFinite(units) ? units : 0;
    group.count += 1;
    groupMap.set(key, group);
  }
  const costRates = data.costSettings && Array.isArray(data.costSettings.rates) && data.costSettings.rates.length ? data.costSettings.rates : null;
  return {
    usageGroups: Array.from(groupMap.values()),
    costRates,
    hasScript,
    hasWorld,
    shotsTotal: shots.length,
    shotsFramed,
    shotsFilmed,
    referencesTotal: references.length,
    referencesWithImage,
    timelineClipsCount,
    savedAt: data.savedAt || null,
  };
});

// Renames a project that isn't necessarily the one currently open (e.g. from
// a projects list) by patching its stored title directly on disk, so the new
// name survives the next time it's opened - a rename that only touched the
// renderer's recent-projects cache would get silently overwritten the next
// time that project loads and re-derives its display name from this file.
ipcMain.handle('project:renameProject', async (_event, { folderPath, name }) => {
  const trimmedName = String(name || '').trim();
  if (!trimmedName) {
    throw new Error('A project name is required.');
  }
  const targetPath = path.join(folderPath, PROJECT_FILE_NAME);
  let raw;
  try {
    raw = await fs.readFile(targetPath, 'utf8');
  } catch {
    throw new Error('That project could not be found on disk.');
  }
  const data = await parseProjectJsonAsync(raw, PROJECT_FILE_NAME);
  data.name = trimmedName;
  if (data.storyBible && typeof data.storyBible === 'object') {
    data.storyBible.title = trimmedName;
  }
  await writeProjectJsonAtomic(folderPath, data);
  return { ok: true };
});

// Makes a full copy of a project folder next to the original (audit A-014). The same guard as "delete files too"
// keeps a broad folder (a drive, the home folder, the editor's own folder) from being copied by mistake.
ipcMain.handle('project:duplicateProject', async (_event, { folderPath }) => {
  if (!folderPath || typeof folderPath !== 'string') throw new Error('A project folder path is required.');
  const unsafe = unsafeToTrashReason(folderPath, [
    { path: process.execPath, label: 'the editor itself' },
    { path: app.getAppPath(), label: 'the editor itself' },
    { path: app.getPath('userData'), label: "the editor's own data" },
    { path: app.getPath('home'), label: 'your user folder' },
  ]);
  if (unsafe) throw new Error('This project folder holds more than a project (a whole drive, your user folder or the editor itself), so it is not copied.');
  return duplicateProjectFolder(folderPath, {
    readProject: async (folder) => parseProjectJsonAsync(await fs.readFile(path.join(folder, PROJECT_FILE_NAME), 'utf8'), PROJECT_FILE_NAME),
    // A copy is another project: it gets its own id on its first save.
    writeProject: (folder, data) => writeProjectJsonAtomic(folder, { ...data, projectId: undefined }),
  });
});

// A second copy of the recent-projects list in the editor's data folder (audit A-015), for when the page's own copy is lost.
const recentProjectsStore = createRecentProjectsStore({ dir: app.getPath('userData') });
ipcMain.handle('project:readRecentProjects', () => recentProjectsStore.read());
ipcMain.handle('project:writeRecentProjects', async (event, { projects }) => (fromRunWindow(event) ? { ok: true, count: 0 } : { ok: true, count: await recentProjectsStore.write(projects) }));

ipcMain.handle('project:statPath', async (_event, { folderPath, relativePath }) => {
  const targetPath = resolveProjectPath(folderPath, relativePath);
  try {
    const stats = await fs.stat(targetPath);
    return { exists: true, mtimeMs: stats.mtimeMs, size: stats.size };
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return { exists: false };
    }
    throw error;
  }
});

// The page may ask for any media file the user keeps anywhere, so this refuses places that hold secrets instead of
// listing places that hold media (see sensitive-paths.js). Checked before and after resolving symlinks.
const assertNotSensitivePath = async (filePath) => {
  const context = { home: app.getPath('home'), userData: app.getPath('userData') };
  const candidates = [filePath];
  try {
    candidates.push(await fs.realpath(filePath));
  } catch {
    // Missing file: look where its nearest existing folder really is, so a linked folder cannot hide the place.
    let parent = path.dirname(filePath);
    while (parent !== path.dirname(parent)) {
      try { candidates.push(path.join(await fs.realpath(parent), path.relative(parent, filePath))); break; } catch { parent = path.dirname(parent); }
    }
  }
  for (const candidate of candidates) {
    const reason = sensitiveReadReason(candidate, context);
    if (reason) throw new Error(`That file cannot be read from the editor: ${reason}`);
  }
};

ipcMain.handle('project:readFile', async (_event, { filePath }) => {
  await assertNotSensitivePath(filePath);
  const data = await fs.readFile(filePath);
  return data;
});

ipcMain.handle('project:prepareVideoForEditing', async (_event, { filePath, fileName, reuseOnly, alsoFrom, remake }) => {
  await assertNotSensitivePath(filePath);
  const cacheRoot = path.join(app.getPath('userData'), 'media-cache', 'video-proxies');
  const sourcePath = path.resolve(filePath);
  const otherFiles = [];
  if (reuseOnly === true && Array.isArray(alsoFrom)) {
    for (const entry of alsoFrom.slice(0, 4)) {
      if (typeof entry !== 'string' || !entry) continue;
      try { await assertNotSensitivePath(entry); otherFiles.push(entry); } catch { /* not looked at */ }
    }
  }
  const sourceInfo = await prepareVideoProxy({
    sourcePath,
    cacheRoot,
    fileName,
    reuseOnly: reuseOnly === true,
    alsoFrom: otherFiles,
    remake: remake === true && reuseOnly !== true,
  });
  const proxyPath = sourceInfo.proxyPath;

  return {
    ok: true,
    sourcePath,
    sourceUrl: pathToFileURL(sourcePath).toString(),
    proxyPath,
    proxyUrl: proxyPath ? pathToFileURL(proxyPath).toString() : null,
    durationSeconds: typeof sourceInfo.durationSeconds === 'number' ? sourceInfo.durationSeconds : null,
    replaced: Array.isArray(sourceInfo.replaced) ? sourceInfo.replaced : [],
  };
});

// Remake proxies (APP-917): removes the old proxy files once the editor plays the new ones. Only old proxy files in the proxy cache folder
// are touched, and never one in keepPaths (a proxy another media item still plays).
ipcMain.handle('project:removeOldVideoProxies', async (_event, { paths, keepPaths } = {}) => {
  const cacheRoot = path.join(app.getPath('userData'), 'media-cache', 'video-proxies');
  return removeOldProxyFiles({ cacheRoot, paths, keepPaths });
});

const batchGuard = require('./batch-guard').createBatchGuard({ powerSaveBlocker });
const { stripAudioFromProjectFile, stripAudioFromData } = require('./strip-audio');
ipcMain.handle('media:stripAudioData', async (_event, { data, mimeType } = {}) => {
  try { return await stripAudioFromData({ data, mimeType, ffmpegPath: ffmpegBinaryPath }); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
});
const { cutVideoFromData } = require('./cut-video');
ipcMain.handle('media:cutVideoData', async (_event, { data, mimeType, start, seconds } = {}) => {
  try { return await cutVideoFromData({ data, mimeType, start, seconds, ffmpegPath: ffmpegBinaryPath }); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
});
const { joinClipsFromData } = require('./join-clips');
ipcMain.handle('media:joinClips', async (_event, { clips, seconds, fps, soundFrom } = {}) => {
  try { return await joinClipsFromData({ clips, seconds, fps, soundFrom, ffmpegPath: ffmpegBinaryPath }); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
});
ipcMain.handle('media:stripAudio', async (_event, { folderPath, relativePath } = {}) => {
  try { return await stripAudioFromProjectFile({ folderPath, relativePath, ffmpegPath: ffmpegBinaryPath }); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
});
const { stabilizeProjectVideo } = require('./stabilize-video');
ipcMain.handle('media:stabilize', async (_event, { folderPath, relativePath, strength } = {}) => {
  try { return await stabilizeProjectVideo({ folderPath, relativePath, strength, ffmpegPath: ffmpegBinaryPath }); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
});
const { audioStatsForProjectFile } = require('./audio-stats');
ipcMain.handle('media:audioStats', async (_event, { folderPath, relativePath } = {}) => {
  try { return await audioStatsForProjectFile({ folderPath, relativePath, ffmpegPath: ffmpegBinaryPath }); }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
});
ipcMain.handle('batch:begin', async () => batchGuard.acquire());
ipcMain.handle('batch:end', async () => batchGuard.release());
ipcMain.handle('batch:freeSpace', async (_event, { folderPath } = {}) => batchGuard.freeSpace(folderPath));
app.on('before-quit', () => batchGuard.releaseAll());

ipcMain.handle('project:openFolder', async (_event, { folderPath }) => {
  // shell.openPath on a file would launch it (an .exe, an .app, a script), so only folders are opened.
  try {
    if (!(await fs.stat(folderPath)).isDirectory()) return { ok: false, error: 'Only folders can be opened from here.' };
  } catch {
    return { ok: false, error: 'That folder does not exist.' };
  }
  const result = await shell.openPath(folderPath);
  return { ok: !result, error: result || null };
});

ipcMain.handle('project:listSystemFonts', async () => {
  try {
    const fonts = await fontList.getFonts({ disableQuoting: true });
    return { fonts: Array.isArray(fonts) ? fonts : [] };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { fonts: [], error: reason };
  }
});

registerFxBakeIpc(ipcMain, { getFfmpegPath: () => ffmpegBinaryPath, resolveSourcePath });
require('./edge-tts').registerEdgeTtsIpc(ipcMain);
require('./azure-tts').registerAzureTtsIpc(ipcMain);
require('./windows-tts').registerWindowsTtsIpc(ipcMain);
// Script files (DOCX, PDF, EPUB, TXT) read by path for the script_import_file tool.
require('./script-file').registerScriptFileIpc(ipcMain);
// Local voice (Kokoro through sherpa-onnx, English and Hindi): installed on the user's word, speaks from a worker process.
// The speaker tools (who speaks, does a voice stay the same) install into the same folder, through the same checked install.
const sendLocalModelProgress = (payload) => { if (studioWindow && !studioWindow.isDestroyed()) studioWindow.webContents.send('localVoice:progress', payload); };
const localModelStore = require('./local-models').createModelStore({ userDataPath: app.getPath('userData'), sendProgress: sendLocalModelProgress });
const localWorkerFile = path.join(__dirname, 'local-voice-worker.js');
const localVoice = require('./local-voice').registerLocalVoiceIpc(ipcMain, {
  getUserDataPath: () => app.getPath('userData'),
  store: localModelStore,
  dialog,
  getWindow: () => studioWindow,
  workerFile: localWorkerFile,
  forkWorker: (file) => utilityProcess.fork(file, [], { serviceName: 'Local voice' }),
});
const localSpeaker = require('./local-speaker').registerLocalSpeakerIpc(ipcMain, {
  store: localModelStore,
  workerFile: localWorkerFile,
  forkWorker: (file) => utilityProcess.fork(file, [], { serviceName: 'Local speaker tools' }),
});
const localWhisper = require('./local-whisper').registerLocalWhisperIpc(ipcMain, {
  store: localModelStore,
  workerFile: localWorkerFile,
  forkWorker: (file) => utilityProcess.fork(file, [], { serviceName: 'Local transcription' }),
});
// The offline OCR of scanned PDFs (Tesseract through tesseract.js): its own worker process, the same models folder and checked install.
const localOcr = require('./local-ocr').registerLocalOcrIpc(ipcMain, {
  store: localModelStore,
  workerFile: path.join(__dirname, 'local-ocr-worker.js'),
  forkWorker: (file) => utilityProcess.fork(file, [], { serviceName: 'Local OCR' }),
});
app.on('will-quit', () => { localVoice.stopWorker(); localSpeaker.stopWorker(); localWhisper.stopWorker(); localOcr.stopWorker(); });
require('./custom-voice-server').registerCustomVoiceIpc(ipcMain);
// Native OpenFX host sidecar (native/ofx-host): scan, proxy renders and bakes.
const ofxIpc = registerOfxIpc(ipcMain, { getFfmpegPath: () => ffmpegBinaryPath });
app.on('will-quit', () => ofxIpc.dispose());
// Read-only folder browsing for the Media (import) page.
registerMediaBrowseIpc(ipcMain, { getPath: (name) => app.getPath(name), assertNotSensitivePath });

ipcMain.handle('project:exportVideo', async (event, { folderPath, project, settings }) => {
  // The machine stays awake while a render runs (E-010).
  batchGuard.acquire();
  try {
    const warnings = [];
    // Check delivery (plan 97): what the file check of the finished video found. Warnings only; the export is already saved.
    const findings = [];
    const checkSkipped = [];
    // Lines for the job detail after the export: the video encoder that ran, a setting that was not applied.
    const notices = [];
    const outputPath = await renderTimeline(folderPath, project, settings, (progress) => {
      if (Array.isArray(progress?.notices)) { notices.push(...progress.notices); return; }
      if (Array.isArray(progress?.warnings)) warnings.push(...progress.warnings);
      if (Array.isArray(progress?.findings)) findings.push(...progress.findings);
      if (Array.isArray(progress?.skipped)) checkSkipped.push(...progress.skipped);
      const percent = typeof progress?.percent === 'number' ? progress.percent : 0;
      event.sender.send('export:progress', { ...progress, percent });
    });
    return { ok: true, outputPath, warnings, findings, checkSkipped, notices };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, error: reason };
  } finally {
    batchGuard.release();
  }
});

// Check delivery (plan 97): read a finished video again, for a file exported earlier. Reads the file; changes nothing.
ipcMain.handle('project:checkDelivery', async (_event, { outputPath, fps, loudnessLufs } = {}) => {
  try {
    if (typeof outputPath !== 'string' || !outputPath || !fsSync.existsSync(outputPath)) return { ok: false, error: 'The file is not there any more.' };
    const target = Number(fps);
    const inspected = await require('./export-guard').inspectFinishedFile({
      ffmpegPath: ffmpegBinaryPath,
      outputPath,
      expected: { fps: target > 0 ? target : undefined, loudnessLufs: typeof loudnessLufs === 'number' ? loudnessLufs : null },
    });
    return { ok: true, findings: inspected.findings, skipped: inspected.skipped };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
});

ipcMain.handle('nodes:finishVideos', async (event, payload) => finishNodeVideos(payload, {
  ffmpegPath: ffmpegBinaryPath,
  onProgress: (progress) => event.sender.send('nodes:finishProgress', progress),
}));
ipcMain.handle('nodes:cancelFinish', async (_event, { jobId }) => cancelNodeFinish(jobId));

ipcMain.handle('project:exportStoryboardPdf', async (_event, { folderPath, defaultFileName, html }) => {
  let tempHtmlPath = null;
  let pdfWindow = null;

  try {
    if (!html || typeof html !== 'string') {
      throw new Error('Missing storyboard HTML payload.');
    }

    const safeFileName = String(defaultFileName || 'storyboard.pdf').endsWith('.pdf')
      ? String(defaultFileName || 'storyboard.pdf')
      : `${String(defaultFileName || 'storyboard')}.pdf`;
    const defaultDirectory = folderPath
      ? path.join(folderPath, 'exports')
      : app.getPath('documents');

    await fs.mkdir(defaultDirectory, { recursive: true });

    const saveResult = await dialog.showSaveDialog({
      title: 'Export Storyboard PDF',
      defaultPath: path.join(defaultDirectory, safeFileName),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    });

    if (saveResult.canceled || !saveResult.filePath) {
      return { ok: false, canceled: true };
    }

    const pdfCsp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob: file: https:; style-src 'unsafe-inline'; font-src data: file: https:; script-src 'none'; connect-src 'none'; object-src 'none'; base-uri 'none'">`;
    const isolatedHtml = /<head(?:\s[^>]*)?>/i.test(html)
      ? html.replace(/<head(?:\s[^>]*)?>/i, (head) => `${head}${pdfCsp}`)
      : /<html(?:\s[^>]*)?>/i.test(html)
        ? html.replace(/<html(?:\s[^>]*)?>/i, (root) => `${root}<head>${pdfCsp}</head>`)
        : `<!doctype html><html><head>${pdfCsp}</head><body>${html}</body></html>`;
    tempHtmlPath = path.join(app.getPath('temp'), `storyboard-export-${Date.now()}.html`);
    await fs.writeFile(tempHtmlPath, isolatedHtml, 'utf8');

    pdfWindow = new BrowserWindow({
      show: false,
      width: 1440,
      height: 1024,
      backgroundColor: '#ffffff',
      webPreferences: {
        sandbox: true,
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true,
        partition: 'pdf-export',
      },
    });

    pdfWindow.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    pdfWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    pdfWindow.webContents.on('will-navigate', (event) => event.preventDefault());

    await pdfWindow.loadFile(tempHtmlPath);
    await pdfWindow.webContents.executeJavaScript(`
      Promise.resolve()
        .then(() => document.fonts && document.fonts.ready ? document.fonts.ready.catch(() => undefined) : undefined)
        .then(() => Promise.all(Array.from(document.images || []).map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((resolve) => {
            const finish = () => resolve();
            img.addEventListener('load', finish, { once: true });
            img.addEventListener('error', finish, { once: true });
            setTimeout(finish, 5000);
          });
        })))
        .then(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    `);

    const pdfBuffer = await pdfWindow.webContents.printToPDF({
      landscape: true,
      printBackground: true,
      pageSize: 'A4',
      marginsType: 0,
      preferCSSPageSize: true,
    });

    await fs.writeFile(saveResult.filePath, pdfBuffer);
    return { ok: true, outputPath: saveResult.filePath };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, error: reason };
  } finally {
    if (pdfWindow && !pdfWindow.isDestroyed()) {
      await pdfWindow.webContents.session.clearStorageData().catch(() => undefined);
      pdfWindow.close();
    }
    if (tempHtmlPath) {
      await fs.unlink(tempHtmlPath).catch(() => undefined);
    }
  }
});

ipcMain.handle('audioRemaster:status', async () => {
  return probeMatcheringEnvironment({ verifyImport: true });
});

ipcMain.handle('audioRemaster:setup', async () => {
  return ensureMatcheringEnvironment();
});

ipcMain.handle('audioRemaster:process', async (_event, payload) => {
  return runAudioRemasterProcess(payload);
});

ipcMain.handle('audioMastering:status', async () => {
  return probeAudioMasteringEnvironment({ verifyImport: true });
});

ipcMain.handle('audioMastering:setup', async () => {
  return ensureAudioMasteringEnvironment();
});

ipcMain.handle('audioMastering:process', async (_event, payload) => {
  return runAudioMasteringProcess(payload);
});

let codeGate = null;
const allowCode = (tool, payload, verb, always = false) => {
  if (!codeGate) {
    codeGate = createCodeGate({
      store: comfyLaunchApproval.createApprovalStore(path.join(app.getPath('userData'), 'approved-code-folders.json')),
      ask: async ({ message, detail }) => (await dialog.showMessageBox(studioWindow, { type: 'warning', buttons: ['Allow', 'Refuse'], defaultId: 1, cancelId: 1, noLink: true, title: 'Run code?', message, detail })).response === 0,
    });
  }
  return codeGate({ tool, launch: { command: 'uv', args: [verb], cwd: String(payload?.repoPath || '') }, byAgent: Boolean(payload?.byAgent), always });
};

ipcMain.handle('corridorKey:status', async (_event, payload) => {
  return probeCorridorKeyEnvironment(payload);
});

ipcMain.handle('corridorKey:setup', async (_event, payload) => {
  if (!await allowCode('CorridorKey setup', payload, 'sync', true)) return { ...await probeCorridorKeyEnvironment(payload), ready: false, error: 'Not started: you did not allow it.' };
  return setupCorridorKeyEnvironment(payload);
});

ipcMain.handle('corridorKey:process', async (_event, payload) => {
  if (!await allowCode('CorridorKey', payload, 'run')) throw new Error('Not started: you did not allow it.');
  return runCorridorKeyProcess(payload);
});

// Local coding agents over ACP (see local-agents.js); the editor's tools reach them through studio-mcp-server.js
localAi.register(ipcMain);
ipcMain.handle('localAgents:list', async () => localAgents.list());
// Step 1 of the check of a new CLI (plan 107): is a plain command name on this computer. It only looks; it never runs the tool.
ipcMain.handle('localAgents:probe', async (_event, payload) => {
  const command = payload && typeof payload.command === 'string' ? payload.command : '';
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(command)) return { ok: false, found: false, error: 'That is not a plain command name.' };
  try { const path = require('./agent-binary').findBinary(command); return { ok: true, found: Boolean(path), path: path || null }; } catch (error) { return { ok: false, found: false, error: String(error && error.message || error).slice(0, 200) }; }
});
// Text-only requests go to the CLI named in the payload (Codex unless it says Gemini CLI or Claude Code).
const textAgent = (payload) => (payload && payload.agent === 'gemini-cli' ? require('./gemini-text') : payload && payload.agent === 'claude-code' ? require('./claude-text') : require('./codex-text'));
ipcMain.handle('localAgents:generateText', async (_event, payload) => textAgent(payload).generate(payload));
// A cancel names only the request, so try both CLIs; the one that owns it stops.
ipcMain.handle('localAgents:cancelText', async (_event, payload) => {
  const results = [require('./codex-text').cancel(payload), require('./gemini-text').cancel(payload), require('./claude-text').cancel(payload)];
  return { ok: results.some((result) => result && result.ok) };
});
ipcMain.handle('localAgents:prompt', async (_event, payload) => localAgents.prompt(payload));
ipcMain.handle('localAgents:cancel', async (_event, payload) => localAgents.cancel(payload));
ipcMain.handle('localAgents:stop', async (_event, payload) => localAgents.stop(payload));
ipcMain.handle('localAgents:answerPermission', async (_event, payload) => localAgents.answerPermission(payload));
ipcMain.handle('localAgents:openLogin', async (_event, payload) => localAgents.openLogin(payload));
// Safety (audit F-010): per-session permission policy, approved folders, activity log. The folder to approve is chosen in a native dialog here, never passed in by the page.
ipcMain.handle('localAgents:setPolicy', async (event, payload) => { if (fromRunWindow(event)) throw new Error('Agent permissions cannot be changed from a background run window.'); return localAgents.setPolicy(payload || {}); });
ipcMain.handle('localAgents:roots', async () => localAgents.rootsInfo());
ipcMain.handle('localAgents:addRoot', async (event) => {
  if (fromRunWindow(event)) throw new Error('Approved folders cannot be changed from a background run window.');
  const result = await dialog.showOpenDialog({ title: 'Approve a folder for agents', properties: ['openDirectory'] });
  if (result.canceled || !result.filePaths[0]) return { ok: false, canceled: true };
  return localAgents.addRoot(result.filePaths[0]);
});
ipcMain.handle('localAgents:removeRoot', async (event, payload) => { if (fromRunWindow(event)) throw new Error('Approved folders cannot be changed from a background run window.'); return localAgents.removeRoot(payload && payload.folder); });
ipcMain.handle('localAgents:activity', async (_event, payload) => localAgents.getActivity(payload || {}));
ipcMain.handle('localAgents:activityText', async () => localAgents.getActivityText());
// External agents (Claude Code, Codex, Claude Desktop, scripts) reach the same tools over MCP / REST.
agentConnect.register(ipcMain);
require('./look-library').register({ ipcMain, app });
require('./word-rules').register({ ipcMain, app });
require('./store-copy').register({ ipcMain, app });
require('./analysis-tools').register({ ipcMain, dialog, BrowserWindow, ffmpegPath: ffmpegBinaryPath, assertNotSensitivePath });
require('./pacing-measure').register({ ipcMain, ffmpegPath: ffmpegBinaryPath, assertNotSensitivePath });
require('./brand-kits').register({ ipcMain, app, dialog, BrowserWindow });
require('./publish-files').register({ ipcMain, dialog, resolveProjectPath, assertNotSensitivePath })
require('./trend-fetch').register({ ipcMain })
require('./publish-accounts').register({ ipcMain, app, shell, safeStorage, http: require('http') })
require('./youtube-upload').register({ ipcMain, app, dialog, BrowserWindow, safeStorage, assertNotSensitivePath });
require('./reel-ipc').registerReelIpc({ ipcMain, app, dialog, BrowserWindow });
require('./promo-ipc').registerPromoIpc({ ipcMain, app, dialog, BrowserWindow });
require('./explainer-ipc').registerExplainerIpc({ ipcMain, app, dialog, BrowserWindow });
require('./stickman-ipc').registerStickmanIpc({ ipcMain, app, dialog, BrowserWindow });
require('./explainer-drafts').register({ ipcMain, app });
require('./clipping-ipc').register({ ipcMain, app, dialog, BrowserWindow, ffmpegPath: ffmpegBinaryPath, assertNotSensitivePath });
require('./stock-video').register({ ipcMain, app, BrowserWindow });
require('./moment-edit').register({ ipcMain, ffmpegPath: ffmpegBinaryPath });
require('./caption-fonts-ipc').registerCaptionFontsIpc({ ipcMain });
require('./playback-cache').registerPlaybackCacheIpc({ ipcMain, getDir: () => path.join(app.getPath('userData'), 'playback-cache'), render: { batchGuard, ffmpegPath: ffmpegBinaryPath } });
require('./site-reader').register({ ipcMain });
require('./site-capture').register({ ipcMain, BrowserWindow, session });
require('./voice-history').register({ ipcMain, app });

// Jeff: the Midjourney browser agent (see midjourney-agent.js)
ipcMain.handle('midjourney:status', async (_event, payload) => midjourneyAgent.status(payload || {}));
ipcMain.handle('midjourney:connect', async () => midjourneyAgent.connect());
ipcMain.handle('midjourney:disconnect', async () => midjourneyAgent.disconnect());
ipcMain.handle('midjourney:toggleWindow', async (_event, payload) => midjourneyAgent.toggleWindow(Boolean(payload && payload.show)));
ipcMain.handle('midjourney:generate', async (_event, payload) => midjourneyAgent.generate(payload));
ipcMain.handle('midjourney:cancel', async (_event, payload) => midjourneyAgent.cancel(payload || {}));
ipcMain.handle('midjourney:setOptions', async (_event, payload) => midjourneyAgent.setOptions(payload || {}));
ipcMain.handle('midjourney:listJobs', async () => midjourneyAgent.listJobs());
midjourneyAgent.onEvent((event) => {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send('midjourney:event', event);
  }
});

ipcMain.handle('surfaceMaps:status', async (_event, payload) => {
  return probeSurfaceMapEnvironment(payload);
});

ipcMain.handle('surfaceMaps:setup', async (_event, payload) => {
  if (!await allowCode('surface map setup', payload, 'sync', true)) return { ...await probeSurfaceMapEnvironment(payload), ready: false, error: 'Not started: you did not allow it.' };
  return setupSurfaceMapEnvironment(payload);
});

ipcMain.handle('surfaceMaps:process', async (_event, payload) => {
  if (!await allowCode('surface map', payload, 'run')) throw new Error('Not started: you did not allow it.');
  return runSurfaceMapProcess(payload);
});



// MCP Integration
const McpClient = require('./mcp-client');
let mcpClient = null;
let comfyProcess = null;
let comfyLastStart = null;
let comfyApprovals = null;
let comfyLogs = [];
const COMFY_LOG_LIMIT = 500;

const pushComfyLog = (line) => {
  if (!line) return;
  const trimmed = line.toString().trim();
  if (!trimmed) return;
  trimmed.split(/\r?\n/).forEach((entry) => {
    if (!entry) return;
    comfyLogs.push(`${new Date().toISOString()} ${entry}`);
  });
  if (comfyLogs.length > COMFY_LOG_LIMIT) {
    comfyLogs = comfyLogs.slice(comfyLogs.length - COMFY_LOG_LIMIT);
  }
};

ipcMain.handle('mcp:init', async () => {
  if (!mcpClient) {
    mcpClient = new McpClient();
    try {
      await mcpClient.start();
      return { ok: true };
    } catch (e) {
      console.error("Failed to start MCP client:", e);
      mcpClient = null;
      return { ok: false, error: e.message };
    }
  }
  return { ok: true };
});

ipcMain.handle('mcp:listTools', async () => {
  if (!mcpClient) return { tools: [] };
  try {
    const result = await mcpClient.listTools();
    return result;
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('mcp:callTool', async (_event, { name, args }) => {
  if (!mcpClient) return { error: "MCP Client not initialized" };
  try {
    const result = await mcpClient.callTool(name, args);
    return result;
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('mcp:listResources', async () => {
  if (!mcpClient) return { resources: [] };
  try {
    const result = await mcpClient.listResources();
    return result;
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('mcp:readResource', async (_event, { uri }) => {
  if (!mcpClient) return { error: "MCP Client not initialized" };
  try {
    const result = await mcpClient.readResource(uri);
    return result;
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('comfyui:start', async (event, { command, args, cwd }) => {
  if (fromRunWindow(event)) {
    return { error: 'ComfyUI cannot be started from a background run window.' };
  }
  if (comfyProcess && !comfyProcess.killed) {
    return { ok: true, pid: comfyProcess.pid, running: true };
  }
  const launchProblem = comfyLaunchApproval.validateLaunch({ command, args, cwd });
  if (launchProblem) {
    return { error: launchProblem };
  }
  try {
    // The launch line can come from a project file or an agent, so the user allows the exact line once (native dialog).
    if (!comfyApprovals) comfyApprovals = comfyLaunchApproval.createApprovalStore(path.join(app.getPath('userData'), 'comfyui-approved-launch.json'));
    if (!comfyApprovals.isApproved({ command, args, cwd })) {
      const answer = await dialog.showMessageBox(studioWindow, {
        type: 'warning',
        buttons: ['Allow and start', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        title: 'Start ComfyUI?',
        message: 'The editor wants to run this program on your computer.',
        detail: `${comfyLaunchApproval.describeLaunch({ command, args, cwd })}\n\nOnly allow it if you set this up yourself. It stays allowed until you change the command.`,
      });
      if (answer.response !== 0) return { error: 'Not started: the command was not allowed.' };
      comfyApprovals.approve({ command, args, cwd });
    }
    // command/args/cwd are the user's own ComfyUI launch settings, but they can also arrive via
    // image_gen_set (an MCP tool) or from a shared/opened project's saved settings — shell: true
    // would hand them to cmd.exe/sh, so any of the three containing a shell metacharacter
    // (&&, |, ;, backticks, $(...)) runs as an arbitrary extra command, not just launches
    // ComfyUI. spawn() without a shell still resolves a bare command name via PATH, so this
    // does not change the legitimate "run python main.py" use.
    const child = spawn(command, args || [], {
      cwd: cwd || undefined,
      windowsHide: true,
    });
    comfyProcess = child;
    comfyLastStart = { command, args, cwd };
    if (child.stdout) {
      child.stdout.on('data', (data) => {
        const text = data.toString();
        console.log(`[ComfyUI] ${text}`);
        pushComfyLog(text);
      });
    }
    if (child.stderr) {
      child.stderr.on('data', (data) => {
        const text = data.toString();
        console.error(`[ComfyUI] ${text}`);
        pushComfyLog(text);
      });
    }
    child.on('exit', () => {
      if (comfyProcess === child) comfyProcess = null;
    });
    const spawnResult = await new Promise((resolve) => {
      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      child.once('spawn', () => done({ ok: true, pid: child.pid, running: true }));
      child.on('error', (err) => {
        const message = err && err.message ? err.message : String(err);
        console.error(`[ComfyUI] Failed to run process: ${message}`);
        pushComfyLog(`[ComfyUI error] ${message}\n`);
        if (comfyProcess === child) comfyProcess = null;
        done({ error: message });
      });
    });
    return spawnResult;
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('comfyui:stop', async () => {
  if (!comfyProcess || comfyProcess.killed) {
    return { ok: true, running: false };
  }
  try {
    comfyProcess.kill('SIGTERM');
    comfyProcess = null;
    return { ok: true, running: false };
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('comfyui:status', async () => {
  if (comfyProcess && !comfyProcess.killed) {
    return { running: true, pid: comfyProcess.pid, lastStart: comfyLastStart };
  }
  return { running: false, lastStart: comfyLastStart };
});

ipcMain.handle('comfyui:getLogs', async () => {
  return { lines: comfyLogs };
});

ipcMain.handle('comfyui:clearLogs', async () => {
  comfyLogs = [];
  return { ok: true };
});

ipcMain.handle('networkProxy:config', (event) => {
  const trustedFrame = (studioWindow && event.sender === studioWindow.webContents && event.senderFrame === studioWindow.webContents.mainFrame)
    || (fromRunWindow(event) && event.senderFrame === event.sender.mainFrame);
  if (!trustedFrame || !secureNetworkProxy) {
    throw new Error('Desktop request bridge is unavailable to this frame.');
  }
  return { origin: secureNetworkProxy.origin, token: secureNetworkProxy.token };
});

// Custom endpoints (plan 49, APP-280): a model API on a host that is not in the built-in list needs
// the user's approval. The question is asked here, in a native dialog, so the page cannot approve
// a host for itself. The approved hosts are saved and only HTTPS and public addresses ever pass.
const approvedHostsPath = () => path.join(app.getPath('userData'), 'approved-api-hosts.json');
const loadApprovedHosts = () => {
  try {
    const parsed = JSON.parse(fsSync.readFileSync(approvedHostsPath(), 'utf8'));
    setApprovedHosts(Array.isArray(parsed?.hosts) ? parsed.hosts : []);
  } catch {
    setApprovedHosts([]);
  }
};
const saveApprovedHosts = () => {
  try {
    fsSync.writeFileSync(approvedHostsPath(), JSON.stringify({ version: 1, hosts: listApprovedHosts() }, null, 2), 'utf8');
  } catch (error) {
    console.warn('[network] could not save approved hosts', error);
  }
};
const fromStudioFrame = (event) => Boolean(studioWindow && event.sender === studioWindow.webContents && event.senderFrame === studioWindow.webContents.mainFrame);

ipcMain.handle('networkProxy:approvedHosts', (event) => {
  if (!fromStudioFrame(event) && !fromRunWindow(event)) throw new Error('Desktop request bridge is unavailable to this frame.');
  return { hosts: listApprovedHosts() };
});

ipcMain.handle('networkProxy:approveHost', async (event, payload) => {
  if (!fromStudioFrame(event)) throw new Error('Desktop request bridge is unavailable to this frame.');
  const host = normalizeApprovedHost(payload?.host);
  if (!host) return { ok: false, error: 'That is not a valid host name. Use a name like api.example.com, without https:// or a path.' };
  if (isAllowedHost(host)) return { ok: true, host, alreadyAllowed: true };
  const label = String(payload?.label || '').replace(/[\u0000-\u001f]+/g, ' ').slice(0, 60);
  const answer = await dialog.showMessageBox(studioWindow, {
    type: 'question',
    buttons: ['Allow', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    title: 'Allow a model API host',
    message: `Allow the editor to send requests, including your API key, to ${host}?`,
    detail: `${label ? 'Endpoint: ' + label + ' - ' : ''}Only HTTPS requests to public addresses are allowed. The host stays allowed until you remove it in Models.`,
  });
  if (answer.response !== 0) return { ok: false, error: 'Not allowed.' };
  addApprovedHost(host);
  saveApprovedHosts();
  return { ok: true, host };
});

ipcMain.handle('networkProxy:removeHost', (event, payload) => {
  if (!fromStudioFrame(event)) throw new Error('Desktop request bridge is unavailable to this frame.');
  const host = normalizeApprovedHost(payload?.host);
  const next = listApprovedHosts().filter((item) => item !== host);
  setApprovedHosts(next);
  saveApprovedHosts();
  return { ok: true, hosts: listApprovedHosts() };
});

app.whenReady().then(async () => {
  writeDiagnostics(`app ready (version ${app.getVersion()}, electron ${process.versions.electron}, platform ${process.platform})`);
  // Before anything can go online.
  localOnly.install({ app, ipcMain, session });
  loadApprovedHosts();
  startKeyInjection();
  try {
    secureNetworkProxy = await startSecureNetworkProxy();
  } catch (error) {
    writeDiagnostics(`secureNetworkProxy failed to start: ${error && error.stack ? error.stack : String(error)}`);
  }
  createWindow();
  runHost = createRunHost({ app, ipcMain, createWorkerWindow, editorWindow: () => studioWindow, projectFile: projectFilePath, log: writeDiagnostics });
  runHost.recover();
  studioMcp.start().catch((error) => console.warn('[studio-mcp] could not start', error));

  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().some((window) => window.isVisible())) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  app.isQuittingForReal = true;
  midjourneyAgent.dispose();
  localAgents.dispose();
  localAi.dispose();
});

app.on('will-quit', () => {
  if (secureNetworkProxy) void secureNetworkProxy.close();
  if (mcpClient) {
    mcpClient.stop();
  }
  if (comfyProcess && !comfyProcess.killed) {
    comfyProcess.kill('SIGTERM');
    comfyProcess = null;
  }
  shutdownJsonWorker();
});
