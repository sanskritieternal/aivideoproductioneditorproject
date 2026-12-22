/**
 * The saved work of the AI Clipping page: <userData>/clipping-drafts/<id>.json, one file for each video (words, moments, crops; no media).
 * The page names an id only, and the id is checked, so no other file can be reached. A file is written beside itself and moved into place.
 * Pure of Electron (createStore takes a folder), so it runs under node's test runner.
 */

const fs = require('fs');
const path = require('path');
const { CLIPPING_LIMITS, cleanDraft, isSafeClippingId, summariseClipping } = require('../src/clipping/clipDraft.ts');

const DIR_NAME = 'clipping-drafts';

const createStore = (dir, limits = CLIPPING_LIMITS) => {
  const fileOf = (id) => path.join(dir, `${id}.json`);
  // The list is asked for after every save, and one draft of an hour is about a megabyte: a file that has not changed is not read again.
  const known = new Map();
  let lastStamp = 0;

  const readDraft = (id) => {
    if (!isSafeClippingId(id)) return null;
    try { const draft = cleanDraft(JSON.parse(fs.readFileSync(fileOf(id), 'utf8'))); return draft && draft.id === id ? draft : null; } catch { return null; }
  };
  const list = () => {
    let names = [];
    try { names = fs.readdirSync(dir).filter((name) => name.endsWith('.json')); } catch { return []; }
    const out = [];
    for (const name of names) {
      const id = name.slice(0, -5);
      try {
        const { mtimeMs, size } = fs.statSync(path.join(dir, name));
        const seen = known.get(id);
        if (!seen || seen.mtimeMs !== mtimeMs || seen.size !== size) { const draft = readDraft(id); known.set(id, { mtimeMs, size, summary: draft && summariseClipping(draft) }); }
        if (known.get(id).summary) out.push(known.get(id).summary);
      } catch { /* deleted a moment ago */ }
    }
    return out.sort((a, b) => b.savedAt - a.savedAt);
  };
  const remove = (id) => {
    if (!isSafeClippingId(id)) return { ok: false, error: 'That saved work is not there.' };
    fs.rmSync(fileOf(id), { force: true });
    known.delete(id);
    return { ok: true };
  };
  const save = (raw) => {
    const draft = cleanDraft(raw);
    if (!draft) return { ok: false, error: 'it has no valid id or video' };
    lastStamp = Math.max(Date.now(), lastStamp + 1);
    draft.savedAt = lastStamp;
    const text = JSON.stringify(draft);
    if (Buffer.byteLength(text) > limits.maxBytes) return { ok: false, error: 'it is too big' };
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(`${fileOf(draft.id)}.tmp`, text);
    fs.renameSync(`${fileOf(draft.id)}.tmp`, fileOf(draft.id));
    known.delete(draft.id);
    for (const old of list().slice(limits.maxDrafts)) if (old.id !== draft.id) remove(old.id);
    return { ok: true };
  };
  const read = (id) => { const draft = readDraft(id); return draft ? { ok: true, draft } : { ok: false, error: 'That saved work is not there any more.' }; };
  return { list, save, read, remove };
};

module.exports = { createStore, DIR_NAME };
