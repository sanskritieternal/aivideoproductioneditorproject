const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { PROVIDERS, SUPPORTED, makePkce, authUrlFor, parseCallback, createStore, statusOf, exchangeCode, runSignIn, saveBotToken, runClientCredentials, CALLBACK_PATH, FIXED_PORTS, redirectUrisFor } = require('./publish-accounts');

const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), 'publish-accounts-test-'));
// A stand-in for the operating system's keychain: reversible, and the stored text is not the secret.
const fakeSafe = {
  encrypt: (text) => Buffer.from(`enc:${text}`, 'utf8'),
  decrypt: (buffer) => buffer.toString('utf8').replace(/^enc:/, ''),
};

test('every platform with a public API is listed, and the export-only ones are not', () => {
  assert.deepEqual(SUPPORTED.slice().sort(), ['dailymotion', 'facebook', 'instagram', 'linkedin', 'pinterest', 'telegram', 'threads', 'tiktok', 'vimeo', 'x', 'youtube'].sort());
  for (const id of ['snapchat', 'whatsapp', 'wechat', 'bilibili', 'rumble']) assert.equal(SUPPORTED.includes(id), false, id);
});

test('the PKCE challenge is the base64url SHA-256 of the verifier', () => {
  const { verifier, challenge } = makePkce();
  const expected = crypto.createHash('sha256').update(verifier).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(challenge, expected);
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
});

test('the sign-in address uses each platform\'s own app-ID parameter, and PKCE only where the platform takes it', () => {
  const tiktok = new URL(authUrlFor('tiktok', { clientId: 'KEY', redirectUri: 'http://127.0.0.1:1/callback', challenge: 'CH', state: 'ST' }));
  assert.equal(tiktok.searchParams.get('client_key'), 'KEY');
  assert.equal(tiktok.searchParams.get('client_id'), null);
  assert.equal(tiktok.searchParams.get('code_challenge_method'), 'S256');
  const meta = new URL(authUrlFor('facebook', { clientId: 'APP', redirectUri: 'http://127.0.0.1:1/callback', challenge: 'CH', state: 'ST' }));
  assert.equal(meta.searchParams.get('client_id'), 'APP');
  assert.equal(meta.searchParams.get('code_challenge'), null);
  const google = new URL(authUrlFor('youtube', { clientId: 'G', redirectUri: 'http://127.0.0.1:1/callback', challenge: 'CH', state: 'ST' }));
  assert.equal(google.searchParams.get('access_type'), 'offline');
  assert.match(google.searchParams.get('scope'), /youtube\.upload/);
});

test('a callback with the right state gives the code; a wrong state, an error or the wrong path does not', () => {
  assert.equal(parseCallback(`${CALLBACK_PATH}?code=XYZ&state=S1`, 'S1'), 'XYZ');
  assert.throws(() => parseCallback(`${CALLBACK_PATH}?code=XYZ&state=other`, 'S1'), /did not match/);
  assert.throws(() => parseCallback(`${CALLBACK_PATH}?error=access_denied&state=S1`, 'S1'), /access_denied/);
  assert.throws(() => parseCallback(`${CALLBACK_PATH}?state=S1`, 'S1'), /no code/);
  assert.throws(() => parseCallback('/other?code=1&state=S1', 'S1'), /Not the sign-in page/);
});

