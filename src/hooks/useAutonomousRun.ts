// Autonomous run for the Projects page: pick projects, link each to its script folder once, then
// run them one after another (import → references → frames → videos → save to Output) until the
// user pauses. A project that fails is parked as "needs you" and the next one starts.

import { runLocksGenerate } from '../services/runStatus';
import { useCallback, useMemo, useRef, useState } from 'react';
import { createAutonomousQueue, type AutonomousQueue, type AutonomousQueueSnapshot } from '../services/autonomousQueue';
import { runAutonomousProject, type AutonomousDeps } from '../services/autonomousProject';
import { resolveScriptFolder, type ScriptFolderReader } from '../services/autonomousScriptFolder';
import { collectMediaIntoProject, loadProjectFromFolder, selectProjectFolder, writeProjectMetaFile } from '../services/projectService';
import { notify } from '../services/appDialogs';
import { setAutonomousLock } from '../services/autonomousLock';
import { shouldPauseBefore } from '../services/projectSetup';
import { readProjectHubUiPrefs } from '../workspaces/project-hub/hubPrefs';
import { outputRunFolder } from '../services/autonomousOutput';

const LINKS_KEY = 'autonomousScriptFolders';

const readLinks = (): Record<string, string> => {
  try {
    const parsed = JSON.parse(localStorage.getItem(LINKS_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
};
const writeLinks = (links: Record<string, string>) => {
  try { localStorage.setItem(LINKS_KEY, JSON.stringify(links)); } catch { /* the link is asked for again next time */ }
};

const trimSlash = (path: string) => path.replace(/[/\\]+$/, '');
/** "Output" folder next to the script folder: …/03_Ayurveda_Beyond_Herbs/Output. */
export const outputFolderFor = (scriptFolder: string) => `${trimSlash(trimSlash(scriptFolder).replace(/[/\\][^/\\]+$/, ''))}/Output`;

const projectFolderReader = (): ScriptFolderReader => ({
  hasShots: async (path) => {
    try { return Boolean((await loadProjectFromFolder(path, { listing: true })).projectHub?.shotPrompts?.length); } catch { return false; }
  },
  listDir: async (dirPath) => {
    const listDir = (window.electron as { mediaBrowse?: { listDir?: (payload: { dirPath: string }) => Promise<{ ok: boolean; entries?: Array<{ name: string; path: string; isDir: boolean }> }> } } | undefined)?.mediaBrowse?.listDir;
    const listing = listDir ? await listDir({ dirPath }).catch(() => null) : null;
    return listing?.ok ? listing.entries || [] : null;
  },
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const buildOutputReport = (info: { projectPath: string; scriptFolder: string; shots: Array<{ shot: number; imageUrl?: string; startFrameUrl?: string; videoUrl?: string }>; referenceCount: number; log: string[]; finishedAt: string }) => {
  const frames = info.shots.filter((shot) => shot.imageUrl || shot.startFrameUrl).length;
  const videos = info.shots.filter((shot) => shot.videoUrl).length;
  return [
    '# Autonomous run report',
    '',
    `Finished: ${info.finishedAt}`,
    `Project: ${info.projectPath}`,
    `Script folder: ${info.scriptFolder}`,
    '',
    `- References: ${info.referenceCount}`,
    `- Shots: ${info.shots.length} (${frames} with a frame, ${videos} with a video)`,
    '',
    '## Steps',
    ...info.log.map((line) => `- ${line}`),
    '',
  ].join('\n');
};

/** Saves a run's pictures, clips and report next to its script folder. */
export const exportAutonomousOutput: AutonomousDeps['exportOutput'] = async ({ projectPath, scriptFolder, shots, references, log }) => {
  const outputDir = outputFolderFor(scriptFolder);
  // This run's pictures and clips go into a folder of their own (APP-1142); the report is also kept in Output itself, newest first.
  const runDir = outputRunFolder(outputDir, new Date());
  for (const shot of shots) {
    const label = `shot-${String(shot.shot).padStart(3, '0')}`;
    const frame = shot.imageUrl || shot.startFrameUrl;
    if (frame) await collectMediaIntoProject({ folderPath: runDir, item: { id: `${label}-frame`, name: `${label}-frame`, type: 'image', url: frame, source: 'generated' } });
    if (shot.videoUrl) await collectMediaIntoProject({ folderPath: runDir, item: { id: `${label}-video`, name: `${label}-video`, type: 'video', url: shot.videoUrl, source: 'generated' } });
  }
  const report = buildOutputReport({ projectPath, scriptFolder, shots, referenceCount: references.length, log, finishedAt: new Date().toISOString() });
  await writeProjectMetaFile(runDir, 'run_report.md', report);
  await writeProjectMetaFile(outputDir, 'run_report.md', report);
};

/** The script folder is found in the project; it is asked for only when the project has neither shots nor script files. */
export const prepareScriptFolders = async (paths: string[]): Promise<{ ready: string[]; links: Record<string, string> }> => {
  const links = readLinks();
  const ready: string[] = [];
  const skipped: string[] = [];
  for (const path of paths) {
    if (!links[path]) {
      const found = await resolveScriptFolder(path, projectFolderReader());
      if (found) { ready.push(path); links[path] = found; writeLinks(links); continue; }
      notify(`This project has no script yet. Choose its script folder:\n${path}`);
      const picked = await selectProjectFolder();
      if (!picked) { skipped.push(path); continue; }
      links[path] = picked;
      writeLinks(links);
    }
    ready.push(path);
  }
  if (skipped.length) notify(`${skipped.length} project${skipped.length === 1 ? ' was' : 's were'} skipped because no script folder was chosen.`);
  return { ready, links };
};

type RunnerRefs = {
  tools: AutonomousDeps['tools'];
  getState: AutonomousDeps['getState'];
};

const STOP_NOTICE = 'Stopping: nothing more is sent. A picture or clip already sent to the provider may still be finished and charged.';

export const useAutonomousRun = (getRefs: () => RunnerRefs) => {
  const [snapshot, setSnapshot] = useState<AutonomousQueueSnapshot | null>(null);
  const queueRef = useRef<AutonomousQueue | null>(null);
  const holdRef = useRef(false);
  const stopRef = useRef(false);
  /** Projects the user stopped one by one while they ran (plan 99); each one's checkpoint rejects. */
  const stoppedProjectsRef = useRef(new Set<string>());
  const [busy, setBusy] = useState(false);
  /** Why the run is waiting for the person right now (a step to approve, or a problem to fix); shown next to Resume on the Projects page. */
  const [holdReason, setHoldReason] = useState<string | null>(null);

  const checkpoint = useCallback(async (path?: string) => {
    while (holdRef.current && !stopRef.current && !(path && stoppedProjectsRef.current.has(path))) await sleep(400);
    if (stopRef.current || (path && stoppedProjectsRef.current.has(path))) throw new Error('Stopped');
  }, []);

  const run = useCallback(async (paths: string[]) => {
    setBusy(true);
    try {
      const { ready } = await prepareScriptFolders(paths);
      if (!ready.length) return;

      // A run is already going: the new projects join its list and run after the ones before them.
      const live = queueRef.current;
      if (live && ['running', 'pausing', 'paused'].includes(live.snapshot().status)) {
        const added = ready.filter((path) => live.addProject(path)).length;
        notify(added ? `${added} project${added === 1 ? '' : 's'} added to the autonomous list.` : 'Those projects are already in the autonomous list.', { tone: 'info' });
        return;
      }

      // A new run keeps what the last one finished or parked, so the list does not vanish.
      const kept = (queueRef.current?.snapshot().projects || [])
        .filter((item) => !ready.includes(item.path) && (item.status === 'done' || item.status === 'needs-you'));
      const initial = [...kept, ...ready.map((path) => ({ path, status: 'queued' as const, attempts: 0 }))];

      holdRef.current = false;
      stopRef.current = false;
      stoppedProjectsRef.current.clear();
      const queue = createAutonomousQueue({
        paths: ready,
        initial,
        // Stop on one project: it stops at its next step, and the generation job it has open is asked to end after the shot it is on.
        abortProject: (path) => {
          stoppedProjectsRef.current.add(path);
          const { tools } = getRefs();
          const cancel = (tools as unknown as Record<string, ((args: unknown) => Promise<unknown>) | undefined>).project_cancel_job;
          void Promise.resolve(cancel?.({})).catch(() => undefined);
        },
        onChange: (next) => {
          // Locked while a project is being worked on; a paused or finished queue gives the page back.
          // A run that is waiting for the person (a problem, or their OK) holds nothing: they need the page to fix it.
          setAutonomousLock(runLocksGenerate(next.status, Boolean(holdRef.current)));
          setSnapshot(next);
        },
        runProject: (path) => {
          const { tools, getState } = getRefs();
          return runAutonomousProject(path, {
            tools,
            getState,
            scriptFolderFor: (projectPath) => readLinks()[projectPath] || null,
            checkpoint: () => checkpoint(path),
            isCancelled: () => stopRef.current || stoppedProjectsRef.current.has(path),
            // Project Setup's "Pause for my OK": the choice saved for this project decides whether the run waits here.
            beforeStep: (step) => {
              const mode = readProjectHubUiPrefs(path.trim().toLowerCase()).setup?.pauseMode ?? 'step';
              if (!shouldPauseBefore(mode, step)) return;
              holdRef.current = true;
              queueRef.current?.pause();
              setHoldReason(`waiting for your OK before: ${step.label}`);
              notify(`The Autonomous run is waiting for your OK before: ${step.label}. Press Resume on the Projects page to continue.`, { tone: 'info' });
            },
            // Any problem (a clip the model refused, a missing key, a credits error ...) holds the run until the person fixes it and presses Resume, or Stop.
            // It never moves on and never exports past a step that has a problem.
            onProblem: async (problem) => {
              holdRef.current = true;
              queueRef.current?.pause();
              setHoldReason(`${problem.label}: ${problem.message}`);
              notify(`The Autonomous run is waiting for you. ${problem.label}: ${problem.message} Fix it, then press Resume on the Projects page (Stop ends this project).`, { tone: 'warning', sticky: true });
              const ended = () => stopRef.current || stoppedProjectsRef.current.has(path);
              while (holdRef.current && !ended()) await sleep(400);
              setHoldReason(null);
              return ended() ? 'stop' : 'retry';
            },
            exportOutput: exportAutonomousOutput,
          });
        },
      });
      queueRef.current = queue;
      setSnapshot(queue.snapshot());
      void queue.start();
    } finally {
      setBusy(false);
    }
  }, [checkpoint, getRefs]);

  const pause = useCallback(() => { holdRef.current = true; queueRef.current?.pause(); }, []);
  const resume = useCallback(() => { holdRef.current = false; setHoldReason(null); queueRef.current?.resume(); }, []);
  const stop = useCallback(() => {
    if (['running', 'pausing'].includes(queueRef.current?.snapshot().status ?? '')) notify(STOP_NOTICE, { tone: 'info' });
    stopRef.current = true; holdRef.current = false; setHoldReason(null); queueRef.current?.stop(); }, []);
  const retryProject = useCallback((path: string) => { stoppedProjectsRef.current.delete(path); queueRef.current?.retryProject(path); }, []);
  const stopProject = useCallback((path: string) => {
    const working = queueRef.current?.snapshot().projects.find((item) => item.path === path)?.status === 'running';
    const stopped = queueRef.current?.stopProject(path) ?? false;
    if (stopped && working) notify(STOP_NOTICE, { tone: 'info' });
    return stopped;
  }, []);
  const holdProject = useCallback((path: string) => queueRef.current?.holdProject(path) ?? false, []);
  const releaseProject = useCallback((path: string) => queueRef.current?.releaseProject(path) ?? false, []);
  const relinkScriptFolder = useCallback(async (path: string) => {
    const picked = await selectProjectFolder();
    if (!picked) return;
    writeLinks({ ...readLinks(), [path]: picked });
  }, []);

  const projectStates = useMemo(() => {
    const entries: Record<string, { status: 'queued' | 'running' | 'needs-you' | 'done'; error?: string; held?: boolean }> = {};
    snapshot?.projects.forEach((item) => { entries[item.path] = { status: item.status, error: item.error, ...(item.held ? { held: true } : {}) }; });
    return entries;
  }, [snapshot]);

  return { snapshot, projectStates, busy, holdReason, run, pause, resume, stop, retryProject, stopProject, holdProject, releaseProject, relinkScriptFolder };
};
