// The work of a background run window (plan 109): open the run's project, run one item at a time with the batch page's own
// code, and report what changed. It never saves project.json; new media goes into the job's own folder.
import { batchPages } from './batchPages';
import { isRateLimitFailure, isTransientFailure } from './batchRun.ts';
import { answerConfirmation, subscribeDialogs } from './appDialogs';
import { setSpendAsker } from './spendGuard';
import { toFileUrl, writeProjectBinaryFile } from './projectService';
import { samePath } from './runEditor.ts';
import { mergeRun, recordKey, recordLabel, type RunOutput } from './runMerge.ts';
export type { RunOutput };

export type RunRecords = { shotPrompts: any[]; references: any[]; mediaItems: any[]; usageLedger: any[] };
export type RunJob = { jobId: string; itemId: string; outputs: RunOutput[] };
export type RunInfo = { runId: string; type: 'concept' | 'storyboard' | 'filming'; projectPath: string; jobs: RunJob[] };

export type RunWorkerHost = {
  openProject: (folder: string) => Promise<boolean>;
  projectPath: () => string | null;
  showPage: (page: RunInfo['type']) => Promise<void>;
  records: () => RunRecords;
  update: (list: 'shotPrompts' | 'references', change: (records: any[]) => any[]) => void;
};


const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Replaces in-memory and web addresses with files in the project, so the result outlives this window. */
export const keepMedia = async (value: unknown, save: (url: string) => Promise<string>, key = '', saved = new Map<string, string>()): Promise<any> => {
  if (typeof value === 'string') {
    const temporary = /^(blob|data):/.test(value) || (/^https?:/.test(value) && /(Url|Versions)$/.test(key));
    if (!temporary) return value;
    if (!saved.has(value)) saved.set(value, await save(value));
    return saved.get(value);
  }
  if (Array.isArray(value)) {
    const out = [];
    for (const entry of value) out.push(await keepMedia(entry, save, key, saved));
    return out;
  }
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [name, entry] of Object.entries(value)) out[name] = await keepMedia(entry, save, name, saved);
  return out;
};

/** Questions cannot be asked here: they are answered "no" and reported, and the run waits for the person. */
export const createQuestionTrap = () => {
  let asked = '';
  subscribeDialogs((state) => {
    for (const question of state.confirmations) {
      asked = question.title ? `${question.title} ${question.message}` : question.message;
      queueMicrotask(() => answerConfirmation(question.id, false));
    }
  });
  setSpendAsker(async (provider: string) => { asked = `The price of ${provider} is not known and a money limit is set.`; return false; });
  return { take: () => { const last = asked; asked = ''; return last; } };
};

const LIST_OF = { concept: 'references', storyboard: 'shotPrompts', filming: 'shotPrompts' } as const;

export const createRunWorker = (host: RunWorkerHost, info: RunInfo, trap: { take: () => string }) => {
  let opened: Promise<void> | null = null;
  const open = () => (opened ||= (async () => {
    if (!(await host.openProject(info.projectPath))) throw new Error('The project could not be opened.');
    await host.showPage(info.type);
    for (let i = 0; i < 300 && !batchPages.has(info.type); i += 1) await sleep(100);
    // What earlier jobs of this run made, when this window replaces one that was closed.
    for (const output of info.jobs.flatMap((job) => job.outputs)) {
      host.update(output.list, (records) => mergeRun([output.before], [output.after], records, recordKey, recordLabel).records);
    }
    await sleep(100);
  })());

  const find = (list: 'shotPrompts' | 'references', itemId: string) => host.records()[list].find((record) => String(list === 'references' ? record.id : record.shot) === itemId);

  return {
    execute: async (job: { jobId: string; itemId: string }): Promise<{ ok: boolean; outputs?: RunOutput[]; error?: string; needsYou?: boolean }> => {
      await open();
      const own = () => samePath(host.projectPath(), info.projectPath);
      const moved = { ok: false, error: 'The run window no longer has its own project open, so nothing from it was used.' };
      if (!own()) return moved;
      const list = LIST_OF[info.type];
      const before = find(list, job.itemId);
      if (!before) return { ok: false, error: 'This item is no longer in the project.' };
      const earlier = host.records();
      const known = { media: new Set(earlier.mediaItems.map((entry) => entry.id)), usage: new Set(earlier.usageLedger.map((entry) => entry.id)) };
      trap.take();
      const page = batchPages.get(info.type);
      if (!page) return { ok: false, error: 'The page that makes this did not load.' };
      let result: { ok: boolean; error?: string };
      for (let attempt = 0, waits = 0; ; attempt += 1) {
        const answer = await page().runItem(job.itemId);
        result = typeof answer === 'boolean' ? { ok: answer } : answer;
        const question = trap.take();
        if (question && !result.ok) return { ok: false, error: question, needsYou: true };
        if (result.ok) break;
        if (isRateLimitFailure(result.error) && waits < 60) { waits += 1; attempt -= 1; await sleep(20_000); continue; }
        if (attempt >= (page().retries || 0) || !isTransientFailure(result.error)) return { ok: false, error: result.error };
        await sleep(Math.min(60_000, 5_000 * (attempt + 1)));
      }
      for (let i = 0; i < 600 && (find(list, job.itemId)?.isGenerating || find(list, job.itemId)?.isFilming); i += 1) await sleep(100);
      await sleep(300);
      let file = 0;
      const save = async (url: string) => {
        const blob = await (await fetch(url)).blob();
        file += 1;
        const path = `media/runs/${job.jobId}/${Date.now()}-${file}.${EXTENSION[blob.type] || 'bin'}`;
        const written = await writeProjectBinaryFile(info.projectPath, path, new Uint8Array(await blob.arrayBuffer()));
        return toFileUrl(info.projectPath, typeof written === 'string' ? written : path);
      };
      if (!own()) return moved;
      const now = host.records();
      const saved = new Map<string, string>();
      const after = await keepMedia(find(list, job.itemId), save, '', saved);
      const media = await keepMedia(now.mediaItems.filter((entry) => !known.media.has(entry.id)), save, '', saved);
      const usage = now.usageLedger.filter((entry) => !known.usage.has(entry.id));
      return { ok: true, outputs: [{ list, before, after, media, usage }] };
    },
  };
};
