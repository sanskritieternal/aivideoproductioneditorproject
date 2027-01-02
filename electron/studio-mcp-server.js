// The editor's own tools as a local server for agents such as Claude Code, Codex and
// Claude Desktop. Two front doors share one tool registry:
//   - MCP (Streamable HTTP, JSON responses) at /mcp
//   - a plain REST API at /api (GET /api/tools, POST /api/tools/<name>, GET /api/health)
// Tool calls are forwarded to the renderer over IPC, where the implementations live next
// to React state, so every change an agent makes shows up in the open editor at once.
//
// The server listens on 127.0.0.1 only, on a stable port, and requires a bearer token.
// Port and token are written to ~/.ai-video-production-editor/studio-connect.json so the
// stdio bridge (studio-mcp-stdio.js) and setup helpers can find them.

const http = require('http');
const { pickToolTarget } = require('./tool-target');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { app, ipcMain, BrowserWindow } = require('electron');

const DEFAULT_PORT = 47820;
const CALL_TIMEOUT_MS = 15 * 60 * 1000;
const TOOL_WAIT_MS = 10 * 1000;
const STILL_STARTING = 'The editor is still starting and its tools are not ready yet. Nothing was run; try again in a few seconds.';
// STUDIO_CONNECT_FILE moves the connection file (the bridge reads the same variable), so a second
// editor started for testing does not replace the file the user's own sessions are reading.
const DISCOVERY_FILE = process.env.STUDIO_CONNECT_FILE || path.join(os.homedir(), '.ai-video-production-editor', 'studio-connect.json');
const DISCOVERY_DIR = path.dirname(DISCOVERY_FILE);

let server = null;
let port = 0;
let token = null;
let tools = [];
let callSeq = 0;
const pendingCalls = new Map();
const toolWaiters = new Set();
const activity = [];
/** MCP session id → the client's own name from initialize (claude-code, codex-mcp-client, claude-ai …). */
const sessions = new Map();

const CLIENT_LABELS = [
  [/claude[-_ ]?code|claude-agent/i, 'Claude Code'],
  [/codex/i, 'Codex'],
  [/claude/i, 'Claude'],
  [/cursor/i, 'Cursor'],
];
const labelForClient = (name) => {
  if (!name) return 'Agent';
  const match = CLIENT_LABELS.find(([pattern]) => pattern.test(name));
  return match ? match[1] : name;
};

// The renderer that registered the tools is the one that can run them. Calls go to it by
// identity, not to "a visible window": a minimized editor is not visible, and the call then
// went to whichever window happened to be first and was never answered.
let toolHost = null;
ipcMain.handle('studioTools:register', (_event, list) => {
  toolHost = _event.sender;
  const first = tools.length === 0;
  tools = Array.isArray(list) ? list : [];
  // The first start of a new install can take a minute or more (APP-420); the log says how long it was.
  if (first && tools.length) console.log(`[studio-mcp] ${tools.length} tools ready ${Math.round(process.uptime())} s after start`);
  for (const resolve of toolWaiters) resolve();
  toolWaiters.clear();
  return { ok: true, count: tools.length };
});

ipcMain.on('studioTools:result', (_event, { callId, result, error }) => {
  const pending = pendingCalls.get(callId);
  if (!pending) return;
  pendingCalls.delete(callId);
  clearTimeout(pending.timer);
  if (error) pending.reject(new Error(error));
  else pending.resolve(result);
});

/** Wait briefly for the renderer to publish its tools (agents often connect while the app is still loading). */
const waitForTools = () => (tools.length > 0
  ? Promise.resolve()
  : new Promise((resolve) => {
    const timer = setTimeout(() => { toolWaiters.delete(done); resolve(); }, TOOL_WAIT_MS);
    const done = () => { clearTimeout(timer); resolve(); };
    toolWaiters.add(done);
  }));

const MEDIA_PATH_KEY = /^(file|image|video|audio|sketch|mask|frame|startFrame|endFrame)Path$/;
const FOLDER_KEY = /^(folder|directory|projectFolder|outputFolder)(Path)?$/;
const expandHome = (value) => path.resolve(value.replace(/^~(?=$|\/)/, os.homedir()));

const { sensitiveReadReason } = require('./sensitive-paths');

