import { BrainIcon } from '../components/icons';
import React, { useState, useRef, useEffect } from 'react';
import { NeurocinematicsAnalysisResult, AudioPsychoacousticsResult } from '../types';
import { analyzeVideoWithNeurocinematics, analyzeFramesWithNeurocinematics, analyzeAudioPsychoacoustics, analyzeTargetAudience } from '../services/geminiService';
import { extractFrameFromVideo, fileToBase64 } from '../utils/helpers';
import { getSceneChangeTimes as sampleSceneChangeTimes } from '../utils/videoFrameSampling';
import { ANALYSIS_PASS_LABELS, planAnalysisRoutes, readAnalysisRouteState, resolveLocalVision, type AnalysisPass, type AnalysisRoute } from '../services/analysisRouting';
import { onLocalLlmConfigChange } from '../services/localLlmService';
import { notify } from '../services/appDialogs';
import ImageToPromptTool from '../analysisTools/ImageToPromptTool';
import VideoMasterPromptTool from '../analysisTools/VideoMasterPromptTool';
import VideoBreakdownTool from '../analysisTools/VideoBreakdownTool';
import ComparePaceTool from '../analysisTools/ComparePaceTool';
import type { ProjectLink } from '../analysisTools/projectLink';

const ANALYSIS_MODEL_PRO = 'gemini-3.1-pro-preview';
const ANALYSIS_MODEL_FLASH = 'gemini-3.8-flash';
const LEGACY_ANALYSIS_MODEL_MAP: Record<string, string> = {
    'gemini-2.0-pro-exp': ANALYSIS_MODEL_PRO,
    'gemini-2.5-pro': ANALYSIS_MODEL_PRO,
    'gemini-3-pro': ANALYSIS_MODEL_PRO,
    'gemini-2.0-flash-exp': ANALYSIS_MODEL_FLASH,
    'gemini-2.5-flash': ANALYSIS_MODEL_FLASH,
    'gemini-3-flash': ANALYSIS_MODEL_FLASH,
    'gemini-3.1-flash-preview': ANALYSIS_MODEL_FLASH,
};

interface AnalysisWorkspaceProps {
    onBack: () => void;
    videoFile: File | null;
    setVideoFile: (file: File | null) => void;
    videoUrl: string | null;
    setVideoUrl: (url: string | null) => void;
    scriptText: string;
    setScriptText: (text: string) => void;
    analysisResult: NeurocinematicsAnalysisResult | null;
    setAnalysisResult: (result: NeurocinematicsAnalysisResult | null) => void;
    targetAudience: string;
    setTargetAudience: (audience: string) => void;
    audienceAnalysis: string | null;
    setAudienceAnalysis: (analysis: string | null) => void;
}

interface AnalysisWorkspaceTabsProps extends AnalysisWorkspaceProps {
    /** Opens the Bulk queue page (image to prompt sends prompts there). */
    onOpenBulkQueue?: () => void;
    /** Opens Settings (where the picture check route is chosen). */
    onOpenSettings?: () => void;
    /** The open project, for sending a video breakdown to its Storyboard. */
    projectLink?: ProjectLink;
}

