// Local coding agents (Claude Code, Codex) as first-class assistants.
//
// We never touch their OAuth tokens. Each CLI is started through its ACP adapter
// (Agent Client Protocol, JSON-RPC over stdio) and authenticates itself with the
// user's own login — exactly as it would in the terminal. The editor's tools are
// handed to the agent as an MCP server (studio-mcp-server.js), so "cut the silence
// and add subtitles" becomes an agent session that operates the app.

const { readModelOption, matchModel } = require('./agent-models');
const { spawn, execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { promisify } = require('util');
const { BrowserWindow } = require('electron');
const studioMcp = require('./studio-mcp-server');

const execFileAsync = promisify(execFile);
const HOME = os.homedir();
const { findBinary, pathWithExtras } = require('./agent-binary');
const { sessionKey, matchingSessionValues } = require('./agent-session-scope');
const gemini = require('./agent-gemini');
const safety = require('./agent-safety');
const localOnly = require('./local-only');
const ACP_PROTOCOL_VERSION = 1;

const AGENTS = {
  'claude-code': {
    label: 'Claude Code',
    binary: 'claude',
    adapterPackage: '@agentclientprotocol/claude-agent-acp',
    adapterEntry: 'dist/index.js',
    loginCommand: 'claude',
    loginHint: 'Run `claude` in a terminal once and sign in with your Anthropic account.',
  },
  codex: {
    label: 'Codex',
    binary: 'codex',
    adapterPackage: '@agentclientprotocol/codex-acp',
    adapterEntry: 'dist/index.js',
    loginCommand: 'codex login',
    loginHint: 'Run `codex login` in a terminal once and sign in with your ChatGPT account.',
  },
  // Gemini CLI speaks ACP itself (`gemini --acp`), so there is no adapter package.
  'gemini-cli': {
    label: 'Gemini CLI',
    binary: 'gemini',
    direct: true,
    loginCommand: 'gemini',
    loginHint: gemini.LOGIN_HINT,
  },
};

/** The command that starts a direct-ACP agent (Gemini CLI), or null when it is not installed. */
const resolveDirectLaunch = (agent) => {
  if (!agent.direct) return null;
  return gemini.resolveGeminiLaunch({ dirs: pathWithExtras().split(path.delimiter), findExecutable: findBinary });
};

// Where agents may work, and the log of what they were allowed to do (audit F-010).
// Approved folders: the open project folder (noted whenever a project is loaded or saved), the editor's own
// agent workspace, and the folders the user added under Settings, Agents.
const userDataDir = () => { try { return require('electron').app.getPath('userData'); } catch { return os.tmpdir(); } };
let activityLogStore = null;
let rootsStoreInstance = null;
const activityLog = () => activityLogStore || (activityLogStore = safety.createActivityLog({ filePath: path.join(userDataDir(), 'logs', 'agent-activity.jsonl') }));
const rootsStore = () => rootsStoreInstance || (rootsStoreInstance = safety.createRootsStore({ filePath: path.join(userDataDir(), 'agent-roots.json') }));
let projectRoot = null;
const noteProjectFolder = (folder) => { if (typeof folder === 'string' && path.isAbsolute(folder)) projectRoot = folder; };
const agentWorkspace = () => path.join(userDataDir(), 'agent-workspace');
const approvedRoots = () => [projectRoot, agentWorkspace(), ...rootsStore().list()].filter(Boolean);
const rootsInfo = () => ({ project: projectRoot, workspace: agentWorkspace(), added: rootsStore().list() });
const addRoot = (folder) => rootsStore().add(folder);
const removeRoot = (folder) => rootsStore().remove(folder);
const getActivity = ({ limit } = {}) => ({ entries: activityLog().read(limit || 200), filePath: activityLog().filePath });
const getActivityText = () => activityLog().readText();

const listeners = new Set();
const emit = (event) => { for (const listener of listeners) { try { listener(event); } catch { /* ignore */ } } };
const onEvent = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };

