// New, open, save, auto-save, cloud push and pull, and close of the project on screen (moved out of App.tsx, audit WP-45).
import React from 'react';
import { storageKeyFor } from '../workspaces/fusion-shared/compPersist';
import { photoDocs } from '../workspaces/photo-pro/photoDocs';
import { reconcileShotTracking } from '../services/shotIdentity';
import { waitUntil } from '../utils/waitUntil';
import { Workspace, MediaItem, TimelineClip, TimelineTrack, ReferenceItem, StoryBible, ProjectCollaboration, ProjectCollaborationPresence, ProjectSyncConfig, ShotPrompt, WaveformCache, AgentApplyBatchSummary, RecentProject, AvatarProfile, UserProfile, ReviewData, NamingTemplate, UsageLedger, CostSettings, NodeGraphState, DesignCanvasState, SetDesignState, WorldGenerationState, SceneMapState, SceneWallState } from '../types';
import { startTask } from '../services/taskCenter';
import { type ProjectOwner } from '../services/lateResults';
import { runBridge } from '../services/runBridge.ts';
import { applyFolderChoice, settleSaveFolder } from '../services/projectSafety';
import { REMOVED_NOTICE_KEY, confirmAction, dismissNoticesByKey, notify } from '../services/appDialogs';
import { normalizeMarkers, type SequenceMarker } from '../workspaces/edit-pro/markers';
import { PrevisState } from '../previs/types.ts';
import { EMPTY_CUE_TIMELINE_STATE, type CueTimelineState } from '../cueTimeline/types.ts';
import { EMPTY_CHOREOGRAPHY_STATE, type ChoreographyState } from '../choreography/types.ts';
import { EMPTY_AUTEUR_SCRIPT_STATE, type AuteurScriptState } from '../auteurScript/types.ts';
import { selectProjectFolder, selectProjectFile, probeProjectFolder, initializeProjectFolder, saveProjectToFolder, describeMissingFiles, loadProjectFromFolder, snapshotProjectNow, openProjectFolder, statProjectFile, readProjectMetaFile, writeProjectMetaFile, readProjectBinaryFile, writeProjectBinaryFile, statProjectAsset } from '../services/projectService';
import { revokeMediaItemObjectUrls } from '../utils/helpers';
import { normalizeDesignState } from '../utils/designCanvas';
import { getClipEffectLayers } from '../utils/effects';
import { type ProjectRealtimeStatus } from '../services/realtimeCollaborationService';
import { downloadProjectJsonFromCloud, uploadProjectJsonToCloud, uploadProjectAssetToCloud, downloadProjectAssetFromCloud } from '../services/cloudSyncService';
import { collectAssetPathsFromProjectJson } from '../services/projectAssetService';
import { normalizeSceneWallState } from '../data/sceneWallTypes';
import { ASSISTANT_UNSAVED_ID_KEY, hashAssistantProjectPath, loadAssistantConversationStore, saveAssistantConversationStore, transferAssistantProject } from '../services/assistantConversations';
import { transferStudioAgentHandoffs } from '../services/studioAgentHandoffStore';
import { useCallback, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { INITIAL_TRACKS, INITIAL_BIBLE, DEFAULT_PROJECT_COLLABORATION, DEFAULT_PROJECT_SYNC, INITIAL_REVIEW_DATA, INITIAL_USAGE_LEDGER, DEFAULT_COST_SETTINGS, normalizeReviewData, normalizeShotPromptList, normalizeCostSettings, AUTOSAVE_META_KEY, nextPaint } from '../config/projectDefaults';
import type { ProjectSyncStatus, ProjectHubPhase, AutosaveSettings } from '../config/projectDefaults';

export interface ProjectFileDeps {
    projectPath: string;
    projectFileMtimeRef: MutableRefObject<number>;
    activeProfile: UserProfile;
    projectCollaboration: ProjectCollaboration;
    projectName: string;
    storyBible: StoryBible;
    settleUnsavedWork: () => Promise<boolean>;
    late: { owner: () => ProjectOwner; moveTo: (path: string) => ProjectOwner; named: (path: string) => void; hold: () => void; release: () => void; flush: (path?: string) => Promise<void>; bind: <T extends (value: any) => void>(owner: ProjectOwner, field: string, live: T) => T; };
    projectNewerVersion: { fileVersion: number; supported: number; };
    isHydratingRef: MutableRefObject<boolean>;
    suppressAutosaveRef: MutableRefObject<boolean>;
    setIsProjectLoading: Dispatch<SetStateAction<boolean>>;
    holdOpenRuns: () => void;
    setProjectOwner: Dispatch<SetStateAction<ProjectOwner>>;
    setProjectRecovery: Dispatch<SetStateAction<{ source: string; primaryError: string; readOnlyUntilExplicitSave: boolean; }>>;
    setProjectNewerVersion: Dispatch<SetStateAction<{ fileVersion: number; supported: number; }>>;
    resetStoryBible: (newState: StoryBible) => void;
    setProjectCollaboration: Dispatch<SetStateAction<ProjectCollaboration>>;
    setProjectSync: Dispatch<SetStateAction<ProjectSyncConfig>>;
    setProjectSyncStatus: Dispatch<SetStateAction<ProjectSyncStatus>>;
    resetReferences: (newState: ReferenceItem[]) => void;
    setAvatars: Dispatch<SetStateAction<AvatarProfile[]>>;
    resetShotPrompts: (newState: ShotPrompt[]) => void;
    setReviewData: Dispatch<SetStateAction<ReviewData>>;
    setNamingTemplates: Dispatch<SetStateAction<NamingTemplate[]>>;
    setUsageLedger: Dispatch<SetStateAction<UsageLedger>>;
    setCostSettings: Dispatch<SetStateAction<CostSettings>>;
    mediaItems: MediaItem[];
    resetMediaItems: (newState: MediaItem[]) => void;
    resetTimelineClips: (newState: TimelineClip[]) => void;
    setTimelineTracks: Dispatch<SetStateAction<TimelineTrack[]>>;
    setSequenceMarkers: Dispatch<SetStateAction<SequenceMarker[]>>;
    setMcpExtras: Dispatch<SetStateAction<Record<string, unknown>>>;
    setActiveTrackId: Dispatch<SetStateAction<string>>;
    setWaveformCache: Dispatch<SetStateAction<WaveformCache>>;
    setNodeGraph: Dispatch<SetStateAction<NodeGraphState>>;
    setDesignCanvasState: Dispatch<SetStateAction<DesignCanvasState>>;
    setSetDesignState: Dispatch<SetStateAction<SetDesignState>>;
    setSceneMapState: Dispatch<SetStateAction<SceneMapState>>;
    setPrevisState: Dispatch<SetStateAction<PrevisState>>;
    setSceneWallState: Dispatch<SetStateAction<SceneWallState>>;
    setWorldGenState: Dispatch<SetStateAction<WorldGenerationState>>;
    setCueTimelineState: Dispatch<SetStateAction<CueTimelineState>>;
    setChoreographyState: Dispatch<SetStateAction<ChoreographyState>>;
    setAuteurScriptState: Dispatch<SetStateAction<AuteurScriptState>>;
    setVideoGenSeed: Dispatch<SetStateAction<MediaItem>>;
    setLastAgentApplyBatch: Dispatch<SetStateAction<AgentApplyBatchSummary>>;
    setSelectedClipId: Dispatch<SetStateAction<string>>;
    setPlayheadPosition: Dispatch<SetStateAction<number>>;
    setIsPlaying: Dispatch<SetStateAction<boolean>>;
    setProjectPath: Dispatch<SetStateAction<string>>;
    setProjectName: Dispatch<SetStateAction<string>>;
    setLastSavedAt: Dispatch<SetStateAction<string>>;
    setProjectFileWritten: Dispatch<SetStateAction<boolean>>;
    setLastAutoSavedAt: Dispatch<SetStateAction<string>>;
    setActiveWorkspace: (next: Workspace | ((previous: Workspace) => Workspace), cause?: unknown) => void;
    upsertRecentProject: (entry: RecentProject) => void;
    openProjectPickerRef: MutableRefObject<() => void>;
    openProjectForChatRef: MutableRefObject<(path: string) => Promise<boolean>>;
    setProjectHubRequestedPhase: Dispatch<SetStateAction<ProjectHubPhase>>;
    projectPathRef: MutableRefObject<string>;
    canAccessWorkspace: (workspace: Workspace) => boolean;
    projectSync: ProjectSyncConfig;
    assistantProjectId: string;
    projectRecovery: { source: string; primaryError: string; readOnlyUntilExplicitSave: boolean; };
    isAutoSavingRef: MutableRefObject<boolean>;
    isProjectSavingRef: MutableRefObject<boolean>;
    setIsProjectSaving: Dispatch<SetStateAction<boolean>>;
    references: ReferenceItem[];
    avatars: AvatarProfile[];
    shotPrompts: ShotPrompt[];
    timelineClips: TimelineClip[];
    timelineTracks: TimelineTrack[];
    sequenceMarkers: SequenceMarker[];
    mcpExtras: Record<string, unknown>;
    waveformCache: WaveformCache;
    nodeGraph: NodeGraphState;
    designCanvasState: DesignCanvasState;
    setDesignState: SetDesignState;
    sceneMapState: SceneMapState;
    previsState: PrevisState;
    sceneWallState: SceneWallState;
    worldGenState: WorldGenerationState;
    cueTimelineState: CueTimelineState;
    choreographyState: ChoreographyState;
    auteurScriptState: AuteurScriptState;
    reviewData: ReviewData;
    namingTemplates: NamingTemplate[];
    usageLedger: UsageLedger;
    costSettings: CostSettings;
    reportedMissingRef: MutableRefObject<string>;
    autosaveTimerRef: MutableRefObject<number>;
    setAssistantUnsavedProjectId: Dispatch<SetStateAction<string>>;
    setRealtimePresence: Dispatch<SetStateAction<ProjectCollaborationPresence[]>>;
    setRealtimeStatus: Dispatch<SetStateAction<ProjectRealtimeStatus | "DISCONNECTED">>;
    setProjectHubActivePhase: Dispatch<SetStateAction<ProjectHubPhase>>;
    setProjectHubActiveShotNumber: Dispatch<SetStateAction<number>>;
    setLatestAgentActivity: Dispatch<SetStateAction<{ actorName: string; detail: string; createdAt: string; }>>;
    autosaveSettings: AutosaveSettings;
    isProjectSaving: boolean;
    isProjectLoading: boolean;
    isAutoSaving: boolean;
    projectSyncStatus: ProjectSyncStatus;
    lastAutoSaveRef: MutableRefObject<number>;
    autosaveRetryRef: MutableRefObject<() => void>;
    setIsAutoSaving: Dispatch<SetStateAction<boolean>>;
    autoSaveFailureNotifiedRef: MutableRefObject<boolean>;
}

export const useProjectFile = (deps: ProjectFileDeps) => {
    const {
        projectPath, projectFileMtimeRef, activeProfile, projectCollaboration, projectName, storyBible, settleUnsavedWork, late, projectNewerVersion, isHydratingRef, suppressAutosaveRef, setIsProjectLoading, holdOpenRuns, setProjectOwner, setProjectRecovery, setProjectNewerVersion, resetStoryBible, setProjectCollaboration, setProjectSync, setProjectSyncStatus, resetReferences, setAvatars, resetShotPrompts, setReviewData, setNamingTemplates, setUsageLedger, setCostSettings, mediaItems, resetMediaItems, resetTimelineClips, setTimelineTracks, setSequenceMarkers, setMcpExtras, setActiveTrackId, setWaveformCache, setNodeGraph, setDesignCanvasState, setSetDesignState, setSceneMapState, setPrevisState, setSceneWallState, setWorldGenState, setCueTimelineState, setChoreographyState, setAuteurScriptState, setVideoGenSeed, setLastAgentApplyBatch, setSelectedClipId, setPlayheadPosition, setIsPlaying, setProjectPath, setProjectName, setLastSavedAt, setProjectFileWritten, setLastAutoSavedAt, setActiveWorkspace, upsertRecentProject, openProjectPickerRef, openProjectForChatRef, setProjectHubRequestedPhase, projectPathRef, canAccessWorkspace, projectSync, assistantProjectId, projectRecovery, isAutoSavingRef, isProjectSavingRef, setIsProjectSaving, references, avatars, shotPrompts, timelineClips, timelineTracks, sequenceMarkers, mcpExtras, waveformCache, nodeGraph, designCanvasState, setDesignState, sceneMapState, previsState, sceneWallState, worldGenState, cueTimelineState, choreographyState, auteurScriptState, reviewData, namingTemplates, usageLedger, costSettings, reportedMissingRef, autosaveTimerRef, setAssistantUnsavedProjectId, setRealtimePresence, setRealtimeStatus, setProjectHubActivePhase, setProjectHubActiveShotNumber, setLatestAgentActivity, autosaveSettings, isProjectSaving, isProjectLoading, isAutoSaving, projectSyncStatus, lastAutoSaveRef, autosaveRetryRef, setIsAutoSaving, autoSaveFailureNotifiedRef,
    } = deps;

    const refreshProjectFileMtime = useCallback(async (folderOverride?: string) => {
        const target = folderOverride || projectPath;
        if (!target) return;
        try {
            const stat = await statProjectFile(target);
            if (stat?.exists && typeof stat.mtimeMs === 'number') {
                projectFileMtimeRef.current = stat.mtimeMs;
            }
        } catch {
        }
    }, [projectPath]);

    const buildCollaborationForSave = useCallback(() => {
        const now = new Date().toISOString();
        const name = activeProfile?.name?.trim() || 'Unknown';
        return {
            ...projectCollaboration,
            lastModifiedBy: name,
            lastModifiedAt: now,
        };
    }, [activeProfile, projectCollaboration]);

    const getProjectDisplayName = useCallback(() => {
        return projectName || storyBible.title || 'Untitled Project';
    }, [projectName, storyBible.title]);

    const mergeProjectSyncIntoRaw = useCallback((raw: string, sync: ProjectSyncConfig) => {
        try {
            const parsed = JSON.parse(raw);
            parsed.sync = sync;
            return JSON.stringify(parsed, null, 2);
        } catch {
            return raw;
        }
    }, []);

    const normalizeShotPrompts = useCallback((shots?: ShotPrompt[]) => {
        return normalizeShotPromptList(shots);
    }, []);

    const handleLoadProject = async (folderOverride?: string, opts?: { skipSaveCurrent?: boolean; skipWorkspaceSwitch?: boolean }) => {
        try {
            // Switching to a different project (Open Project, Open Recent, ...) used to discard
            // whatever the current project had edited since the last autosave fired (debounced
            // 20s-3min) — load straight overwrote React state with the new project's data with
            // no save of the old one first. skipSaveCurrent is for callers that load this same
            // projectPath on purpose to discard in-memory changes (Reload Project, pulling an
            // incoming cloud sync), where saving first would defeat the point of the reload.
            // A project opened read-only (saved by a newer editor) has nothing of ours to save, so switching away asks nothing.
            if (!opts?.skipSaveCurrent && !(await settleUnsavedWork())) return;
            // Results that arrive from here until the new project is in place wait, so none lands between.
            // A run result being put into this project finishes first; later ones wait until the new one is in place (plan 109).
            await runBridge.idle?.();
            runBridge.switching = true;
            late.hold();
            if (!opts?.skipSaveCurrent && projectPath && !projectNewerVersion) {
                const saved = await saveProjectAt(undefined, { throwOnError: true }).catch(async (e) => {
                    const msg = e instanceof Error ? e.message : String(e);
                    return (await confirmAction(`Could not save the current project: ${msg}\n\nSwitch projects anyway and discard any unsaved changes?`, { confirmLabel: 'Discard and switch', cancelLabel: 'Stay here', danger: true }))
                        ? 'discard'
                        : null;
                });
                if (!saved) return;
                // A copy of what was just saved, kept in the project's history before the editor moves to another project.
                if (saved !== 'discard') void snapshotProjectNow(projectPath, 'switch', 10 * 60 * 1000).catch(() => undefined);
            }
            isHydratingRef.current = true;
            suppressAutosaveRef.current = true;
            let selectedPath = folderOverride || await selectProjectFile();
            if (!selectedPath) {
                selectedPath = await selectProjectFolder();
            }
            if (!selectedPath) return;
            const folderPath = selectedPath.toLowerCase().endsWith('.json')
                ? selectedPath.replace(/[/\\][^/\\]+$/, '')
                : selectedPath;
            setIsProjectLoading(true);
            await late.flush(folderPath);
            const project = await loadProjectFromFolder(folderPath);
            if (folderPath !== projectPath) {
                holdOpenRuns();
                setProjectOwner(late.moveTo(folderPath));
            }
            // Photo documents belong to the project that is being left.
            if (folderPath !== projectPath) { await photoDocs.flush(); photoDocs.drop(); }
            setProjectRecovery(project.recovery || null);
            setProjectNewerVersion(project.schemaStatus?.state === 'newer' ? { fileVersion: project.schemaStatus.fileVersion, supported: project.schemaStatus.supported } : null);
            dismissNoticesByKey(REMOVED_NOTICE_KEY);
            resetStoryBible(project.storyBible || INITIAL_BIBLE);
            const loadedCollaboration = project.collaboration || DEFAULT_PROJECT_COLLABORATION;
            setProjectCollaboration({
                ...DEFAULT_PROJECT_COLLABORATION,
                ...loadedCollaboration,
                collaborators: loadedCollaboration.collaborators || [],
                chatThreads: loadedCollaboration.chatThreads || [],
                meetingLinks: loadedCollaboration.meetingLinks || [],
                storageLinks: loadedCollaboration.storageLinks || [],
            });
            setProjectSync({ ...DEFAULT_PROJECT_SYNC, ...project.sync });
            setProjectSyncStatus({ state: 'idle' });
            resetReferences(project.references || []);
            setAvatars(project.avatars || []);
            resetShotPrompts(reconcileShotTracking(normalizeShotPrompts(project.projectHub?.shotPrompts)));
            setReviewData(normalizeReviewData(project.reviewData));
            setNamingTemplates(Array.isArray(project.namingTemplates) ? project.namingTemplates : []);
            setUsageLedger(project.usageLedger ?? INITIAL_USAGE_LEDGER);
            setCostSettings(normalizeCostSettings(project.costSettings));
            revokeMediaItemObjectUrls(mediaItems);
            resetMediaItems(project.mediaItems || []);
            const loadedClips = Array.isArray(project.timelineClips)
                ? project.timelineClips.map((clip) => {
                    const speed = Math.max(0.05, clip.speed || 1);
                    const sourceIn = clip.sourceIn ?? 0;
                    const sourceOut = clip.sourceOut ?? (sourceIn + Math.max(0.05, clip.duration || (clip.end - clip.start) * speed));
                    const effects = getClipEffectLayers(clip);
                    return {
                        ...clip,
                        speed,
                        sourceIn,
                        sourceOut,
                        effect: effects[0]?.effect || null,
                        effects,
                    };
                })
                : [];
            resetTimelineClips(loadedClips);
            const loadedTracksRaw = Array.isArray(project.timelineTracks) && project.timelineTracks.length > 0
                ? project.timelineTracks
                : INITIAL_TRACKS;
            const loadedTracks = loadedTracksRaw.map((track) => ({
                ...track,
                isTargeted: track.isTargeted ?? false,
                isSolo: track.isSolo ?? false,
            }));
            const ensureTargeted = (type: 'video' | 'audio') => {
                if (loadedTracks.some((track) => track.type === type && track.isTargeted)) return;
                const firstIndex = loadedTracks.findIndex((track) => track.type === type);
                if (firstIndex >= 0) {
                    loadedTracks[firstIndex] = { ...loadedTracks[firstIndex], isTargeted: true };
                }
            };
            ensureTargeted('video');
            ensureTargeted('audio');
            setTimelineTracks(loadedTracks);
            setSequenceMarkers(normalizeMarkers((project as { sequenceMarkers?: unknown }).sequenceMarkers));
            {
                const raw = (project as { moduleExtras?: unknown }).moduleExtras;
                setMcpExtras(raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>) } : {});
            }
            setActiveTrackId(loadedTracks[0]?.id || null);
            setWaveformCache(project.waveformCache || {});
            setNodeGraph(project.nodeGraph || null);
            setDesignCanvasState(project.designCanvas ? normalizeDesignState(project.designCanvas) : null);
            setSetDesignState(project.setDesign || null);
            setSceneMapState(project.sceneMap || null);
            setPrevisState(project.previs || null);
            setSceneWallState(project.sceneWall ? normalizeSceneWallState(project.sceneWall) : null);
            setWorldGenState(project.worldGen || null);
            setCueTimelineState(project.cueTimeline || EMPTY_CUE_TIMELINE_STATE);
            setChoreographyState(project.choreography || EMPTY_CHOREOGRAPHY_STATE);
            setAuteurScriptState(project.auteurScript || EMPTY_AUTEUR_SCRIPT_STATE);
            setVideoGenSeed(null);
            setLastAgentApplyBatch(null);
            setSelectedClipId(null);
            setPlayheadPosition(0);
            setIsPlaying(false);
            setProjectPath(folderPath);
            setProjectName(project.name || project.storyBible?.title || 'Untitled Project');
            setLastSavedAt(project.savedAt || null);
            setProjectFileWritten(true);
            setLastAutoSavedAt(null);
            if (!opts?.skipWorkspaceSwitch) {
                setActiveWorkspace('PROJECT', 'a project was opened');
            }
            projectFileMtimeRef.current = null;
            refreshProjectFileMtime(folderPath);
            upsertRecentProject({
                path: folderPath,
                name: project.name || project.storyBible?.title || 'Untitled Project',
                lastOpened: new Date().toISOString(),
                lastSavedAt: project.savedAt || null,
                projectGroup: project.storyBible?.projectGroup,
                projectSubgroup: project.storyBible?.projectSubgroup,
            });
            // Opening a project (with no edit yet to trigger the debounced autosave) still
            // needs to be the one crash recovery reopens if the app dies right after — see the
            // matching note in saveProjectAt.
            localStorage.setItem(
                AUTOSAVE_META_KEY,
                JSON.stringify({
                    projectPath: folderPath,
                    name: project.name || project.storyBible?.title || 'Untitled Project',
                    savedAt: project.savedAt || null,
                }),
            );
            if (project.recovery) {
                notify(
                    `Recovery mode: project.json could not be loaded. The project was opened from ${project.recovery.source}.\n\n` +
                    'Neither file was changed. Automatic saving is paused. Use Save Project to repair the primary file, or Save recovered copy to preserve both originals.',
                );
            }
            return true;
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            notify(`Project load failed: ${msg}`);
        } finally {
            runBridge.switching = false;
            late.release();
            setIsProjectLoading(false);
            isHydratingRef.current = false;
        }
    };

    openProjectPickerRef.current = () => { void handleLoadProject(); };

    const handleSelectProjectFolder = async () => {
        try {
            const folderPath = await selectProjectFolder();
            if (!folderPath) return;
            const probe = await probeProjectFolder(folderPath);
            await applyFolderChoice({
                folder: folderPath,
                holdsProject: probe.exists,
                openFolder: projectPath,
                readOnly: Boolean(projectNewerVersion),
                confirmLoad: () => confirmAction('An existing project was found in this folder. Load it now?', { confirmLabel: 'Load project', cancelLabel: 'Not now' }),
                load: (folder) => handleLoadProject(folder),
                firstSave: (folder) => saveProjectAt(folder),
                saveOpen: () => saveProjectAt(),
                saveAs: (folder) => saveProjectAt(folder, { asNew: true }),
            });
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            notify(`Project folder setup failed: ${msg}`);
        }
    };

    openProjectForChatRef.current = async (path: string) => {
        try {
            // A project deleted or moved since the chat was written cannot be opened; say so plainly.
            const probe = await probeProjectFolder(path);
            if (!probe.exists) {
                notify(`This chat's project can no longer be found at:
${path}

It may have been moved or deleted.`);
                return false;
            }
            // Stay on the Assistant page: the user asked for a chat, not for the project's Script step.
            await handleLoadProject(path, { skipWorkspaceSwitch: true });
            return true;
        } catch (error) {
            notify(`Could not open that project: ${error instanceof Error ? error.message : String(error)}`);
            return false;
        }
    };

    const handleOpenRecentProject = async (path: string) => {
        await handleLoadProject(path);
        // Land on the project's overview (Script + the Setup/Production/Delivery
        // sidebar) rather than resuming whatever specific tool phase was last
        // active, so opening from the Projects list orients you first.
        setProjectHubRequestedPhase('script');
    };

    /** Create a brand-new, empty project at folderPath and switch into it. Refuses to clobber an existing project.json there. Returns true on success. */
    const handleCreateNewProject = async (folderPath: string, name: string, startIn: 'PROJECT' | 'MICRODRAMA' | 'NODES' = 'PROJECT', options: { voice?: 'ask' | 'provider' | 'model'; /** Stay on the page that asked (the Script Generator's import step) instead of opening the new project. */ stayOnPage?: boolean } = {}): Promise<boolean> => {
        try {
            const probe = await probeProjectFolder(folderPath);
            if (probe.exists) {
                const shouldLoad = await confirmAction('A project already exists in this folder. Open it instead of creating a new one here?', { confirmLabel: 'Open it' });
                if (shouldLoad) {
                    await handleLoadProject(folderPath);
                } else {
                    notify('Choose an empty folder to create a new project.');
                }
                return false;
            }
            if (!(await settleUnsavedWork())) return false;
            late.hold();
            if (projectPath && !projectNewerVersion) {
                await saveProjectAt(undefined, { throwOnError: true });
            }
            await photoDocs.flush();
            handleCloseProject();
            late.release();
            const trimmedName = name.trim() || 'Untitled Project';
            resetStoryBible({
                ...INITIAL_BIBLE,
                title: trimmedName,
                ...(startIn === 'MICRODRAMA' ? { productionFormat: 'microdrama' as const } : {}),
                // Who speaks the narration: chosen now, or asked when the first clip is made.
                ...(options.voice === 'provider' || options.voice === 'model' ? { voiceSource: options.voice } : options.voice === 'ask' ? { voiceChoicePending: true } : {}),
            });
            resetReferences([]);
            revokeMediaItemObjectUrls(mediaItems);
            resetMediaItems([]);
            resetTimelineClips([]);
            setTimelineTracks(INITIAL_TRACKS);
            setActiveTrackId(INITIAL_TRACKS[0]?.id || null);
            setWaveformCache({});
            await nextPaint();
            await nextPaint();
            // handleCloseProject and the resets above only queue state updates: this function still holds the render in which the
            // old project was open, so its saveProjectAt would write the OLD project's data to the OLD project's folder under the
            // new name (the open project was renamed and the new folder stayed empty). Wait for the render with the cleared state
            // and save with that render's function.
            const cleared = await waitUntil(() => projectPathRef.current === null);
            if (!cleared) throw new Error('The open project did not close in time, so nothing was created.');
            const saved = await saveProjectAtRef.current(folderPath, { name: trimmedName, throwOnError: true });
            if (!saved) return false;
            // Microdrama and Nodes are alternative starting points over the same project data.
            const target = startIn !== 'PROJECT' && canAccessWorkspace(startIn) ? startIn : 'PROJECT';
            if (options.stayOnPage) return true;
            setActiveWorkspace(target, 'a project was created');
            // A brand-new project opens on Project Setup (plan 100); a project opened from the list still lands on Script.
            if (target === 'PROJECT') setProjectHubRequestedPhase('setup');
            return true;
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            late.release();
            notify(`Could not create the new project: ${msg}`);
            return false;
        }
    };

    const pushProjectToCloud = useCallback(async (folderPath: string) => {
        if (!projectSync.provider) return;
        try {
            const raw = await readProjectMetaFile(folderPath, 'project.json');
            if (!raw) {
                throw new Error('Project file not found.');
            }
            const result = await uploadProjectJsonToCloud(
                projectSync.provider,
                projectSync,
                getProjectDisplayName(),
                raw,
            );
            const assetPaths = collectAssetPathsFromProjectJson(raw);
            let nextSync = result.sync;
            for (let i = 0; i < assetPaths.length; i++) {
                const path = assetPaths[i];
                const data = await readProjectBinaryFile(folderPath, path);
                if (!data) {
                    setProjectSyncStatus(prev => ({
                        ...prev,
                        state: 'checking',
                        message: `Skipping missing asset ${i + 1}/${assetPaths.length}...`,
                    }));
                    continue;
                }
                setProjectSyncStatus(prev => ({
                    ...prev,
                    state: 'checking',
                    message: `Uploading assets ${i + 1}/${assetPaths.length}...`,
                }));
                nextSync = await uploadProjectAssetToCloud(
                    projectSync.provider,
                    nextSync,
                    getProjectDisplayName(),
                    path,
                    data,
                );
            }
            const mergedRaw = mergeProjectSyncIntoRaw(raw, nextSync);
            if (mergedRaw !== raw) {
                await writeProjectMetaFile(folderPath, 'project.json', mergedRaw);
                refreshProjectFileMtime(folderPath);
            }
            setProjectSync(nextSync);
            setProjectSyncStatus(prev => ({
                ...prev,
                state: 'up-to-date',
                message: assetPaths.length ? 'Project and assets uploaded.' : 'Project uploaded.',
                incoming: undefined,
            }));
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Cloud upload failed.';
            setProjectSyncStatus(prev => ({ ...prev, state: 'error', message: msg }));
        }
    }, [projectSync, getProjectDisplayName, mergeProjectSyncIntoRaw, refreshProjectFileMtime]);

    const pullProjectFromCloud = useCallback(async () => {
        if (!projectPath || !projectSync.provider) return;
        try {
            const download = await downloadProjectJsonFromCloud(
                projectSync.provider,
                projectSync,
                getProjectDisplayName(),
            );
            const conflictStamp = new Date().toISOString().replace(/[:.]/g, '-');
            const localRaw = await readProjectMetaFile(projectPath, 'project.json');
            if (localRaw) {
                await writeProjectMetaFile(projectPath, `conflicts/project_conflict_${conflictStamp}.json`, localRaw);
            }
            let nextSync = download.sync;
            const mergedContent = mergeProjectSyncIntoRaw(download.content, nextSync);
            await writeProjectMetaFile(projectPath, 'project.json', mergedContent);
            const assetPaths = collectAssetPathsFromProjectJson(mergedContent);
            for (let i = 0; i < assetPaths.length; i++) {
                const path = assetPaths[i];
                setProjectSyncStatus(prev => ({
                    ...prev,
                    state: 'checking',
                    message: `Downloading assets ${i + 1}/${assetPaths.length}...`,
                }));
                const asset = await downloadProjectAssetFromCloud(
                    projectSync.provider,
                    nextSync,
                    getProjectDisplayName(),
                    path,
                );
                nextSync = asset.sync;
                const stat = await statProjectAsset(projectPath, path);
                if (stat?.exists) {
                    const localData = await readProjectBinaryFile(projectPath, path);
                    if (localData) {
                        await writeProjectBinaryFile(
                            projectPath,
                            `conflicts/assets_${conflictStamp}/${path}`,
                            localData
                        );
                    }
                }
                await writeProjectBinaryFile(projectPath, path, new Uint8Array(asset.data));
            }
            setProjectSync(nextSync);
            await handleLoadProject(projectPath, { skipSaveCurrent: true });
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'Cloud download failed.';
            setProjectSyncStatus(prev => ({ ...prev, state: 'error', message: msg }));
        }
    }, [projectPath, projectSync, getProjectDisplayName, handleLoadProject]);

    const handleReloadProject = async () => {
        if (!projectPath) return;
        await handleLoadProject(projectPath, { skipSaveCurrent: true });
    };

    const handleSaveProject = () => saveProjectAt();

    /** Save the project; a new project goes to targetFolder (agents) or a folder the user picks. */
    const saveProjectAt = async (targetFolder?: string, opts?: { name?: string; throwOnError?: boolean; asNew?: boolean }) => {
        if (projectNewerVersion && !opts?.asNew) {
            const message = `This project was saved by a newer version of the editor (format ${projectNewerVersion.fileVersion}; this build reads up to ${projectNewerVersion.supported}). It is open read-only so nothing is lost. Update the editor, or use Save As to keep a copy.`;
            if (opts?.throwOnError) throw new Error(message);
            notify(message, { tone: 'warning' });
            return null;
        }
        try {
            const sourceAssistantProjectId = assistantProjectId;
            const sourceWasSaved = Boolean(projectPath);
            if (opts?.asNew && projectPath) void snapshotProjectNow(projectPath, 'save-as', 10 * 60 * 1000).catch(() => undefined);
            // asNew: "Save as" — write the current project into targetFolder and keep working there.
            let folderPath = opts?.asNew ? null : projectPath;
            if (!folderPath) {
                folderPath = targetFolder || await selectProjectFolder();
                if (!folderPath) return null;
                if (opts?.asNew && projectRecovery && folderPath === projectPath) {
                    notify('Choose a different folder for the recovered copy, or use Repair primary file.');
                    return null;
                }
                // Another project in that folder is never replaced without a yes, and a copy of it is kept (APP-1312).
                if (folderPath !== projectPath) {
                    const chosen = folderPath;
                    const target = await settleSaveFolder({
                        folder: chosen,
                        holdsProject: (await probeProjectFolder(chosen)).exists,
                        pickedByPerson: !targetFolder,
                        askReplace: () => confirmAction(
                            `This folder already holds a project:\n${chosen}\n\nReplace it with the one on screen? A copy of the old project file is kept in the folder, under history/replaced.`,
                            { title: 'Replace the project in this folder?', confirmLabel: 'Replace', cancelLabel: 'Cancel', danger: true },
                        ),
                    });
                    if (target === 'cancel') return null;
                    if (target === 'replace') {
                        const old = await readProjectMetaFile(chosen, 'project.json');
                        if (old) await writeProjectMetaFile(chosen, `history/replaced/project_replaced_${new Date().toISOString().replace(/[:.]/g, '-')}.json`, old);
                    }
                }
                await initializeProjectFolder(folderPath);
                setProjectPath(folderPath);
            }
            if (projectRecovery && !opts?.asNew && folderPath === projectPath) {
                const shouldRepair = await confirmAction(
                    'Repair project.json using the recovered project now?\n\n' +
                    'The damaged primary will be replaced. The known-good project.backup.json will be preserved.',
                    { title: 'Repair the project file', confirmLabel: 'Repair', danger: true },
                );
                if (!shouldRepair) return null;
            }
            if (opts?.name) setProjectName(opts.name);
            // runAutoSave already defers to isProjectSaving, but nothing stopped a manual save
            // (Ctrl+S, Close Project, switching projects) from starting while an autosave write
            // to the same project.json.tmp was still in flight — two concurrent writers to one
            // shared temp file can corrupt or drop the primary (writeProjectJsonAtomic has a
            // backup to recover from, but the race is worth closing rather than relying on that).
            // Also wait out another saveProjectAt call already in flight (Ctrl+S, Close Project
            // and the save-before-switch/quit paths all call this same function and none of them
            // guarded against overlapping with each other either).
            const saveWaitDeadline = Date.now() + 15000;
            while ((isAutoSavingRef.current || isProjectSavingRef.current) && Date.now() < saveWaitDeadline) {
                await new Promise((resolve) => setTimeout(resolve, 50));
            }
            isProjectSavingRef.current = true;
            setIsProjectSaving(true);
            const collaborationForSave = buildCollaborationForSave();
            const savedName = opts?.name || projectName || storyBible.title || 'Untitled Project';
            const { savedAt, missing } = await saveProjectToFolder(
                folderPath,
                {
                    storyBible,
                    collaboration: collaborationForSave,
                    sync: projectSync,
                    references,
                    avatars,
                    projectHub: { shotPrompts },
                    mediaItems,
                    timelineClips,
                    timelineTracks,
                    sequenceMarkers,
                    moduleExtras: mcpExtras,
                    waveformCache,
                    nodeGraph,
                    designCanvas: designCanvasState,
                    setDesign: setDesignState,
                    sceneMap: sceneMapState,
                    previs: previsState,
                    sceneWall: sceneWallState,
                    worldGen: worldGenState,
                    cueTimeline: cueTimelineState,
                    choreography: choreographyState,
                    auteurScript: auteurScriptState,
                    reviewData,
                    namingTemplates,
                    usageLedger,
                    costSettings,
                },
                savedName,
                opts?.asNew ? projectPath || undefined : undefined,
            );
            reportedMissingRef.current = missing.join('\n');
            if (missing.length) notify(describeMissingFiles(missing));
            const targetAssistantProjectId = hashAssistantProjectPath(folderPath);
            if (targetAssistantProjectId !== sourceAssistantProjectId) {
                const currentAssistantStore = loadAssistantConversationStore(localStorage);
                const nextAssistantStore = transferAssistantProject(
                    currentAssistantStore,
                    sourceAssistantProjectId,
                    targetAssistantProjectId,
                    savedName,
                    sourceWasSaved && opts?.asNew ? 'copy' : 'move',
                );
                const sourceThreads = currentAssistantStore.projects[sourceAssistantProjectId]?.threads || [];
                const targetThreads = nextAssistantStore.projects[targetAssistantProjectId]?.threads || [];
                const threadIdMap = new Map(sourceThreads.map((thread, index) => [thread.id, targetThreads[index]?.id]).filter((entry): entry is [string, string] => Boolean(entry[1])));
                transferStudioAgentHandoffs(localStorage, sourceAssistantProjectId, targetAssistantProjectId, threadIdMap, sourceWasSaved && opts?.asNew ? 'copy' : 'move');
                saveAssistantConversationStore(localStorage, nextAssistantStore);
            }
            setLastSavedAt(savedAt);
            setProjectFileWritten(true);
            setProjectRecovery(null);
            setProjectName(savedName);
            setLastAutoSavedAt(null);
            suppressAutosaveRef.current = true;
            setProjectCollaboration(collaborationForSave);
            setProjectSyncStatus(prev => ({
                ...prev,
                state: projectSync.provider ? 'up-to-date' : prev.state,
                message: projectSync.provider ? 'Saved to disk.' : prev.message,
            }));
            refreshProjectFileMtime(folderPath);
            if (projectSync.provider && projectSync.autoSync !== false && typeof window !== 'undefined' && window.electron?.project) {
                await pushProjectToCloud(folderPath);
            }
            upsertRecentProject({
                path: folderPath,
                name: savedName,
                lastOpened: new Date().toISOString(),
                lastSavedAt: savedAt,
                projectGroup: storyBible.projectGroup,
                projectSubgroup: storyBible.projectSubgroup,
            });
            // Crash recovery (below) only reads this key, which until now only the debounced
            // autosave wrote — so a manual save followed by a crash/force-kill before the next
            // autosave tick caused recovery to silently reopen an older, unrelated project.
            localStorage.setItem(
                AUTOSAVE_META_KEY,
                JSON.stringify({ projectPath: folderPath, name: savedName, savedAt }),
            );
            return { folderPath, savedAt, name: savedName };
        } catch (e) {
            if (opts?.throwOnError) throw e;
            const msg = e instanceof Error ? e.message : String(e);
            notify(`Project save failed: ${msg}`);
            return null;
        } finally {
            isProjectSavingRef.current = false;
            setIsProjectSaving(false);
        }
    };

    const handleOpenProjectFolder = async () => {
        if (!projectPath) return;
        try {
            await openProjectFolder(projectPath);
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            notify(`Open folder failed: ${msg}`);
        }
    };

    // Autosave is debounced (20s–3min, see autosaveSettings), so an edit made just before closing
    // can still be unsaved on disk. handleCreateNewProject already saves before clearing state;
    // the "Close Project" menu item called handleCloseProject directly with no such save, so
    // recent edits could be silently lost. Aborts the close (keeping the project open) if the
    // save fails, instead of discarding unsaved work anyway.
    const handleCloseProjectFromMenu = async () => {
        if (!(await settleUnsavedWork())) return;
        late.hold();
        try {
            if (projectPath && !projectNewerVersion) {
                const saved = await saveProjectAt(undefined, { throwOnError: true }).catch((e) => {
                    notify(`Could not save before closing: ${e instanceof Error ? e.message : String(e)}`);
                    return null;
                });
                if (!saved) return;
            }
            await photoDocs.flush();
            handleCloseProject();
        } finally {
            late.release();
        }
    };

    const handleCloseProject = () => {
        if (autosaveTimerRef.current) {
            window.clearTimeout(autosaveTimerRef.current);
            autosaveTimerRef.current = null;
        }
        holdOpenRuns();
        photoDocs.drop();
        setProjectOwner(late.moveTo(null));
        // Compositions of work that was never saved end with it (audit F-0157).
        localStorage.removeItem(storageKeyFor(null));
        setProjectPath(null);
        const nextUnsavedAssistantId = `unsaved-${Date.now()}-${Math.random().toString(16).slice(2, 9)}`;
        localStorage.setItem(ASSISTANT_UNSAVED_ID_KEY, nextUnsavedAssistantId);
        setAssistantUnsavedProjectId(nextUnsavedAssistantId);
        setProjectRecovery(null);
        setProjectNewerVersion(null);
        setProjectName(null);
        setLastAgentApplyBatch(null);
        setLastSavedAt(null);
        setProjectFileWritten(true);
        setLastAutoSavedAt(null);
        setProjectCollaboration(DEFAULT_PROJECT_COLLABORATION);
        setProjectSync(DEFAULT_PROJECT_SYNC);
        setProjectSyncStatus({ state: 'idle' });
        setRealtimePresence([]);
        setRealtimeStatus('DISCONNECTED');
        setProjectHubActivePhase(null);
        setProjectHubRequestedPhase(null);
        setSequenceMarkers([]);
        setProjectHubActiveShotNumber(null);
        setLatestAgentActivity(null);
        resetShotPrompts([]);
        setAvatars([]);
        setReviewData(INITIAL_REVIEW_DATA);
        setNamingTemplates([]);
        setUsageLedger(INITIAL_USAGE_LEDGER);
        setCostSettings(DEFAULT_COST_SETTINGS);
        // The film-level settings kept in moduleExtras (Sound policy, Music, sound mix) belong to the project that is closing; a new project starts clean (APP-729).
        setMcpExtras({});
        setNodeGraph(null);
        setDesignCanvasState(null);
        setSetDesignState(null);
        setSceneMapState(null);
        setPrevisState(null);
        setSceneWallState(null);
        setWorldGenState(null);
        setCueTimelineState(EMPTY_CUE_TIMELINE_STATE);
        setChoreographyState(EMPTY_CHOREOGRAPHY_STATE);
        setAuteurScriptState(EMPTY_AUTEUR_SCRIPT_STATE);
        setVideoGenSeed(null);
        projectFileMtimeRef.current = null;
        // The "Close Project" menu item calls this directly with no project to load afterward
        // (unlike handleCreateNewProject/handleLoadProject, which already reset these themselves
        // right after calling this) — without resetting them here too, the closed project's
        // story, references, media and timeline stayed in memory while the UI said no project
        // was open.
        dismissNoticesByKey(REMOVED_NOTICE_KEY);
        resetStoryBible(INITIAL_BIBLE);
        resetReferences([]);
        revokeMediaItemObjectUrls(mediaItems);
        resetMediaItems([]);
        resetTimelineClips([]);
        setTimelineTracks(INITIAL_TRACKS);
        setActiveTrackId(INITIAL_TRACKS[0]?.id || null);
        setWaveformCache({});
    };

    const runAutoSave = useCallback(async () => {
        if (!autosaveSettings.enabled) return;
        if (projectRecovery || projectNewerVersion) return;
        if (!projectPath || isProjectSaving || isProjectLoading || isAutoSaving) return;
        if (projectSyncStatus.state === 'incoming') return;
        const now = Date.now();
        if (now - lastAutoSaveRef.current < autosaveSettings.minIntervalMs) {
            // Too soon after the last save. Returning here left the change unsaved until the next edit, which
            // may never come (an import or a batch is one edit), so try again when the wait is over.
            if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
            autosaveTimerRef.current = window.setTimeout(() => {
                autosaveTimerRef.current = null;
                autosaveRetryRef.current?.();
            }, autosaveSettings.minIntervalMs - (now - lastAutoSaveRef.current) + 250);
            return;
        }
        setIsAutoSaving(true);
        isAutoSavingRef.current = true;
        try {
            const collaborationForSave = buildCollaborationForSave();
            const { savedAt, missing } = await saveProjectToFolder(
                projectPath,
                {
                    storyBible,
                    collaboration: collaborationForSave,
                    sync: projectSync,
                    references,
                    avatars,
                    projectHub: { shotPrompts },
                    mediaItems,
                    timelineClips,
                    timelineTracks,
                    sequenceMarkers,
                    moduleExtras: mcpExtras,
                    waveformCache,
                    nodeGraph,
                    designCanvas: designCanvasState,
                    setDesign: setDesignState,
                    sceneMap: sceneMapState,
                    previs: previsState,
                    sceneWall: sceneWallState,
                    worldGen: worldGenState,
                    cueTimeline: cueTimelineState,
                    choreography: choreographyState,
                    auteurScript: auteurScriptState,
                    reviewData,
                    namingTemplates,
                    usageLedger,
                    costSettings,
                },
                projectName || storyBible.title || 'Untitled Project',
            );
            lastAutoSaveRef.current = Date.now();
            // Auto-save says it once; it says it again only when the list changes.
            if (missing.length && missing.join('\n') !== reportedMissingRef.current) notify(describeMissingFiles(missing));
            reportedMissingRef.current = missing.join('\n');
            setLastAutoSavedAt(savedAt);
            setProjectFileWritten(true);
            suppressAutosaveRef.current = true;
            setProjectCollaboration(collaborationForSave);
            setProjectSyncStatus(prev => ({
                ...prev,
                state: projectSync.provider ? 'up-to-date' : prev.state,
                message: projectSync.provider ? 'Auto-saved to disk.' : prev.message,
            }));
            refreshProjectFileMtime(projectPath);
            if (projectSync.provider && projectSync.autoSync !== false && typeof window !== 'undefined' && window.electron?.project) {
                await pushProjectToCloud(projectPath);
            }
            localStorage.setItem(
                AUTOSAVE_META_KEY,
                JSON.stringify({
                    projectPath,
                    name: projectName || storyBible.title || 'Untitled Project',
                    savedAt,
                }),
            );
            upsertRecentProject({
                path: projectPath,
                name: projectName || storyBible.title || 'Untitled Project',
                lastOpened: new Date().toISOString(),
                lastSavedAt: savedAt,
                projectGroup: storyBible.projectGroup,
                projectSubgroup: storyBible.projectSubgroup,
            });
            autoSaveFailureNotifiedRef.current = false;
        } catch (e) {
            console.error('Auto-save failed', e);
            // A failure here was console-only, so a persistent one (disk full, the project
            // folder moved/deleted, permissions) left the user believing their work was being
            // saved while nothing landed on disk. Surface it once per failure streak instead of
            // on every retry, so a flaky save doesn't flood the activity list.
            if (!autoSaveFailureNotifiedRef.current) {
                autoSaveFailureNotifiedRef.current = true;
                startTask({ label: 'Auto-save', kind: 'other' }).fail(e instanceof Error ? e.message : String(e));
            }
        } finally {
            isAutoSavingRef.current = false;
            setIsAutoSaving(false);
        }
    }, [
        projectPath,
        projectRecovery,
        projectNewerVersion,
        storyBible,
        references,
        avatars,
        shotPrompts,
        reviewData,
        namingTemplates,
        usageLedger,
        costSettings,
        mediaItems,
        timelineClips,
        timelineTracks,
        sequenceMarkers,
        mcpExtras,
        waveformCache,
        nodeGraph,
        designCanvasState,
        setDesignState,
        sceneMapState,
        previsState,
        sceneWallState,
        worldGenState,
        cueTimelineState,
        choreographyState,
        auteurScriptState,
        projectName,
        isProjectSaving,
        isProjectLoading,
        isAutoSaving,
        autosaveSettings,
        projectSyncStatus.state,
        projectSync,
        buildCollaborationForSave,
        refreshProjectFileMtime,
        pushProjectToCloud,
        upsertRecentProject,
    ]);

    autosaveRetryRef.current = runAutoSave;

    const scheduleAutoSave = useCallback(() => {
        if (!autosaveSettings.enabled) {
            if (autosaveTimerRef.current) {
                window.clearTimeout(autosaveTimerRef.current);
                autosaveTimerRef.current = null;
            }
            return;
        }
        if (!projectPath || projectRecovery || projectNewerVersion || isProjectSaving || isProjectLoading || isAutoSaving) return;
        if (autosaveTimerRef.current) {
            window.clearTimeout(autosaveTimerRef.current);
        }
        autosaveTimerRef.current = window.setTimeout(() => {
            autosaveTimerRef.current = null;
            // The state at the time it fires, not when it was set: a newer save must never be overwritten with older state.
            autosaveRetryRef.current?.();
        }, autosaveSettings.debounceMs);
    }, [projectPath, projectRecovery, projectNewerVersion, isProjectSaving, isProjectLoading, isAutoSaving, runAutoSave, autosaveSettings]);

    const saveProjectAtRef = useRef(saveProjectAt);
    saveProjectAtRef.current = saveProjectAt;

    return {
        saveProjectAt, handleLoadProject, scheduleAutoSave, getProjectDisplayName, handleCloseProject, handleReloadProject, pushProjectToCloud, pullProjectFromCloud, handleCreateNewProject, handleOpenRecentProject, handleSelectProjectFolder, handleSaveProject, handleOpenProjectFolder, handleCloseProjectFromMenu, saveProjectAtRef,
    };
};
