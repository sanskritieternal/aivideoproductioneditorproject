/**
 * Export page (EXPORT workspace, bottom bar "Deliver"). Two switchable layouts over one model
 * and one render queue (src/workspaces/export-pro):
 *   - "Premiere": Ziele | Einstellungen | Vorschau, bottom bar with Exportieren / Warteschlange
 *   - "DaVinci":  Render-Einstellungen | Viewer | Render-Warteschlange, timeline bar with range
 * This file owns the side effects: preview playback, the queue runner (FFmpeg via IPC with the
 * GPU FX bake, browser canvas recording, interchange downloads) and the MCP live commands.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { bakeFxForExport, clipsNeedingBake } from '../fx/bake';
import { bakeTitlesForExport } from '../fx/titleBake';
import { canPlayVideo, mediaForRecording, previewOnlyWarning, type RecordingMedia } from '../utils/recordingOriginals';
import { exportBakeKey } from '../fx/bakeKey';
import { startTask, type TaskHandle } from '../services/taskCenter';
import { toExportBrand } from '../services/brandKits';
import { bindSessionMediaForExport } from '../services/exportSessionMedia';
import { collectMediaIntoProject } from '../services/projectService';
import { useActiveBrandKit } from '../services/brandKitStore';
import { MediaItem, TimelineClip, TimelineTrack } from '../types';
import type { PreviewPlayerHandle } from '../components/PreviewPlayer';
import { getQuickExportFormat, type ExportColorProfile, type ExportContainer, type ExportVideoCodec } from '../utils/exportSettings';
import { buildFcpxmlFromTimeline, downloadTextFile } from '../utils/fcpxmlExport';
import { saveInterchangeFile } from './export-pro/interchangeSave';
import { buildOpenTimelineIOFromTimeline } from '../utils/openTimelineIOExport';
import { buildOpenColorIOManifest, type OpenColorIOConfigId } from '../utils/openColorIO';
import { buildVfxHandoffManifest } from '../utils/vfxHandoffManifest';
import { buildNatronPythonScriptFromVfxHandoffManifest, buildNukeScriptFromVfxHandoffManifest } from '../utils/vfxScriptExport';
import { registerLiveCommands } from '../mcp/liveCommands';
import {
    DESTINATION_KINDS,
    buildRenderPayload,
    constrainVideo,
    outputFileName,
    resolveRange,
    sanitizeStem,
    type DeliverySettings,
    type DestinationKind,
    type SourceInfo,
} from './export-pro/deliveryModel';
import { ffmpegNotes, ffmpegPreflight } from './export-pro/preflight';
import { finishRun, nextRunnableJob, queueSummary, updateJob, type ExportJob } from './export-pro/exportState';
import { canCheckDelivery, keepMarksFor, sanitizeFindings, sanitizeSkipped, type DeliveryFinding } from './export-pro/deliveryFindings';
import { dispatchExportCommand, getExportState, setExportState, subscribeExportState } from './export-pro/exportStore';
import { projectChanged, resetForProject, titleForFolderName } from './export-pro/projectReset';
import type { ExportDispatch } from './export-pro/ExportFields';
import { aiChangesInFilm } from '../services/aiChange';
import type { ExportViewModel } from './export-pro/ExportViewShared';
import ExportViewer from './export-pro/ExportViewer';
import PremiereExportView from './export-pro/PremiereExportView';
import DavinciDeliverView from './export-pro/DavinciDeliverView';
import { assertInterchangeCompatible } from './export-pro/interchangeCompatibility';
import { buildInterchangeFile } from './export-pro/interchangeBuild';
import './export-pro/exportPro.css';
import { enabledClips } from './edit-pro/clipEnable';

interface ExportWorkspaceProps {
    mediaItems: MediaItem[];
    timelineClips: TimelineClip[];
    timelineTracks: TimelineTrack[];
    projectPath?: string | null;
    /** The project's title; the file name starts from it, and from the folder's name when there is none yet. */
    projectTitle?: string | null;
    /** Optional Sound-workspace mix (project.soundMix); forwarded to the renderer's mixdown hook. */
    soundMix?: unknown;
    /** The series intro and end card are still being read, so the clips here are not complete yet. Jobs are not added or rendered. */
    packPending?: boolean;
}

const CANCELLED = 'Export cancelled.';

/**
 * The render in progress. It lives outside the page, because a render goes on after the person leaves the Export page, and the page they come
 * back to must still be able to cancel it (APP-1090).
 */
const activeRender = {
    cancelRef: { current: false },
    bakeAbortRef: { current: null as AbortController | null },
    currentJobRef: { current: null as ExportJob | null },
    runningRef: { current: false },
    /** The project folder of the running job, where the FFmpeg renderer looks for the cancel file. */
    folder: '',
};

/**
 * Cancel is acted on here, not in the page: an assistant can ask for it while another page is open (APP-1090). Stops the browser recording loop
 * and an FX bake (which never sees the file), and writes the file the FFmpeg renderer polls.
 */
