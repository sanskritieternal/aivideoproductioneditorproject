const http = require('node:http');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { lookup } = require('node:dns').promises;
const { isIP } = require('node:net');
const ipaddr = require('ipaddr.js');
const { Agent, fetch: undiciFetch } = require('undici');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { Transform } = require('node:stream');
const MAX_UPLOAD_BYTES = 512 * 1024 * 1024;
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const EXACT_HOSTS = new Set([
  'api.replicate.com', 'replicate.com', 'fal.run', 'queue.fal.run',
  'api.elevenlabs.io', 'api.higgsfield.ai', 'api.machgen.ai', 'ark.ap-southeast.bytepluses.com',
  // Finished Seedance videos are served from here (host in BytePlus's docs example answer, APP-711).
  'ark-content-generation-ap-southeast-1.tos-ap-southeast-1.volces.com',
  'api.sonauto.ai', 'api.sonilo.com', 'api.ltx.video',
  'api.dev.runwayml.com', 'api.sketchfab.com', 'api.search.brave.com',
  'api.worldlabs.ai', 'api.x.ai', 'api.unsplash.com',
  'api.dropboxapi.com', 'content.dropboxapi.com', 'oauth2.googleapis.com',
  'generativelanguage.googleapis.com', 'www.googleapis.com',
  'commons.wikimedia.org', 'upload.wikimedia.org',
  'api.github.com', 'raw.githubusercontent.com', 'github.com',
  'storage.googleapis.com', 'flow-content.google',
  'dl.polyhaven.org',
  // Set Design 3D libraries: Poly Haven, ambientCG (its downloads redirect to the second host) and Smithsonian.
  'api.polyhaven.com', 'cdn.polyhaven.com', 'ambientcg.com', 'acg-download.struffelproductions.com',
  'api.si.edu', '3d-api.si.edu', 'ids.si.edu',
  // Hosted model APIs added for the shared model registry (plan 49, APP-280).
  'api.openai.com', 'api.anthropic.com', 'openrouter.ai', 'api.deepseek.com',
  'api.moonshot.ai', 'api.moonshot.cn', 'open.bigmodel.cn', 'api.z.ai',
  'dashscope.aliyuncs.com', 'dashscope-intl.aliyuncs.com', 'api.mistral.ai',
  // Free stock video search of the B-roll page (plan 103, ADD-23). The files come through stock-video.js.
  'api.pexels.com', 'pixabay.com',
  'api.sarvam.ai', 'api.deepgram.com', 'api.minimax.io', 'api.minimaxi.com',
  // The depth model of the Compositing page (Depth Anything V2 Small, one 99 MB file) is fetched from Hugging Face on first use, which redirects to its CDN (APP-713).
  'huggingface.co', 'hf.co',
]);
const HOST_SUFFIXES = [
  '.replicate.delivery', '.fal.media', '.googleapis.com',
  '.googleusercontent.com', '.googlevideo.com', '.amazonaws.com',
  '.cloudfront.net', '.cloudflarestorage.com', '.githubusercontent.com',
  '.dropboxusercontent.com', '.higgsfield.ai', '.worldlabs.ai',
  '.ltx.video', '.runwayml.com', '.sonauto.ai', '.sonilo.com',
  '.elevenlabs.io', '.machgen.ai', '.sketchfab.com', '.unsplash.com',
  '.x.ai', '.fal.ai', '.replicate.com', '.hf.co',
];

// Hosts the user approved for their own custom endpoints. Only the main process fills this
// set, after a native confirmation dialog; the page cannot add to it by itself.
const approvedHosts = new Set();
const normalizeApprovedHost = (host) => {
  const value = String(host || '').trim().toLowerCase();
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(value) || isIP(value)) return '';
  return value;
};
const setApprovedHosts = (hosts) => {
  approvedHosts.clear();
  for (const host of Array.isArray(hosts) ? hosts : []) {
    const clean = normalizeApprovedHost(host);
    if (clean) approvedHosts.add(clean);
  }
};
const addApprovedHost = (host) => {
  const clean = normalizeApprovedHost(host);
  if (clean) approvedHosts.add(clean);
  return clean;
};
const listApprovedHosts = () => [...approvedHosts].sort();

