const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const Module = require('module');

// The server needs electron's app, ipcMain and BrowserWindow. Stub them and keep its files in a temp folder.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-mcp-test-'));
process.env.STUDIO_CONNECT_FILE = path.join(tmp, 'discovery', 'studio-connect.json');
const handlers = new Map();
const electronStub = {
  app: { getPath: () => path.join(tmp, 'userData') },
  ipcMain: { handle: (channel, fn) => handlers.set(channel, fn), on: (channel, fn) => handlers.set(channel, fn) },
  BrowserWindow: { getAllWindows: () => [], fromWebContents: () => null },
};
const originalLoad = Module._load;
Module._load = function patched(request, ...rest) {
  if (request === 'electron') return electronStub;
  return originalLoad.call(this, request, ...rest);
};
const server = require('./studio-mcp-server');
Module._load = originalLoad;

const call = ({ port, path: urlPath, method = 'GET', headers = {}, body }) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path: urlPath, method, headers }, (res) => {
    let data = '';
    res.on('data', (chunk) => { data += chunk; });
    res.on('end', () => resolve({ status: res.statusCode, body: data ? JSON.parse(data) : null }));
  });
  req.on('error', reject);
  if (body) req.write(body);
  req.end();
});

let info;
test.before(async () => {
  // The renderer registers its tools; without them an API call would wait for them.
  handlers.get('studioTools:register')({ sender: { id: 1, isDestroyed: () => false } }, [{ name: 'demo_tool', description: 'd' }]);
  info = await server.start();
});
test.after(() => {
  server.stop();
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('it listens on the loopback address only', () => {
  assert.match(info.mcpUrl, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/);
  assert.match(info.apiUrl, /^http:\/\/127\.0\.0\.1:\d+\/api$/);
});

test('health needs no token and reveals only the tool count', async () => {
  const res = await call({ port: info.port, path: '/api/health' });
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body).sort(), ['app', 'ok', 'tools']);
});

test('every other route is refused without a token, and with a wrong or empty one', async () => {
  for (const urlPath of ['/api/tools', '/mcp']) {
    for (const headers of [{}, { authorization: 'Bearer wrong' }, { authorization: 'Bearer ' }, { 'x-studio-token': 'nope' }, { authorization: `Basic ${info.token}` }]) {
      const res = await call({ port: info.port, path: urlPath, headers });
      assert.equal(res.status, 401, `${urlPath} with ${JSON.stringify(headers)}`);
    }
  }
});

test('a token of a different length is refused without throwing', async () => {
  const res = await call({ port: info.port, path: '/api/tools', headers: { authorization: `Bearer ${info.token}extra` } });
  assert.equal(res.status, 401);
});

test('the right token works as a Bearer header and as x-studio-token', async () => {
  const bearer = await call({ port: info.port, path: '/api/tools', headers: { authorization: `Bearer ${info.token}` } });
  assert.equal(bearer.status, 200);
  assert.equal(bearer.body.tools[0].name, 'demo_tool');
  const header = await call({ port: info.port, path: '/api/tools', headers: { 'x-studio-token': info.token } });
  assert.equal(header.status, 200);
});

test('a browser page is refused even with the right token (DNS rebinding and drive-by pages)', async () => {
  const res = await call({ port: info.port, path: '/api/tools', headers: { authorization: `Bearer ${info.token}`, origin: 'https://evil.example' } });
  assert.equal(res.status, 403);
});

test('a request for another host name is refused even with the right token', async () => {
  const res = await call({ port: info.port, path: '/api/tools', headers: { authorization: `Bearer ${info.token}`, host: 'evil.example' } });
  assert.equal(res.status, 403);
});

test('an unknown tool is a 404 and an unknown route is a 404, not a crash', async () => {
  const auth = { authorization: `Bearer ${info.token}` };
  const tool = await call({ port: info.port, path: '/api/tools/not_a_tool', method: 'POST', headers: auth, body: '{}' });
  assert.equal(tool.status, 404);
  const route = await call({ port: info.port, path: '/api/other', headers: auth });
  assert.equal(route.status, 404);
});

