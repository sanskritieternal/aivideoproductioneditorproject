// The Projects page's Autonomous controls when runs work in the background (plan 109): the same buttons, on the run list.
import { useEffect, useMemo, useRef, useState } from 'react';
import { notify } from '../services/appDialogs';
import { runBridge } from '../services/runBridge.ts';
import { samePath } from '../services/runEditor.ts';
import { shouldPauseBefore } from '../services/projectSetup';
import { readProjectHubUiPrefs } from '../workspaces/project-hub/hubPrefs';
import { autonomousStates, type RunView } from '../services/runView.ts';
import { prepareScriptFolders } from './useAutonomousRun';

const api = () => (typeof window === 'undefined' ? undefined : (window as any).electron?.runs);

/** The steps a run can stop before for the person's OK, with whether each one spends. */
const STEPS = [['script', false], ['concept', true], ['storyboard', true], ['filming', true], ['voice', true], ['music', true], ['export', false], ['render', false], ['output', false]] as const;

export const useRuns = () => {
  const [runs, setRuns] = useState<RunView[]>([]);
  useEffect(() => {
    const host = api();
    if (!host || runBridge.isWorker) return;
    let alive = true;
    const load = () => host.list().then((list: RunView[]) => { if (alive) setRuns(list); }).catch(() => {});
    load();
    const unsubscribe = host.onChanged(load);
    return () => { alive = false; unsubscribe(); };
  }, []);
  return runs;
};

export const useRemoteAutonomous = (openProject: () => string | null) => {
  const runs = useRuns();
  const view = useMemo(() => autonomousStates(runs), [runs]);
  const control = (action: string, runId: string) => api().control({ action, runId }).catch((error: Error) => notify(error.message, { tone: 'warning' }));
  const each = (states: string[], action: string) => view.live.filter((run) => states.includes(run.status)).forEach((run) => void control(action, run.runId));
  const forPath = (path: string) => view.live.find((run) => samePath(run.projectPath, path));

  const latestRuns = useRef(runs);
  latestRuns.current = runs;
  const liveFor = (paths: string[]) => autonomousStates(latestRuns.current).live.filter((found) => paths.some((path) => samePath(found.projectPath, path)));
  /** Why one of these projects' runs waits for the person, or null while it works. */
  const heldReason = (paths: string[]) => {
    const found = liveFor(paths).find((entry) => ['paused', 'needs-you', 'interrupted'].includes(entry.status));
    return found ? found.waitingReason || (found.status === 'paused' ? 'The run is paused.' : 'The run was interrupted.') : null;
  };
  const act = (paths: string[], action: 'resume' | 'cancel') => { liveFor(paths).forEach((found) => void control(action, found.runId)); };

  const run = async (paths: string[], extra: { runBudget?: number } = {}) => {
    const { ready, links } = await prepareScriptFolders(paths);
    if (ready.length && samePath(openProject(), ready.find((path) => samePath(openProject(), path)))) await runBridge.save?.();
    for (const path of ready) {
      const mode = readProjectHubUiPrefs(path.trim().toLowerCase()).setup?.pauseMode ?? 'step';
      const projectName = path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || 'Project';
      try {
        await api().start({
          projectPath: path, projectName, type: 'autonomous', items: [{ itemId: 'project', label: projectName }],
          options: { ...extra, scriptFolder: links[path], pauseBefore: STEPS.filter(([, paid]) => shouldPauseBefore(mode, { paid })).map(([id]) => id) },
        });
      } catch (error) {
        notify(`${projectName}: ${error instanceof Error ? error.message : String(error)}`, { tone: 'warning' });
      }
    }
  };

  return {
    run,
    heldReason,
    act,
    projectStates: view.states,
    control: view.live.length || view.done ? {
      status: view.status,
      pauseReason: view.waitingReason,
      waiting: Boolean(view.waitingReason),
      onPause: () => each(['queued', 'running'], 'pause'),
      onResume: () => each(['paused', 'needs-you', 'interrupted', 'pausing'], 'resume'),
      onStop: () => each(['queued', 'running', 'pausing', 'paused', 'needs-you', 'interrupted'], 'cancel'),
      onRetry: (path: string) => { const found = forPath(path); if (found) void control('resume', found.runId); },
      onStopProject: (path: string) => { const found = forPath(path); if (found) void control('cancel', found.runId); return Boolean(found); },
      onHoldProject: (path: string) => { const found = forPath(path); if (found) void control('pause', found.runId); return Boolean(found); },
      onReleaseProject: (path: string) => { const found = forPath(path); if (found) void control('resume', found.runId); return Boolean(found); },
    } : undefined,
  };
};
