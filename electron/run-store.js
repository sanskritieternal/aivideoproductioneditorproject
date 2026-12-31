// Background runs on disk: userData/runs/<runId>/run.json and snapshot.json (plan 109). Only the main process writes here.
const fs = require('fs');
const path = require('path');
const { markInterrupted } = require('./run-model');

// Never written into a run: keys live in the secret store only.
const SECRET_KEY = /(api[_-]?key|secret|password|authorization|access[_-]?token|refresh[_-]?token)$/i;
const withoutSecrets = (value) => {
  if (Array.isArray(value)) return value.map(withoutSecrets);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([key, entry]) => !(SECRET_KEY.test(key) && typeof entry === 'string')).map(([key, entry]) => [key, withoutSecrets(entry)]));
};

const createRunStore = (root) => {
  const dir = (runId) => {
    if (!/^run-[\w-]+$/.test(String(runId))) throw new Error('Not a run id.');
    return path.join(root, runId);
  };
  const write = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(withoutSecrets(data)));
    fs.renameSync(temp, file);
  };
  const read = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
  const get = (runId) => read(path.join(dir(runId), 'run.json'));
  const list = () => {
    let names = [];
    try { names = fs.readdirSync(root); } catch { return []; }
    return names.filter((name) => name.startsWith('run-')).map(get).filter(Boolean).sort((a, b) => a.createdAt - b.createdAt);
  };
  const save = (run) => { write(path.join(dir(run.runId), 'run.json'), run); return run; };
  return {
    get,
    list,
    save,
    saveFile: (runId, name, data) => write(path.join(dir(runId), `${name}.json`), data),
    readFile: (runId, name) => read(path.join(dir(runId), `${name}.json`)),
    remove: (runId) => fs.rmSync(dir(runId), { recursive: true, force: true }),
    /** At start-up: whatever said it was running was cut off. */
    recover: () => list().map((run) => { const next = markInterrupted(run); return next === run ? run : save(next); }),
  };
};

module.exports = { createRunStore, withoutSecrets };