const readVersion = async (binary) => {
  try {
    const { stdout } = await execFileAsync(binary, ['--version'], { timeout: 8000, env: { ...process.env, PATH: pathWithExtras() } });
    return String(stdout || '').trim().split('\n')[0];
  } catch {
    return null;
  }
};

const resolveAdapter = (agent) => {
  try {
    const pkg = require.resolve(`${agent.adapterPackage}/package.json`);
    return path.join(path.dirname(pkg), agent.adapterEntry);
  } catch {
    return null;
  }
};

/** "codex-cli 0.163.0" → [0, 163, 0]; null when there is no version number. */
const parseVersion = (text) => {
  const match = String(text || '').match(/(\d+)\.(\d+)\.(\d+)/);
  return match ? match.slice(1).map(Number) : null;
};

const compareVersions = (a, b) => {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
};

/**
 * Codex warns "Model metadata for <model> not found" when the model set in
 * ~/.codex/config.toml is newer than the Codex binary. Run whichever Codex is newer:
 * the user's CLI on PATH or the one bundled with the ACP adapter (null = bundled).
 */
const pickCodexPath = async (userBinary, adapterPath) => {
  if (!userBinary) return null;
  let bundled = null;
  try {
    const pkg = require.resolve('@openai/codex/package.json', { paths: [path.dirname(adapterPath)] });
    bundled = parseVersion(JSON.parse(fs.readFileSync(pkg, 'utf8')).version);
  } catch {
    return userBinary;
  }
  const user = parseVersion(await readVersion(userBinary));
  if (!user || !bundled) return user ? userBinary : null;
  return compareVersions(user, bundled) >= 0 ? userBinary : null;
};

const loginStatus = (id) => {
  if (id === 'gemini-cli') return gemini.geminiLoginStatus();
  if (id === 'codex') return fs.existsSync(path.join(HOME, '.codex', 'auth.json')) ? 'signed-in' : 'unknown';
  if (id === 'claude-code') {
    // Claude keeps credentials in the keychain on macOS; a config dir is the best cheap signal.
    return fs.existsSync(path.join(HOME, '.claude')) ? 'likely' : 'unknown';
  }
  return 'unknown';
};

const list = async () => {
  const result = [];
  for (const [id, agent] of Object.entries(AGENTS)) {
    const direct = resolveDirectLaunch(agent);
    const binary = agent.direct ? (direct && direct.entry) : findBinary(agent.binary);
    const adapter = agent.direct ? null : resolveAdapter(agent);
    result.push({
      id,
      label: agent.label,
      installed: Boolean(binary),
      binary,
      version: binary ? (agent.direct ? (direct.version || (direct.electronAsNode ? null : await readVersion(binary))) : await readVersion(binary)) : null,
      adapterAvailable: agent.direct ? Boolean(binary) : Boolean(adapter),
      login: binary ? loginStatus(id) : 'unknown',
      loginHint: agent.loginHint,
      running: [...sessions.keys()].some((key) => key.startsWith(`${id}:`)),
      sessions: [...sessions.entries()].filter(([key]) => key.startsWith(`${id}:`)).map(([, connection]) => ({ contextId: connection.contextId, policy: connection.permissionPolicy, cwd: connection.cwd || null })),
    });
  }
  return result;
};

// ---------------------------------------------------------------------------
// ACP connection: one adapter process + one session per agent and Assistant context

const sessions = new Map();

class AcpConnection {
  constructor(id, agent, adapterPath, binaryPath, contextId = 'default') {
    this.id = id;
    this.agent = agent;
    this.adapterPath = adapterPath;
    this.binaryPath = binaryPath;
    this.codexPath = null;
    this.proc = null;
    this.seq = 0;
    this.pending = new Map();
    this.buffer = '';
    this.sessionId = null;
    // 'ask' is the default. 'allow' lasts only for this session (it ends when the agent stops) and is shown in Settings, Agents.
    this.permissionPolicy = 'ask';
    this.cwd = null;
    this.permissionWaiters = new Map();
    this.contextId = contextId;
    this.sessionKey = sessionKey(id, contextId);
  }