test('a malformed MCP body is answered with an error, not a crash', async () => {
  const res = await call({ port: info.port, path: '/mcp', method: 'POST', headers: { authorization: `Bearer ${info.token}`, 'content-type': 'application/json' }, body: '{not json' });
  assert.ok(res.status >= 400 && res.status < 500, `got ${res.status}`);
});

test('the connection file is readable by its owner only', { skip: process.platform === 'win32' }, () => {
  const mode = fs.statSync(server.DISCOVERY_FILE).mode & 0o777;
  assert.equal(mode & 0o077, 0, `mode was ${mode.toString(8)}`);
  const content = JSON.parse(fs.readFileSync(server.DISCOVERY_FILE, 'utf8'));
  assert.equal(content.token, info.token);
});

test('regenerating the token locks out the old one at once', async () => {
  const old = info.token;
  const fresh = server.regenerateToken();
  assert.notEqual(fresh, old);
  assert.equal((await call({ port: info.port, path: '/api/tools', headers: { authorization: `Bearer ${old}` } })).status, 401);
  assert.equal((await call({ port: info.port, path: '/api/tools', headers: { authorization: `Bearer ${fresh}` } })).status, 200);
});

const rpc = (port, token, method, params) => call({
  port, path: '/mcp', method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
});

test('the screenshot tools are listed over MCP next to the editor tools', async () => {
  const token = server.getToken();
  const res = await rpc(info.port, token, 'tools/list', {});
  assert.equal(res.status, 200);
  const names = res.body.result.tools.map((tool) => tool.name);
  assert.ok(names.includes('studio_screenshot'));
  assert.ok(names.includes('studio_ui_elements'));
  assert.ok(names.includes('demo_tool'), 'the editor\'s own tools are still there');
});

test('a screenshot with no editor window open is an error the agent can read, not a crash', async () => {
  const token = server.getToken();
  const res = await rpc(info.port, token, 'tools/call', { name: 'studio_screenshot', arguments: {} });
  assert.equal(res.status, 200);
  const result = res.body.result;
  assert.equal(result.isError, true);
  assert.match(JSON.stringify(result.content), /No editor window|not available|window/i);
});

test('the screenshot tools need the token like every other MCP call', async () => {
  const res = await call({ port: info.port, path: '/mcp', method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'studio_screenshot', arguments: {} } }) });
  assert.equal(res.status, 401);
});

test('before the tools have arrived a call says the editor is still starting, not that the tool is unknown', async () => {
  const register = handlers.get('studioTools:register');
  const sender = { id: 1, isDestroyed: () => false };
  register({ sender }, []);
  try {
    const { token } = JSON.parse(fs.readFileSync(process.env.STUDIO_CONNECT_FILE, 'utf8'));
    const res = await call({ port: info.port, path: '/api/tools/demo_tool', method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: '{}' });
    assert.equal(res.status, 503);
    assert.match(res.body.error, /still starting/);
  } finally {
    register({ sender }, [{ name: 'demo_tool', description: 'd' }]);
  }
});

const until = async (check) => { for (let i = 0; i < 200 && !check(); i += 1) await new Promise((resolve) => setTimeout(resolve, 10)); assert.ok(check(), 'timed out waiting'); };

/** A stand-in editor page that records the calls sent to it and answers only when told to. */
const editorPage = () => {
  const sent = [];
  handlers.get('studioTools:register')({ sender: { id: 2, isDestroyed: () => false, send: (_channel, payload) => sent.push(payload) } }, [{ name: 'demo_tool', description: 'd' }]);
  return { sent, answer: (index) => handlers.get('studioTools:result')({}, { callId: sent[index].callId, result: { ok: true } }) };
};

test('a call is sent to the page with the time after which it must not run any more', async () => {
  const page = editorPage();
  const before = Date.now();
  const pending = rpc(info.port, server.getToken(), 'tools/call', { name: 'demo_tool', arguments: {} });
  await until(() => page.sent.length === 1);
  assert.ok(page.sent[0].expiresAt >= before + 15 * 60 * 1000);
  page.answer(0);
  assert.equal((await pending).status, 200);
});

