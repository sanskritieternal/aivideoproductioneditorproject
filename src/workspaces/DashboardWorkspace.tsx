import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { KEY_CARDS } from '../services/providerKeyCards';
import { ReferenceItem, ShotPrompt, RecentProject, Workspace } from '../types';
import { calculateProjectProgress, ProjectProgressMetric } from '../services/projectProgress';
import { getExportState, subscribeExportState } from './export-pro/exportStore';
import { useTaskCenter } from '../hooks/useTaskCenter';
import { isLocalAgentConnected, isLocalAgentsAvailable, listLocalAgents, type LocalAgentInfo } from '../services/localAgentsService';
import { TaskRecord } from '../services/taskCenter';
import { useDesignLayout } from '../services/designStyle';
import VividHome from './VividHome';
import { recentProjectsView } from './dashboardCounts';
import SceneProgressCard from '../components/SceneProgressCard';
import { ActionBar, EmptyState, ToolGroup } from '../components/calm/CalmParts';
import './calmPages.css';
import {
    FolderIcon,
    AddIcon,
    CheckCircleIcon,
    XIcon,
    VideoIcon,
    ImageIcon,
    MusicNoteIcon,
    BoxIcon,
    ClapperboardIcon,
    TrashIcon,
} from '../components/icons';

interface DashboardWorkspaceProps {
    projectName: string;
    projectPath: string | null;
    currentPhase: string | null;
    shotPrompts: ShotPrompt[];
    references: ReferenceItem[];
    timelineClipCount: number;
    /** The Autonomous run is one job too: without this the Dashboard said 0 while a run was going. */
    autonomousRun?: 'running' | 'waiting' | null;
    apiKeyReady: boolean;
    recentProjects: RecentProject[];
    onOpenRecentProject: (path: string) => void;
    onDeleteProject: (path: string, mode: 'files' | 'list') => Promise<void>;
    onOpenProjectPicker: () => void;
    onNavigateToProjects: () => void;
    onOpenWorkspace: (workspace: Workspace) => void;
    onOpenSettings: () => void;
}

// A curated subset of the provider keys ApiKeyModal reads from localStorage -
// enough to give a useful at-a-glance health check without duplicating its
// full provider list here.
const PROVIDER_CHECKS: { key: string; label: string }[] = [
    { key: 'gemini_api_key', label: 'Gemini' },
    { key: 'replicate_api_key', label: 'Replicate' },
    { key: 'elevenlabs_api_key', label: 'ElevenLabs' },
    { key: 'fal_api_key', label: 'Fal' },
    { key: 'runway_api_key', label: 'Runway' },
];

const TASK_ICON: Record<string, React.FC<{ className?: string }>> = {
    image: ImageIcon,
    video: VideoIcon,
    audio: MusicNoteIcon,
    export: FolderIcon,
};

// These use the same --app-* theme tokens as the rest of the app (see
// index.css) rather than hardcoded Tailwind gray/white classes, so the
// dashboard follows the light/dark theme toggle instead of staying stuck
// looking like a dark panel on a light page.
const cardStyle: React.CSSProperties = { background: 'var(--app-card)', borderColor: 'var(--app-border)' };
const textStyle: React.CSSProperties = { color: 'var(--app-text)' };
const mutedStyle: React.CSSProperties = { color: 'var(--app-muted)' };
const trackStyle: React.CSSProperties = { background: 'var(--app-inset)' };

const timeAgo = (iso?: string | null): string | null => {
    if (!iso) return null;
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return null;
    const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
};

const basename = (path: string) => path.replace(/[/\\]+$/, '').split(/[/\\]/).pop() || path;