test('the store keeps the token and the client secret encrypted and never reports either', async () => {
  const root = scratch();
  const store = createStore({ root, ...fakeSafe });
  await store.setCredentials('tiktok', { clientId: '  key-1 ', clientSecret: 'SECRET-XYZ' });
  await store.saveAccount('tiktok', { token: 'TOKEN-ABC', channelTitle: 'Film' });
  const raw = fs.readFileSync(path.join(root, 'accounts.json'), 'utf8');
  assert.equal(raw.includes('SECRET-XYZ'), false, 'the secret must not be written in plain text');
  assert.equal(raw.includes('TOKEN-ABC'), false, 'the token must not be written in plain text');
  assert.equal(await store.token('tiktok'), 'TOKEN-ABC');
  assert.equal((await store.credentials('tiktok')).clientSecret, 'SECRET-XYZ');
  const status = statusOf(await store.read(), 'tiktok');
  assert.deepEqual(Object.keys(status).sort(), ['channelTitle', 'clientIdSet', 'connected', 'connectedAt', 'idHint', 'idLabel', 'kind', 'name', 'needsSecret', 'optionalSecret', 'platform', 'redirectUris', 'secretSet', 'supported']);
  assert.equal(status.connected, true);
  assert.equal(status.secretSet, true);
  assert.equal(JSON.stringify(status).includes('TOKEN-ABC'), false);
  assert.equal(JSON.stringify(status).includes('SECRET-XYZ'), false);
});

test('without a keychain nothing secret is saved', async () => {
  const root = scratch();
  const store = createStore({ root, encrypt: null, decrypt: null });
  await assert.rejects(store.saveAccount('youtube', { token: 'x' }), /cannot keep a sign-in safely/);
  await assert.rejects(store.setCredentials('tiktok', { clientId: 'k', clientSecret: 's' }), /cannot keep a sign-in safely/);
  assert.equal(fs.existsSync(path.join(root, 'accounts.json')), false);
});

test('disconnect removes the account and keeps the client ID', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  await store.setCredentials('x', { clientId: 'id-2' });
  await store.saveAccount('x', { token: 't' });
  await store.removeAccount('x');
  assert.equal(statusOf(await store.read(), 'x').connected, false);
  assert.equal((await store.credentials('x')).clientId, 'id-2');
});

test('a platform\'s refusal keeps nothing', async () => {
  const fetchImpl = async () => ({ ok: false, json: async () => ({ error: 'invalid_grant' }) });
  await assert.rejects(exchangeCode({ fetchImpl, platform: 'youtube', clientId: 'c', code: 'x', verifier: 'v', redirectUri: 'r' }), /invalid_grant/);
});

test('a good Google exchange returns the refresh token and the channel title; a failed channel lookup is not an error', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (String(url).includes('oauth2')) return { ok: true, json: async () => ({ refresh_token: 'RT', access_token: 'AT' }) };
    throw new Error('network down');
  };
  const result = await exchangeCode({ fetchImpl, platform: 'youtube', clientId: 'c', code: 'x', verifier: 'v', redirectUri: 'r' });
  assert.deepEqual(result, { token: 'RT', channelTitle: '' });
  assert.equal(calls.length, 2);
});

test('Meta returns only an access token, and the exchange sends the secret in the query', async () => {
  let requested = '';
  const fetchImpl = async (url) => { requested = String(url); return { ok: true, json: async () => ({ access_token: 'META-AT' }) }; };
  const result = await exchangeCode({ fetchImpl, platform: 'facebook', clientId: 'APP', clientSecret: 'S', code: 'C', verifier: 'v', redirectUri: 'r' });
  assert.equal(result.token, 'META-AT');
  const url = new URL(requested);
  assert.equal(url.searchParams.get('client_secret'), 'S');
  assert.equal(url.searchParams.get('code_verifier'), null);
});

test('a full sign-in saves the account, using a fake browser and a fake Google', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  await store.setCredentials('youtube', { clientId: 'client-x' });
  const fetchImpl = async (url) => {
    if (String(url).includes('oauth2')) return { ok: true, json: async () => ({ refresh_token: 'RT-9', access_token: 'AT' }) };
    return { ok: true, json: async () => ({ items: [{ snippet: { title: 'Film Channel' } }] }) };
  };
  const openExternal = async (url) => {
    const parsed = new URL(url);
    const redirect = new URL(parsed.searchParams.get('redirect_uri'));
    const state = parsed.searchParams.get('state');
    setImmediate(() => { http.get(`${redirect.origin}${redirect.pathname}?code=AUTH&state=${state}`, () => {}); });
  };
  const status = await runSignIn({ store, platform: 'youtube', openExternal, fetchImpl, http, timeoutMs: 5000 });
  assert.equal(status.connected, true);
  assert.equal(status.channelTitle, 'Film Channel');
  assert.equal(await store.token('youtube'), 'RT-9');
});