/** Local media files become file:// URLs; sensitive paths are blocked; folders get ~ expanded. */
const resolveFileArgs = (args) => {
  if (!args || typeof args !== 'object') return args || {};
  const out = Array.isArray(args) ? [...args] : { ...args };
  for (const [key, value] of Object.entries(out)) {
    if (typeof value === 'string' && value && MEDIA_PATH_KEY.test(key) && !/^(https?|data|file|blob):/i.test(value)) {
      const absolute = expandHome(value);
      if (!fs.existsSync(absolute)) throw new Error(`File not found: ${absolute}`);
      let real = absolute;
      try { real = fs.realpathSync(absolute); } catch { /* fall back to absolute */ }
      const reason = sensitiveReadReason(real, { home: os.homedir(), platform: process.platform });
      if (reason) throw new Error(reason);
      out[key] = pathToFileURL(absolute).href;
    } else if (typeof value === 'string' && value && FOLDER_KEY.test(key)) {
      const absolute = expandHome(value);
      let real = absolute;
      try { real = fs.realpathSync(absolute); } catch { /* fall back to absolute */ }
      const reason = sensitiveReadReason(real, { home: os.homedir(), platform: process.platform });
      if (reason) throw new Error(reason);
      out[key] = absolute;
    } else if (value && typeof value === 'object') {
      out[key] = resolveFileArgs(value);
    }
  }
  return out;
};

const broadcast = (event) => {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send('studioConnect:activity', event);
  }
};

const recordActivity = (entry) => {
  activity.unshift({ ...entry, phase: 'end', at: new Date().toISOString() });
  activity.length = Math.min(activity.length, 50);
  broadcast(activity[0]);
};

const callTool = (name, args, source = 'agent', client = null, contextId = null) => new Promise((resolve, reject) => {
  const target = pickToolTarget(toolHost, BrowserWindow.getAllWindows());
  if (!target) return reject(new Error('No editor window to run the tool in.'));
  let resolvedArgs;
  try {
    resolvedArgs = resolveFileArgs(args || {});
  } catch (error) {
    return reject(error);
  }
  // Saving into a folder that already holds a project would overwrite it.
  if (['project_save', 'project_save_as', 'project_new'].includes(name) && resolvedArgs.folderPath && fs.existsSync(path.join(resolvedArgs.folderPath, 'project.json'))) {
    return reject(new Error(`${resolvedArgs.folderPath} already contains a project. Pick a new folder.`));
  }
  if (name === 'project_open' && resolvedArgs.folderPath && !fs.existsSync(path.join(resolvedArgs.folderPath, 'project.json'))) {
    return reject(new Error(`No project.json in ${resolvedArgs.folderPath}.`));
  }
  const callId = `call-${++callSeq}`;
  const clientLabel = source === 'api' ? 'Script' : labelForClient(client);
  broadcast({ phase: 'start', callId, tool: name, source, client: clientLabel, at: new Date().toISOString() });
  const timer = setTimeout(() => {
    pendingCalls.delete(callId);
    // Known causes the editor window's own renderer thread can go unresponsive for
    // minutes at a time: a native alert/confirm dialog left open (it blocks the whole
    // thread until dismissed — every other call hangs the same way), or the editor having
    // genuinely frozen (reported separately as a renderer-hang bug). Either way, a bare
    // "timed out" with no cause reads as a broken tool rather than "go check the window."
    reject(new Error(`Tool ${name} timed out after ${Math.round(CALL_TIMEOUT_MS / 60000)} minute(s) with no response from the editor. Check the editor window: dismiss any open dialog, or if it is simply frozen/unresponsive, restart it and try again.`));
  }, CALL_TIMEOUT_MS);
  pendingCalls.set(callId, {
    resolve: (value) => { recordActivity({ callId, tool: name, source, client: clientLabel, ok: true }); resolve(value); },
    reject: (error) => { recordActivity({ callId, tool: name, source, client: clientLabel, ok: false, error: error.message }); reject(error); },
    timer,
  });
  // After expiresAt the caller has been told the call failed, so an editor that was frozen until then must not run it.
  target.send('studioTools:call', { callId, name, args: resolvedArgs, source, contextId, expiresAt: Date.now() + CALL_TIMEOUT_MS });
});

const readBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > 200 * 1024 * 1024) { reject(new Error('Request too large.')); req.destroy(); return; }
    chunks.push(chunk);
  });
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  req.on('error', reject);
});

const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