  setPolicy(policy, source) {
    const next = policy === 'allow' ? 'allow' : 'ask';
    if (next === this.permissionPolicy) return false;
    this.permissionPolicy = next;
    activityLog().append({ agent: this.id, contextId: this.contextId, event: 'policy-changed', policy: next, detail: source });
    emit({ type: 'policy', agent: this.id, contextId: this.contextId, policy: next });
    return true;
  }

  logDecision(decision, toolCall, option) {
    activityLog().append({
      agent: this.id,
      contextId: this.contextId,
      event: 'permission',
      policy: this.permissionPolicy,
      decision,
      tool: toolCall && (toolCall.title || toolCall.toolCallId),
      toolKind: toolCall && toolCall.kind,
      option: option && (option.name || option.optionId),
      cwd: this.cwd,
    });
  }

  start(cwd) {
    const env = { ...process.env, PATH: pathWithExtras() };
    if (this.id === 'claude-code' && this.binaryPath) env.CLAUDE_CODE_EXECUTABLE = this.binaryPath;
    // Unset, the adapter runs the Codex bundled with it; see pickCodexPath.
    if (this.id === 'codex' && this.codexPath) env.CODEX_PATH = this.codexPath;
    // The adapter needs a node binary; Electron can act as one.
    env.ELECTRON_RUN_AS_NODE = '1';
    if (this.agent.direct) {
      // The CLI is the ACP server. On Windows its package entry runs under Electron's node.
      const launch = this.launch;
      if (!launch.electronAsNode) delete env.ELECTRON_RUN_AS_NODE;
      this.proc = spawn(launch.command, launch.args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    } else {
      this.proc = spawn(process.execPath, [this.adapterPath], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    }
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk) => this.onData(chunk));
    this.proc.stderr.setEncoding('utf8');
    this.proc.stderr.on('data', (chunk) => emit({ type: 'log', agent: this.id, contextId: this.contextId, text: String(chunk).trim() }));
    this.proc.on('exit', (code) => {
      emit({ type: 'exit', agent: this.id, contextId: this.contextId, code });
      for (const { reject } of this.pending.values()) reject(new Error(`${this.agent.label} exited (${code}).`));
      this.pending.clear();
      sessions.delete(this.sessionKey);
    });
  }

  send(message) {
    if (!this.proc || this.proc.killed) throw new Error(`${this.agent.label} is not running.`);
    this.proc.stdin.write(`${JSON.stringify(message)}\n`);
  }

