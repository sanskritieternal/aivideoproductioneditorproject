import { useDialogFocus } from '../hooks/useDialogFocus';
import React, { useRef, useEffect, useMemo, useState } from 'react';
import { RecentProject } from '../types';
import { statProjectSummary, selectProjectFolder } from '../services/projectService';
import { FolderIcon, AddIcon, SearchIcon, TrashIcon, EditIcon, DuplicateIcon, CheckCircleIcon, XIcon } from '../components/icons';
import { ActionBar, EmptyState } from '../components/calm/CalmParts';
import './calmPages.css';

interface ProjectsTableViewProps {
    recentProjects: RecentProject[];
    currentProjectPath: string | null;
    onOpenRecentProject: (path: string) => void;
    onDeleteProject?: (path: string, mode: 'files' | 'list') => Promise<void>;
    onRenameProject?: (path: string, name: string) => Promise<void>;
    /** Copies the project folder next to the original and lists the copy. Resolves with the name of the copy. */
    onDuplicateProject?: (path: string) => Promise<string>;
    onOpenProjectPicker: () => void;
    onCreateNewProject: (folderPath: string, name: string, startIn?: 'PROJECT' | 'MICRODRAMA' | 'NODES', options?: { voice?: 'ask' | 'provider' | 'model' }) => Promise<boolean>;
    /** Runs the selected projects one after another without asking. Hidden when the editor cannot do it. */
    onRunAutonomous?: (paths: string[]) => void;
    /** Live state of an autonomous run, by project path. */
    autonomousState?: Record<string, { status: 'queued' | 'running' | 'needs-you' | 'done'; error?: string; held?: boolean }>;
    autonomousControl?: {
        status: 'idle' | 'running' | 'pausing' | 'paused' | 'stopped' | 'finished';
        waiting?: boolean;
        pauseReason?: string;
        onPause: () => void;
        onResume: () => void;
        onStop: () => void;
        onRetry: (path: string) => void;
        /** Stop one project (the queue goes on), hold a waiting one, or release it (plan 99). */
        onStopProject: (path: string) => boolean;
        onHoldProject: (path: string) => boolean;
        onReleaseProject: (path: string) => boolean;
        onRelink: (path: string) => void | Promise<void>;
    };
}

type ProjectSummary = {
    shotsTotal: number;
    shotsFramed: number;
    shotsFilmed: number;
    referencesTotal: number;
    referencesWithImage: number;
    timelineClipsCount: number;
    savedAt: string | null;
};

type ProjectStatus = 'pending' | 'active' | 'paused' | 'completed';

const STATUS_META: Record<ProjectStatus, { label: string; color: string }> = {
    pending: { label: 'Pending', color: 'var(--app-muted)' },
    active: { label: 'Active', color: 'var(--app-accent)' },
    paused: { label: 'Paused', color: 'var(--app-warm)' },
    completed: { label: 'Completed', color: 'var(--app-success)' },
};

const PAUSED_AFTER_DAYS = 14;

// There's no stored "status" field for a project - this derives one from the
// same progress signals the Dashboard already shows, plus a last-touched
// heuristic for "paused" (nothing else distinguishes a deliberately stopped
// project from one just not opened in a while).
const deriveStatus = (summary: ProjectSummary | null, lastTouched: string): ProjectStatus => {
    if (!summary || summary.referencesTotal === 0 || summary.shotsTotal === 0) return 'pending';
    if (summary.shotsFilmed === summary.shotsTotal) return 'completed';
    const daysSince = (Date.now() - new Date(lastTouched).getTime()) / 86_400_000;
    return daysSince >= PAUSED_AFTER_DAYS ? 'paused' : 'active';
};