const isAllowedHost = (host) => EXACT_HOSTS.has(host) || HOST_SUFFIXES.some((suffix) => host.endsWith(suffix)) || approvedHosts.has(host);
const isPublicAddress = (address) => {
  if (!address || !isIP(address)) return false;
  const parsed = ipaddr.parse(address);
  const normalized = parsed.kind() === 'ipv6' && parsed.isIPv4MappedAddress()
    ? parsed.toIPv4Address()
    : parsed;
  if (normalized.range() !== 'unicast') return false;
  // RFC 2544 benchmarking addresses are not globally reachable, but ipaddr.js
  // classifies them as unicast.
  return normalized.kind() !== 'ipv4' || !normalized.match(ipaddr.parse('198.18.0.0'), 15);
};

// Validate the address used by the actual TLS connection. A separate DNS check
// before fetch is insufficient because DNS can change between the two lookups.
const createPublicLookup = (lookupHost = lookup) => (hostname, options, callback) => {
  lookupHost(hostname, { all: true }).then((addresses) => {
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
      callback(new Error('Remote host did not resolve to public addresses.'));
      return;
    }
    callback(null, options?.all ? addresses : addresses[0].address, options?.all ? undefined : addresses[0].family);
  }, callback);
};
const publicLookup = createPublicLookup();
const publicDispatcher = new Agent({ connect: { lookup: publicLookup } });
const fetchWithPublicDns = (url, options) => undiciFetch(url, { ...options, dispatcher: publicDispatcher });