const INSTRUCTIONS = [
  'These tools operate the AI Video Production Editor that is open on this machine. Everything you change is saved in the open project and shows up in the editor immediately, so the user can watch and take over.',
  'Start with project_get_overview. Project Space tools (project_*) read and write the script, story bible, world, cast/locations/props (references) and storyboard shots; project_open_phase shows a phase to the user.',
  'The open project belongs to the user: if it already has content and they did not ask you to change it, start your own with project_new (it saves and closes theirs first).',
  'To attach media you made elsewhere, pass an https URL, a data URL or a local file path (imagePath / videoPath).',
  'Generation tools spend the user\'s provider credits; say what you are about to generate before large batches.',
  'Prefer these tools over editing project files on disk.',
].join(' ');

/** Tools the main process answers itself (they need Electron APIs the renderer lacks). */
const SCREENSHOT_PROPS = {
  maxWidth: { type: 'integer', minimum: 200, maximum: 4096, description: 'Largest image width in px (default 1600; element/region shots default to their own size up to 1600).' },
  workspace: { type: 'string', description: 'Open this page first (id from workspace_list, e.g. EDIT, TRIM, COLOR, SOUND, SET_DESIGN, IMPORT, PROJECT).' },
  workspaces: { type: 'array', items: { type: 'string' }, description: 'Capture several pages in one call (one image each). The page that was open before is restored afterwards.' },
  target: { type: 'string', description: 'Only this UI element: a data-automation-id (e.g. "pp.program.canvas", "cut-viewer-source") or a CSS selector. studio_ui_elements lists the ids that are on screen.' },
  text: { type: 'string', description: 'Only the smallest element whose text contains this (case-insensitive), e.g. a panel title or button label. Visible matches win; if none is visible, text inside a closed drawer or hidden tab is found too and that place is opened first.' },
  region: {
    type: 'object',
    description: 'Only this rectangle of the window in CSS px (x, y from the top-left).',
    properties: { x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' } },
    required: ['x', 'y', 'width', 'height'],
  },
  padding: { type: 'integer', minimum: 0, maximum: 400, description: 'Extra px around target/text (default 8).' },
  settleMs: { type: 'integer', minimum: 0, maximum: 10000, description: 'Wait after switching pages before capturing (default 600 ms).' },
  format: { type: 'string', enum: ['jpeg', 'png'], description: 'jpeg (default, small) or png (lossless, for text and fine UI details).' },
};

const BUILTIN_TOOLS = [
  {
    name: 'studio_screenshot',
    description: 'Screenshot of the editor as the user sees it: the whole window, one page (workspace), several pages at once (workspaces), one UI element (target = data-automation-id or CSS selector, or text = label, also one inside a closed drawer or hidden tab), or a pixel region. Use it before acting and to check every result. Combine with studio_ui_elements to find targets.',
    inputSchema: { type: 'object', properties: SCREENSHOT_PROPS },
  },
  {
    name: 'studio_ui_elements',
    description: 'List the UI elements currently on screen that have a data-automation-id (id, tag, short text, rectangle in CSS px), so studio_screenshot can capture exactly one of them. Optional filter (substring of id or text) and limit (default 150). Optionally open a workspace first.',
    inputSchema: {
      type: 'object',
      properties: {
        filter: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 1000 },
        workspace: { type: 'string' },
        settleMs: { type: 'integer', minimum: 0, maximum: 10000 },
      },
    },
  },
];

/**
 * The small tool list (audit WP-41): an agent gets a few core tools and finds and runs the rest through two more, so it
 * does not load about 900 descriptions. Off unless the user switches it on; every tool can still be called by name.
 */
const CORE_TOOLS = new Set([
  'project_get_overview', 'project_open_phase', 'project_new', 'project_save', 'project_open', 'project_view_image',
  'project_generate', 'project_generate_shot_images', 'project_generate_shot_videos', 'project_generate_reference_image',
  'workspace_list', 'workspace_open',
]);
const FINDER_TOOLS = [
  {
    name: 'studio_find_tools',
    description: 'Find the editor\'s other tools. Give words from what you want to do (for example "timeline cut", "voice", "export"). Returns their names, what they do and their arguments; run one with studio_run_tool. With no query it lists the areas.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 40 } } },
  },
  {
    name: 'studio_run_tool',
    description: 'Run an editor tool found with studio_find_tools. It may change or delete project work or spend credits, as its description says ([DELETES], [COSTS CREDITS]).',
    inputSchema: { type: 'object', properties: { name: { type: 'string' }, arguments: { type: 'object' } }, required: ['name'] },
  },
];

const isSmallList = () => loadSettings().smallToolList === true;
ipcMain.handle('studioTools:smallList', (_event, value) => {
  if (typeof value === 'boolean') saveSettings({ ...loadSettings(), smallToolList: value });
  return isSmallList();
});