test('a sign-in that needs a secret is refused before any browser opens when the secret is missing', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  await store.setCredentials('tiktok', { clientId: 'key' });
  let opened = false;
  await assert.rejects(
    runSignIn({ store, platform: 'tiktok', openExternal: async () => { opened = true; }, fetchImpl: async () => ({}), http }),
    /client secret first/,
  );
  assert.equal(opened, false);
});

test('a sign-in with no client ID is refused before any browser opens', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  let opened = false;
  await assert.rejects(
    runSignIn({ store, platform: 'youtube', openExternal: async () => { opened = true; }, fetchImpl: async () => ({}), http }),
    /Paste the google client id first/i,
  );
  assert.equal(opened, false);
});

test('Telegram signs in with a bot token, checked by getMe, and the bot name is the account', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  const fetchImpl = async (url) => {
    assert.match(String(url), /getMe$/);
    return { ok: true, json: async () => ({ ok: true, result: { username: 'film_bot' } }) };
  };
  const status = await saveBotToken({ store, platform: 'telegram', token: '123:ABC', fetchImpl });
  assert.equal(status.connected, true);
  assert.equal(status.channelTitle, '@film_bot');
  assert.equal(await store.token('telegram'), '123:ABC');
});

test('a bot token Telegram refuses is not kept', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  const fetchImpl = async () => ({ ok: false, json: async () => ({ ok: false }) });
  await assert.rejects(saveBotToken({ store, platform: 'telegram', token: 'bad', fetchImpl }), /did not accept/);
  assert.equal(await store.token('telegram'), null);
});

test('export-only and unknown platforms are not available', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  await assert.rejects(runSignIn({ store, platform: 'snapchat', openExternal: async () => {}, fetchImpl: async () => ({}), http }), /not available yet/);
  assert.equal(PROVIDERS.telegram.kind, 'token');
});

test('platforms that need an exactly registered redirect use the fixed ports; Google and TikTok take any port', () => {
  for (const id of ['x', 'vimeo', 'pinterest', 'instagram', 'facebook', 'threads', 'linkedin']) {
    assert.equal(PROVIDERS[id].fixedPort, true, id);
    assert.deepEqual(redirectUrisFor(id), FIXED_PORTS.map((port) => `http://127.0.0.1:${port}/callback`), id);
  }
  assert.deepEqual(redirectUrisFor('youtube'), ['http://127.0.0.1:*/callback']);
  assert.deepEqual(redirectUrisFor('tiktok'), ['http://127.0.0.1:*/callback/']);
  assert.deepEqual(redirectUrisFor('telegram'), []);
  assert.deepEqual(redirectUrisFor('dailymotion'), [], 'no browser step, so nothing to register');
});

test('Dailymotion signs in with its own client ID and secret, not a browser; a missing ID or secret is refused first', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  assert.equal(PROVIDERS.dailymotion.kind, 'client-credentials');
  await assert.rejects(runClientCredentials({ store, platform: 'dailymotion', fetchImpl: async () => ({}) }), /Paste the dailymotion api key/i);
  await store.setCredentials('dailymotion', { clientId: 'KEY' });
  await assert.rejects(runClientCredentials({ store, platform: 'dailymotion', fetchImpl: async () => ({}) }), /Paste the Dailymotion client secret/);
  await store.setCredentials('dailymotion', { clientSecret: 'SEC' });

  let body;
  const fetchImpl = async (url, options) => {
    assert.equal(url, 'https://oauth2.dailymotion.com/v2/token');
    body = new URLSearchParams(options.body);
    return { ok: true, json: async () => ({ access_token: 'AT' }) };
  };
  const status = await runClientCredentials({ store, platform: 'dailymotion', fetchImpl });
  assert.equal(body.get('grant_type'), 'client_credentials');
  assert.equal(body.get('client_id'), 'KEY');
  assert.equal(body.get('client_secret'), 'SEC');
  assert.equal(body.get('scope'), 'video.manage');
  assert.equal(status.connected, true);
  assert.equal(status.channelTitle, '', 'the app signs in, not a channel');
  assert.equal(await store.token('dailymotion'), 'AT');
});

