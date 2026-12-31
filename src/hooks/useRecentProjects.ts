// What the Projects list does to its entries: add or refresh one, delete, rename and duplicate (moved out of App.tsx, audit WP-45).
import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { duplicateProjectFolder, renameProjectFolder, trashProjectFolder } from '../services/projectService';
import { withRecentProject } from '../services/projectSafety';
import type { RecentProject } from '../types';

export const useRecentProjects = (
    setRecentProjects: Dispatch<SetStateAction<RecentProject[]>>,
    /** The folder of the open project; deleting it closes it first. */
    openPath: MutableRefObject<() => string | null>,
    closeOpenProject: MutableRefObject<() => void>,
) => {
    const upsertRecentProject = useCallback((entry: RecentProject) => {
        setRecentProjects(prev => {
            const existing = prev.find(item => item.path === entry.path);
            const merged: RecentProject = {
                ...existing,
                ...entry,
                lastSavedAt: entry.lastSavedAt ?? existing?.lastSavedAt ?? null,
            };
            const next = withRecentProject(prev, merged);
            localStorage.setItem('recent_projects_v1', JSON.stringify(next));
            return next;
        });
    }, [setRecentProjects]);

    // `mode`: 'files' moves the project folder to the app's recovery folder; 'list' only forgets
    // it here and leaves the folder untouched. The open project is closed first, so nothing
    // autosaves back into a folder that is being removed.
    const handleDeleteRecentProject = useCallback(async (path: string, mode: 'files' | 'list' = 'files') => {
        if (path === openPath.current()) closeOpenProject.current();
        if (mode === 'files') await trashProjectFolder(path);
        setRecentProjects(prev => {
            const next = prev.filter(item => item.path !== path);
            localStorage.setItem('recent_projects_v1', JSON.stringify(next));
            return next;
        });
    }, [setRecentProjects]);

    // Patches the project's own stored title on disk (not just the local
    // recentProjects cache) so the new name survives the next time it's
    // opened. Only offered in the UI for projects other than the one
    // currently open, to avoid the in-memory storyBible.title diverging from
    // what's now on disk.
    const handleRenameRecentProject = useCallback(async (path: string, name: string) => {
        await renameProjectFolder(path, name);
        setRecentProjects(prev => {
            const next = prev.map(item => item.path === path ? { ...item, name } : item);
            localStorage.setItem('recent_projects_v1', JSON.stringify(next));
            return next;
        });
    }, [setRecentProjects]);

    // Copies a project folder next to the original (audit A-014) and lists the copy. The copy is not opened.
    const handleDuplicateRecentProject = useCallback(async (path: string) => {
        const copy = await duplicateProjectFolder(path);
        const now = new Date().toISOString();
        setRecentProjects(prev => {
            const source = prev.find(item => item.path === path);
            const entry: RecentProject = { path: copy.path, name: copy.name, lastOpened: now, lastSavedAt: source?.lastSavedAt ?? null, projectGroup: source?.projectGroup, projectSubgroup: source?.projectSubgroup };
            const next = withRecentProject(prev, entry);
            localStorage.setItem('recent_projects_v1', JSON.stringify(next));
            return next;
        });
        return copy.name;
    }, [setRecentProjects]);
    return { upsertRecentProject, handleDeleteRecentProject, handleRenameRecentProject, handleDuplicateRecentProject };
};