const listedTools = () => (isSmallList()
  ? [...tools.filter((tool) => CORE_TOOLS.has(tool.name)), ...FINDER_TOOLS, ...BUILTIN_TOOLS]
  : [...tools, ...BUILTIN_TOOLS]);

const findTools = ({ query, limit } = {}) => {
  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    const areas = {};
    for (const tool of tools) { const area = tool.name.split('_')[0]; areas[area] = (areas[area] || 0) + 1; }
    return { areas, hint: 'Search with words from an area or a task.' };
  }
  const scored = tools.map((tool) => {
    const name = tool.name.toLowerCase();
    const text = String(tool.description || '').toLowerCase();
    return { tool, score: words.reduce((sum, word) => sum + (name.includes(word) ? 3 : 0) + (text.includes(word) ? 1 : 0), 0) };
  }).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score);
  const most = Math.min(40, Math.max(1, Number(limit) || 15));
  return { found: scored.length, tools: scored.slice(0, most).map(({ tool }) => ({ name: tool.name, description: tool.description, arguments: tool.inputSchema })) };
};

const editorWindow = () => {
  if (toolHost && !toolHost.isDestroyed()) {
    const owner = BrowserWindow.fromWebContents(toolHost);
    if (owner && !owner.isDestroyed()) return owner;
  }
  const windows = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed());
  return windows.find((w) => /studio\.html|index\.html|localhost:\d+\/?$/.test(w.webContents.getURL()) && w.isVisible())
    || windows.find((w) => w.isVisible())
    || windows[0]
    || null;
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Renderer-side step that shows a control which sits in a folded place: a closed details element, or a
 * tab pane that is hidden (its tab has aria-controls pointing at it). It opens the folds and clicks the
 * tab. Every pane stays mounted, so the control exists; this only makes it visible. Returns true when
 * it changed something (the caller then waits a moment for the page to draw).
 */
const REVEAL_FOLDS_SOURCE = `function revealFolds(el) {
  const chain = [];
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) chain.push(node);
  chain.reverse(); // outer -> inner: open enclosing <details> before clicking hidden tabs inside it
  let changed = false;
  for (const node of chain) {
    if (node.tagName === 'DETAILS' && !node.open) {
      node.open = true;
      if (typeof Event === 'function' && typeof node.dispatchEvent === 'function') node.dispatchEvent(new Event('toggle'));
      changed = true;
    }
    if (node.getAttribute('role') === 'tabpanel' && node.hasAttribute('hidden') && node.id) {
      const tab = document.querySelector('[aria-controls="' + node.id + '"]');
      if (tab) { tab.click(); changed = true; }
    }
  }
  return changed;
}`;