  request(method, params, { timeoutMs } = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = timeoutMs ? setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${this.agent.label} did not answer ${method} within ${Math.round(timeoutMs / 1000)} seconds.`));
      }, timeoutMs) : null;
      this.pending.set(id, {
        resolve: (value) => { if (timer) clearTimeout(timer); resolve(value); },
        reject: (error) => { if (timer) clearTimeout(timer); reject(error); },
      });
      this.send({ jsonrpc: '2.0', id, method, params });
    });
  }

  notify(method, params) { this.send({ jsonrpc: '2.0', method, params }); }

  onData(chunk) {
    this.buffer += chunk;
    let index;
    while ((index = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      if (!line) continue;
      let message;
      try { message = JSON.parse(line); } catch { emit({ type: 'log', agent: this.id, contextId: this.contextId, text: line }); continue; }
      this.onMessage(message).catch((error) => emit({ type: 'log', agent: this.id, contextId: this.contextId, text: `handler error: ${error.message}` }));
    }
  }

  async onMessage(message) {
    if (message.id !== undefined && (message.result !== undefined || message.error !== undefined)) {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message || 'ACP error'));
      else pending.resolve(message.result);
      return;
    }
    const { id, method, params } = message;
    const reply = (result) => this.send({ jsonrpc: '2.0', id, result });
    const fail = (code, msg) => this.send({ jsonrpc: '2.0', id, error: { code, message: msg } });
    switch (method) {
      case 'session/update':
        emit({ type: 'update', agent: this.id, contextId: this.contextId, sessionId: params.sessionId, update: params.update });
        return;
      case 'session/request_permission': {
        const options = params.options || [];
        const pick = (kinds) => options.find((option) => kinds.includes(option.kind));
        if (this.permissionPolicy === 'allow') {
          const option = pick(['allow_always', 'allow_once']) || options[0];
          this.logDecision('auto-allowed', params.toolCall, option);
          return reply({ outcome: { outcome: 'selected', optionId: option.optionId } });
        }
        const requestId = `perm-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
        emit({ type: 'permission', agent: this.id, contextId: this.contextId, requestId, toolCall: params.toolCall, options });
        const decision = await new Promise((resolve) => {
          const timer = setTimeout(() => { this.permissionWaiters.delete(requestId); resolve(null); }, 10 * 60 * 1000);
          this.permissionWaiters.set(requestId, (optionId) => { clearTimeout(timer); resolve(optionId); });
        });
        if (!decision) {
          this.logDecision('timed-out', params.toolCall, null);
          return reply({ outcome: { outcome: 'cancelled' } });
        }
        const chosen = options.find((option) => option.optionId === decision);
        this.logDecision(chosen && String(chosen.kind || '').startsWith('allow') ? 'allowed' : 'rejected', params.toolCall, chosen || { optionId: decision });
        return reply({ outcome: { outcome: 'selected', optionId: decision } });
      }
      case 'fs/read_text_file':
      case 'fs/write_text_file': {
        // Same approved folders as the working folder: anything else is refused, told to the agent and logged.
        const allowed = safety.checkFilePath(params && params.path, approvedRoots());
        if (!allowed.ok) {
          activityLog().append({ agent: this.id, contextId: this.contextId, event: 'fs-refused', decision: 'refused', tool: method, cwd: params && params.path, detail: allowed.reason });
          return fail(-32000, allowed.reason);
        }
        try {
          if (method === 'fs/read_text_file') return reply({ content: fs.readFileSync(allowed.path, 'utf8') });
          fs.writeFileSync(allowed.path, params.content, 'utf8');
          return reply(null);
        } catch (error) { return fail(-32000, error.message); }
      }
      default:
        if (id !== undefined) fail(-32601, `Unsupported client method: ${method}`);
    }
  }

  answerPermission(requestId, optionId) {
    const waiter = this.permissionWaiters.get(requestId);
    if (!waiter) return false;
    this.permissionWaiters.delete(requestId);
    waiter(optionId);
    return true;
  }

  async initialize(cwd, mcpUrl) {
    const init = await this.request('initialize', {
      protocolVersion: ACP_PROTOCOL_VERSION,
      clientCapabilities: { fs: { readTextFile: true, writeTextFile: true }, terminal: false },
      clientInfo: { name: 'ai-video-production-editor', version: '1.0.0' },
    });
    const newSession = () => this.request('session/new', {
      cwd,
      mcpServers: mcpUrl ? [{ name: 'studio', type: 'http', url: mcpUrl, headers: [{ name: 'Authorization', value: `Bearer ${studioMcp.getToken()}` }] }] : [],
    });
    let session;
    try {
      session = await newSession();
    } catch (error) {
      // Gemini CLI refuses a session until it is authenticated: do that with the method the environment
      // points at (the CLI's own saved login for Google sign-in), then ask again.
      if (!this.agent.direct || !gemini.isAuthError(error)) throw error;
      const methodId = gemini.pickAuthMethod(init && init.authMethods);
      if (!methodId) throw new Error(`${this.agent.label} is not signed in. ${this.agent.loginHint}`);
      try {
        // Saved logins answer in a second or two. A method that opens a browser sign-in would otherwise wait
        // for ever with the editor showing "Starting…", so give up and say how to sign in.
        await this.request('authenticate', { methodId }, { timeoutMs: gemini.AUTH_TIMEOUT_MS });
        session = await newSession();
      } catch (authError) {
        throw new Error(`${this.agent.label} could not sign in (${methodId}): ${String(authError.message).replace(/[.\s]+$/, '')}. ${this.agent.loginHint}`);
      }
    }
    this.sessionId = session.sessionId;
    this.modelOption = this.agent.direct ? gemini.readGeminiModels(session) : readModelOption(session.configOptions);
    return session;
  }

  /**
   * Switch the session to the asked-for model. Returns the model now in use, or throws with the
   * models this login offers when the request matches none of them.
   */
  async useModel(wanted) {
    const option = this.modelOption;
    if (!option) throw new Error(`${this.agent.label} did not report any selectable models, so "${wanted}" cannot be chosen. Use Default.`);
    const value = matchModel(option.models, wanted);
    if (!value) throw new Error(`${this.agent.label} has no model matching "${wanted}". Available: ${option.models.map((model) => model.name).join(', ')}.`);
    if (option.current === value) return value;
    if (option.kind === 'set_model') {
      await this.request('session/set_model', { sessionId: this.sessionId, modelId: value });
      this.modelOption = { ...option, current: value };
      return value;
    }
    const result = await this.request('session/set_config_option', { sessionId: this.sessionId, configId: option.configId, value });
    this.modelOption = readModelOption(result && result.configOptions) || { ...option, current: value };
    return value;
  }

  async prompt(text) {
    if (!this.sessionId) throw new Error('No session.');
    return this.request('session/prompt', { sessionId: this.sessionId, prompt: [{ type: 'text', text }] });
  }

  cancel() {
    if (this.sessionId) this.notify('session/cancel', { sessionId: this.sessionId });
  }

  stop() {
    // Gemini CLI starts a second process of its own; on Windows only the whole tree stops it.
    if (this.proc && !this.proc.killed && process.platform === 'win32' && this.agent.direct && this.proc.pid) {
      try { spawn('taskkill', ['/PID', String(this.proc.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }); } catch { /* fall through to kill */ }
    }
    if (this.proc && !this.proc.killed) this.proc.kill('SIGTERM');
    this.proc = null;
    sessions.delete(this.sessionKey);
  }
}