subscribeExportState(() => {
    const job = activeRender.currentJobRef.current;
    if (!job || activeRender.cancelRef.current || !getExportState().runner.cancelRequested) return;
    activeRender.cancelRef.current = true;
    activeRender.bakeAbortRef.current?.abort();
    const ipc = electronProject();
    if (activeRender.folder && ipc?.writeProjectFile && job.kind !== 'interchange' && job.settings.engine !== 'browser') {
        void ipc.writeProjectFile({ folderPath: activeRender.folder, relativePath: `exports/.cancel-${job.id}`, data: '1' }).catch(() => undefined);
    }
});
type ElectronProject = {
    exportVideo?: (payload: { folderPath: string; project: unknown; settings: unknown }) => Promise<{ ok: boolean; outputPath?: string; error?: string; warnings?: string[]; findings?: unknown[]; checkSkipped?: string[]; notices?: string[] }>;
    checkDelivery?: (payload: { outputPath: string; fps?: number; loudnessLufs?: number | null }) => Promise<{ ok: boolean; error?: string; findings?: unknown[]; skipped?: string[] }>;
    onExportProgress?: (callback: (progress: Record<string, unknown>) => void) => void;
    removeExportProgressListener?: () => void;
    writeProjectFile?: (payload: { folderPath: string; relativePath: string; data: string; encoding?: 'utf8' | 'base64' }) => Promise<unknown>;
    selectFolder?: () => Promise<string | null>;
    selectFile?: () => Promise<string | null>;
    openFolder?: (payload: { folderPath: string }) => Promise<unknown>;
};
const electronProject = (): ElectronProject | null => {
    if (typeof window === 'undefined') return null;
    return ((window as unknown as { electron?: { project?: ElectronProject } }).electron?.project) ?? null;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const dirname = (target: string) => target.replace(/[/\\][^/\\]*$/, '') || target;

/** Natural size of the first picture clip's media (for "Quelle anpassen" and the summary). */
const useSourceInfo = (mediaItems: MediaItem[], timelineClips: TimelineClip[]): SourceInfo => {
    const media = useMemo(() => {
        const byId = new Map(mediaItems.map((item) => [item.id, item]));
        const sorted = [...timelineClips].sort((a, b) => a.start - b.start);
        for (const clip of sorted) {
            const item = byId.get(clip.mediaId);
            if (item && (item.type === 'video' || item.type === 'image') && item.url) return item;
        }
        return null;
    }, [mediaItems, timelineClips]);
    const [info, setInfo] = useState<SourceInfo>(null);
    useEffect(() => {
        setInfo(null);
        if (!media || typeof document === 'undefined') return undefined;
        let alive = true;
        if (media.type === 'video') {
            const el = document.createElement('video');
            el.preload = 'metadata';
            el.muted = true;
            el.onloadedmetadata = () => { if (alive && el.videoWidth) setInfo({ width: el.videoWidth, height: el.videoHeight }); };
            el.src = media.url;
            return () => { alive = false; el.removeAttribute('src'); el.load(); };
        }
        const img = new Image();
        img.onload = () => { if (alive && img.naturalWidth) setInfo({ width: img.naturalWidth, height: img.naturalHeight }); };
        img.src = media.url;
        return () => { alive = false; };
    }, [media]);
    return info;
};

const ExportWorkspace: React.FC<ExportWorkspaceProps> = ({ mediaItems, timelineClips: allTimelineClips, timelineTracks, projectPath, projectTitle, soundMix, packPending = false }) => {
    // Disabled clips (Edit page "D") are not exported; the sequence length still counts them.
    const timelineClips = useMemo(() => enabledClips(allTimelineClips), [allTimelineClips]);
    const state = useSyncExternalStore(subscribeExportState, getExportState, getExportState);
    const { settings } = state;
    const [previewTime, setPreviewTime] = useState(0);
    const [previewPlaying, setPreviewPlaying] = useState(false);
    const [recordingSize, setRecordingSize] = useState<{ width: number; height: number } | null>(null);
    const [message, setMessage] = useState<ExportViewModel['message']>(null);
    const [runTick, setRunTick] = useState(0);
    const playerRef = useRef<PreviewPlayerHandle | null>(null);
    const sourceInfo = useSourceInfo(mediaItems, timelineClips);
    const project = electronProject();
    const hasElectron = Boolean(project?.exportVideo);

    const timelineDuration = useMemo(
        () => (allTimelineClips.length === 0 ? 0 : Math.max(...allTimelineClips.map((clip) => clip.end || 0))),
        [allTimelineClips],
    );
    const timelineName = useMemo(() => {
        const base = projectPath ? projectPath.replace(/[/\\]+$/, '').split(/[/\\]/).pop() : '';
        return base || 'Sequence 01';
    }, [projectPath]);
    // The range and the file name belong to one project: a different project starts from the whole sequence.
    const projectTitleRef = useRef(projectTitle);
    projectTitleRef.current = projectTitle;
    useEffect(() => {
        if (!projectPath) return;
        let last: string | null = null;
        try { last = window.localStorage?.getItem('avpe.exportPage.project.v1') ?? null; } catch { /* no storage */ }
        if (!projectChanged(last, projectPath)) {
            // The title can arrive after the folder: a file name still equal to the folder's name takes the title.
            setExportState((current) => titleForFolderName(current, timelineName, projectTitle));
            return;
        }
        try { window.localStorage?.setItem('avpe.exportPage.project.v1', projectPath); } catch { /* no storage */ }
        // The title still in hand when the folder changes can be the previous project's (it is read a moment later), and a file named after it
        // stays wrong (APP-1141). Name the file after the folder now, and take the title once it has settled.
        setExportState((current) => resetForProject(current, timelineName));
        const settle = window.setTimeout(() => setExportState((current) => titleForFolderName(current, timelineName, projectTitleRef.current)), 1500);
        return () => window.clearTimeout(settle);
    }, [projectPath, projectTitle, timelineName]);
    const range = resolveRange(settings.range, timelineDuration);
    const fps = settings.video.fps;

    // Latest props/context for callbacks that outlive a render (runner, live commands).
    const brandKit = useActiveBrandKit();
    const brandKitRef = useRef(brandKit);
    brandKitRef.current = brandKit;
    const live = useRef({ mediaItems, timelineClips, timelineTracks, projectPath, soundMix, timelineDuration, timelineName, previewTime, sourceInfo, packPending });
    live.current = { mediaItems, timelineClips, timelineTracks, projectPath, soundMix, timelineDuration, timelineName, previewTime, sourceInfo, packPending };

    const dispatch: ExportDispatch = useCallback((id, args) => {
        const ctx = live.current;
        if (ctx.packPending && id === 'export.queue.add') return;
        dispatchExportCommand(id, args, {
            timelineDuration: ctx.timelineDuration,
            stillTime: ctx.previewTime,
            timelineName: ctx.timelineName,
            source: ctx.sourceInfo,
        });
    }, []);

    useEffect(() => {
        if (previewTime > timelineDuration) setPreviewTime(timelineDuration);
    }, [timelineDuration, previewTime]);

    // ─── Preview playback ────────────────────────────────────────────────
    useEffect(() => {
        if (!previewPlaying) return undefined;
        let last = performance.now();
        let frame = 0;
        const end = settings.range.mode === 'full' ? timelineDuration : range.end;
        const step = (now: number) => {
            const dt = (now - last) / 1000;
            last = now;
            let stop = false;
            setPreviewTime((time) => {
                const next = time + dt;
                if (next >= end) { stop = true; return end; }
                return next;
            });
            if (stop) setPreviewPlaying(false);
            else frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [previewPlaying, timelineDuration, range.end, settings.range.mode]);

    const seek = useCallback((seconds: number) => {
        setPreviewTime(Math.max(0, Math.min(live.current.timelineDuration, seconds)));
    }, []);
    const togglePlay = useCallback(() => {
        setPreviewPlaying((playing) => {
            if (!playing && live.current.previewTime >= live.current.timelineDuration - 0.01) setPreviewTime(0);
            return !playing;
        });
    }, []);
    const markIn = useCallback(() => {
        const s = getExportState().settings.range;
        const t = live.current.previewTime;
        dispatch('export.range.set', { mode: 'inout', inPoint: t, outPoint: s.outPoint !== null && s.outPoint <= t ? null : s.outPoint });
    }, [dispatch]);
    const markOut = useCallback(() => {
        const s = getExportState().settings.range;
        const t = live.current.previewTime;
        dispatch('export.range.set', { mode: 'inout', outPoint: t, inPoint: s.inPoint !== null && s.inPoint >= t ? null : s.inPoint });
    }, [dispatch]);
    const clearMarks = useCallback(() => dispatch('export.range.set', { mode: 'full', inPoint: null, outPoint: null }), [dispatch]);

    // ─── Queue runner ───────────────────────────────────────────────────
    const { cancelRef, bakeAbortRef, currentJobRef, runningRef } = activeRender;
    /** What the check of the last FFmpeg export found wrong with the file. */
    const exportWarningsRef = useRef<string[]>([]);
    /** Check delivery: what the file check of the last FFmpeg export found (plan 97). Kept on the finished job. */
    /** Lines the finished export reports: the video encoder that ran, a setting that was not applied. */
    const exportNoticesRef = useRef<string[]>([]);
    const exportFindingsRef = useRef<{ findings: DeliveryFinding[]; skipped: string[] } | null>(null);
    /** The job a manual Check delivery is reading now. */
    const [checkingJobId, setCheckingJobId] = useState<string | null>(null);
    /** What the player shows during a browser recording when proxy-backed clips play their originals. */
    const [recordingMedia, setRecordingMedia] = useState<RecordingMedia | null>(null);
    const bakeCacheRef = useRef<{ key: string; project: { timelineClips: TimelineClip[]; timelineTracks: TimelineTrack[]; mediaItems: MediaItem[] } } | null>(null);

    const patchJob = useCallback((jobId: string, patch: Partial<ExportJob>) => setExportState((s) => updateJob(s, jobId, patch)), []);

    const runInterchange = async (job: ExportJob): Promise<{ detail: string; outputPath: string }> => {
        const { mediaItems: media, timelineClips: clips, timelineTracks: tracks } = live.current;
        const s = job.settings;
        const video = constrainVideo(s.video);
        const projectName = sanitizeStem(s.filename);
        const base = {
            projectName,
            filename: `${projectName}.${video.codec === 'prores' ? 'mov' : video.container}`,
            fps: video.fps,
            width: video.width,
            height: video.height,
            colorProfile: video.colorProfile as ExportColorProfile,
            bitDepth: video.bitDepth,
            videoCodec: video.codec as ExportVideoCodec,
            container: (video.codec === 'prores' ? 'mov' : video.container) as ExportContainer,
            ocioConfigId: s.interchange.ocioConfigId as OpenColorIOConfigId,
            ocioConfigPath: s.interchange.ocioConfigPath,
        };
        if (job.interchangeFormat) assertInterchangeCompatible(job.interchangeFormat, { mediaItems, timelineClips, timelineTracks });
        if (job.interchangeFormat !== 'ocio-manifest' && clips.length === 0) throw new Error('The timeline is empty.');
        const vfx = () => buildVfxHandoffManifest({ ...base, handleFrames: s.interchange.vfxHandleFrames, mediaItems: media, timelineClips: clips, timelineTracks: tracks });
        // Each case only builds the text; one save at the end puts it in <project>/exports/interchange/ (or asks for a save-as when there is no project folder).
        let text: string;
        let mimeType: string;
        let note: string;
        switch (job.interchangeFormat) {
            case 'xmeml':
            case 'edl':
            case 'srt':
            case 'vtt': {
                // These four are built by the same function the agent tool uses; it throws a clear message when there is nothing to write.
                const file = buildInterchangeFile(job.interchangeFormat, s, { mediaItems: media, timelineClips: clips, timelineTracks: tracks });
                text = file.text; mimeType = file.mimeType; note = file.note;
                break;
            }
            case 'otio':
                text = buildOpenTimelineIOFromTimeline({ projectName, fps: video.fps, width: video.width, height: video.height, mediaItems: media, timelineClips: clips, timelineTracks: tracks });
                mimeType = 'application/vnd.opentimelineio+json';
                note = 'OpenTimelineIO editorial/VFX handoff; target import is not verified on this machine.';
                break;
            case 'nuke':
                text = buildNukeScriptFromVfxHandoffManifest(vfx()); mimeType = 'text/plain';
                note = 'Nuke script with Read nodes, handles, and OCIO hints.';
                break;
            case 'natron':
                text = buildNatronPythonScriptFromVfxHandoffManifest(vfx()); mimeType = 'text/x-python';
                note = 'Natron Python script with project settings and Read nodes.';
                break;
            case 'vfx-manifest':
                text = vfx(); mimeType = 'application/json';
                note = 'VFX handoff manifest; target-tool import is not verified on this machine.';
                break;
            case 'ocio-manifest':
                text = buildOpenColorIOManifest(base); mimeType = 'application/json';
                note = 'OCIO/ACES color manifest.';
                break;
            case 'fcpxml':
            default:
                text = buildFcpxmlFromTimeline({ projectName, fps: video.fps, width: video.width, height: video.height, mediaItems: media, timelineClips: clips, timelineTracks: tracks });
                mimeType = 'application/xml';
                note = 'FCPXML 1.10 for Final Cut Pro and Resolve; target import is unverified. Not for Premiere Pro.';
                break;
        }
        const saved = await saveInterchangeFile({ folderPath: live.current.projectPath, fileName: job.fileName, text, mimeType, bridge: electronProject(), saveAs: downloadTextFile });
        return { detail: saved.location === 'project' ? `${note} Saved in the project's exports/interchange folder.` : `${note} No project folder, so it was saved with Save as.`, outputPath: saved.outputPath };
    };

    /** "Schnell (Browser)": real-time MediaRecorder capture of the preview canvas (WebM, no audio). */
    const recordInBrowser = async (job: ExportJob, onProgress: (percent: number, detail: string) => void) => {
        const quickFormat = getQuickExportFormat();
        if (!quickFormat) throw new Error('This browser cannot record WebM. Use FFmpeg export in the desktop app.');
        const video = constrainVideo(job.settings.video);
        setPreviewPlaying(false);
        const originals = await mediaForRecording(live.current.mediaItems, live.current.timelineClips, { start: job.range.start, end: job.range.start + job.range.duration }, canPlayVideo);
        if (originals.previewOnly.length) exportWarningsRef.current = [previewOnlyWarning(originals.previewOnly)];
        if (originals.swapped) setRecordingMedia(originals);
        setRecordingSize({ width: video.width, height: video.height });
        setPreviewTime(job.range.start);
        try {
            // Originals are new elements in the player and need longer to show their first picture.
            await wait(originals.swapped ? 2500 : 500);
            const canvas = playerRef.current?.getCanvas();
            if (!canvas) throw new Error('The render canvas is unavailable.');
            const stream = canvas.captureStream(Math.max(1, video.fps));
            const recorder = new MediaRecorder(new MediaStream([...stream.getTracks()]), {
                mimeType: quickFormat.mimeType,
                videoBitsPerSecond: Math.max(500, video.bitrateKbps) * 1000,
            });
            const chunks: Blob[] = [];
            recorder.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
            const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
            recorder.start();
            setPreviewPlaying(true);
            const startedAt = performance.now();
            const total = Math.max(0.05, job.range.duration);
            await new Promise<void>((resolve) => {
                const tick = () => {
                    const elapsed = (performance.now() - startedAt) / 1000;
                    if (cancelRef.current || elapsed >= total) { resolve(); return; }
                    setPreviewTime(job.range.start + elapsed);
                    onProgress((elapsed / total) * 100, `Recording ${Math.round(elapsed)} / ${Math.round(total)} s`);
                    requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            });
            recorder.stop();
            await stopped;
            setPreviewPlaying(false);
            if (cancelRef.current) throw new Error(CANCELLED);
            const blob = new Blob(chunks, { type: quickFormat.mimeType });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = job.fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            return job.fileName;
        } finally {
            setPreviewPlaying(false);
            setRecordingSize(null);
            setRecordingMedia(null);
        }
    };

    /** Browser fallback for Still: PNG straight from the preview canvas. */
    const snapshotInBrowser = async (job: ExportJob) => {
        if (job.settings.still.format !== 'png') throw new Error('EXR, TIFF, and DPX are only available in the desktop app (FFmpeg).');
        const video = constrainVideo(job.settings.video);
        setPreviewPlaying(false);
        setRecordingSize({ width: video.width, height: video.height });
        setPreviewTime(job.stillTime);
        try {
            await wait(600);
            const canvas = playerRef.current?.getCanvas();
            if (!canvas) throw new Error('The render canvas is unavailable.');
            const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
            if (!blob) throw new Error('Could not create PNG.');
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = job.fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            return job.fileName;
        } finally {
            setRecordingSize(null);
        }
    };

    /** FFmpeg render through project:exportVideo (renderTimeline with a `delivery` block). */
    const renderWithFfmpeg = async (job: ExportJob, onProgress: (percent: number, detail: string) => void) => {
        const ipc = electronProject();
        if (!ipc?.exportVideo) throw new Error('The FFmpeg export requires the desktop app.');
        const { projectPath: folder, timelineClips: clips, timelineTracks: tracks, mediaItems: media, soundMix: mix } = live.current;
        if (!folder) throw new Error('Save the project in a folder before exporting.');
        if (job.kind === 'interchange') throw new Error('Interchange jobs are not rendered.');
        // The kit is read when the job renders, so a job queued earlier gets the kit as it is now.
        const normalizedSettings = buildRenderPayload(job.kind, job.settings, job.range, job.id, job.stillTime, toExportBrand(brandKitRef.current), aiChangesInFilm(clips, media, job.kind === 'still' ? { start: job.stillTime ?? job.range.start, end: (job.stillTime ?? job.range.start) + 0.001 } : job.range));
        const setProgress = (percent: number) => onProgress(percent, '');
        const setRenderDetail = (detail: string) => onProgress(-1, detail);

        // A sound made in this session (voice_speak, the Voice page) is a blob: address the render cannot open: give it its file in the project (APP-950).
        let exportProject = await bindSessionMediaForExport(folder, { timelineClips: clips, timelineTracks: tracks, mediaItems: media }, collectMediaIntoProject);
        const monitorProject = exportProject;
        if (job.kind !== 'audio') {
            const bakeKey = exportBakeKey(normalizedSettings.fps, exportProject, job.range);
            if (bakeCacheRef.current?.key === bakeKey) {
                exportProject = bakeCacheRef.current.project;
            } else {
                const projectPath = folder;
                // GPU effect stacks (Buckswood Post Plugins FX) are baked through the same
                // renderer as the preview so the export matches what you saw.
                if (clipsNeedingBake(exportProject).length > 0) {
                    setRenderDetail('Rendering Lens & Film FX …');
                    const bakeAbort = new AbortController();
                    bakeAbortRef.current = bakeAbort;
                    try {
                        exportProject = await bakeFxForExport(exportProject, {
                            folderPath: projectPath,
                            fps: Math.max(1, normalizedSettings.fps || 24),
                            signal: bakeAbort.signal,
                            onProgress: ({ clipIndex, clipCount, frame, frameCount, note }) => {
                                setProgress(Math.round(((clipIndex + frame / Math.max(1, frameCount)) / clipCount) * 100));
                                setRenderDetail(`${note} · Clip ${clipIndex + 1}/${clipCount} · Frame ${frame}/${frameCount}`);
                            },
                        });
                    } catch (error) {
                        if (bakeAbort.signal.aborted) throw new Error(CANCELLED);
                        throw error;
                    } finally {
                        if (bakeAbortRef.current === bakeAbort) bakeAbortRef.current = null;
                    }
                    setProgress(0);
                }
                bakeCacheRef.current = { key: bakeKey, project: exportProject };
            }
        }
        if (cancelRef.current) throw new Error(CANCELLED);

        // Titles are drawn here with the monitor's own code, so their motion, keyframes, blur and auto contrast are in the file.
        if (job.kind !== 'audio') {
            const fps = Math.max(1, normalizedSettings.fps || 24);
            const from = job.kind === 'still' ? job.stillTime ?? job.range.start : job.range.start;
            const titleAbort = new AbortController();
            bakeAbortRef.current = titleAbort;
            try {
                exportProject = await bakeTitlesForExport(exportProject, {
                    folderPath: folder,
                    monitor: monitorProject,
                    from,
                    to: job.kind === 'still' ? from + 1 / fps : job.range.start + job.range.duration,
                    fps,
                    width: normalizedSettings.width,
                    height: normalizedSettings.height,
                    skipSubtitles: Boolean(normalizedSettings.delivery.captions.styleId),
                    signal: titleAbort.signal,
                    onProgress: (frame, frameCount) => {
                        setProgress(Math.round((frame / Math.max(1, frameCount)) * 100));
                        setRenderDetail(`Drawing titles · Frame ${frame}/${frameCount}`);
                    },
                });
            } catch (error) {
                if (titleAbort.signal.aborted) throw new Error(CANCELLED);
                throw error;
            } finally {
                if (bakeAbortRef.current === titleAbort) bakeAbortRef.current = null;
            }
            setProgress(0);
        }

        ipc.removeExportProgressListener?.();
        ipc.onExportProgress?.((p) => {
            if (p.jobId && p.jobId !== job.id) return;
            const stage = typeof p.stage === 'string' ? p.stage : 'render';
            if (stage === 'notices') return;
            const detail = [stage === 'audio-mixdown' ? 'Audio mixdown' : stage, typeof p.encoder === 'string' ? p.encoder : '', typeof p.note === 'string' ? p.note : ''].filter(Boolean).join(' · ');
            onProgress(typeof p.percent === 'number' ? p.percent : -1, detail);
        });
        try {
            const result = await ipc.exportVideo({
                folderPath: folder,
                project: mix ? { ...exportProject, soundMix: mix } : exportProject,
                settings: normalizedSettings,
            });
            if (!result.ok || !result.outputPath) throw new Error(result.error || 'Unknown error.');
            exportWarningsRef.current = result.warnings || [];
            exportNoticesRef.current = Array.isArray(result.notices) ? result.notices.filter((line): line is string => typeof line === 'string') : [];
            exportFindingsRef.current = { findings: sanitizeFindings(result.findings), skipped: sanitizeSkipped(result.checkSkipped) };
            return result.outputPath;
        } finally {
            ipc.removeExportProgressListener?.();
        }
    };

    const executeJob = async (job: ExportJob) => {
        let lastPercent = 0;
        let lastDetail = '';
        const task: TaskHandle = startTask({ label: `Export · ${job.fileName}`, kind: 'export', provider: job.kind === 'interchange' ? 'text' : job.settings.engine, message: 'Starting…', progress: 0 });
        const onProgress = (percent: number, detail: string) => {
            if (percent >= 0) lastPercent = Math.max(0, Math.min(100, percent));
            if (detail) lastDetail = detail;
            patchJob(job.id, { progress: lastPercent, detail: lastDetail });
            task.update({ progress: lastPercent / 100, message: lastDetail || `${Math.round(lastPercent)} %` });
        };
        try {
            let outputPath: string;
            let detail = '';
            exportWarningsRef.current = [];
            exportNoticesRef.current = [];
            exportFindingsRef.current = null;
            if (job.kind === 'interchange') {
                const done = await runInterchange(job);
                detail = done.detail;
                outputPath = done.outputPath;
            } else if (job.kind === 'media' && job.settings.engine === 'browser') {
                outputPath = await recordInBrowser(job, onProgress);
                detail = 'WebM downloaded.';
            } else if (job.kind === 'still' && !electronProject()?.exportVideo) {
                outputPath = await snapshotInBrowser(job);
                detail = 'PNG downloaded from the preview.';
            } else {
                outputPath = await renderWithFfmpeg(job, onProgress);
                detail = ['Saved.', ...exportNoticesRef.current].join(' ');
            }
            const warnings = job.kind === 'interchange' ? [] : exportWarningsRef.current;
            exportWarningsRef.current = [];
            if (warnings.length) detail = `Saved, but check the file. ${warnings.join(' ')}${exportNoticesRef.current.length ? ` ${exportNoticesRef.current.join(' ')}` : ''}`;
            exportNoticesRef.current = [];
            const checked = exportFindingsRef.current;
            exportFindingsRef.current = null;
            patchJob(job.id, { status: 'done', progress: 100, detail, outputPath, ...(checked ? { findings: checked.findings, findingsSkipped: checked.skipped, acceptedFindings: [], checkedAt: Date.now() } : {}) });
            task.complete(warnings.length ? `${detail} (${outputPath})` : `Saved: ${outputPath}`);
            setMessage(warnings.length ? { text: `${detail} ${outputPath}`, tone: 'error' } : { text: `Finished: ${outputPath}`, tone: 'info' });
        } catch (error) {
            const text = error instanceof Error ? error.message : String(error);
            const cancelled = cancelRef.current || text === CANCELLED;
            patchJob(job.id, { status: cancelled ? 'cancelled' : 'error', detail: cancelled ? CANCELLED : text });
            if (cancelled) task.cancel(); else task.fail(text);
            setMessage({ text: cancelled ? CANCELLED : text, tone: cancelled ? 'info' : 'error' });
        }
    };

    // A new job remembers the project it was queued in.
    useEffect(() => {
        if (!state.queue.some((job) => job.projectPath === undefined)) return;
        setExportState((current) => ({ ...current, queue: current.queue.map((job) => (job.projectPath === undefined ? { ...job, projectPath: live.current.projectPath || '' } : job)) }));
    }, [state.queue]);

    useEffect(() => {
        if (runningRef.current || packPending) return;
        const job = nextRunnableJob(state);
        if (!job) {
            if ((state.runner.active || state.runner.cancelRequested) && !state.queue.some((entry) => entry.status === 'running')) {
                bakeCacheRef.current = null;
                setExportState(finishRun);
            }
            return;
        }
        if (job.projectPath !== undefined && job.projectPath !== (live.current.projectPath || '')) {
            const name = job.projectPath.split(/[\\/]/).filter(Boolean).pop() || 'a project that was never saved';
            patchJob(job.id, { status: 'error', detail: `Queued in ${name}. Open that project and press Retry.` });
            return;
        }
        runningRef.current = true;
        cancelRef.current = false;
        currentJobRef.current = job;
        activeRender.folder = live.current.projectPath || '';
        patchJob(job.id, { status: 'running', progress: 0, detail: 'Starting…' });
        void executeJob(job).finally(() => {
            runningRef.current = false;
            currentJobRef.current = null;
            setRunTick((tick) => tick + 1);
            // The page may have been left and opened again while this ran: tell the new one, so the next job starts.
            setExportState((current) => ({ ...current }));
        });
        // executeJob reads live refs; re-run only on queue/runner changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.queue, state.runner, runTick, packPending]);

    // ─── MCP live commands (rendering needs this page) ──────────────────
    // Not registered while the series intro and end card are still being read: a caller waits until they are there (audit F-0080).
    useEffect(() => (packPending ? undefined : registerLiveCommands({
        // An autonomous run asks the page to add its job so the length and clips are the page's own: the series intro and end card are in them (APP-1152).
        'export.queue.add': (args) => { dispatch('export.queue.add', { kinds: Array.isArray(args.kinds) ? (args.kinds as DestinationKind[]) : undefined }); return queueSummary(getExportState().queue); },
        'export.queue.renderAll': () => { dispatch('export.queue.renderAll', {}); return queueSummary(getExportState().queue); },
        'export.queue.renderJob': (args) => { dispatch('export.queue.renderJob', { jobId: String(args.jobId) }); return queueSummary(getExportState().queue); },
        'export.queue.cancel': () => { dispatch('export.queue.cancel', {}); return queueSummary(getExportState().queue); },
        'export.preview.seek': (args) => { seek(Number(args.seconds) || 0); return { seconds: live.current.previewTime }; },
    })), [dispatch, seek, packPending]);

    // ─── Pickers ────────────────────────────────────────────────────────
    const pickFolder = useCallback(async () => {
        const folder = await electronProject()?.selectFolder?.();
        if (folder) dispatch('export.settings.patch', { section: 'root', patch: { outputDirectory: folder } });
    }, [dispatch]);
    const pickFile = useCallback(async (target: 'overlay' | 'lut') => {
        const file = await electronProject()?.selectFile?.();
        if (!file) return;
        const fx = getExportState().settings.effects;
        if (target === 'overlay') dispatch('export.settings.patch', { section: 'effects', patch: { imageOverlay: { ...fx.imageOverlay, path: file, enabled: true } } });
        else dispatch('export.settings.patch', { section: 'effects', patch: { outputLut: { ...fx.outputLut, path: file, enabled: true } } });
    }, [dispatch]);
    /** Check delivery on a finished video, also one exported earlier. Reads the file; only warns. Marks of findings that are still there are kept. */
    const checkDelivery = useCallback(async (job: ExportJob) => {
        const ipc = electronProject();
        if (!ipc?.checkDelivery || !canCheckDelivery(job) || !job.outputPath) return;
        setCheckingJobId(job.id);
        try {
            const result = await ipc.checkDelivery({ outputPath: job.outputPath, fps: job.settings.video.fps, loudnessLufs: job.settings.audio.enabled ? (job.settings.audio.loudnessLufs ?? null) : null });
            if (!result.ok) { setMessage({ text: result.error || 'The check could not run.', tone: 'error' }); return; }
            const findings = sanitizeFindings(result.findings);
            const current = getExportState().queue.find((entry) => entry.id === job.id);
            patchJob(job.id, { findings, findingsSkipped: sanitizeSkipped(result.skipped), acceptedFindings: keepMarksFor(current?.acceptedFindings, findings), checkedAt: Date.now() });
        } catch (error) {
            setMessage({ text: error instanceof Error ? error.message : String(error), tone: 'error' });
        } finally {
            setCheckingJobId(null);
        }
    }, [patchJob]);

    const openOutput = useCallback((job: ExportJob) => {
        if (!job.outputPath) return;
        void electronProject()?.openFolder?.({ folderPath: job.kind === 'sequence' ? job.outputPath : dirname(job.outputPath) });
    }, []);

    // ─── Keyboard: space, I/O, arrows, Home/End ─────────────────────────
    // React's synthetic onKeyDown doesn't stop the underlying native event from bubbling to
    // window on its own — without stopPropagation, App.tsx's global shortcut handler also saw
    // these same keys ('o' most seriously, which it treats as "set roll trim mode" on the main
    // timeline, an unrelated side effect while the user was only marking an export out point).
    const onKeyDown = (event: React.KeyboardEvent) => {
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea, select')) return;
        const frame = 1 / Math.max(1, fps);
        if (event.key === ' ') { event.preventDefault(); event.stopPropagation(); togglePlay(); }
        else if (event.key === 'i' || event.key === 'I') { event.stopPropagation(); markIn(); }
        else if (event.key === 'o' || event.key === 'O') { event.stopPropagation(); markOut(); }
        else if (event.key === 'ArrowLeft') { event.stopPropagation(); seek(previewTime - frame); }
        else if (event.key === 'ArrowRight') { event.stopPropagation(); seek(previewTime + frame); }
        else if (event.key === 'Home') { event.stopPropagation(); seek(0); }
        else if (event.key === 'End') { event.stopPropagation(); seek(timelineDuration); }
    };

    // ─── View model ─────────────────────────────────────────────────────
    const needsDesktop = (kind: DestinationKind, s: DeliverySettings) => {
        if (kind === 'interchange') return false;
        if (kind === 'media') return s.engine !== 'browser';
        if (kind === 'still') return hasElectron || s.still.format !== 'png';
        return true;
    };
    const relevantKinds = state.view === 'davinci' ? [state.davinciKind] : DESTINATION_KINDS.filter((kind) => state.enabledDestinations[kind]);
    const exportBlockReason = (() => {
        if (packPending) return 'Reading the series intro and end card...';
        if (timelineClips.length === 0) return 'The timeline is empty.';
        const desktopKinds = relevantKinds.filter((kind) => needsDesktop(kind, settings));
        if (desktopKinds.length > 0 && !hasElectron) return 'FFmpeg export is available only in the desktop app. In the browser, use Fast (Browser), a PNG still, or interchange files.';
        if (desktopKinds.length > 0 && !projectPath) return 'Save the project in a folder first.';
        return null;
    })();

    const preflight = useMemo(
        () => (relevantKinds.some((kind) => kind !== 'interchange' && kind !== 'audio' && needsDesktop(kind, settings))
            ? [...ffmpegPreflight(timelineClips, mediaItems, timelineTracks).map((issue) => issue.message), ...ffmpegNotes(timelineClips, mediaItems, timelineTracks)]
            : []),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [timelineClips, mediaItems, timelineTracks, relevantKinds.join(','), settings.engine, settings.still.format, hasElectron],
    );

    const previewCanvas = recordingSize ?? (() => {
        const video = constrainVideo(settings.video);
        const scale = Math.min(1, 1920 / Math.max(video.width, video.height));
        return { width: Math.round(video.width * scale), height: Math.round(video.height * scale) };
    })();
    const recording = recordingSize !== null;
    const showRange = settings.range.mode !== 'full';

    const viewer = (
        <ExportViewer
            playerRef={playerRef}
            timelineClips={recordingMedia?.timelineClips ?? timelineClips}
            timelineTracks={timelineTracks}
            mediaItems={recordingMedia?.mediaItems ?? mediaItems}
            time={previewTime}
            duration={timelineDuration}
            fps={fps}
            playing={previewPlaying}
            recording={recording}
            canvasWidth={previewCanvas.width}
            canvasHeight={previewCanvas.height}
            rangeStart={range.start}
            rangeEnd={range.end}
            showRange={showRange}
            inPoint={showRange ? range.start : null}
            outPoint={showRange ? range.end : null}
            effects={settings.engine === 'browser' ? undefined : settings.effects}
            filename={sanitizeStem(settings.filename)}
            onSeek={seek}
            onTogglePlay={togglePlay}
            onMarkIn={markIn}
            onMarkOut={markOut}
            onClearMarks={clearMarks}
            automationPrefix={`export.viewer.${state.view}`}
        />
    );

    const vm: ExportViewModel = {
        state,
        dispatch,
        hasElectron,
        hasSoundMix: Boolean(soundMix),
        aiChangeCount: aiChangesInFilm(timelineClips, mediaItems).length,
        subtitleClipCount: timelineClips.filter((clip) => clip.subtitleSegment && String(clip.textConfig?.content ?? '').trim()).length,
        pickFolder: hasElectron ? () => { void pickFolder(); } : undefined,
        pickFile: hasElectron ? (target) => { void pickFile(target); } : undefined,
        viewer,
        duration: timelineDuration,
        range,
        previewTime,
        sourceInfo,
        timelineName,
        message,
        exportBlockReason,
        preflight,
        timelineClips,
        timelineTracks,
        mediaItems,
        onSeek: seek,
        onOpenOutput: openOutput,
        onCheckDelivery: checkDelivery,
        checkingJobId,
    };
    const summary = queueSummary(state.queue);

    return (
        <div className="xp-root" data-automation-id="export.page" data-view={state.view} tabIndex={-1} onKeyDown={onKeyDown}>
            <div className="xp-topbar">
                <span className="xp-topbar__title">Export</span>
                <span className="xp-topbar__meta">
                    {timelineName} · {timelineClips.length} Clips · {outputFileName(state.view === 'davinci' ? state.davinciKind : state.selectedDestination, settings, settings.interchange.formats[0])}
                    {summary.running > 0 ? ` · rendering (${summary.overallProgress} %)` : summary.pending > 0 ? ` · ${summary.pending} waiting` : ''}
                </span>
                <span className="xp-topbar__spacer" />
                <div className="xp-seg" role="group" aria-label="View">
                    <button type="button" className="xp-seg__btn" aria-pressed={state.view === 'premiere'} data-automation-id="export.view.premiere" onClick={() => dispatch('export.view.set', { view: 'premiere' })}>Premiere</button>
                    <button type="button" className="xp-seg__btn" aria-pressed={state.view === 'davinci'} data-automation-id="export.view.davinci" onClick={() => dispatch('export.view.set', { view: 'davinci' })}>DaVinci</button>
                </div>
            </div>
            {state.view === 'davinci' ? <DavinciDeliverView vm={vm} /> : <PremiereExportView vm={vm} />}
        </div>
    );
};

export default ExportWorkspace;