/** Renderer-side lookup of an element rectangle (CSS px, viewport) by automation id, selector or text. */
const LOCATE_SCRIPT = (query) => `(async () => {
  ${REVEAL_FOLDS_SOURCE}
  const q = ${JSON.stringify(query)};
  const visible = (el) => { if (el.parentElement && typeof el.parentElement.closest === 'function' && el.parentElement.closest('details:not([open]), [role="tabpanel"][hidden]')) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
  let el = null;
  if (q.target) {
    const byId = Array.from(document.querySelectorAll('[data-automation-id]')).filter((node) => node.getAttribute('data-automation-id') === q.target);
    el = byId.find(visible) || byId[0] || null;
    if (!el) { try { const all = Array.from(document.querySelectorAll(q.target)); el = all.find(visible) || all[0] || null; } catch (e) { /* not a selector */ } }
    // a control inside a closed drawer or a hidden tab pane: first fire the explicit non-toggle React reveal hook
    // (studio-reveal-fold) so controlled <details open={...}> and tab state update cleanly (APP-1147).
    if (el && !visible(el)) {
      const targetId = el.getAttribute('data-automation-id');
      if (targetId && typeof CustomEvent === 'function' && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('studio-reveal-fold', { detail: { targetId } }));
        await new Promise((resolve) => setTimeout(resolve, 180));
      }
    }
    if (el && !visible(el)) {
      const chain = [];
      for (let node = el; node && node.nodeType === 1; node = node.parentElement) chain.push(node);
      chain.reverse();
      let openedDetails = false;
      for (const node of chain) {
        if (node.tagName === 'DETAILS' && !node.open) {
          node.open = true;
          if (typeof Event === 'function' && typeof node.dispatchEvent === 'function') node.dispatchEvent(new Event('toggle'));
          openedDetails = true;
        }
      }
      if (openedDetails) await new Promise((resolve) => setTimeout(resolve, 120));
      let clickedTab = false;
      for (const node of chain) {
        if (node.getAttribute('role') === 'tabpanel' && node.hasAttribute('hidden') && node.id) {
          const tab = document.querySelector('[aria-controls="' + node.id + '"]');
          if (tab) { tab.click(); clickedTab = true; }
        }
      }
      if (clickedTab) await new Promise((resolve) => setTimeout(resolve, 120));
      if (!visible(el) && revealFolds(el)) {
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    }
  } else if (q.text) {
    const needle = q.text.toLowerCase();
    let best = null; let bestArea = Infinity;
    for (const node of document.querySelectorAll('body *')) {
      if (!visible(node)) continue;
      const own = (node.innerText || node.getAttribute('aria-label') || node.getAttribute('title') || '').toLowerCase();
      if (!own.includes(needle)) continue;
      const r = node.getBoundingClientRect(); const area = r.width * r.height;
      if (area < bestArea) { best = node; bestArea = area; }
    }
    el = best;
    // nothing visible has this text: look in closed drawers and hidden tab panes (the smallest text wins), open them, wait for the draw
    if (!el) {
      let foldedBest = null; let foldedLen = Infinity;
      for (const node of document.querySelectorAll('body *')) {
        if (!node.closest('details:not([open]), [role=\"tabpanel\"][hidden]')) continue;
        const own = (node.textContent || node.getAttribute('aria-label') || node.getAttribute('title') || '').toLowerCase();
        if (!own.includes(needle) || own.length >= foldedLen) continue;
        foldedBest = node; foldedLen = own.length;
      }
      if (foldedBest && revealFolds(foldedBest)) await new Promise((resolve) => setTimeout(resolve, 150));
      el = foldedBest;
    }
  }
  if (!el) return null;
  try { el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' }); } catch (e) { /* ignore */ }
  if (typeof requestAnimationFrame === 'function') {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, width: r.width, height: r.height, id: el.getAttribute('data-automation-id') || null, tag: el.tagName.toLowerCase() };
})()`;

const LIST_SCRIPT = (filter, limit) => `(() => {
  const f = ${JSON.stringify((filter || '').toLowerCase())};
  const out = [];
  for (const el of document.querySelectorAll('[data-automation-id]')) {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    const id = el.getAttribute('data-automation-id');
    // a control in a closed drawer or a hidden tab pane is listed as folded, with no rectangle; studio_screenshot opens the folds
    const foldedAbove = el.parentElement && el.parentElement.closest('details:not([open]), [role="tabpanel"][hidden]');
    if (foldedAbove) {
      const folded = (el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
      if (f && !id.toLowerCase().includes(f) && !folded.toLowerCase().includes(f)) continue;
      out.push({ id, tag: el.tagName.toLowerCase(), text: folded, folded: true });
      if (out.length >= ${Math.max(1, Math.min(1000, Number(limit) || 150))}) break;
      continue;
    }
    if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || cs.display === 'none' || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) continue;
    const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
    if (f && !id.toLowerCase().includes(f) && !text.toLowerCase().includes(f)) continue;
    out.push({ id, tag: el.tagName.toLowerCase(), text, x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) });
    if (out.length >= ${Math.max(1, Math.min(1000, Number(limit) || 150))}) break;
  }
  return { viewport: { width: innerWidth, height: innerHeight }, count: out.length, elements: out };
})()`;

const activeWorkspaceId = async () => {
  try {
    const info = await callTool('workspace_list', {}, 'mcp');
    return (info && info.activeWorkspace) || null;
  } catch {
    return null;
  }
};

const openWorkspace = async (workspace, settleMs) => {
  await callTool('workspace_open', { workspace }, 'mcp');
  await delay(settleMs);
};