const ensureSession = async (id, { cwd, permissionPolicy, contextId = 'default' } = {}) => {
  const agent = AGENTS[id];
  if (!agent) throw new Error(`Unknown agent: ${id}`);
  const key = sessionKey(id, contextId);
  let connection = sessions.get(key);
  if (connection && connection.proc && !connection.proc.killed) {
    if (permissionPolicy) connection.setPolicy(permissionPolicy, 'prompt');
    return connection;
  }
  const launch = resolveDirectLaunch(agent);
  const binary = agent.direct ? (launch && launch.entry) : findBinary(agent.binary);
  if (!binary) throw new Error(`${agent.label} is not installed (looked for \`${agent.binary}\` on PATH).`);
  const adapter = agent.direct ? null : resolveAdapter(agent);
  if (!agent.direct && !adapter) throw new Error(`The ACP adapter for ${agent.label} is missing (${agent.adapterPackage}).`);
  // The agent works only inside an approved folder: the open project, the editor's agent workspace or a folder the user added.
  let wanted = cwd || projectRoot;
  if (!wanted) { wanted = agentWorkspace(); try { fs.mkdirSync(wanted, { recursive: true }); } catch { /* checked next */ } }
  const allowedCwd = safety.checkCwd(wanted, approvedRoots());
  if (!allowedCwd.ok) {
    activityLog().append({ agent: id, contextId, event: 'cwd-refused', decision: 'refused', cwd: wanted, detail: allowedCwd.reason });
    throw new Error(allowedCwd.reason);
  }
  const { mcpUrl } = await studioMcp.start();
  const scopedMcpUrl = mcpUrl ? `${mcpUrl}?contextId=${encodeURIComponent(contextId)}` : null;
  connection = new AcpConnection(id, agent, adapter, binary, contextId);
  connection.launch = launch;
  if (id === 'codex') connection.codexPath = await pickCodexPath(binary, adapter);
  connection.cwd = allowedCwd.cwd;
  if (permissionPolicy) connection.setPolicy(permissionPolicy, 'session start');
  activityLog().append({ agent: id, contextId, event: 'session-start', policy: connection.permissionPolicy, cwd: allowedCwd.cwd });
  connection.start(allowedCwd.cwd);
  sessions.set(key, connection);
  try {
    await connection.initialize(allowedCwd.cwd, scopedMcpUrl);
  } catch (error) {
    connection.stop();
    throw error;
  }
  emit({ type: 'session', agent: id, contextId, sessionId: connection.sessionId });
  emitModels(connection);
  return connection;
};

