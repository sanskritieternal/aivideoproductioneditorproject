// Keys that never reach the page (audit F-013, L-10).
//
// Normally the page reads a provider key from the encrypted store into memory and puts it into each request. In "managed" mode (opt-in,
// restart needed) the page is given a placeholder instead of the key, and this module, in the main process, swaps the placeholder for the real
// key in requests that go to that provider's own hosts. A script or an extension in the page therefore cannot read the key, and the key
// cannot be sent anywhere else: a request to any other host carries the useless placeholder.
// While it runs, switching it off needs a yes in a native dialog (changeMode), so a script in the page cannot unlock the keys for the next start.
//
// The swap happens in the local request bridge (secure-network-proxy.js), through which every https request of the page already goes.
// Replaced: the placeholder text inside request header values and inside the URL (a `?key=` parameter), only for hosts of the matching rule.
// Not covered: a key sent in a request body, a key sent through IPC, and requests the page does not make itself (the main process
// already holds the real key there).
const fs = require('fs');
const path = require('path');

const PLACEHOLDER = 'managed-by-the-app';

/** secret name -> hosts that key may be sent to (the host itself and its subdomains). */
const RULES = {
  gemini_api_key: ['generativelanguage.googleapis.com'],
  replicate_api_key: ['api.replicate.com'],
  elevenlabs_api_key: ['api.elevenlabs.io'],
  worldlabs_api_key: ['api.worldlabs.ai'],
  fal_api_key: ['fal.run', 'fal.ai', 'queue.fal.run', 'rest.alpha.fal.ai'],
  xai_api_key: ['api.x.ai'],
  sarvam_api_key: ['api.sarvam.ai'],
  sonauto_api_key: ['api.sonauto.ai'],
  sonilo_api_key: ['api.sonilo.com'],
  ltx_api_key: ['api.ltx.video'],
  unsplash_access_key: ['api.unsplash.com'],
  pexels_api_key: ['api.pexels.com'],
  pixabay_api_key: ['pixabay.com'],
  sketchfab_token: ['api.sketchfab.com'],
  machgen_api_key: ['api.machgen.ai'],
  byteplus_api_key: ['ark.ap-southeast.bytepluses.com'],
  brave_search_api_key: ['api.search.brave.com'],
  runway_api_key: ['api.dev.runwayml.com'],
  higgsfield_api_key: ['api.higgsfield.ai'],
};

const managedNames = (rules = RULES) => Object.keys(rules);

const hostMatches = (host, patterns) => patterns.some((pattern) => host === pattern || host.endsWith(`.${pattern}`));

/** The secret name whose hosts include this URL's host, or null. */
const ruleFor = (url, rules = RULES) => {
  let host;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'wss:') return null; // a key is never put into a plain http request
    host = parsed.hostname.toLowerCase();
  } catch { return null; }
  return Object.keys(rules).find((name) => hostMatches(host, rules[name])) ?? null;
};

/** Swaps the placeholder for the real key in a URL and in header values. `getSecret(name)` returns the key or undefined. */
const rewriteRequest = ({ url, headers }, getSecret, rules = RULES) => {
  const name = ruleFor(url, rules);
  if (!name) return { url: null, headers: null, replaced: 0, name: null };
  const secret = getSecret(name);
  if (!secret) return { url: null, headers: null, replaced: 0, name };
  let replaced = 0;
  let nextUrl = null;
  if (url.includes(PLACEHOLDER) || url.includes(encodeURIComponent(PLACEHOLDER))) {
    nextUrl = url.split(PLACEHOLDER).join(encodeURIComponent(secret));
    replaced += 1;
  }
  let nextHeaders = null;
  if (headers) {
    for (const [key, value] of Object.entries(headers)) {
      if (typeof value === 'string' && value.includes(PLACEHOLDER)) {
        nextHeaders = nextHeaders ?? { ...headers };
        nextHeaders[key] = value.split(PLACEHOLDER).join(secret);
        replaced += 1;
      }
    }
  }
  return { url: nextUrl, headers: nextHeaders, replaced, name };
};

/** What the page may be given. While managed mode is running, every managed name that has a key shows the placeholder instead (APP-363). */
const secretsForPage = (secrets, active, rules = RULES) => (active
  ? Object.fromEntries(Object.entries(secrets).map(([name, value]) => [name, Object.hasOwn(rules, name) ? PLACEHOLDER : value]))
  : secrets);

/** The page saving back what it was shown (for example the key dialog's Save) must not replace the real key. */
const isPlaceholder = (value) => typeof value === 'string' && value.trim() === PLACEHOLDER;

// The opt-in setting lives in the profile folder, next to the key store.
const readMode = (filePath) => { try { return JSON.parse(fs.readFileSync(filePath, 'utf8')).managed === true; } catch { return false; } };
const writeMode = (filePath, managed) => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify({ managed: Boolean(managed) })}\n`);
};

/** The page asks to change the setting. Switching it off while it is running needs `confirm()` (a native dialog the page cannot press). */
const changeMode = async ({ filePath, enabled, active, confirm }) => {
  if (!enabled && active && readMode(filePath) && !(await confirm())) return { ok: false, restartNeeded: false };
  writeMode(filePath, enabled);
  return { ok: true, restartNeeded: true };
};

module.exports = { PLACEHOLDER, RULES, managedNames, ruleFor, rewriteRequest, secretsForPage, isPlaceholder, readMode, writeMode, changeMode };