/** One capture of the window or a rectangle of it (CSS px). */
const captureImage = async (target, args, label) => {
  const zoom = target.webContents.getZoomFactor() || 1;
  let rect = null;
  let note = '';
  const padding = Math.max(0, Math.min(400, Number.isFinite(Number(args.padding)) ? Number(args.padding) : 8));
  if (args.target || args.text) {
    const found = await target.webContents.executeJavaScript(LOCATE_SCRIPT({ target: args.target || null, text: args.text || null }), true);
    if (!found) throw new Error(`UI element not found: ${args.target || `text "${args.text}"`}. studio_ui_elements lists what is on screen (text is also searched in closed drawers and hidden tabs).`);
    await delay(120); // allow compositor to paint scrolled/opened folds before capturePage
    rect = { x: found.x - padding, y: found.y - padding, width: found.width + padding * 2, height: found.height + padding * 2 };
    note = ` element ${found.id || found.tag}`;
  } else if (args.region) {
    rect = { x: Number(args.region.x), y: Number(args.region.y), width: Number(args.region.width), height: Number(args.region.height) };
    note = ' region';
  }
  const [contentWidth, contentHeight] = target.getContentSize();
  let captureRect;
  if (rect) {
    const x = Math.max(0, Math.floor(rect.x * zoom));
    const y = Math.max(0, Math.floor(rect.y * zoom));
    const right = Math.min(contentWidth, Math.ceil((rect.x + rect.width) * zoom));
    const bottom = Math.min(contentHeight, Math.ceil((rect.y + rect.height) * zoom));
    if (right - x < 2 || bottom - y < 2) throw new Error('The requested area is outside the window.');
    captureRect = { x, y, width: right - x, height: bottom - y };
  }
  let image = captureRect ? await target.webContents.capturePage(captureRect) : await target.webContents.capturePage();
  const size = image.getSize();
  const maxWidth = Math.max(200, Math.min(4096, Number(args.maxWidth) || 1600));
  if (size.width > maxWidth) image = image.resize({ width: maxWidth, quality: 'good' });
  const shown = image.getSize();
  const png = args.format === 'png';
  const where = captureRect ? ` at x=${Math.round(captureRect.x / zoom)} y=${Math.round(captureRect.y / zoom)} (CSS px)` : '';
  return [
    { type: 'text', text: `${label}${note}${where}: ${size.width}×${size.height}, shown at ${shown.width}×${shown.height}.` },
    { type: 'image', data: (png ? image.toPNG() : image.toJPEG(85)).toString('base64'), mimeType: png ? 'image/png' : 'image/jpeg' },
  ];
};