const timeAgo = (iso?: string | null): string => {
    if (!iso) return 'never';
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return 'never';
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

const cellStyle: React.CSSProperties = { color: 'var(--app-text)' };
const mutedStyle: React.CSSProperties = { color: 'var(--app-muted)' };

const ProjectsTableView: React.FC<ProjectsTableViewProps> = ({
    recentProjects,
    currentProjectPath,
    onOpenRecentProject,
    onDeleteProject,
    onRenameProject,
    onDuplicateProject,
    onOpenProjectPicker,
    onCreateNewProject,
    onRunAutonomous,
    autonomousState,
    autonomousControl,
}) => {
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [summaries, setSummaries] = useState<Record<string, ProjectSummary | null>>({});
    const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'all'>('all');
    const [search, setSearch] = useState('');
    const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [deleteError, setDeleteError] = useState<{ path: string; message: string } | null>(null);
    const [renamingPath, setRenamingPath] = useState<string | null>(null);
    const [renameValue, setRenameValue] = useState('');
    const [renameSaving, setRenameSaving] = useState(false);
    const [renameError, setRenameError] = useState<{ path: string; message: string } | null>(null);
    const [duplicating, setDuplicating] = useState<string | null>(null);
    const [duplicateNote, setDuplicateNote] = useState<{ path: string; message: string; failed: boolean } | null>(null);
    const [newProjectOpen, setNewProjectOpen] = useState(false);
    const newProjectRef = useRef<HTMLDivElement>(null);
    const [newProjectName, setNewProjectName] = useState('');
    const [newProjectStartIn, setNewProjectStartIn] = useState<'PROJECT' | 'MICRODRAMA' | 'NODES'>('PROJECT');
    const [newProjectAutonomous, setNewProjectAutonomous] = useState(false);
    const [newProjectVoice, setNewProjectVoice] = useState<'ask' | 'provider' | 'model'>('ask');
    const [creatingProject, setCreatingProject] = useState(false);
    useDialogFocus(newProjectRef, newProjectOpen, () => { if (!creatingProject) setNewProjectOpen(false); });
    const [createError, setCreateError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        Promise.all(
            recentProjects.map(async (project) => {
                try {
                    const summary = await statProjectSummary(project.path);
                    return [project.path, summary] as const;
                } catch {
                    return [project.path, null] as const;
                }
            }),
        ).then((entries) => {
            if (cancelled) return;
            setSummaries(Object.fromEntries(entries));
        });
        return () => {
            cancelled = true;
        };
    }, [recentProjects]);

    const rows = useMemo(() => {
        return recentProjects.map((project) => {
            const summary = summaries[project.path] ?? null;
            const lastTouched = project.lastSavedAt || project.lastOpened;
            return { project, summary, status: deriveStatus(summary, lastTouched), lastTouched };
        });
    }, [recentProjects, summaries]);

    const counts = useMemo(() => {
        const base: Record<ProjectStatus, number> = { pending: 0, active: 0, paused: 0, completed: 0 };
        rows.forEach((row) => { base[row.status] += 1; });
        return base;
    }, [rows]);

    const filteredRows = useMemo(() => {
        const query = search.trim().toLowerCase();
        return rows.filter((row) => {
            if (statusFilter !== 'all' && row.status !== statusFilter) return false;
            if (!query) return true;
            const name = (row.project.name || basename(row.project.path)).toLowerCase();
            return name.includes(query) || row.project.path.toLowerCase().includes(query);
        });
    }, [rows, statusFilter, search]);

    // Forget selections for projects that left the list (deleted or removed).
    useEffect(() => {
        setSelected((current) => {
            const known = new Set(recentProjects.map((project) => project.path));
            const kept = [...current].filter((path) => known.has(path));
            return kept.length === current.size ? current : new Set(kept);
        });
    }, [recentProjects]);

    const autonomousRows = useMemo(() => Object.entries(autonomousState || {}).map(([path, entry]) => {
        const known = recentProjects.find((project) => project.path === path);
        return { path, name: known?.name || basename(path), status: entry.status, error: entry.error, held: Boolean(entry.held) };
    }), [autonomousState, recentProjects]);

    const visiblePaths = filteredRows.map((row) => row.project.path);
    const allVisibleSelected = visiblePaths.length > 0 && visiblePaths.every((path) => selected.has(path));
    const toggleOne = (path: string) => setSelected((current) => {
        const next = new Set(current);
        if (next.has(path)) next.delete(path); else next.add(path);
        return next;
    });
    const toggleAllVisible = () => setSelected((current) => {
        const next = new Set(current);
        if (allVisibleSelected) visiblePaths.forEach((path) => next.delete(path));
        else visiblePaths.forEach((path) => next.add(path));
        return next;
    });
    const selectedPaths = recentProjects.map((project) => project.path).filter((path) => selected.has(path));

    // First click asks; the second names what to do: only forget the project here, or remove its folder too.
    const handleDeleteClick = async (path: string, mode?: 'files' | 'list') => {
        if (!onDeleteProject) return;
        if (confirmingDelete !== path || !mode) {
            setConfirmingDelete(path);
            setDeleteError(null);
            return;
        }
        setDeleting(path);
        try {
            await onDeleteProject(path, mode);
        } catch (error) {
            setDeleteError({ path, message: error instanceof Error ? error.message : 'Could not delete this project.' });
        } finally {
            setDeleting(null);
            setConfirmingDelete(null);
        }
    };

    const handleDuplicateClick = async (path: string) => {
        if (!onDuplicateProject || duplicating) return;
        setDuplicating(path);
        setDuplicateNote(null);
        try {
            const name = await onDuplicateProject(path);
            setDuplicateNote({ path, message: `Made "${name}".`, failed: false });
        } catch (error) {
            setDuplicateNote({ path, message: error instanceof Error ? error.message : 'Could not duplicate this project.', failed: true });
        } finally {
            setDuplicating(null);
        }
    };

    const startRename = (project: RecentProject) => {
        setRenamingPath(project.path);
        setRenameValue(project.name || basename(project.path));
        setRenameError(null);
    };

    const handleRenameSave = async (path: string) => {
        if (!onRenameProject) return;
        const trimmed = renameValue.trim();
        if (!trimmed) {
            setRenameError({ path, message: 'Enter a name first' });
            return;
        }
        setRenameSaving(true);
        try {
            await onRenameProject(path, trimmed);
            setRenamingPath(null);
        } catch (error) {
            setRenameError({ path, message: error instanceof Error ? error.message : 'Could not rename this project.' });
        } finally {
            setRenameSaving(false);
        }
    };

    const handleCreateSubmit = async () => {
        setCreateError(null);
        setCreatingProject(true);
        try {
            const folderPath = await selectProjectFolder();
            if (!folderPath) {
                setCreatingProject(false);
                return;
            }
            const success = await onCreateNewProject(folderPath, newProjectName.trim() || 'Untitled Project', newProjectStartIn, { voice: newProjectVoice });
            if (success) {
                const addToAutonomous = newProjectAutonomous && !!onRunAutonomous;
                setNewProjectOpen(false);
                setNewProjectName('');
                setNewProjectStartIn('PROJECT');
                setNewProjectAutonomous(false);
                // Straight into the autonomous list: it finds the script in the project, then runs.
                if (addToAutonomous) onRunAutonomous([folderPath]);
            }
        } catch (error) {
            setCreateError(error instanceof Error ? error.message : 'Could not create the new project.');
        } finally {
            setCreatingProject(false);
        }
    };

    return (
        <div className="h-full overflow-y-auto custom-scrollbar p-6 space-y-4">
            <ActionBar title="Projects" hint="Open a saved workspace or switch to a different project folder.">
                <button onClick={() => { setCreateError(null); setNewProjectOpen(true); }} className="app-button app-primary">
                    <AddIcon className="w-4 h-4" /> New Project
                </button>
                <button onClick={onOpenProjectPicker} className="app-button app-secondary">
                    <FolderIcon className="w-4 h-4" /> Open Project Folder
                </button>
            </ActionBar>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                    {(['all', 'pending', 'active', 'paused', 'completed'] as const).map((key) => {
                        const active = statusFilter === key;
                        const label = key === 'all' ? 'All' : STATUS_META[key].label;
                        const count = key === 'all' ? rows.length : counts[key];
                        return (
                            <button
                                key={key}
                                type="button"
                                onClick={() => setStatusFilter(key)}
                                className="app-button text-xs"
                                style={active ? { background: 'var(--app-accent)', color: 'var(--app-bg)', borderColor: 'var(--app-accent)' } : undefined}
                            >
                                {label} <span style={active ? undefined : mutedStyle}>{count}</span>
                            </button>
                        );
                    })}
                </div>
                <div className="flex items-center gap-2 border rounded-lg px-2.5 py-1.5" style={{ borderColor: 'var(--app-border)' }}>
                    <span style={mutedStyle}><SearchIcon className="w-3.5 h-3.5" /></span>
                    <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search projects"
                        className="bg-transparent text-sm outline-none"
                        style={cellStyle}
                    />
                </div>
            </div>

            {autonomousControl && autonomousControl.status !== 'idle' && (
                <div className="flex flex-wrap items-center justify-between gap-2 border rounded-xl px-4 py-2.5" style={{ borderColor: 'var(--app-border)', background: 'var(--app-inset)' }}>
                    <span className="text-sm" style={cellStyle}>
                        Autonomous run: {autonomousControl.waiting ? 'waiting for you' : { running: 'running', pausing: 'pausing after the current step…', paused: 'paused', stopped: 'stopped', finished: 'finished', idle: '' }[autonomousControl.status]}
                        {autonomousControl.pauseReason ? ` — ${autonomousControl.pauseReason}` : ''}
                    </span>
                    <div className="flex items-center gap-2">
                        {(autonomousControl.status === 'running') && <button type="button" onClick={autonomousControl.onPause} className="app-button app-secondary text-xs">Pause</button>}
                        {(autonomousControl.status === 'paused' || autonomousControl.status === 'pausing') && <button type="button" onClick={autonomousControl.onResume} className="app-button app-primary text-xs">Resume</button>}
                        {['running', 'pausing', 'paused'].includes(autonomousControl.status) && <button type="button" onClick={autonomousControl.onStop} className="app-button app-tertiary text-xs">Stop</button>}
                    </div>
                </div>
            )}

            {selectedPaths.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border rounded-xl px-4 py-2.5" style={{ borderColor: 'var(--app-accent)', background: 'var(--app-inset)' }}>
                    <span className="text-sm" style={cellStyle}>{selectedPaths.length} selected</span>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setSelected(new Set())} className="app-button app-tertiary text-xs">Clear</button>
                        {onRunAutonomous && (
                            <button
                                type="button"
                                onClick={() => onRunAutonomous(selectedPaths)}
                                className="app-button app-primary text-xs"
                                title="Import each project's script and generate everything, one project after another, until you pause. A project that fails waits for you and the next one starts."
                            >
                                Run autonomous
                            </button>
                        )}
                    </div>
                </div>
            )}

            {autonomousRows.length > 0 && (
                <div className="space-y-2">
                    <h3 className="text-sm font-semibold" style={cellStyle}>Autonomous list <span style={mutedStyle}>{autonomousRows.length}</span></h3>
                    <div className="overflow-x-auto border rounded-xl" style={{ borderColor: 'var(--app-border)' }}>
                        <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
                            <thead>
                                <tr className="text-left text-xs" style={mutedStyle}>
                                    <th className="pl-4 pr-2 py-2.5 font-normal w-10">No.</th>
                                    <th className="px-4 py-2.5 font-normal">Project</th>
                                    <th className="px-4 py-2.5 font-normal">Status</th>
                                    <th className="px-4 py-2.5 font-normal">Details</th>
                                    <th className="px-4 py-2.5 font-normal text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {autonomousRows.map(({ path, name, status, error, held }, index) => (
                                    <tr key={path} className="border-t" style={{ borderColor: 'var(--app-border)' }}>
                                        <td className="pl-4 pr-2 py-3 w-10 tabular-nums" style={mutedStyle}>{index + 1}</td>
                                        <td className="px-4 py-3 font-semibold truncate max-w-[220px]" style={cellStyle} title={path}>{name}</td>
                                        <td className="px-4 py-3">
                                            <span className="text-xs font-semibold" style={{ color: status === 'needs-you' ? 'var(--app-danger)' : status === 'done' ? 'var(--app-success)' : status === 'running' ? 'var(--app-accent)' : 'var(--app-muted)' }}>
                                                {status === 'running' && autonomousControl?.waiting ? 'Waiting for you' : status === 'queued' && held ? 'Held' : { queued: 'Waiting', running: 'Running', done: 'Done', 'needs-you': 'Needs you' }[status]}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-xs max-w-[420px]" style={mutedStyle} title={error}>{error || (status === 'running' ? (autonomousControl?.waiting ? 'Held until you fix it and press Resume' : 'Working on it now') : status === 'done' ? 'Saved to the Output folder next to the script' : '')}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex items-center justify-end gap-1.5">
                                                {status === 'running' && autonomousControl && (
                                                    <button type="button" className="app-button app-secondary text-xs" data-automation-id="autonomous-project-stop" title="Stop this project. It stops at its next step and the generation it has open is asked to end after the shot it is on. The next project starts." onClick={() => autonomousControl.onStopProject(path)}>Stop project</button>
                                                )}
                                                {status === 'queued' && autonomousControl && (
                                                    <>
                                                        {held
                                                            ? <button type="button" className="app-button app-primary text-xs" data-automation-id="autonomous-project-release" title="Put this project back in the queue." onClick={() => autonomousControl.onReleaseProject(path)}>Release</button>
                                                            : <button type="button" className="app-button app-secondary text-xs" data-automation-id="autonomous-project-hold" title="Skip this project while the queue runs, until you release it." onClick={() => autonomousControl.onHoldProject(path)}>Hold</button>}
                                                        <button type="button" className="app-button app-tertiary text-xs" data-automation-id="autonomous-project-skip" title="Take this project out of this run. Retry puts it back." onClick={() => autonomousControl.onStopProject(path)}>Skip</button>
                                                    </>
                                                )}
                                                {status === 'needs-you' && autonomousControl && (
                                                    <>
                                                        <button type="button" className="app-button app-secondary text-xs" onClick={() => autonomousControl.onRetry(path)}>Retry</button>
                                                        <button type="button" className="app-button app-tertiary text-xs" onClick={() => { void autonomousControl.onRelink(path); }}>Change script folder</button>
                                                    </>
                                                )}
                                                <button type="button" onClick={() => onOpenRecentProject(path)} className="app-button app-tertiary text-xs">Open</button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {rows.length === 0 ? (
                <EmptyState title="No recent projects yet" text="Save a project to see it here." />
            ) : filteredRows.length === 0 ? (
                <p className="text-sm py-8 text-center" style={mutedStyle}>No projects match this filter.</p>
            ) : (
                <div className="overflow-x-auto border rounded-xl" style={{ borderColor: 'var(--app-border)' }}>
                    <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
                        <thead>
                            <tr className="text-left text-xs" style={mutedStyle}>
                                <th className="pl-4 pr-1 py-2.5 w-8">
                                    <input
                                        type="checkbox"
                                        checked={allVisibleSelected}
                                        onChange={toggleAllVisible}
                                        aria-label="Select all shown projects"
                                    />
                                </th>
                                <th className="px-2 py-2.5 font-normal w-10">No.</th>
                                <th className="px-4 py-2.5 font-normal">Project</th>
                                <th className="px-4 py-2.5 font-normal">Status</th>
                                <th className="px-4 py-2.5 font-normal">Shots</th>
                                <th className="px-4 py-2.5 font-normal">Last saved</th>
                                <th className="px-4 py-2.5 font-normal">Folder</th>
                                <th className="px-4 py-2.5 font-normal text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredRows.map(({ project, summary, status }, index) => {
                                const isCurrent = project.path === currentProjectPath;
                                return (
                                    <tr key={project.path} className="border-t" style={{ borderColor: 'var(--app-border)' }}>
                                        <td className="pl-4 pr-1 py-3 w-8">
                                            <input
                                                type="checkbox"
                                                checked={selected.has(project.path)}
                                                onChange={() => toggleOne(project.path)}
                                                aria-label={`Select ${project.name || basename(project.path)}`}
                                            />
                                        </td>
                                        <td className="px-2 py-3 w-10 tabular-nums" style={mutedStyle}>{index + 1}</td>
                                        <td className="px-4 py-3">
                                            {renamingPath === project.path ? (
                                                <div>
                                                    <div className="flex items-center gap-1.5">
                                                        <input
                                                            value={renameValue}
                                                            onChange={(event) => setRenameValue(event.target.value)}
                                                            onKeyDown={(event) => {
                                                                if (event.key === 'Enter') handleRenameSave(project.path);
                                                                if (event.key === 'Escape') setRenamingPath(null);
                                                            }}
                                                            autoFocus
                                                            disabled={renameSaving}
                                                            className="border rounded px-1.5 py-1 text-sm w-40"
                                                            style={{ ...cellStyle, background: 'var(--app-inset)', borderColor: 'var(--app-border)' }}
                                                        />
                                                        <button type="button" onClick={() => handleRenameSave(project.path)} disabled={renameSaving} className="app-icon-button" aria-label="Save name">
                                                            <CheckCircleIcon className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button type="button" onClick={() => setRenamingPath(null)} className="app-icon-button" aria-label="Cancel rename">
                                                            <XIcon className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                    {renameError?.path === project.path && (
                                                        <div className="text-[11px] mt-1" style={{ color: 'var(--app-danger)' }}>{renameError.message}</div>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="flex items-center gap-1.5 group">
                                                    <div className="font-semibold truncate max-w-[200px]" style={cellStyle}>
                                                        {project.name || basename(project.path)}
                                                        {isCurrent && <span className="ml-2 text-[10px]" style={{ color: 'var(--app-accent)' }}>(current)</span>}
                                                    </div>
                                                    {onRenameProject && (
                                                        <button
                                                            type="button"
                                                            onClick={() => !isCurrent && startRename(project)}
                                                            disabled={isCurrent}
                                                            className="app-icon-button disabled:opacity-30 disabled:cursor-not-allowed"
                                                            aria-label={`Rename ${project.name || basename(project.path)}`}
                                                            title={isCurrent ? 'Close this project before renaming it' : 'Rename'}
                                                        >
                                                            <EditIcon className="w-3 h-3" />
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                            {(project.projectGroup || project.projectSubgroup) && (
                                                <div className="text-[10px] uppercase tracking-wide mt-0.5" style={{ color: 'var(--app-accent)' }}>
                                                    {project.projectGroup || 'Project'}{project.projectSubgroup ? ` · ${project.projectSubgroup}` : ''}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: STATUS_META[status].color }}>
                                                <span className="w-1.5 h-1.5 rounded-full" style={{ background: STATUS_META[status].color }} />
                                                {STATUS_META[status].label}
                                            </span>
                                            {autonomousState?.[project.path] && (
                                                <div className="text-[11px] mt-0.5" style={mutedStyle}>In the autonomous list above</div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3" style={mutedStyle}>
                                            {summary ? `${summary.shotsFilmed} / ${summary.shotsTotal} filmed` : '—'}
                                        </td>
                                        <td className="px-4 py-3" style={mutedStyle}>{timeAgo(project.lastSavedAt || project.lastOpened)}</td>
                                        <td className="px-4 py-3 truncate max-w-[220px]" style={mutedStyle} title={project.path}>{project.path}</td>
                                        <td className="px-4 py-3">
                                            {deleteError?.path === project.path && (
                                                <div className="text-[11px] mb-1 text-right" style={{ color: 'var(--app-danger)' }}>{deleteError.message}</div>
                                            )}
                                            {duplicateNote?.path === project.path && (
                                                <div className="text-[11px] mb-1 text-right" role="status" style={{ color: duplicateNote.failed ? 'var(--app-danger)' : 'var(--app-muted)' }}>{duplicateNote.message}</div>
                                            )}
                                            <div className="flex items-center justify-end gap-1.5">
                                                {confirmingDelete === project.path ? (
                                                    <>
                                                        <span className="text-[11px]" style={{ color: 'var(--app-danger)' }}>{isCurrent ? 'Close and delete?' : 'Delete?'}</span>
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
                                                    </>
                                                ) : (
                                                    <>
                                                        {onDuplicateProject && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDuplicateClick(project.path)}
                                                                disabled={duplicating !== null}
                                                                className="app-icon-button disabled:opacity-40"
                                                                aria-label={`Duplicate ${project.name || basename(project.path)}`}
                                                                title={duplicating === project.path ? 'Copying…' : isCurrent ? 'Duplicate: make a copy of this project as last saved' : 'Duplicate: make a copy of this project in the same folder'}
                                                            >
                                                                <DuplicateIcon className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                        {onDeleteProject && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteClick(project.path)}
                                                                className="app-icon-button"
                                                                aria-label={`Delete ${project.name || basename(project.path)}`}
                                                                title={isCurrent ? 'Delete this project (it is closed first)' : 'Delete project'}
                                                            >
                                                                <TrashIcon className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                        <button type="button" onClick={() => onOpenRecentProject(project.path)} className="app-button app-secondary text-xs">
                                                            Open
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {newProjectOpen && (
                <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-6" onClick={creatingProject ? undefined : () => setNewProjectOpen(false)}>
                    <div ref={newProjectRef} role="dialog" aria-modal="true" aria-label="New project" className="border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden" style={{ background: 'var(--app-card)', borderColor: 'var(--app-border)' }} onClick={(event) => event.stopPropagation()}>
                        <div className="p-4 border-b" style={{ borderColor: 'var(--app-border)' }}>
                            <div className="font-bold" style={cellStyle}>New project</div>
                            <div className="text-xs" style={mutedStyle}>Name it, then choose where to save it.</div>
                        </div>
                        <div className="p-4 space-y-3">
                            <input
                                value={newProjectName}
                                onChange={(event) => setNewProjectName(event.target.value)}
                                placeholder="Untitled Project"
                                autoFocus
                                disabled={creatingProject}
                                className="w-full border rounded-lg p-2 text-sm"
                                style={{ ...cellStyle, background: 'var(--app-inset)', borderColor: 'var(--app-border)' }}
                                onKeyDown={(event) => { if (event.key === 'Enter' && !creatingProject) handleCreateSubmit(); }}
                            />
                            <div className="space-y-1">
                                <label htmlFor="new-project-start-in" className="text-xs font-semibold" style={cellStyle}>Start in</label>
                                <select
                                    id="new-project-start-in"
                                    value={newProjectStartIn}
                                    onChange={(event) => setNewProjectStartIn(event.target.value as 'PROJECT' | 'MICRODRAMA' | 'NODES')}
                                    disabled={creatingProject}
                                    className="w-full border rounded-lg p-2 text-sm"
                                    style={{ ...cellStyle, background: 'var(--app-inset)', borderColor: 'var(--app-border)' }}
                                >
                                    <option value="PROJECT">Project Space — script to storyboard to video</option>
                                    <option value="MICRODRAMA">Microdrama — 9:16 vertical series</option>
                                    <option value="NODES">Nodes — build an AI workflow graph</option>
                                </select>
                            </div>
                            <p className="text-xs" style={mutedStyle}>You'll be asked to pick or create a folder to save it in.</p>
                            {onRunAutonomous && (
                                <label className="flex items-start gap-2 text-sm cursor-pointer" style={cellStyle}>
                                    <input
                                        type="checkbox"
                                        className="mt-0.5"
                                        checked={newProjectAutonomous}
                                        onChange={(event) => setNewProjectAutonomous(event.target.checked)}
                                        disabled={creatingProject}
                                    />
                                    <span>
                                        Run autonomous
                                        <span className="block text-xs" style={mutedStyle}>Add it to the autonomous list now. It uses the script in its folder (you are asked for one only if it has none), then runs on its own until you pause.</span>
                                    </span>
                                </label>
                            )}
                            <div className="flex flex-col gap-1 text-sm" style={cellStyle}>
                                <label htmlFor="new-project-voice">Narrator voice</label>
                                <select
                                    id="new-project-voice"
                                    value={newProjectVoice}
                                    onChange={(event) => setNewProjectVoice(event.target.value as 'ask' | 'provider' | 'model')}
                                    disabled={creatingProject}
                                    className="app-select"
                                    style={{ ...cellStyle, background: 'var(--app-inset)', borderColor: 'var(--app-border)' }}
                                >
                                    <option value="ask">Ask me when the first clip is made</option>
                                    <option value="provider">Record once, film clips silent (same voice in every shot)</option>
                                    <option value="model">Video model speaks (free, the voice can change between clips)</option>
                                </select>
                                <span className="text-xs" style={mutedStyle}>Applies to shots that have narration. You can change it later in the project's Filming page.</span>
                            </div>
                            {createError && <div className="text-xs" style={{ color: 'var(--app-danger)' }}>{createError}</div>}
                            <div className="flex justify-end gap-2 pt-1">
                                <button type="button" onClick={() => setNewProjectOpen(false)} disabled={creatingProject} className="app-button app-tertiary text-sm">Cancel</button>
                                <button type="button" onClick={handleCreateSubmit} disabled={creatingProject} className="app-button app-primary text-sm">
                                    {creatingProject ? 'Creating…' : 'Choose folder & create'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ProjectsTableView;
