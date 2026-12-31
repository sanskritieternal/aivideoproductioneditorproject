// Downloads one picture from the web so that it can be kept as a file in the project (audit F-0001).
// The page may show a picture from any https site, but the request bridge only reaches the provider
// hosts, so saving such a project failed. This downloader reaches any host, and for that reason takes
// pictures only: https, a public address at every step, a picture by its first bytes, and a size limit.

const { lookup } = require('node:dns').promises;
const { isIP } = require('node:net');
const { Agent, fetch: undiciFetch } = require('undici');
const { createPublicLookup, isPublicAddress } = require('./secure-network-proxy');

const MAX_BYTES = 30 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 30_000;

/** The type a file's first bytes say it is, or null when it is not a picture the app can show. SVG is left out: it can hold script. */
const pictureType = (bytes) => {
  const text = (start, end) => bytes.subarray(start, end).toString('latin1');
  if (bytes[0] === 0x89 && text(1, 4) === 'PNG') return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (text(0, 6) === 'GIF87a' || text(0, 6) === 'GIF89a') return 'image/gif';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
  if (text(4, 8) === 'ftyp' && /^(avif|avis)$/.test(text(8, 12))) return 'image/avif';
  if (text(0, 2) === 'BM') return 'image/bmp';
  return null;
};

const checkAddress = (rawUrl) => {
  const url = new URL(rawUrl);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) {
    throw new Error('Only https picture addresses can be downloaded.');
  }
  // An address written as numbers never goes through the name lookup below, so it is checked here.
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host)) throw new Error('The picture address is not on the public internet.');
  return url;
};

let dispatcher;
const publicFetch = (url, options) => {
  dispatcher = dispatcher || new Agent({ connect: { lookup: createPublicLookup(lookup) } });
  return undiciFetch(url, { ...options, dispatcher });
};

const readLimited = async (response, maxBytes) => {
  const tooLarge = () => new Error(`The picture is larger than ${Math.round(maxBytes / (1024 * 1024))} MB.`);
  if (Number(response.headers.get('content-length') || 0) > maxBytes) throw tooLarge();
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > maxBytes) throw tooLarge();
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
};

/** Returns { bytes, mime } or throws with a reason a person can read. */
const downloadWebPicture = async (rawUrl, { fetchImpl = publicFetch, maxBytes = MAX_BYTES, timeoutMs = TIMEOUT_MS } = {}) => {
  let url = checkAddress(rawUrl);
  const signal = AbortSignal.timeout(timeoutMs);
  for (let step = 0; step <= MAX_REDIRECTS; step++) {
    const response = await fetchImpl(url.toString(), { redirect: 'manual', signal, headers: { accept: 'image/*' } });
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      await response.body?.cancel();
      url = checkAddress(new URL(response.headers.get('location'), url).toString());
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`The picture could not be downloaded (${response.status}).`);
    }
    const bytes = await readLimited(response, maxBytes);
    const mime = pictureType(bytes);
    if (!mime) throw new Error('That address did not give a picture.');
    return { bytes, mime };
  }
  throw new Error('The picture address redirects too many times.');
};

module.exports = { downloadWebPicture, pictureType };