const validateTarget = async (rawUrl, lookupHost = lookup) => {
  const url = new URL(rawUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !isAllowedHost(url.hostname)) {
    throw new Error('Remote host is not allowed by the desktop request bridge.');
  }
  const addresses = await lookupHost(url.hostname, { all: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error('Remote host did not resolve to public addresses.');
  }
  return url;
};

// Managed keys (key-injection.js): when set, the placeholder the page sends in place of a provider key is swapped for the real key here,
// only for that provider's own hosts. `getSecret(name)` returns the key; null turns the feature off.
let keySource = null;
const setKeySource = (getSecret) => { keySource = typeof getSecret === 'function' ? getSecret : null; };
const injectKeys = (target, headers) => {
  if (!keySource) return target;
  const { rewriteRequest } = require('./key-injection');
  const plain = {};
  for (const [name, value] of headers) plain[name] = value;
  const result = rewriteRequest({ url: target.toString(), headers: plain }, keySource);
  if (result.headers) for (const [name, value] of Object.entries(result.headers)) headers.set(name, value);
  return result.url ? new URL(result.url) : target;
};

const stripHopHeaders = (headers) => {
  const copy = new Headers(headers);
  for (const name of [
    'host', 'origin', 'referer', 'connection', 'proxy-connection', 'transfer-encoding',
    'content-length', 'x-studio-proxy-token', 'x-studio-target',
  ]) copy.delete(name);
  return copy;
};

/**
 * Destroys a file stream and waits until its file is closed. A stream that is still opening the file when the file is deleted fails
 * (EPERM on Windows, ENOENT elsewhere) after the request has ended, and a file that is still open cannot be deleted (APP-207).
 */
const closeStream = (stream) => new Promise((resolve) => {
  if (!stream || stream.closed) { resolve(); return; }
  stream.once('close', resolve);
  stream.destroy();
});

const tokensEqual = (provided, expected) => {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
};

const handleRemoteRequest = async (request, response, token, fetchRemote = fetchWithPublicDns, validate = validateTarget) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', '*');
  response.setHeader('Access-Control-Expose-Headers', '*');
  response.setHeader('Access-Control-Allow-Private-Network', 'true');
  response.setHeader('Cache-Control', 'no-store');
  if (request.url !== '/fetch') {
    response.writeHead(403).end('Request bridge access denied.');
    return;
  }
  if (request.method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }
  if (!tokensEqual(request.headers['x-studio-proxy-token'], token)) {
    response.writeHead(403).end('Request bridge access denied.');
    return;
  }

  const abort = new AbortController();
  request.on('aborted', () => abort.abort());
  let uploadDir = null;
  let bodyStream = null;
  try {
    let target = await validate(request.headers['x-studio-target']);
    let method = request.method;
    let headers = stripHopHeaders(request.headers);
    target = injectKeys(target, headers);
    let uploadPath = null;
    if (method !== 'GET' && method !== 'HEAD') {
      uploadDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'studio-upload-'));
      uploadPath = path.join(uploadDir, 'body');
      let received = 0;
      const limitStream = new Transform({
        transform(chunk, _enc, cb) {
          received += chunk.length;
          if (received > MAX_UPLOAD_BYTES) cb(new Error('Upload exceeds the 512 MB request bridge limit.'));
          else cb(null, chunk);
        },
      });
      await pipeline(request, limitStream, fs.createWriteStream(uploadPath));
      headers.set('content-length', String((await fsp.stat(uploadPath)).size));
    }
    let upstream;
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      await closeStream(bodyStream);
      const body = uploadPath && method !== 'GET' && method !== 'HEAD' ? fs.createReadStream(uploadPath) : undefined;
      // A stream that nobody reads (a refused redirect, a failed request) must not raise an error of its own later.
      if (body) body.on('error', () => undefined);
      bodyStream = body ?? null;
      upstream = await fetchRemote(target.toString(), {
        method, headers, body, duplex: body ? 'half' : undefined,
        redirect: 'manual', signal: abort.signal,
      });
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      if (redirects === 5) throw new Error('Too many provider redirects.');
      const location = upstream.headers.get('location');
      if (!location) throw new Error('Provider redirect is missing a location.');
      const nextTarget = await validate(new URL(location, target).toString());
      if (nextTarget.origin !== target.origin && method !== 'GET' && method !== 'HEAD'
        && (upstream.status === 307 || upstream.status === 308)) {
        throw new Error('Cross-origin upload redirects are not allowed.');
      }
      if (nextTarget.origin !== target.origin) {
        for (const name of [...headers.keys()]) {
          if (/(?:authorization|api.key|token|cookie|secret)/i.test(name)) headers.delete(name);
        }
      }
      target = nextTarget;
      if (upstream.body) await upstream.body.cancel();
      if (upstream.status === 303 || ((upstream.status === 301 || upstream.status === 302) && method === 'POST')) {
        method = 'GET'; headers.delete('content-type'); headers.delete('content-length');
      }
    }

    for (const [name, value] of upstream.headers) {
      if (!['content-length', 'content-encoding', 'transfer-encoding', 'connection', 'access-control-allow-origin', 'cache-control', 'expires', 'pragma'].includes(name.toLowerCase())) {
        response.setHeader(name, value);
      }
    }
    // Every remote target shares the local /fetch URL. Caching by that URL can
    // return one provider's response for a different X-Studio-Target request.
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Pragma', 'no-cache');
    response.statusCode = upstream.status;
    if (upstream.body) {
      Readable.fromWeb(upstream.body).on('error', () => response.destroy()).pipe(response);
    } else response.end();
  } catch (error) {
    if (response.headersSent) { response.destroy(); return; }
    response.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(error instanceof Error ? error.message : 'Desktop request bridge failed.');
  } finally {
    await closeStream(bodyStream);
    if (uploadDir) {
      await fsp.rm(uploadDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 25 }).catch(() => undefined);
    }
  }
};

const startSecureNetworkProxy = async () => {
  const token = randomBytes(32).toString('hex');
  const server = http.createServer((request, response) => {
    void handleRemoteRequest(request, response, token);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    token,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};

module.exports = { setKeySource, injectKeys, startSecureNetworkProxy, handleRemoteRequest, validateTarget, isAllowedHost, isPublicAddress, createPublicLookup, setApprovedHosts, addApprovedHost, listApprovedHosts, normalizeApprovedHost };
