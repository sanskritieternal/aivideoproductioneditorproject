/**
 * "Local only" (audit WP-41): when the user switches it on, nothing the editor itself does leaves this computer.
 * Three places are closed: connections made by the main process (every Node client ends in Socket.connect), requests
 * made by the editor's windows, and the signed-in agents, which run as their own programs and always go online.
 */
const fs = require('fs');
const net = require('net');
const path = require('path');

const SETTINGS_NAME = 'local-only.json';
let enabled = false;
let settingsFile = null;

const isLoopbackHost = (host) => {
  const name = String(host || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return name === '' || name === 'localhost' || name.endsWith('.localhost') || name === '::1' || name === '0.0.0.0' || /^127(\.\d{1,3}){3}$/.test(name) || /^::ffff:127\./.test(name);
};

/** False for a web or socket address on another computer; files, data and the app's own schemes are local. */
const isLocalUrl = (url) => {
  let parsed;
  try { parsed = new URL(String(url)); } catch { return true; }
  if (!/^(https?|wss?|ftp):$/.test(parsed.protocol)) return true;
  return isLoopbackHost(parsed.hostname);
};

const blockedMessage = (what) => `Local only is on, so this step was not run: it would go online${what ? ` (${what})` : ''}. Switch Local only off in Settings to run it.`;

const isEnabled = () => enabled;

const setEnabled = (value) => {
  enabled = Boolean(value);
  if (settingsFile) {
    fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
    fs.writeFileSync(settingsFile, JSON.stringify({ enabled }));
  }
  return enabled;
};

/** The host a Socket.connect call goes to, or null for a pipe or a path. */
const connectHost = (args) => {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (first && typeof first === 'object') return first.path ? null : first.host || 'localhost';
  if (typeof first === 'number' || /^\d+$/.test(String(first))) {
    const second = Array.isArray(args[0]) ? args[0][1] : args[1];
    return typeof second === 'string' ? second : 'localhost';
  }
  return null;
};

let guarded = false;
const guardSockets = () => {
  if (guarded) return;
  guarded = true;
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function localOnlyConnect(...args) {
    const host = enabled ? connectHost(args) : null;
    if (host !== null && !isLoopbackHost(host)) {
      process.nextTick(() => this.destroy(new Error(blockedMessage(host))));
      return this;
    }
    return connect.apply(this, args);
  };
};

/** At start-up: read the saved switch, then close the three ways out. */
const install = ({ app, ipcMain, session }) => {
  settingsFile = path.join(app.getPath('userData'), SETTINGS_NAME);
  try { enabled = JSON.parse(fs.readFileSync(settingsFile, 'utf8')).enabled === true; } catch { enabled = false; }
  guardSockets();
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => callback({ cancel: enabled && !isLocalUrl(details.url) }));
  ipcMain.handle('localOnly:get', () => enabled);
  ipcMain.handle('localOnly:set', (_event, value) => setEnabled(value));
};

module.exports = { install, guardSockets, isEnabled, setEnabled, isLoopbackHost, isLocalUrl, connectHost, blockedMessage };