/** Tell the editor which models this login offers, so its picker can list the real ones. */
const emitModels = (connection) => {
  const option = connection.modelOption;
  if (option) emit({ type: 'models', agent: connection.id, contextId: connection.contextId, current: option.current, models: option.models });
};

const prompt = async ({ agent, text, cwd, permissionPolicy, contextId = 'default', model }) => {
  // The agent programs talk to their own services, which the editor cannot stop from outside.
  if (localOnly.isEnabled()) throw new Error(localOnly.blockedMessage('the agent'));
  const connection = await ensureSession(agent, { cwd, permissionPolicy, contextId });
  emit({ type: 'turn', agent, contextId, phase: 'start' });
  try {
    // An empty model means "leave the agent on its own default".
    if (typeof model === 'string' && model.trim()) {
      await connection.useModel(model.trim());
      emitModels(connection);
    }
    const result = await connection.prompt(text);
    emit({ type: 'turn', agent, contextId, phase: 'end', stopReason: result && result.stopReason });
    return { ok: true, stopReason: result && result.stopReason };
  } catch (error) {
    emit({ type: 'turn', agent, contextId, phase: 'error', error: error.message });
    throw error;
  }
};

// Context-aware calls affect one conversation. Calls without a context remain
// backwards compatible with the task centre and stop every session for an agent.
const cancel = ({ agent, contextId }) => {
  for (const connection of matchingSessionValues(sessions, agent, contextId)) connection.cancel();
  return { ok: true };
};
const stop = ({ agent, contextId }) => {
  for (const connection of matchingSessionValues(sessions, agent, contextId)) connection.stop();
  return { ok: true };
};
const answerPermission = ({ agent, contextId, requestId, optionId }) => {
  for (const connection of matchingSessionValues(sessions, agent, contextId)) {
    if (connection.answerPermission(requestId, optionId)) return { ok: true };
  }
  return { ok: false };
};

/** Settings, Agents: switch one running session between 'ask' and 'allow'. */
const setPolicy = ({ agent, contextId, policy }) => {
  if (policy !== 'ask' && policy !== 'allow') return { ok: false, error: 'Policy must be ask or allow.' };
  let changed = 0;
  for (const connection of matchingSessionValues(sessions, agent, contextId)) {
    if (connection.setPolicy(policy, 'settings')) changed += 1;
  }
  return { ok: true, changed };
};

// Open the user's terminal with the CLI's own login command — we stay out of the auth flow.
const openLogin = async ({ agent }) => {
  const meta = AGENTS[agent];
  if (!meta) throw new Error(`Unknown agent: ${agent}`);
  if (process.platform === 'darwin') {
    await execFileAsync('osascript', ['-e', `tell application "Terminal" to activate`, '-e', `tell application "Terminal" to do script "${meta.loginCommand}"`]);
    return { ok: true };
  }
  return { ok: false, hint: meta.loginHint };
};

const dispose = () => {
  for (const connection of sessions.values()) connection.stop();
  sessions.clear();
  studioMcp.stop();
};

const broadcast = (event) => {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send('localAgents:event', event);
  }
};
onEvent(broadcast);

module.exports = { list, prompt, cancel, stop, answerPermission, openLogin, dispose, onEvent, parseVersion, compareVersions, setPolicy, noteProjectFolder, rootsInfo, addRoot, removeRoot, getActivity, getActivityText };
