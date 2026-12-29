/**
 * The Export page keeps its settings between sessions, but the range and the file name belong to one project:
 * a custom 0-25 s range or "my-other-film" must not follow you into a different project, where a full export
 * would silently be 25 s long. Pure; the page calls it when the open project changes.
 */
import type { ExportPageState } from './exportState.ts';

/** A file name that is safe on every system, taken from the project's name. */
export const safeExportName = (projectName: string | null | undefined): string => {
    const cleaned = String(projectName || '').replace(/[\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
    return cleaned || 'sequence-01';
};

/** Range back to the whole sequence, the folder back to the project's own, and the file name from the project. */
export const resetForProject = (state: ExportPageState, projectName: string | null | undefined): ExportPageState => ({
    ...state,
    settings: {
        ...state.settings,
        filename: safeExportName(projectName),
        outputDirectory: null,
        range: { mode: 'full', inPoint: null, outPoint: null },
    },
});

/** The file name of a project's own export: its title, or its folder's name when it has no title yet. */
export const projectExportName = (title: string | null | undefined, folderName: string | null | undefined): string =>
    safeExportName(String(title || '').trim() ? title : folderName);

/** The file name and folder a different project starts from, as a patch of the Export page's settings (a run can make the video before the page is open). The range goes back to the whole sequence with export.range.set. */
export const projectStartPatch = (title: string | null | undefined, folderName: string | null | undefined) => ({
    filename: projectExportName(title, folderName),
    outputDirectory: null,
});

/** True when the open project is not the one the saved settings were last used with. */
export const projectChanged = (lastProject: string | null | undefined, current: string | null | undefined): boolean =>
    Boolean(current) && lastProject !== current;

/**
 * The page first names the file after the project's folder; the project's title is read a moment later. When the
 * file name is still the folder's name, swap in the title. A name the user typed is left alone.
 */
export const titleForFolderName = (state: ExportPageState, folderName: string | null | undefined, title: string | null | undefined): ExportPageState => {
    const wanted = safeExportName(title);
    if (!String(title || '').trim() || wanted === state.settings.filename) return state;
    if (state.settings.filename !== safeExportName(folderName)) return state;
    return { ...state, settings: { ...state.settings, filename: wanted } };
};