test('requests still waiting when the caller hangs up are not run', async () => {
  const page = editorPage();
  const message = (id) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'demo_tool', arguments: { n: id } } });
  const req = http.request({ host: '127.0.0.1', port: info.port, path: '/mcp', method: 'POST', headers: { authorization: `Bearer ${server.getToken()}`, 'content-type': 'application/json' } });
  req.on('error', () => undefined);
  req.end(JSON.stringify([message(1), message(2)]));
  await until(() => page.sent.length === 1);
  req.destroy();
  await new Promise((resolve) => setTimeout(resolve, 100));
  page.answer(0);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(page.sent.length, 1, 'the second request was dropped');
});

test('plan 96 follow-up: a control in a closed drawer or hidden tab pane is opened before it is measured', () => {
  // a tiny fake page: drawer (details, closed) > pane (tabpanel, hidden) > control; the tab shows the pane when clicked
  const clicks = [];
  const make = (props, parent) => Object.assign({ nodeType: 1, parentElement: parent || null, hasAttribute(name) { return Boolean(this.attrs && name in this.attrs); }, getAttribute(name) { return (this.attrs && this.attrs[name]) || null; } }, props);
  const drawer = make({ tagName: 'DETAILS', open: false, attrs: {} });
  const pane = make({ tagName: 'DIV', id: 'fl-pane-sound', attrs: { role: 'tabpanel', hidden: '' } }, drawer);
  const control = make({ tagName: 'SELECT', attrs: {} }, pane);
  const tab = { click: () => { clicks.push('tab'); delete pane.attrs.hidden; } };
  const document = { querySelector: (selector) => (selector === '[aria-controls="fl-pane-sound"]' ? tab : null) };
  const revealFolds = new Function('document', `${server.REVEAL_FOLDS_SOURCE}; return revealFolds;`)(document);
  assert.equal(revealFolds(control), true);
  assert.equal(drawer.open, true);
  assert.deepEqual(clicks, ['tab']);
  assert.equal(revealFolds(control), false, 'a control already on screen is left alone');
});