const ViewerReactionAnalysis: React.FC<AnalysisWorkspaceProps> = ({
    onBack,
    videoFile,
    setVideoFile,
    videoUrl,
    setVideoUrl,
    scriptText,
    setScriptText,
    analysisResult,
    setAnalysisResult,
    targetAudience,
    setTargetAudience,
    audienceAnalysis,
    setAudienceAnalysis,
}) => {
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [videoDuration, setVideoDuration] = useState(0);
    const videoInputRef = useRef<HTMLInputElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [loadingMessage, setLoadingMessage] = useState("Analyzing...");
    const intervalRef = useRef<number | null>(null);
    const isMountedRef = useRef(true);
    const [analysisMode, setAnalysisMode] = useState<'quick' | 'deep' | null>(null);
    const [quickFrameCount, setQuickFrameCount] = useState(6);
    const [useRange, setUseRange] = useState(false);
    const [rangeStart, setRangeStart] = useState(0);
    const [rangeEnd, setRangeEnd] = useState(0);
    const analysisCacheRef = useRef<Map<string, NeurocinematicsAnalysisResult>>(new Map());
    const [autoUpgradeDeep, setAutoUpgradeDeep] = useState(false);
    const [isDeepUpgrading, setIsDeepUpgrading] = useState(false);
    const deepRunIdRef = useRef(0);
    const [analysisError, setAnalysisError] = useState<string | null>(null);
    const [audioFile, setAudioFile] = useState<File | null>(null);
    const [audioResult, setAudioResult] = useState<AudioPsychoacousticsResult | null>(null);
    const [isAudioAnalyzing, setIsAudioAnalyzing] = useState(false);
    const [audioError, setAudioError] = useState<string | null>(null);
    const [audienceError, setAudienceError] = useState<string | null>(null);
    const audioInputRef = useRef<HTMLInputElement>(null);
    const [quickModelId, setQuickModelId] = useState(ANALYSIS_MODEL_FLASH);
    const [deepModelId, setDeepModelId] = useState(ANALYSIS_MODEL_PRO);
    const [audioModelId, setAudioModelId] = useState(ANALYSIS_MODEL_FLASH);

    // Target Audience State
    const [isAudienceAnalyzing, setIsAudienceAnalyzing] = useState(false);

    // Which provider each pass will use. Settings live outside this page, so re-read them
    // when the window regains focus and when the local model changes.
    const [, setRouteRevision] = useState(0);
    useEffect(() => {
        const refresh = () => {
            setRouteRevision((value) => value + 1);
            void resolveLocalVision().then(() => { if (isMountedRef.current) setRouteRevision((value) => value + 1); });
        };
        refresh();
        const stopLocal = onLocalLlmConfigChange(refresh);
        window.addEventListener('focus', refresh);
        window.addEventListener('storage', refresh);
        return () => {
            stopLocal();
            window.removeEventListener('focus', refresh);
            window.removeEventListener('storage', refresh);
        };
    }, []);

    useEffect(() => {
        return () => {
            isMountedRef.current = false;
            if (intervalRef.current !== null) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
    }, []);

    useEffect(() => {
        const storedQuick = localStorage.getItem('analysis_model_quick_v1');
        const storedDeep = localStorage.getItem('analysis_model_deep_v1');
        const storedAudio = localStorage.getItem('analysis_model_audio_v1');
        if (storedQuick) setQuickModelId(storedQuick);
        if (storedDeep) setDeepModelId(storedDeep);
        if (storedAudio) setAudioModelId(storedAudio);
    }, []);

    useEffect(() => {
        localStorage.setItem('analysis_model_quick_v1', quickModelId);
    }, [quickModelId]);

    useEffect(() => {
        localStorage.setItem('analysis_model_deep_v1', deepModelId);
    }, [deepModelId]);

    useEffect(() => {
        localStorage.setItem('analysis_model_audio_v1', audioModelId);
    }, [audioModelId]);

    useEffect(() => {
        if (videoDuration <= 0) return;
        setRangeStart(prev => Math.min(prev, videoDuration));
        setRangeEnd(prev => {
            if (prev === 0 || prev > videoDuration) return videoDuration;
            return Math.max(prev, 0);
        });
    }, [videoDuration]);

    const startLoadingCycle = () => {
        const messages = [
            "Simulating Mirror Neurons...",
            "Checking Event Segmentation boundaries...",
            "Measuring Cognitive Load...",
            "Analyzing Kuleshov Effect semantic links...",
            "Evaluating Psychoacoustics..."
        ];
        intervalRef.current = window.setInterval(() => {
            setLoadingMessage(messages[Math.floor(Math.random() * messages.length)]);
        }, 2000);
    };

    const stopLoadingCycle = () => {
        if (intervalRef.current !== null) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
    };

    const cancelDeepUpgrade = () => {
        deepRunIdRef.current += 1;
        setIsDeepUpgrading(false);
    };

    const hashString = (value: string) => {
        let hash = 0;
        for (let i = 0; i < value.length; i += 1) {
            hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
        }
        return hash.toString(16);
    };

    const getVideoKey = () => {
        if (videoFile) {
            return `file:${videoFile.name}:${videoFile.size}:${videoFile.lastModified}`;
        }
        if (videoUrl) {
            return `url:${videoUrl}`;
        }
        return 'none';
    };

    const buildCacheKey = (mode: 'quick' | 'deep', focusRange?: string, modelId?: string) => {
        const scriptKey = scriptText ? hashString(scriptText) : 'none';
        const rangeKey = focusRange || 'full';
        const framesKey = mode === 'quick' ? `frames:${quickFrameCount}` : 'frames:full';
        const modelKey = modelId ? `model:${modelId}` : 'model:default';
        return `${mode}|${getVideoKey()}|${rangeKey}|${framesKey}|${modelKey}|script:${scriptKey}`;
    };

    const normalizeModelId = (value: string, fallback: string) => {
        const trimmed = value.trim();
        if (trimmed.length === 0) return fallback;
        return LEGACY_ANALYSIS_MODEL_MAP[trimmed] || trimmed;
    };

    const getRoutes = () => planAnalysisRoutes(readAnalysisRouteState(), {
        quick: normalizeModelId(quickModelId, ANALYSIS_MODEL_FLASH),
        deep: normalizeModelId(deepModelId, ANALYSIS_MODEL_PRO),
        audio: normalizeModelId(audioModelId, ANALYSIS_MODEL_FLASH),
        audience: ANALYSIS_MODEL_FLASH,
    });
    const routes = getRoutes();
    const blockedRoutes = (Object.keys(routes) as AnalysisPass[]).map((pass) => routes[pass]).filter((route) => !route.ready);
    const nothingConnected = blockedRoutes.length === 4;
    const routeLine = (route: AnalysisRoute) => (
        <p className={`mt-1 text-[10px] ${route.ready ? 'text-fg-muted' : 'analysis-route--blocked'}`} title={route.ready ? route.warning : route.reason}>
            {route.ready ? `Runs on ${route.label}` : 'Not available yet'}
        </p>
    );

    const resetVideoInput = () => {
        if (videoInputRef.current) {
            videoInputRef.current.value = '';
        }
    };

    const clearVideoSource = () => {
        if (videoUrl && videoUrl.startsWith('blob:')) {
            URL.revokeObjectURL(videoUrl);
        }
        setVideoFile(null);
        setVideoUrl(null);
        setAnalysisResult(null);
        setVideoDuration(0);
        setAnalysisMode(null);
        setRangeStart(0);
        setRangeEnd(0);
        setAnalysisError(null);
        cancelDeepUpgrade();
        resetVideoInput();
    };

    const updateVideoSource = (file: File) => {
        if (videoUrl && videoUrl.startsWith('blob:')) {
            URL.revokeObjectURL(videoUrl);
        }
        setVideoFile(file);
        setVideoUrl(URL.createObjectURL(file));
        setAnalysisResult(null);
        setVideoDuration(0);
        setAnalysisMode(null);
        setRangeStart(0);
        setRangeEnd(0);
        setAnalysisError(null);
        cancelDeepUpgrade();
        resetVideoInput();
    };

    const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        if (isAnalyzing) return;
        const files = Array.from(e.dataTransfer.files);
        const video = files.find(f => f.type.startsWith('video/'));
        const audio = files.find(f => f.type.startsWith('audio/'));
        const script = files.find(f => f.type.startsWith('text/') || f.name.endsWith('.txt') || f.name.endsWith('.md'));

        if (video) {
            updateVideoSource(video);
        }

        if (audio) {
            setAudioFile(audio);
            setAudioResult(null);
        }

        if (script) {
            const reader = new FileReader();
            reader.onload = (e) => setScriptText(e.target?.result as string);
            reader.readAsText(script);
        }
    };

    const runDeepAnalysis = async (background = false) => {
        if (!videoUrl) return;
        const deepRoute = getRoutes().deep;
        if (!deepRoute.ready) {
            // Nothing is sent. A background upgrade just does not happen.
            if (!background) setAnalysisError(deepRoute.reason);
            return;
        }
        const runId = deepRunIdRef.current + 1;
        deepRunIdRef.current = runId;
        if (!background) {
            setAnalysisError(null);
        }
        if (background) {
            setIsDeepUpgrading(true);
        } else {
            setIsDeepUpgrading(false);
            setIsAnalyzing(true);
            setLoadingMessage("Analyzing full video...");
            startLoadingCycle();
        }

        const focusRange = useRange && videoDuration > 0 && rangeEnd > rangeStart
            ? `${formatTime(rangeStart)} - ${formatTime(rangeEnd)}`
            : undefined;
        const resolvedDeepModelId = normalizeModelId(deepModelId, ANALYSIS_MODEL_PRO);
        const cacheKey = buildCacheKey('deep', focusRange, resolvedDeepModelId);
        const cached = analysisCacheRef.current.get(cacheKey);
        if (cached) {
            setAnalysisResult(cached);
            setAnalysisMode('deep');
            if (background) {
                setIsDeepUpgrading(false);
            } else {
                stopLoadingCycle();
                setIsAnalyzing(false);
            }
            return;
        }

        try {
            // Pass the file object directly if available, otherwise the URL
            const result = await analyzeVideoWithNeurocinematics(
                videoFile || (videoUrl as string),
                scriptText,
                focusRange,
                resolvedDeepModelId
            );
            if (!isMountedRef.current || deepRunIdRef.current !== runId) return;
            setAnalysisResult(result);
            analysisCacheRef.current.set(cacheKey, result);
            setAnalysisMode('deep');
        } catch (e) {
            if (!isMountedRef.current || deepRunIdRef.current !== runId) return;
            const message = (e as Error).message || "Deep analysis failed.";
            // A failed background upgrade must not hide the quick result behind an error.
            if (background) notify(`The Deep Analysis upgrade did not finish. The Quick Scan result is still shown.\n${message}`, { tone: 'warning' });
            else setAnalysisError(message);
        } finally {
            if (!isMountedRef.current || deepRunIdRef.current !== runId) return;
            if (background) {
                setIsDeepUpgrading(false);
            } else {
                stopLoadingCycle();
                setIsAnalyzing(false);
            }
        }
    };

    const handleQuickAnalyze = async () => {
        if (!videoUrl) return;
        const quickRoute = getRoutes().quick;
        if (!quickRoute.ready) {
            setAnalysisError(quickRoute.reason);
            return;
        }
        cancelDeepUpgrade();
        setAnalysisError(null);
        setIsAnalyzing(true);
        setLoadingMessage("Sampling frames for quick scan...");
        startLoadingCycle();

        try {
            const duration = videoDuration || videoRef.current?.duration || 0;
            const frameCount = Math.max(4, Math.min(12, quickFrameCount));
            const effectiveStart = useRange && duration > 0 ? rangeStart : 0;
            const effectiveEnd = useRange && duration > 0 ? rangeEnd : duration;
            if (useRange && duration > 0 && effectiveEnd <= effectiveStart) {
                throw new Error("End time must be greater than start time.");
            }
            const focusRange = useRange && duration > 0 && effectiveEnd > effectiveStart
                ? `${formatTime(effectiveStart)} - ${formatTime(effectiveEnd)}`
                : undefined;
            const resolvedQuickModelId = normalizeModelId(quickModelId, ANALYSIS_MODEL_FLASH);
            // Cache by the model that really runs, which is the local one when Quick Scan is local.
            const cacheKey = buildCacheKey('quick', focusRange, `${quickRoute.provider}:${quickRoute.model}`);
            const cached = analysisCacheRef.current.get(cacheKey);
            if (cached) {
                setAnalysisResult(cached);
                setAnalysisMode('quick');
                stopLoadingCycle();
                setIsAnalyzing(false);
                if (autoUpgradeDeep) {
                    runDeepAnalysis(true);
                }
                return;
            }

            const times = await getSceneChangeTimes(
                useRange ? effectiveStart : 0,
                useRange ? effectiveEnd : duration,
                frameCount
            );

            const frames: Array<{ base64: string; mimeType: string; timestamp: string }> = [];
            for (const time of times) {
                try {
                    const frameDataUrl = await extractFrameFromVideo(videoUrl, time, { maxWidth: 480, quality: 0.75 });
                    const base64 = frameDataUrl.split(',')[1];
                    frames.push({ base64, mimeType: 'image/jpeg', timestamp: formatTime(time) });
                } catch (e) {
                    console.warn("Frame extraction failed", e);
                }
            }

            if (frames.length === 0) {
                throw new Error("Unable to extract frames for quick analysis.");
            }

            const result = await analyzeFramesWithNeurocinematics(frames, scriptText, resolvedQuickModelId);
            if (!isMountedRef.current) return;
            setAnalysisResult(result);
            analysisCacheRef.current.set(cacheKey, result);
            setAnalysisMode('quick');
            if (autoUpgradeDeep) {
                runDeepAnalysis(true);
            }
        } catch (e) {
            if (!isMountedRef.current) return;
            const message = (e as Error).message || "Quick analysis failed.";
            setAnalysisError(message);
        } finally {
            stopLoadingCycle();
            if (!isMountedRef.current) return;
            setIsAnalyzing(false);
        }
    };

    const handleAnalyze = async () => runDeepAnalysis(false);

    const handleAudioAnalyze = async () => {
        if (!audioFile) return;
        const audioRoute = getRoutes().audio;
        if (!audioRoute.ready) {
            setAudioError(audioRoute.reason);
            return;
        }
        setAudioError(null);
        setIsAudioAnalyzing(true);
        try {
            const base64 = await fileToBase64(audioFile);
            const resolvedAudioModelId = normalizeModelId(audioModelId, ANALYSIS_MODEL_FLASH);
            const result = await analyzeAudioPsychoacoustics(
                { base64, mimeType: audioFile.type || 'audio/wav' },
                scriptText,
                resolvedAudioModelId
            );
            setAudioResult(result);
        } catch (e) {
            const message = (e as Error).message || "Audio analysis failed.";
            setAudioError(message);
        } finally {
            setIsAudioAnalyzing(false);
        }
    };

    const handleAudienceAnalyze = async () => {
        if (!scriptText || !targetAudience) {
            setAudienceError("Add both script text and a target audience description.");
            return;
        }
        const audienceRoute = getRoutes().audience;
        if (!audienceRoute.ready) {
            setAudienceError(audienceRoute.reason);
            return;
        }
        setAudienceError(null);
        setIsAudienceAnalyzing(true);
        try {
            const result = await analyzeTargetAudience(scriptText, targetAudience);
            setAudienceAnalysis(result);
        } catch (e) {
            setAudienceError((e as Error).message || "Audience analysis failed.");
        } finally {
            setIsAudienceAnalyzing(false);
        }
    };

    const clearAudioSource = () => {
        setAudioFile(null);
        setAudioResult(null);
        setAudioError(null);
        if (audioInputRef.current) {
            audioInputRef.current.value = '';
        }
    };

    const formatTime = (time: number) => {
        const minutes = Math.floor(time / 60);
        const seconds = Math.floor(time % 60);
        return `${minutes}:${seconds.toString().padStart(2, '0')}`;
    };

    const parseTimestamp = (ts: string) => {
        // Simple parser for "MM:SS" or "MM:SS - MM:SS" -> returns start seconds
        const start = ts.split('-')[0].trim();
        const parts = start.split(':');
        if (parts.length === 2) {
            return parseInt(parts[0]) * 60 + parseInt(parts[1]);
        }
        return 0;
    };

    const getSceneChangeTimes = (start: number, end: number, count: number) =>
        videoUrl ? sampleSceneChangeTimes(videoUrl, start, end, count) : Promise.resolve([] as number[]);

    const safeDuration = Math.max(0, Math.floor(videoDuration || 0));

    return (
        <div className="studio-workspace analysis-workspace flex h-full bg-panel text-fg overflow-hidden" onDragOver={e => e.preventDefault()} onDrop={handleFileDrop}>
            {/* Left Panel: Video & Upload */}
            <div className="w-1/2 flex flex-col p-6 border-r border-line">
                <h1 className="text-2xl font-bold mb-4 text-fg">
                    Neurocinematics Analysis
                </h1>

                {!videoUrl ? (
                    <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-line rounded-xl bg-card/50">
                        <BrainIcon className="w-14 h-14 mb-4 text-fg-subtle" />
                        <p className="text-xl text-fg-muted">Drag & Drop Video Here</p>
                        <p className="text-sm text-fg-subtle mt-2">Optional: Drop a script file (.txt) alongside.</p>
                        <input
                            type="file"
                            accept="video/*"
                            className="hidden"
                            ref={videoInputRef}
                            onChange={(e) => {
                                if (isAnalyzing) return;
                                if (e.target.files?.[0]) {
                                    updateVideoSource(e.target.files[0]);
                                }
                            }}
                            id="video-upload"
                        />
                        <label htmlFor="video-upload" className="mt-6 px-6 py-2 bg-action hover:cursor-pointer hover:brightness-110 rounded-full transition-colors">
                            Select File
                        </label>
                    </div>
                ) : (
                    <div className="flex flex-col h-full space-y-4">
                        <div className="relative aspect-video bg-black rounded-xl overflow-hidden shadow-2xl ring-1 ring-fg/10">
                            <video
                                ref={videoRef}
                                src={videoUrl}
                                className="w-full h-full object-contain"
                                controls
                                onLoadedMetadata={(e) => setVideoDuration(e.currentTarget.duration)}
                            />
                        </div>

                        <div className="flex items-center justify-between p-4 bg-card rounded-lg">
                            <div>
                                <h3 className="font-semibold text-lg">{videoFile?.name}</h3>
                                <p className="text-xs text-fg-muted">Duration: {formatTime(videoDuration)}</p>
                                {scriptText && <p className="text-xs text-success mt-1">✓ Script Context Loaded</p>}
                            </div>

                            <div className="flex flex-col items-end gap-2">
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={handleQuickAnalyze}
                                        disabled={isAnalyzing || !routes.quick.ready}
                                        title={routes.quick.ready ? `Runs on ${routes.quick.label}` : routes.quick.reason}
                                        className="px-4 py-2 text-sm font-semibold rounded-lg border border-accent/70 text-accent hover:bg-accent-fill/40 disabled:opacity-50"
                                    >
                                        Quick Scan
                                    </button>
                                    <button
                                        onClick={handleAnalyze}
                                        disabled={isAnalyzing || !routes.deep.ready}
                                        title={routes.deep.ready ? `Runs on ${routes.deep.label}` : routes.deep.reason}
                                        className="px-5 py-2 bg-gradient-to-r from-sky-500 to-cyan-500 rounded-lg font-bold hover:scale-105 transition-transform shadow-lg shadow-sky-900/50 disabled:opacity-50"
                                    >
                                        Deep Analysis
                                    </button>
                                </div>
                                <p className="text-[10px] text-fg-subtle text-right max-w-[220px]">
                                    Quick Scan uses sampled frames for speed. Deep Analysis uses the full video.
                                </p>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => videoInputRef.current?.click()}
                                        disabled={isAnalyzing}
                                        className="px-3 py-1 text-xs font-semibold rounded border border-line-strong text-fg hover:bg-raised disabled:opacity-50"
                                    >
                                        Replace
                                    </button>
                                    <button
                                        onClick={clearVideoSource}
                                        disabled={isAnalyzing}
                                        className="px-3 py-1 text-xs font-semibold rounded border border-danger/60 text-danger hover:bg-danger-fill/40 disabled:opacity-50"
                                    >
                                        Remove
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="bg-card rounded-lg p-4">
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs text-fg-muted uppercase tracking-widest">Quick Scan Frames</span>
                                <span className="text-xs text-fg-subtle">{quickFrameCount} frames</span>
                            </div>
                            <input
                                type="range"
                                min={4}
                                max={12}
                                step={1}
                                value={quickFrameCount}
                                onChange={(e) => setQuickFrameCount(Number(e.target.value))}
                                className="w-full accent-sky-500"
                            />
                            <p className="mt-2 text-[10px] text-fg-subtle">
                                Sampling is scene-change aware to catch visual shifts.
                            </p>

                            <div className="mt-3 flex items-center justify-between">
                                <span className="text-xs text-fg-muted uppercase tracking-widest" title={routes.deep.ready ? undefined : routes.deep.reason}>
                                    Auto Upgrade to Deep (also a paid run){routes.deep.ready ? '' : ' (needs Gemini)'}
                                </span>
                                <input
                                    type="checkbox"
                                    checked={autoUpgradeDeep && routes.deep.ready}
                                    disabled={isAnalyzing || !routes.deep.ready}
                                    onChange={(e) => setAutoUpgradeDeep(e.target.checked)}
                                    className="h-4 w-4 accent-sky-500 disabled:opacity-50"
                                />
                            </div>

                            <div className="mt-4 flex items-center justify-between">
                                <span className="text-xs text-fg-muted uppercase tracking-widest">Focus Time Range</span>
                                <input
                                    type="checkbox"
                                    checked={useRange}
                                    disabled={safeDuration === 0}
                                    onChange={(e) => {
                                        const next = e.target.checked;
                                        setUseRange(next);
                                        if (next) {
                                            setRangeStart(0);
                                            setRangeEnd(safeDuration);
                                        } else {
                                            setRangeStart(0);
                                            setRangeEnd(0);
                                        }
                                    }}
                                    className="h-4 w-4 accent-sky-500 disabled:opacity-50"
                                />
                            </div>
                            {useRange && (
                                <div className="mt-3 space-y-2">
                                    <div className="flex justify-between text-xs text-fg-muted">
                                        <span>Start: {formatTime(rangeStart)}</span>
                                        <span>End: {formatTime(rangeEnd || safeDuration)}</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={safeDuration}
                                        step={1}
                                        value={rangeStart}
                                        onChange={(e) => {
                                            const next = Number(e.target.value);
                                            const cap = rangeEnd || safeDuration;
                                            setRangeStart(Math.min(next, cap));
                                        }}
                                        className="w-full accent-sky-500"
                                    />
                                    <input
                                        type="range"
                                        min={0}
                                        max={safeDuration}
                                        step={1}
                                        value={rangeEnd || safeDuration}
                                        onChange={(e) => {
                                            const next = Number(e.target.value);
                                            setRangeEnd(Math.max(next, rangeStart));
                                        }}
                                        className="w-full accent-amber-400"
                                    />
                                    <p className="text-[10px] text-fg-subtle">
                                        Applies to Quick Scan and Deep Analysis.
                                    </p>
                                </div>
                            )}
                        </div>

                        <div className="bg-card rounded-lg p-4">
                            <div className="text-xs text-fg-muted uppercase tracking-widest mb-3">Analysis Models</div>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div>
                                    <label className="text-[10px] text-fg-subtle uppercase tracking-widest">Quick Scan</label>
                                    <input
                                        value={routes.quick.provider === 'local' ? routes.quick.model : routes.quick.provider === 'claude-code' ? 'Claude Code' : quickModelId}
                                        onChange={(e) => setQuickModelId(e.target.value)}
                                        disabled={routes.quick.provider === 'local' || routes.quick.provider === 'claude-code'}
                                        title={routes.quick.provider === 'local' ? 'Quick Scan uses the model chosen in Local AI.' : routes.quick.provider === 'claude-code' ? 'Quick Scan uses Claude Code, as chosen under Settings, AI providers, Models.' : undefined}
                                        className="mt-1 w-full bg-panel/60 border border-line rounded px-2 py-1 text-xs text-fg disabled:opacity-60"
                                        placeholder="gemini-3.8-flash"
                                    />
                                    {routeLine(routes.quick)}
                                </div>
                                <div>
                                    <label className="text-[10px] text-fg-subtle uppercase tracking-widest">Deep Analysis</label>
                                    <input
                                        value={deepModelId}
                                        onChange={(e) => setDeepModelId(e.target.value)}
                                        className="mt-1 w-full bg-panel/60 border border-line rounded px-2 py-1 text-xs text-fg"
                                        placeholder="gemini-3.1-pro-preview"
                                    />
                                    {routeLine(routes.deep)}
                                </div>
                                <div>
                                    <label className="text-[10px] text-fg-subtle uppercase tracking-widest">Audio Pass</label>
                                    <input
                                        value={audioModelId}
                                        onChange={(e) => setAudioModelId(e.target.value)}
                                        className="mt-1 w-full bg-panel/60 border border-line rounded px-2 py-1 text-xs text-fg"
                                        placeholder="gemini-3.8-flash"
                                    />
                                    {routeLine(routes.audio)}
                                </div>
                            </div>
                            <p className="mt-2 text-[10px] text-fg-subtle">
                                The model ids are used when a pass runs on Gemini. Quick Scan and Audience Fit can also run on a local model; Deep Analysis and the Audio Pass need Gemini, because they send video or audio.
                            </p>
                            {routes.quick.warning && <p className="mt-1 text-[10px] analysis-route--blocked">{routes.quick.warning}</p>}
                        </div>

                        {/* Script Text Area (Editable) */}
                        <div className="flex-1 bg-card rounded-lg p-4 overflow-auto">
                            <label className="text-xs text-fg-subtle font-bold uppercase tracking-wider mb-2 block">Context / Script</label>
                            <textarea
                                value={scriptText}
                                onChange={(e) => setScriptText(e.target.value)}
                                placeholder="Paste script or story context here to enhance analysis..."
                                className="w-full h-full bg-transparent resize-none focus:outline-none text-sm text-fg-muted font-mono"
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* Right Panel: Results */}
            <div className="w-1/2 flex flex-col p-6 bg-panel/50">
                {blockedRoutes.length > 0 && (
                    <div className="analysis-note mb-4" role="status">
                        <p className="font-semibold">
                            {nothingConnected ? 'No AI model is connected for Analysis yet.' : 'Some passes are not available with what is connected.'}
                        </p>
                        {nothingConnected ? (
                            <p className="mt-1">Add a Gemini API key in Settings to use every pass, or choose a local vision model in Local AI to run Quick Scan and Audience Fit on this computer. Nothing is sent until one is connected.</p>
                        ) : (
                            <ul className="mt-1 space-y-1">
                                {blockedRoutes.map((route) => (
                                    <li key={route.pass}><span className="font-semibold">{ANALYSIS_PASS_LABELS[route.pass]}:</span> {route.reason}</li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
                <div className="bg-card rounded-lg p-4 border border-line">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-sm font-bold uppercase tracking-widest text-fg-muted">Audio Quick Pass</h3>
                            <p className="text-[10px] text-fg-subtle">Psychoacoustics review without video upload.</p>
                        </div>
                        <button
                            onClick={handleAudioAnalyze}
                            disabled={!audioFile || isAudioAnalyzing || !routes.audio.ready}
                            title={routes.audio.ready ? `Runs on ${routes.audio.label}` : routes.audio.reason}
                            className="px-3 py-1 text-xs font-semibold rounded border border-success/60 text-success hover:bg-success/30 disabled:opacity-50"
                        >
                            {isAudioAnalyzing ? 'Analyzing...' : 'Analyze Audio'}
                        </button>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                        <input
                            type="file"
                            accept="audio/*"
                            className="hidden"
                            ref={audioInputRef}
                            onChange={(e) => {
                                const nextFile = e.target.files?.[0] || null;
                                setAudioFile(nextFile);
                                if (nextFile) {
                                    setAudioResult(null);
                                    setAudioError(null);
                                }
                            }}
                        />
                        <button
                            onClick={() => audioInputRef.current?.click()}
                            className="px-3 py-1 text-xs font-semibold rounded border border-line-strong text-fg hover:bg-raised"
                        >
                            Upload Audio
                        </button>
                        {audioFile ? (
                            <span className="text-xs text-success">{audioFile.name}</span>
                        ) : (
                            <span className="text-xs text-fg-subtle">No audio selected</span>
                        )}
                        {audioFile && (
                            <button
                                onClick={clearAudioSource}
                                className="px-2 py-1 text-[10px] font-semibold rounded border border-danger/60 text-danger hover:bg-danger-fill/40"
                            >
                                Remove
                            </button>
                        )}
                    </div>
                </div>


                {/* Target Audience Section */}
                <div className="bg-card rounded-lg p-4 border border-line mt-4">
                    <h3 className="text-sm font-bold uppercase tracking-widest text-fg-muted mb-2">Target Audience Fit</h3>
                    <textarea
                        className="w-full bg-panel/50 border border-line-strong rounded p-2 text-xs text-fg mb-2"
                        placeholder="Describe your target audience (e.g. Gen Z Gamers, Corporate Executives)..."
                        rows={2}
                        value={targetAudience}
                        onChange={(e) => setTargetAudience(e.target.value)}
                    />
                    <button
                        onClick={handleAudienceAnalyze}
                        disabled={isAudienceAnalyzing || !scriptText || !targetAudience || !routes.audience.ready}
                        title={routes.audience.ready ? `Runs on ${routes.audience.label}` : routes.audience.reason}
                        className="w-full px-3 py-2 text-xs font-semibold rounded bg-action text-white hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                        {isAudienceAnalyzing ? 'Analyzing Fit...' : 'Analyze Audience Fit'}
                    </button>
                    {routeLine(routes.audience)}
                    {audienceError && (
                        <div className="mt-2 bg-danger/30 border border-danger/60 rounded-lg px-3 py-2 text-xs text-danger">
                            Audience analysis error: {audienceError}
                        </div>
                    )}

                    {audienceAnalysis && (
                        <div className="mt-3 p-3 bg-panel/80 rounded border border-line-strong text-fg-muted text-xs whitespace-pre-wrap max-h-60 overflow-y-auto">
                            {audienceAnalysis}
                        </div>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto mt-4">
                    {(analysisError || audioError) && (
                        <div className="mb-4 space-y-2">
                            {analysisError && (
                                <div className="bg-danger/30 border border-danger/60 rounded-lg px-3 py-2 text-xs text-danger">
                                    Video analysis error: {analysisError}
                                </div>
                            )}
                            {audioError && (
                                <div className="bg-danger/30 border border-danger/60 rounded-lg px-3 py-2 text-xs text-danger">
                                    Audio analysis error: {audioError}
                                </div>
                            )}
                        </div>
                    )}
                    {isDeepUpgrading && (
                        <div className="mb-4 flex items-center justify-between bg-card/70 border border-line rounded-lg px-3 py-2 text-xs text-fg-muted">
                            <span>Upgrading to Deep Analysis in the background...</span>
                            <button
                                onClick={cancelDeepUpgrade}
                                className="px-2 py-1 rounded border border-line-strong text-fg hover:bg-raised"
                            >
                                Cancel
                            </button>
                        </div>
                    )}
                    {isAnalyzing && analysisResult && (
                        <div className="mb-4 flex items-center justify-between bg-card/70 border border-line rounded-lg px-3 py-2 text-xs text-fg-muted">
                            <span>{loadingMessage}</span>
                        </div>
                    )}
                    {isAnalyzing && !analysisResult ? (
                        <div className="flex-1 flex flex-col items-center justify-center space-y-6">
                            <div className="w-16 h-16 border-4 border-accent border-t-transparent rounded-full animate-spin"></div>
                            <p className="text-xl font-light text-accent animate-pulse">{loadingMessage}</p>
                        </div>
                    ) : (analysisResult || audioResult) ? (
                        <div className="space-y-8 animate-in fade-in duration-500">
                            {analysisMode && (
                                <div className="text-[10px] uppercase tracking-widest text-fg-subtle">
                                    {analysisMode === 'quick' ? 'Quick Scan (sampled frames)' : 'Deep Analysis (full video)'}
                                </div>
                            )}

                            {analysisResult?.missingFields && analysisResult.missingFields.length > 0 && (
                                <div className="analysis-note" role="status">
                                    Partial result. The model left out: {analysisResult.missingFields.join(', ')}. A stronger model usually fills these in.
                                </div>
                            )}

                            {analysisResult && (
                                <div className="bg-card p-4 rounded-xl border border-line">
                                    <h4 className="text-accent text-sm font-bold uppercase mb-2">How This Analysis Works</h4>
                                    <p className="text-sm text-fg-muted whitespace-pre-wrap">{analysisResult.analysisProcess}</p>
                                </div>
                            )}

                            {audioResult && (
                                <div className="bg-card p-4 rounded-xl border border-line">
                                    <h4 className="text-success text-sm font-bold uppercase mb-2">Audio Quick Pass</h4>
                                    <p className="text-sm text-fg-muted mb-3">{audioResult.overall}</p>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-fg-muted">
                                        <p><span className="text-success">Psychoacoustics:</span> {audioResult.psychoacoustics}</p>
                                        <p><span className="text-success">Mix Notes:</span> {audioResult.mixNotes}</p>
                                        <p><span className="text-success">Emotional Arc:</span> {audioResult.emotionalArc}</p>
                                    </div>
                                    {(audioResult.issues.length > 0 || audioResult.suggestions.length > 0) && (
                                        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-fg-muted">
                                            {audioResult.issues.length > 0 && (
                                                <div>
                                                    <h5 className="text-danger font-semibold mb-1">Issues</h5>
                                                    <ul className="list-disc list-inside space-y-1 text-fg-muted">
                                                        {audioResult.issues.map((item, idx) => (
                                                            <li key={`issue-${idx}`}>{item}</li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                            {audioResult.suggestions.length > 0 && (
                                                <div>
                                                    <h5 className="text-success font-semibold mb-1">Suggestions</h5>
                                                    <ul className="list-disc list-inside space-y-1 text-fg-muted">
                                                        {audioResult.suggestions.map((item, idx) => (
                                                            <li key={`suggest-${idx}`}>{item}</li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                    {audioResult.segments.length > 0 && (
                                        <div className="mt-4 space-y-3">
                                            {audioResult.segments.map((segment, idx) => (
                                                <div key={`seg-${idx}`} className="bg-panel/60 border border-line rounded-lg p-3">
                                                    <div className="flex justify-between items-center mb-2">
                                                        <span className="text-[10px] uppercase tracking-widest text-success">{segment.timestamp}</span>
                                                        <span className="text-[10px] text-fg-subtle">Segment</span>
                                                    </div>
                                                    <p className="text-xs text-fg-muted">{segment.observation}</p>
                                                    <p className="text-xs text-success mt-2">{segment.improvementSuggestion}</p>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {analysisResult && (
                                <>
                                    {/* Overall Feedback */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                        <div className="bg-card p-4 rounded-xl border border-line">
                                            <h4 className="text-accent text-sm font-bold uppercase mb-2">Neurocinematics</h4>
                                            <p className="text-sm text-fg-muted">{analysisResult.overallFeedback.neurocinematics}</p>
                                        </div>
                                        <div className="bg-card p-4 rounded-xl border border-line">
                                            <h4 className="text-warn text-sm font-bold uppercase mb-2">Kuleshov Effect</h4>
                                            <p className="text-sm text-fg-muted">{analysisResult.overallFeedback.kuleshovEffect}</p>
                                        </div>
                                        <div className="bg-card p-4 rounded-xl border border-line">
                                            <h4 className="text-accent text-sm font-bold uppercase mb-2">Cognitive Load</h4>
                                            <p className="text-sm text-fg-muted">{analysisResult.overallFeedback.cognitivePsychology}</p>
                                        </div>
                                        <div className="bg-card p-4 rounded-xl border border-line">
                                            <h4 className="text-warn text-sm font-bold uppercase mb-2">Sound Design</h4>
                                            <p className="text-sm text-fg-muted">{analysisResult.overallFeedback.soundDesign}</p>
                                        </div>
                                        <div className="bg-card p-4 rounded-xl border border-line">
                                            <h4 className="text-success text-sm font-bold uppercase mb-2">Deliberate Practice</h4>
                                            <p className="text-sm text-fg-muted">{analysisResult.overallFeedback.deliberatePractice}</p>
                                        </div>
                                    </div>

                                    {/* Scene Breakdown */}
                                    <div>
                                        <h3 className="text-xl font-bold mb-4 border-b border-line pb-2">Scene Analysis</h3>
                                        <div className="space-y-4">
                                            {analysisResult.scenes.map((scene, idx) => (
                                                <div
                                                    key={idx}
                                                    className="group bg-card hover:bg-raised border border-line rounded-xl p-4 transition-all hover:border-accent/50 cursor-pointer"
                                                    onClick={() => {
                                                        if (videoRef.current) {
                                                            videoRef.current.currentTime = parseTimestamp(scene.timestamp);
                                                            videoRef.current.play();
                                                        }
                                                    }}
                                                >
                                                    <div className="flex justify-between items-start mb-2">
                                                        <span className="bg-panel text-accent px-2 py-1 rounded text-xs font-mono">{scene.timestamp}</span>
                                                        <span className="text-xs text-fg-subtle uppercase tracking-widest">{scene.scientificPrinciple}</span>
                                                    </div>
                                                    <h4 className="font-semibold text-lg text-fg mb-1">{scene.description}</h4>
                                                    <div className="text-sm text-fg-muted space-y-2">
                                                        <p><span className="text-accent">Visual:</span> {scene.visualFeedback}</p>
                                                        <p><span className="text-warn">Sound:</span> {scene.soundFeedback}</p>
                                                    </div>
                                                    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-fg-muted">
                                                        <p><span className="text-accent">Mirror Neurons:</span> {scene.mirrorNeurons}</p>
                                                        <p><span className="text-accent">Event Segmentation:</span> {scene.eventSegmentation}</p>
                                                        <p><span className="text-warn">Kuleshov Effect:</span> {scene.kuleshovEffect}</p>
                                                        <p><span className="text-accent">Cognitive Psychology:</span> {scene.cognitivePsychology}</p>
                                                        <p><span className="text-warn">Psychoacoustics:</span> {scene.psychoacoustics}</p>
                                                        <p><span className="text-success">Deliberate Practice:</span> {scene.deliberatePractice}</p>
                                                    </div>
                                                    <div className="mt-3 p-3 bg-success/20 border border-success/50 rounded-lg">
                                                        <p className="text-sm text-success"><span className="font-bold">Recommendation:</span> {scene.improvementSuggestion}</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    ) : (
                        <div className="analysis-workspace__empty flex-1 flex flex-col items-center justify-center text-fg-subtle">
                            <p>Upload a video or audio to start analysis.</p>
                        </div>
                    )}
                </div>
            </div>
        </div >
    );
};

type AnalysisTab = 'reaction' | 'image' | 'master' | 'breakdown' | 'pace';
const ANALYSIS_TABS: Array<{ id: AnalysisTab; label: string; note: string }> = [
    { id: 'reaction', label: 'Viewer reaction', note: 'How viewers will react (Quick Scan, Deep Analysis, audio, audience)' },
    { id: 'image', label: 'Image to prompt', note: 'One generation prompt for each picture, as a table' },
    { id: 'master', label: 'Video master prompt', note: 'One structured prompt from a few frames of a video' },
    { id: 'breakdown', label: 'Video breakdown', note: 'A shot list from the cuts of a video' },
    { id: 'pace', label: 'Compare pace', note: 'Shot length, talking time, hook and ending of videos beside your episode' },
];

/**
 * The Analysis page: the viewer-reaction analysis it always had, and more tools on tabs (APP-158): bulk image to prompt,
 * video master prompt and video breakdown. A tab that was opened stays mounted while another is shown, so a run in progress
 * (or the table of a finished one) is not lost when the user looks at another tab.
 */
const AnalysisWorkspace: React.FC<AnalysisWorkspaceTabsProps> = ({ onOpenBulkQueue, onOpenSettings, projectLink, ...reactionProps }) => {
    const [tab, setTab] = useState<AnalysisTab>('reaction');
    const [opened, setOpened] = useState<AnalysisTab[]>(['reaction']);
    const choose = (next: AnalysisTab) => { setTab(next); setOpened((previous) => (previous.includes(next) ? previous : [...previous, next])); };
    const pane = (id: AnalysisTab, content: React.ReactNode) => (opened.includes(id) ? (
        <div key={id} hidden={tab !== id} className="h-full" role="tabpanel" id={`analysis-panel-${id}`} aria-labelledby={`analysis-tab-${id}`}>{content}</div>
    ) : null);
    return (
        <div className="studio-workspace analysis-tabs flex flex-col h-full bg-panel text-fg overflow-hidden">
            <div role="tablist" aria-label="Analysis tools" className="flex flex-wrap gap-1 border-b border-line px-4 pt-2 shrink-0">
                {ANALYSIS_TABS.map((entry) => (
                    <button
                        key={entry.id}
                        type="button"
                        role="tab"
                        id={`analysis-tab-${entry.id}`}
                        aria-selected={tab === entry.id}
                        aria-controls={`analysis-panel-${entry.id}`}
                        title={entry.note}
                        onClick={() => choose(entry.id)}
                        className={`px-4 py-2 text-xs font-semibold rounded-t-lg border border-b-0 ${tab === entry.id ? 'bg-card text-fg border-line' : 'text-fg-muted border-transparent hover:text-fg hover:bg-raised'}`}
                    >
                        {entry.label}
                    </button>
                ))}
            </div>
            <div className="flex-1 min-h-0 relative">
                {pane('reaction', <ViewerReactionAnalysis {...reactionProps} />)}
                {pane('image', <ImageToPromptTool onOpenBulkQueue={onOpenBulkQueue} onOpenSettings={onOpenSettings} />)}
                {pane('master', <VideoMasterPromptTool onOpenBulkQueue={onOpenBulkQueue} onOpenSettings={onOpenSettings} />)}
                {pane('breakdown', <VideoBreakdownTool projectLink={projectLink} onOpenSettings={onOpenSettings} />)}
                {pane('pace', <ComparePaceTool shots={projectLink?.shotPrompts} />)}
            </div>
        </div>
    );
};

export default AnalysisWorkspace;