test('Dailymotion refusing the exchange keeps nothing', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  await store.setCredentials('dailymotion', { clientId: 'KEY', clientSecret: 'WRONG' });
  const fetchImpl = async () => ({ ok: false, json: async () => ({ error: 'invalid_client', error_description: 'bad secret' }) });
  await assert.rejects(runClientCredentials({ store, platform: 'dailymotion', fetchImpl }), /bad secret/);
  assert.equal(await store.token('dailymotion'), null);
});

test('publishAccounts:connect runs Dailymotion\'s client-credentials path, not the OAuth browser sign-in', async () => {
  await assert.rejects(runSignIn({ store: createStore({ root: scratch(), ...fakeSafe }), platform: 'dailymotion', openExternal: async () => {}, fetchImpl: async () => ({}), http }), /signs in with a token, not a browser sign-in/);
});

test('a callback with or without the trailing slash is the sign-in page', () => {
  assert.equal(parseCallback('/callback/?code=A&state=S', 'S'), 'A');
  assert.equal(parseCallback('/callback?code=A&state=S', 'S'), 'A');
});

test('the URLs and scopes written from the platforms\' developer docs on 2026-12-09 stay as they are', () => {
  assert.equal(PROVIDERS.instagram.authUrl, 'https://www.instagram.com/oauth/authorize');
  assert.equal(PROVIDERS.instagram.tokenUrl, 'https://api.instagram.com/oauth/access_token');
  assert.equal(PROVIDERS.instagram.tokenMethod, undefined, 'Instagram takes a POST');
  assert.equal(PROVIDERS.threads.authUrl, 'https://threads.com/oauth/authorize');
  assert.equal(PROVIDERS.threads.tokenUrl, 'https://graph.threads.com/oauth/access_token');
  assert.match(PROVIDERS.facebook.authUrl, /\/v25\.0\/dialog\/oauth$/);
  assert.match(PROVIDERS.facebook.tokenUrl, /\/v25\.0\/oauth\/access_token$/);
  assert.equal(PROVIDERS.x.scope.includes('media.write'), false);
  assert.match(PROVIDERS.x.scope, /\bmedia\b/);
  assert.equal(PROVIDERS.linkedin.scope.includes('r_liteprofile'), false);
  assert.match(PROVIDERS.linkedin.scope, /openid profile/);
});

test('Pinterest and Vimeo send the client ID and secret as a Basic header, not in the body', async () => {
  for (const platform of ['pinterest', 'vimeo']) {
    let init;
    const fetchImpl = async (_url, options) => { init = options; return { ok: true, json: async () => ({ access_token: 'AT', refresh_token: 'RT' }) }; };
    const result = await exchangeCode({ fetchImpl, platform, clientId: 'ID', clientSecret: 'SEC', code: 'C', verifier: 'v', redirectUri: 'http://127.0.0.1:38201/callback' });
    assert.equal(result.token, 'RT');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.authorization, `Basic ${Buffer.from('ID:SEC').toString('base64')}`);
    assert.equal(init.body.includes('SEC'), false, platform);
    assert.equal(init.body.includes('client_id'), false, platform);
    assert.match(init.body, /grant_type=authorization_code/);
  }
});