test('the locate and list scripts reveal folds and list folded controls', () => {
  const locate = server.LOCATE_SCRIPT({ target: 'filming.pane.sound' });
  assert.match(locate, /revealFolds\(el\)/);
  assert.match(locate, /^\(async \(\) =>/);
  const list = server.LIST_SCRIPT('', 10);
  assert.match(list, /folded: true/);
});

// A small fake page for the text lookup: every node says whether it is on screen and whether it sits in a folded place.
const runLocate = async (nodes, query, tabs = {}) => {
  const vm = require('vm');
  const made = nodes.map((spec) => ({
    nodeType: 1,
    parentElement: null,
    tagName: spec.tag || 'DIV',
    get open() { return spec.open; },
    set open(value) { spec.open = value; },
    textContent: spec.text,
    innerText: spec.visible ? spec.text : '',
    id: spec.id,
    attrs: spec.attrs || {},
    spec,
    hasAttribute(name) { return name in this.attrs; },
    getAttribute(name) { return this.attrs[name] || null; },
    closest() { return spec.folded && !spec.visible ? this : null; },
    scrollIntoView() {},
    getBoundingClientRect() { return spec.visible ? { left: 10, top: 20, width: spec.area || 100, height: 10, right: 110, bottom: 30 } : { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; },
  }));
  made.forEach((node, i) => { if (nodes[i].parent !== undefined) node.parentElement = made[nodes[i].parent]; });
  const document = {
    querySelectorAll: (selector) => (selector === 'body *' ? made : []),
    querySelector: (selector) => { const m = /aria-controls="(.+)"/.exec(selector); return m && tabs[m[1]] ? { click: () => tabs[m[1]](made) } : null; },
  };
  const context = vm.createContext({ document, getComputedStyle: () => ({ visibility: 'visible', display: 'block' }), innerWidth: 1600, innerHeight: 900, setTimeout, Promise, JSON });
  return vm.runInContext(server.LOCATE_SCRIPT(query), context);
};

test('APP-864: a text lookup opens a closed drawer and a hidden tab pane when nothing visible has the text', async () => {
  const nodes = [
    { tag: 'DETAILS', open: false, visible: true, text: 'Filming setup', id: 'd' },
    { tag: 'DIV', visible: false, folded: true, text: 'Sound & music tab body', id: 'fl-pane-sound', attrs: { role: 'tabpanel', hidden: '' }, parent: 0 },
    { tag: 'SPAN', visible: false, folded: true, text: 'Sound & music', attrs: { 'data-automation-id': 'x' }, parent: 1 },
  ];
  const clicked = [];
  const found = await runLocate(nodes, { target: null, text: 'sound & MUSIC' }, {
    'fl-pane-sound': (made) => { clicked.push('tab'); made[2].spec.visible = true; made[2].innerText = 'Sound & music'; made[1].spec.visible = true; },
  });
  assert.deepEqual(clicked, ['tab']);
  assert.equal(found.tag, 'span', 'the smallest folded element was chosen');
  assert.equal(found.id, 'x');
  assert.equal(found.width, 100);
});

test('APP-864: a closed details element is opened for a text lookup', async () => {
  const nodes = [{ tag: 'P', visible: false, folded: true, text: 'Hidden hint', parent: 1 }, { tag: 'DETAILS', open: false, visible: true, text: 'x' }];
  const found = await runLocate(nodes, { target: null, text: 'hidden hint' });
  assert.equal(found.tag, 'p');
  assert.equal(nodes[1].open, true, 'the drawer was opened');
});

test('APP-864: a visible match wins over a folded one and nothing is opened', async () => {
  const nodes = [
    { tag: 'BUTTON', visible: true, text: 'Sound & music', area: 60 },
    { tag: 'SPAN', visible: false, folded: true, text: 'Sound & music', attrs: { 'data-automation-id': 'folded' } },
  ];
  const found = await runLocate(nodes, { target: null, text: 'sound' }, { never: () => assert.fail('no fold should be opened') });
  assert.equal(found.tag, 'button');
  assert.equal(found.width, 60);
});

test('APP-864: text that is nowhere gives null, so the caller reports not found', async () => {
  const nodes = [{ tag: 'DIV', visible: true, text: 'Something else' }, { tag: 'DIV', visible: false, folded: true, text: 'Also else' }];
  assert.equal(await runLocate(nodes, { target: null, text: 'Sound & music' }), null);
});

test('APP-864: the screenshot tool description says text is also found in folded places', () => {
  const source = fs.readFileSync(path.join(__dirname, 'studio-mcp-server.js'), 'utf8');
  assert.match(source, /closed drawer or hidden tab/);
});
test('the small tool list is off until switched on, and then finds and runs the other tools', async () => {
  const ran = [];
  const sender = { id: 1, isDestroyed: () => false, send: (_channel, job) => { ran.push([job.name, job.args]); handlers.get('studioTools:result')({ sender }, { callId: job.callId, result: 'done' }); } };
  handlers.get('studioTools:register')({ sender }, [{ name: 'demo_tool', description: 'A demo tool.' }]);
  const ask = async (method, params) => { const now = server.getInfo(); return (await rpc(now.port || info.port, server.getToken(), method, params)).body.result; };
  const names = async () => (await ask('tools/list')).tools.map((tool) => tool.name);
  assert.ok((await names()).includes('demo_tool'));
  await handlers.get('studioTools:smallList')({}, true);
  try {
    const small = await names();
    assert.ok(!small.includes('demo_tool'));
    assert.ok(small.includes('studio_find_tools') && small.includes('studio_run_tool'));
    const found = JSON.parse((await ask('tools/call', { name: 'studio_find_tools', arguments: { query: 'demo' } })).content[0].text);
    assert.equal(found.tools[0].name, 'demo_tool');
    const run = await ask('tools/call', { name: 'studio_run_tool', arguments: { name: 'demo_tool', arguments: { a: 1 } } });
    assert.equal(run.isError, false);
    assert.deepEqual(ran, [['demo_tool', { a: 1 }]]);
  } finally {
    await handlers.get('studioTools:smallList')({}, false);
  }
});
