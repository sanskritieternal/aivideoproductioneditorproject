import { formatDayTime } from '../utils/formatDay';
import React, { useEffect, useMemo, useState } from 'react';
import type { RecentProject, StoryBible } from '../types';
import { queueFromProjects, readProjectStory, summarize, conflictKeys, type QueueProject } from '../services/distributionQueue';
import type { QueueItem, QueueState } from '../services/publishPlan';
import { ActionBar, EmptyState } from '../components/calm/CalmParts';
import { YouTubeUploadPanel } from '../publishing/YouTubeUploadPanel';
import { uploadOfProject } from '../publishing/youtubeDraft';
import { useYouTube } from '../publishing/youtubeStore';
import './calmPages.css';

type Props = {
  recentProjects: RecentProject[];
  /** The project open now: its story is read from memory (it may have changes not yet saved). */
  currentProject: { path: string | null; name: string; storyBible: StoryBible } | null;
  onOpenProject: (path: string) => void;
};

type ReadBridge = { project?: { readProjectFile?: (payload: { folderPath: string; relativePath: string }) => Promise<unknown> } };

const STATE_LABEL: Record<QueueState, string> = {
  'not ready': 'Not ready',
  'ready to export': 'Ready to export',
  exported: 'Exported',
  uploaded: 'Uploaded',
  overdue: 'Overdue',
};

const when = (value?: string) => {
  if (!value) return 'No time set';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : formatDayTime(date);
};

/**
 * Distribution (plan 51, Part B): every platform a project is set to post to, with its time and state, across all recent projects.
 * It only reads. Marking an upload, choosing a video and exporting are done in the project's Publishing step.
 */
export const DistributionWorkspace: React.FC<Props> = ({ recentProjects, currentProject, onOpenProject }) => {
  const [stored, setStored] = useState<QueueProject[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [now] = useState(() => new Date());
  const { uploads } = useYouTube();

  const otherPaths = useMemo(
    () => recentProjects.filter((project) => project.path && project.path !== currentProject?.path).slice(0, 50),
    [recentProjects, currentProject?.path],
  );

  useEffect(() => {
    let cancelled = false;
    const read = (globalThis as { window?: { electron?: ReadBridge } }).window?.electron?.project?.readProjectFile;
    if (!read) { setStored([]); return; }
    setLoading(true);
    void (async () => {
      const found: QueueProject[] = [];
      const missing: string[] = [];
      for (const project of otherPaths) {
        const story = await readProjectStory(project.path, read);
        if (story) found.push({ path: project.path, name: story.title || project.name, storyBible: story });
        else missing.push(project.name);
      }
      if (!cancelled) { setStored(found); setFailed(missing); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [otherPaths]);

  const projects: QueueProject[] = useMemo(() => {
    const current: QueueProject[] = currentProject && currentProject.path
      ? [{ path: currentProject.path, name: currentProject.storyBible.title || currentProject.name, storyBible: currentProject.storyBible }]
      : [];
    return [...current, ...stored];
  }, [currentProject, stored]);

  const items: QueueItem[] = useMemo(() => queueFromProjects(projects, now), [projects, now]);
  const summary = useMemo(() => summarize(items), [items]);
  const conflicts = useMemo(() => conflictKeys(items), [items]);

  return (
    <div className="ws-page" data-distribution>
      <ActionBar title="Distribution" hint="Every platform your projects are set to post to, with its time and state.">
        <span className="ws-note">{summary.total} items</span>
      </ActionBar>
      <div className="pk-card">
        <p className="text-xs text-fg-muted">
          YouTube videos can be uploaded as private with the form below. Upload to the other platforms by hand, then mark the item uploaded in the project's Publishing step.
        </p>
        <div className="ws-chips" style={{ marginTop: 8 }} aria-label="Queue summary">
          <span>{summary.total} items</span>
          <span>{summary['ready to export']} ready to export</span>
          <span>{summary.exported} exported</span>
          <span>{summary.uploaded} uploaded</span>
          <span>{summary.overdue} overdue</span>
          <span>{summary['not ready']} not ready</span>
        </div>
      </div>

      {loading && <p className="text-xs text-fg-subtle mb-3">Reading the other projects…</p>}
      {failed.length > 0 && (
        <p className="text-xs text-fg-subtle mb-3">Could not read: {failed.join(', ')}. Their items are not shown.</p>
      )}

      {items.length === 0 && !loading ? (
        <EmptyState
          title="Nothing scheduled yet."
          text="Open a project, go to its Publishing step and tick the platforms the film goes to. Each one shows up here with its time."
        />
      ) : (
        <div className="ws-table-wrap">
          <table className="w-full text-xs" aria-label="Distribution queue">
            <thead>
              <tr className="text-left text-fg-muted">
                <th className="p-2">When</th>
                <th className="p-2">Film</th>
                <th className="p-2">Platform</th>
                <th className="p-2">State</th>
                <th className="p-2"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const isConflict = item.scheduledAt ? conflicts.has(`${item.projectPath}|${item.platform}|${item.scheduledAt}`) : false;
                return (
                  <tr key={`${item.projectPath}|${item.platform}`} className="border-t border-line-strong" data-queue-item={`${item.platform}`} data-state={item.state}>
                    <td className="p-2 text-fg">{when(item.scheduledAt)}{isConflict ? <span className="text-fg-muted"> · same time as another item on this platform</span> : null}</td>
                    <td className="p-2 text-fg">{item.projectName}</td>
                    <td className="p-2 text-fg">{item.platformName}</td>
                    <td className="p-2">
                      <span className={item.state === 'overdue' ? 'text-fg font-semibold' : 'text-fg-muted'}>{STATE_LABEL[item.state]}</span>
                      {item.platform === 'youtube' && uploadOfProject(uploads, item.projectPath) && (
                        <span className="text-fg-muted"> · <a className="text-accent underline" href={uploadOfProject(uploads, item.projectPath)!.url} target="_blank" rel="noreferrer">on YouTube, {uploadOfProject(uploads, item.projectPath)!.privacy}</a></span>
                      )}
                      {item.detail && <span className="text-fg-muted" data-queue-detail> · {item.detail}</span>}
                    </td>
                    <td className="p-2 text-right">
                      {item.projectPath && (
                        <button type="button" className="app-button app-secondary text-xs" aria-label={`Open ${item.projectName} for ${item.platformName}`} onClick={() => onOpenProject(item.projectPath)}>
                          Open project
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ marginTop: 16, paddingBottom: 72 }}>
        <YouTubeUploadPanel projectPath={currentProject?.path || ''} storyBible={currentProject?.storyBible} />
      </div>
    </div>
  );
};

export default DistributionWorkspace;