test('Instagram and Threads exchange the code by POST, then trade the short token for the long one', async () => {
  for (const [platform, host] of [['instagram', 'graph.instagram.com'], ['threads', 'graph.threads.com']]) {
    const calls = [];
    const fetchImpl = async (url, options) => {
      calls.push({ url: String(url), options });
      if (calls.length === 1) return { ok: true, json: async () => ({ access_token: 'SHORT', user_id: 1 }) };
      return { ok: true, json: async () => ({ access_token: 'LONG' }) };
    };
    const result = await exchangeCode({ fetchImpl, platform, clientId: 'APP', clientSecret: 'SEC', code: 'C', verifier: 'v', redirectUri: 'r' });
    assert.equal(calls[0].options.method, 'POST', platform);
    assert.match(calls[0].options.body, /client_secret=SEC/);
    const second = new URL(calls[1].url);
    assert.equal(second.host, host);
    assert.match(second.searchParams.get('grant_type'), /exchange_token$/);
    assert.equal(second.searchParams.get('access_token'), 'SHORT');
    assert.equal(result.token, 'LONG', platform);
  }
});

test('if the long-token call fails, the short token from the sign-in is kept', async () => {
  let n = 0;
  const fetchImpl = async () => { n += 1; if (n === 1) return { ok: true, json: async () => ({ access_token: 'SHORT' }) }; return { ok: false, json: async () => ({}) }; };
  const result = await exchangeCode({ fetchImpl, platform: 'threads', clientId: 'A', clientSecret: 'S', code: 'C', verifier: 'v', redirectUri: 'r' });
  assert.equal(result.token, 'SHORT');
});

test('LinkedIn\'s account name is read from userinfo', async () => {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(String(url));
    if (urls.length === 1) return { ok: true, json: async () => ({ access_token: 'AT' }) };
    return { ok: true, json: async () => ({ name: 'Film Maker' }) };
  };
  const result = await exchangeCode({ fetchImpl, platform: 'linkedin', clientId: 'c', clientSecret: 's', code: 'x', verifier: 'v', redirectUri: 'r' });
  assert.equal(result.channelTitle, 'Film Maker');
  assert.equal(urls[1], 'https://api.linkedin.com/v2/userinfo');
});

test('a fixed-port sign-in listens on a fixed port, moves to the next when one is busy, and says so when all are busy', async () => {
  const store = createStore({ root: scratch(), ...fakeSafe });
  await store.setCredentials('x', { clientId: 'cid' });
  const blockers = [];
  const block = (port) => new Promise((resolve, reject) => { const b = http.createServer(); b.once('error', reject); b.listen(port, '127.0.0.1', () => { blockers.push(b); resolve(); }); });
  try {
    await block(FIXED_PORTS[0]);
    let redirectSeen = '';
    const fetchImpl = async () => ({ ok: true, json: async () => ({ access_token: 'XAT', refresh_token: 'XRT' }) });
    const openExternal = async (url) => {
      const parsed = new URL(url);
      redirectSeen = parsed.searchParams.get('redirect_uri');
      const redirect = new URL(redirectSeen);
      setImmediate(() => { http.get(`${redirect.origin}${redirect.pathname}?code=AUTH&state=${parsed.searchParams.get('state')}`, () => {}); });
    };
    const status = await runSignIn({ store, platform: 'x', openExternal, fetchImpl, http, timeoutMs: 5000 });
    assert.equal(status.connected, true);
    assert.equal(redirectSeen, `http://127.0.0.1:${FIXED_PORTS[1]}/callback`);
    for (const port of FIXED_PORTS.slice(1)) await block(port).catch(() => {});
    await assert.rejects(runSignIn({ store, platform: 'x', openExternal: async () => {}, fetchImpl, http, timeoutMs: 500 }), /are all in use/);
  } finally {
    for (const b of blockers) b.close();
  }
});

test('YouTube sends a pasted client secret, and works without one', async () => {
  const bodies = [];
  const fetchImpl = async (_url, init) => { bodies.push(String(init.body || '')); return { ok: true, json: async () => ({ refresh_token: 'R' }) }; };
  const base = { fetchImpl, platform: 'youtube', clientId: 'ID', code: 'C', verifier: 'V', redirectUri: 'http://127.0.0.1:1/callback' };
  await exchangeCode({ ...base, clientSecret: 'PASTED' });
  await exchangeCode({ ...base, clientSecret: '' });
  assert.match(bodies[0], /client_secret=PASTED/);
  assert.doesNotMatch(bodies[1], /client_secret/);
});