const formatPhase = (phase: string | null) => {
    if (!phase) return null;
    const words = phase.replace(/_/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
};

const metricBarStyle = (metric: ProjectProgressMetric): React.CSSProperties => {
    if (metric.state === 'complete') return { background: 'var(--app-success)' };
    if (metric.state === 'blocked') return { background: 'var(--app-danger)' };
    if (metric.state === 'in-progress') return { background: 'var(--app-accent)' };
    return { background: 'var(--app-border-strong)' };
};

const useConnectedProviders = () => {
    const [connected, setConnected] = useState<Set<string>>(() => new Set());
    useEffect(() => {
        const check = () => {
            const next = new Set<string>();
            for (const card of KEY_CARDS) {
                if (localStorage.getItem(card.storageKey)?.trim()) next.add(card.storageKey);
            }
            setConnected(next);
        };
        check();
        window.addEventListener('storage', check);
        window.addEventListener('focus', check);
        return () => {
            window.removeEventListener('storage', check);
            window.removeEventListener('focus', check);
        };
    }, []);
    return connected;
};

const DashboardWorkspace: React.FC<DashboardWorkspaceProps> = ({
    projectName,
    projectPath,
    currentPhase,
    shotPrompts,
    references,
    timelineClipCount,
    autonomousRun = null,
    apiKeyReady,
    recentProjects,
    onOpenRecentProject,
    onDeleteProject,
    onOpenProjectPicker,
    onNavigateToProjects,
    onOpenWorkspace,
    onOpenSettings,
}) => {
    const layout = useDesignLayout();
    const tasks = useTaskCenter();
    const exportState = useSyncExternalStore(subscribeExportState, getExportState, getExportState);
    const connectedProviders = useConnectedProviders();
    // Claude Code and Codex are providers too: they run on this computer with their own login.
    const [localAgents, setLocalAgents] = useState<LocalAgentInfo[]>([]);
    useEffect(() => {
        if (!isLocalAgentsAvailable()) return;
        let cancelled = false;
        listLocalAgents().then((agents) => { if (!cancelled) setLocalAgents(agents); }).catch(() => undefined);
        return () => { cancelled = true; };
    }, []);
    const connectedAgentCount = localAgents.filter(isLocalAgentConnected).length;

    const progress = useMemo(() => calculateProjectProgress({
        hasProvider: apiKeyReady,
        referenceCount: references.filter((reference) => Boolean(reference.imageUrl)).length,
        shots: shotPrompts,
        timelineClipCount,
        deliveryJobs: exportState.queue,
    }), [apiKeyReady, references, shotPrompts, timelineClipCount, exportState.queue]);

    const shotsFilmed = shotPrompts.filter((shot) => Boolean(shot.videoUrl)).length;
    const activeJobs = tasks.filter((task: TaskRecord) => task.status === 'running' || task.status === 'queued');
    const recentTasks = useMemo(
        () => [...tasks].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6),
        [tasks],
    );
    const { shown: otherProjects, total: recentTotal, countLabel: recentCountLabel } = recentProjectsView(recentProjects, projectPath);
    const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState<{ path: string; message: string } | null>(null);

    const handleDeleteClick = async (path: string, mode?: 'files' | 'list') => {
        if (confirmingDelete !== path || !mode) {
            setConfirmingDelete(path);
            setDeleteError(null);
            return;
        }
        setDeleting(path);
        try {
            await onDeleteProject(path, mode);
        } catch (error) {
            // A failed delete (e.g. the folder was already moved/removed outside the
            // app) must show up as an inline message, not an unhandled rejection -
            // letting one escape here previously triggered the app's global error
            // overlay and locked up the whole UI.
            setDeleteError({ path, message: error instanceof Error ? error.message : 'Could not delete this project.' });
        } finally {
            setDeleting(null);
            setConfirmingDelete(null);
        }
    };

    const renderRecentCard = (project: RecentProject) => (
                            <div key={project.path} className="ws-card">
                                <div className="font-bold text-sm truncate mb-1" style={textStyle}>{project.name || basename(project.path)}</div>
                                <div className="text-xs truncate mb-3" style={mutedStyle} title={project.path}>{basename(project.path)}</div>
                                {deleteError?.path === project.path && (
                                    <div className="text-[11px] mb-2" style={{ color: 'var(--app-danger)' }}>{deleteError.message}</div>
                                )}
                                {confirmingDelete === project.path ? (
                                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                                            <span className="text-[11px]" style={{ color: 'var(--app-danger)' }}>Delete?</span>
                                            <button type="button" onClick={() => setConfirmingDelete(null)} className="app-button app-tertiary text-xs">Cancel</button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteClick(project.path, 'list')}
                                                disabled={deleting === project.path}
                                                className="app-button app-tertiary text-xs disabled:opacity-60"
                                                title="Take it off this list. The folder and its files stay on disk."
                                            >
                                                Remove from list
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteClick(project.path, 'files')}
                                                disabled={deleting === project.path}
                                                className="app-button app-tertiary text-xs disabled:opacity-60"
                                                style={{ color: 'var(--app-danger)' }}
                                                title="Remove the project folder too. It is moved to the app's DeletedProjects recovery folder, not erased."
                                            >
                                                {deleting === project.path ? 'Deleting…' : 'Delete files too'}
                                            </button>
                                    </div>
                                ) : (
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px]" style={mutedStyle}>{timeAgo(project.lastSavedAt || project.lastOpened) || 'Never opened'}</span>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteClick(project.path)}
                                                className="app-icon-button"
                                                aria-label={`Delete ${project.name || basename(project.path)}`}
                                                title="Delete project"
                                            >
                                                <TrashIcon className="w-3.5 h-3.5" />
                                            </button>
                                            <button type="button" onClick={() => onOpenRecentProject(project.path)} className="app-button app-tertiary text-xs">Open</button>
                                        </div>
                                    </div>
                                )}
                            </div>
    );

    const recentProjectsBlock = (
            <div className="mb-6">
                <div className="text-xs mb-2" style={mutedStyle}>Recent projects</div>
                {otherProjects.length === 0 ? (
                    <p className="text-sm" style={mutedStyle}>Projects you open appear here.</p>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {otherProjects.map((project) => renderRecentCard(project))}
                    </div>
                )}
            </div>
    );

    const providersBody = (
                        <button type="button" onClick={onOpenSettings} className="w-full flex flex-col gap-2 text-left">
                            {localAgents.map((agent) => {
                                const ok = isLocalAgentConnected(agent);
                                return (
                                    <div key={agent.id} className="flex items-center justify-between text-sm">
                                        <span style={textStyle}>{agent.label} <span className="text-[11px]" style={mutedStyle}>· local agent</span></span>
                                        {ok ? (
                                            <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--app-success)' }}><CheckCircleIcon className="w-3.5 h-3.5" /><span>Signed in</span></span>
                                        ) : (
                                            <span className="flex items-center gap-1 text-[11px]" style={mutedStyle}><XIcon className="w-3.5 h-3.5" /><span>{agent.installed ? 'Sign-in not found' : 'Not installed'}</span></span>
                                        )}
                                    </div>
                                );
                            })}
                            {PROVIDER_CHECKS.map((provider) => {
                                const ok = connectedProviders.has(provider.key);
                                return (
                                    <div key={provider.key} className="flex items-center justify-between text-sm">
                                        <span style={textStyle}>{provider.label}</span>
                                        {ok ? (
                                            <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--app-success)' }}><CheckCircleIcon className="w-3.5 h-3.5" /><span>Connected</span></span>
                                        ) : (
                                            <span className="flex items-center gap-1 text-[11px]" style={mutedStyle}><XIcon className="w-3.5 h-3.5" /><span>Not set</span></span>
                                        )}
                                    </div>
                                );
                            })}
                        </button>
    );

    const providersBlock = (
                <div>
                    <div className="text-xs mb-2" style={mutedStyle}>Provider health</div>
                    <div className="border rounded-xl p-3" style={cardStyle}>{providersBody}</div>
                </div>
    );

    if (layout === 'rail') {
        return (
            <VividHome
                projectName={projectName}
                projectLine={`${formatPhase(currentPhase) ? `${formatPhase(currentPhase)} · ` : ''}${projectPath ? basename(projectPath) : 'Not saved to a folder yet'}`}
                shots={shotPrompts}
                timelineClipCount={timelineClipCount}
                apiKeyReady={apiKeyReady}
                tasks={tasks}
                progress={progress}
                recentProjects={recentProjectsBlock}
                providers={providersBlock}
                scenes={shotPrompts.length > 0 ? <SceneProgressCard shots={shotPrompts} onOpenProject={() => onOpenWorkspace('PROJECT')} /> : undefined}
                onOpenProjectPicker={onOpenProjectPicker}
                onNewProject={onNavigateToProjects}
                onOpenWorkspace={onOpenWorkspace}
                onOpenSettings={onOpenSettings}
            />
        );
    }

    return (
        <div className="ws-page custom-scrollbar" data-dashboard>
            <ActionBar title="Dashboard" hint="Recent projects, jobs and provider health in one place.">
                <button type="button" onClick={onOpenProjectPicker} className="app-button app-secondary text-sm">
                    <FolderIcon className="w-4 h-4" />
                    Open project folder
                </button>
                <button type="button" onClick={onNavigateToProjects} className="app-button app-primary text-sm">
                    <AddIcon className="w-4 h-4" />
                    New project
                </button>
            </ActionBar>

            <div className="ws-stats">
                <div className="ws-stat">
                    <div className="ws-stat__label">Recent projects</div>
                    <div className="ws-stat__value">{recentTotal}</div>
                </div>
                <div className="ws-stat">
                    <div className="ws-stat__label">Shots filmed</div>
                    <div className="ws-stat__value">{shotsFilmed}<small> / {shotPrompts.length}</small></div>
                </div>
                <div className="ws-stat">
                    <div className="ws-stat__label">Active jobs</div>
                    <div className="ws-stat__value">{activeJobs.length + (autonomousRun ? 1 : 0)}</div>
                    {autonomousRun === 'waiting' && <div className="ws-stat__label">The Autonomous run is waiting for you</div>}
                </div>
                <div className="ws-stat">
                    <div className="ws-stat__label">Providers connected</div>
                    <div className="ws-stat__value">{connectedProviders.size + connectedAgentCount}<small> / {KEY_CARDS.length + localAgents.length}</small></div>
                </div>
            </div>

            <ToolGroup title="Continue working on">
                <div className="ws-continue">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <span className="flex-shrink-0" style={mutedStyle}><ClapperboardIcon className="w-4 h-4" /></span>
                            <div className="font-bold truncate" style={textStyle}>{projectName}</div>
                        </div>
                        <div className="ws-continue__meta">
                            {formatPhase(currentPhase) ? `${formatPhase(currentPhase)} · ` : ''}
                            {projectPath ? basename(projectPath) : 'Not saved to a folder yet'}
                        </div>
                        <div className="ws-meters">
                            {([['Setup', progress.setup], ['Production', progress.production], ['Delivery', progress.delivery]] as const).map(([label, metric]) => (
                                <div key={label} className="ws-meter">
                                    <div className="ws-meter__row">
                                        <span>{label}</span>
                                        <span>{metric.percent === null ? '—' : `${metric.percent}%`}</span>
                                    </div>
                                    <div className="ws-meter__track">
                                        <div className="ws-meter__fill" style={{ width: `${metric.percent ?? 0}%`, ...metricBarStyle(metric) }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    <button type="button" onClick={() => onOpenWorkspace('PROJECT')} className="app-button app-secondary text-sm flex-shrink-0">Resume</button>
                </div>
            </ToolGroup>

            {shotPrompts.length > 0 && (
                <ToolGroup title="Progress by scene" count={String(shotPrompts.length) + (shotPrompts.length === 1 ? ' shot' : ' shots')}>
                    <SceneProgressCard shots={shotPrompts} onOpenProject={() => onOpenWorkspace('PROJECT')} />
                </ToolGroup>
            )}

            <ToolGroup title="Recent projects" count={recentCountLabel}>
                {otherProjects.length === 0 ? (
                    <EmptyState title="No other projects yet" text="Projects you open appear here." />
                ) : (
                    <div className="ws-cards">
                        {otherProjects.map((project) => renderRecentCard(project))}
                    </div>
                )}
            </ToolGroup>

            <div className="ws-cols">
                <ToolGroup title="Provider health">{providersBody}</ToolGroup>
                <ToolGroup title="Recent activity">
                    {recentTasks.length === 0 ? (
                        <p className="text-sm" style={mutedStyle}>Generations and exports appear here.</p>
                    ) : (
                        <div className="flex flex-col gap-2.5">
                            {recentTasks.map((task) => {
                                const Icon = TASK_ICON[task.kind] || BoxIcon;
                                const iconStyle = task.status === 'failed' ? { color: 'var(--app-danger)' } : mutedStyle;
                                return (
                                    <div key={task.id} className="flex items-start gap-2 text-sm">
                                        <span className="flex-shrink-0" style={iconStyle}><Icon className="w-4 h-4 mt-0.5" /></span>
                                        <span className="truncate" style={textStyle}>{task.label}</span>
                                        <span className="text-[11px] flex-shrink-0 ml-auto" style={mutedStyle}>{timeAgo(new Date(task.updatedAt).toISOString())}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </ToolGroup>
            </div>
        </div>
    );
};

export default DashboardWorkspace;