const runBuiltinTool = async (name, args = {}) => {
  const target = editorWindow();
  if (!target) throw new Error('No editor window.');
  const settleMs = Math.max(0, Math.min(10000, Number.isFinite(Number(args.settleMs)) ? Number(args.settleMs) : 600));
  if (name === 'studio_screenshot') {
    const pages = Array.isArray(args.workspaces) ? args.workspaces.filter(Boolean).map(String) : [];
    if (pages.length > 0) {
      const before = await activeWorkspaceId();
      const content = [];
      try {
        for (const page of pages.slice(0, 20)) {
          await openWorkspace(page, settleMs);
          content.push(...await captureImage(target, args, `Page ${page}`));
        }
      } finally {
        if (before && before !== pages[pages.length - 1]) await callTool('workspace_open', { workspace: before }, 'mcp').catch(() => undefined);
      }
      return { __mcpContent: content };
    }
    if (args.workspace) await openWorkspace(String(args.workspace), settleMs);
    return { __mcpContent: await captureImage(target, args, `Editor window "${target.getTitle()}"`) };
  }
  if (name === 'studio_ui_elements') {
    if (args.workspace) await openWorkspace(String(args.workspace), settleMs);
    const result = await target.webContents.executeJavaScript(LIST_SCRIPT(args.filter, args.limit), true);
    return { __mcpContent: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  }
  throw new Error(`Unknown tool: ${name}`);
};

const textResult = (result) => (typeof result === 'string' ? result : JSON.stringify(result ?? { ok: true }, null, 2));

const handleRpc = async (message, context = {}) => {
  const { id, method, params } = message;
  switch (method) {
    case 'initialize':
      if (context.sessionId) sessions.set(context.sessionId, { name: (params && params.clientInfo && params.clientInfo.name) || null, contextId: context.contextId || null });
      return rpcResult(id, {
        protocolVersion: (params && params.protocolVersion) || '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'ai-video-production-editor', version: app.getVersion ? app.getVersion() : '1.0.0' },
        instructions: INSTRUCTIONS,
      });
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null;
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      await waitForTools();
      return rpcResult(id, { tools: listedTools() });
    case 'tools/call': {
      let name = params && params.name;
      let args = params && params.arguments;
      if (name === 'studio_find_tools') {
        await waitForTools();
        return rpcResult(id, { content: [{ type: 'text', text: textResult(findTools(args || {})) }], isError: false });
      }
      // Run through the same path as a direct call, so file checks, the activity list and the paid approval all apply.
      if (name === 'studio_run_tool') { name = args && args.name; args = (args && args.arguments) || {}; }
      if (BUILTIN_TOOLS.some((tool) => tool.name === name)) {
        try {
          const result = await runBuiltinTool(name, params.arguments || {});
          recordActivity({ callId: `builtin-${++callSeq}`, tool: name, source: 'mcp', client: labelForClient(sessions.get(context.sessionId) || null), ok: true });
          return rpcResult(id, { content: result.__mcpContent, isError: false });
        } catch (error) {
          return rpcResult(id, { content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }], isError: true });
        }
      }
      await waitForTools();
      const known = tools.find((tool) => tool.name === name);
      if (!known) return rpcError(id, -32602, tools.length ? `Unknown tool: ${name}` : STILL_STARTING);
      // A caller that hung up while its request waited here must not have it run (and paid for) afterwards.
      if (context.callerGone?.()) return null;
      try {
        const session = sessions.get(context.sessionId) || {};
        const result = await callTool(name, args, 'mcp', session.name || null, session.contextId || context.contextId || null);
        // Tools may return MCP content blocks directly (e.g. project_view_image returns an image).
        const content = result && Array.isArray(result.__mcpContent) ? result.__mcpContent : [{ type: 'text', text: textResult(result) }];
        return rpcResult(id, { content, isError: false });
      } catch (error) {
        const message = (error instanceof Error ? error.message : String(error)).replace(/data:[^"'\s]{80,}/g, 'data:…');
        return rpcResult(id, { content: [{ type: 'text', text: message.length > 2000 ? `${message.slice(0, 2000)}…` : message }], isError: true });
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
};

const sendJson = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
};

const isAuthorized = (req) => {
  const header = req.headers.authorization || '';
  const presented = header.startsWith('Bearer ') ? header.slice(7).trim() : String(req.headers['x-studio-token'] || '');
  if (!presented || !token) return false;
  const a = Buffer.from(presented);
  const b = Buffer.from(token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

/** True once the connection closed without an answer having been sent. */
const watchCaller = (res) => {
  let gone = false;
  res.on('close', () => { if (!res.writableFinished) gone = true; });
  return () => gone || res.destroyed;
};

const handleRest = async (req, res, url) => {
  const callerGone = watchCaller(res);
  if (url.pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, app: 'ai-video-production-editor', tools: tools.length });
  }
  if (url.pathname === '/api/tools' && req.method === 'GET') {
    await waitForTools();
    return sendJson(res, 200, { tools });
  }
  const match = url.pathname.match(/^\/api\/tools\/([A-Za-z0-9_.-]+)$/);
  if (match && req.method === 'POST') {
    await waitForTools();
    const name = match[1];
    if (!tools.length) return sendJson(res, 503, { ok: false, error: STILL_STARTING }, { 'Retry-After': '5' });
    if (!tools.find((tool) => tool.name === name)) return sendJson(res, 404, { ok: false, error: `Unknown tool: ${name}` });
    const raw = await readBody(req);
    const args = raw ? JSON.parse(raw) : {};
    if (callerGone()) return undefined;
    try {
      const result = await callTool(name, args, 'api');
      return sendJson(res, 200, { ok: true, result });
    } catch (error) {
      return sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return sendJson(res, 404, { ok: false, error: 'Not found' });
};

const handleMcp = async (req, res, url) => {
  if (req.method === 'GET') {
    // No server-initiated stream; agents fall back to plain POST/JSON.
    res.writeHead(405, { Allow: 'POST' }); res.end(); return;
  }
  if (req.method === 'DELETE') { res.writeHead(200); res.end(); return; }
  if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
  const callerGone = watchCaller(res);
  const body = JSON.parse((await readBody(req)) || 'null');
  const messages = Array.isArray(body) ? body : [body];
  // Each initialize opens a session (so tool calls can be shown as "Claude Code is …"); clients echo the id.
  const isInitialize = messages.some((message) => message && message.method === 'initialize');
  let sessionId = String(req.headers['mcp-session-id'] || '');
  if (isInitialize || !sessionId) sessionId = crypto.randomBytes(12).toString('hex');
  if (sessions.size > 200) sessions.delete(sessions.keys().next().value);
  const responses = [];
  for (const message of messages) {
    if (!message || typeof message !== 'object') continue;
    const response = await handleRpc(message, { sessionId, contextId: url.searchParams.get('contextId') || null, callerGone });
    if (response && message.id !== undefined) responses.push(response);
  }
  if (responses.length === 0) { res.writeHead(202, { 'Mcp-Session-Id': sessionId }); res.end(); return; }
  sendJson(res, 200, Array.isArray(body) ? responses : responses[0], { 'Mcp-Session-Id': sessionId });
};

const handleRequest = async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  // Browsers send an Origin; agents do not. Refusing browser origins blocks DNS-rebinding and drive-by pages.
  const origin = req.headers.origin;
  if (origin) return sendJson(res, 403, { ok: false, error: 'Browser requests are not allowed.' });
  const host = String(req.headers.host || '').replace(/:\d+$/, '');
  if (host && host !== '127.0.0.1' && host !== 'localhost') return sendJson(res, 403, { ok: false, error: 'Bad host.' });
  if (url.pathname !== '/api/health' && !isAuthorized(req)) {
    return sendJson(res, 401, { ok: false, error: 'Missing or wrong token. Copy it from the editor: Settings → Agents → Control from outside.' });
  }
  try {
    if (url.pathname === '/mcp' || url.pathname.startsWith('/mcp/')) return await handleMcp(req, res, url);
    if (url.pathname.startsWith('/api/')) return await handleRest(req, res, url);
    return sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (error) {
    if (!res.headersSent) sendJson(res, 400, rpcError(null, -32700, error instanceof Error ? error.message : 'Parse error'));
  }
};

// ---------------------------------------------------------------------------
// Token and discovery file

const settingsFile = () => path.join(app.getPath('userData'), 'studio-connect.json');

const loadSettings = () => {
  try {
    return JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
  } catch {
    return {};
  }
};

const saveSettings = (settings) => {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2), { mode: 0o600 });
};

const ensureToken = () => {
  if (token) return token;
  const settings = loadSettings();
  token = typeof settings.token === 'string' && settings.token.length >= 32 ? settings.token : crypto.randomBytes(24).toString('hex');
  if (settings.token !== token) saveSettings({ ...settings, token });
  return token;
};

const regenerateToken = () => {
  token = crypto.randomBytes(24).toString('hex');
  saveSettings({ ...loadSettings(), token });
  writeDiscovery();
  return token;
};

const getInfo = () => ({
  running: Boolean(server),
  port,
  mcpUrl: server ? `http://127.0.0.1:${port}/mcp` : null,
  apiUrl: server ? `http://127.0.0.1:${port}/api` : null,
  token: ensureToken(),
  toolCount: tools.length,
  discoveryFile: DISCOVERY_FILE,
});

function writeDiscovery() {
  if (!server) return;
  try {
    fs.mkdirSync(DISCOVERY_DIR, { recursive: true, mode: 0o700 });
    const info = getInfo();
    fs.writeFileSync(DISCOVERY_FILE, JSON.stringify({ mcpUrl: info.mcpUrl, apiUrl: info.apiUrl, token: info.token, pid: process.pid, updatedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
  } catch (error) {
    console.warn('[studio-mcp] could not write discovery file', error);
  }
}

const listenOn = (candidate) => new Promise((resolve, reject) => {
  const instance = http.createServer((req, res) => { void handleRequest(req, res); });
  instance.once('error', reject);
  instance.listen(candidate, '127.0.0.1', () => {
    instance.removeListener('error', reject);
    resolve(instance);
  });
});

const start = async () => {
  if (server) return getInfo();
  ensureToken();
  const preferred = Number(loadSettings().port) || DEFAULT_PORT;
  try {
    server = await listenOn(preferred);
  } catch {
    // Port taken (a second copy of the app?) — fall back to any free port.
    server = await listenOn(0);
  }
  port = server.address().port;
  writeDiscovery();
  return getInfo();
};

const stop = () => {
  if (server) { server.close(); server = null; port = 0; }
  try {
    const current = JSON.parse(fs.readFileSync(DISCOVERY_FILE, 'utf8'));
    if (current.pid === process.pid) fs.unlinkSync(DISCOVERY_FILE);
  } catch {
    /* nothing to clean up */
  }
};

const getUrl = () => (server ? `http://127.0.0.1:${port}/mcp` : null);
const getToken = () => ensureToken();
const getActivity = () => activity.slice();

module.exports = { REVEAL_FOLDS_SOURCE, LOCATE_SCRIPT, LIST_SCRIPT, start, stop, getUrl, getToken, getInfo, getActivity, regenerateToken, callTool, DISCOVERY_FILE };
