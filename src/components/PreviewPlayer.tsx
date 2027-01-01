import React, { useRef, useEffect, useImperativeHandle, forwardRef, useCallback, useMemo, useState, useContext } from 'react';
import { PlaybackResolutionContext } from '../workspaces/edit-pro/PlaybackResolutionContext';
import { MediaItem, TimelineClip, TimelineTrack } from '../types';
import { PlayIcon } from './icons';
import { isLocalPicture } from '../services/missingPicture';
import { BrandLogoOverlay } from './BrandLogoOverlay';
import { BrandClipPreview } from './BrandClipPreview';
import { useActiveBrandKit } from '../services/brandKitStore';
import { FX_PREVIEW_UPDATED_EVENT } from '../fx/preview';
import { createCompositorScratch, drawFrame, type CompositorScratch } from '../playback/compositor';
import { FrameMeter, type FrameMeterSnapshot } from '../playback/frameMeter';
import { exrPreviewUrl, exrUrlOf, isExrMedia } from '../media/exr/exrLoader';
import { RenderCacheContext } from '../playback/RenderCacheContext';
import { cachedSegmentAt } from '../playback/renderSegments';
import { buildSequenceSegments } from '../playback/sequenceSegments';
import { frameSeekTime } from '../utils/frameRate';
import { getActiveFrameRate, timelineFps } from '../utils/timecode';

export interface PreviewPlayerHandle {
    getCanvas: () => HTMLCanvasElement | null;
    getAudioContext: () => AudioContext | null;
}

interface PreviewPlayerProps {
    timelineClips: TimelineClip[];
    timelineTracks: TimelineTrack[];
    mediaItems: MediaItem[];
    playheadPosition: number;
    isPlaying?: boolean;
    onTogglePlayback?: () => void;
    canvasWidth?: number;
    canvasHeight?: number;
    aspectClassName?: string;
    aspectStyle?: React.CSSProperties;
    showControls?: boolean;
    /** Show the open project's brand kit logos over the frame, as the export will burn them in. */
    showBrandKit?: boolean;
    /** Hide on-canvas title-safe guides (used when recording or snapshotting the canvas; APP-1215). */
    hideGuides?: boolean;
}


/**
 * Lets go of the media an off-screen element holds. An element that is only dropped from a map keeps its network load and its
 * decoded frames until the next garbage collection, which can be much later (APP-925: a project of 212 clips, 160 pictures and 47
 * sounds held 0.4 to 0.6 GB of page memory for every editor page that was visited quickly).
 */
const releaseMediaElement = (element: HTMLVideoElement | HTMLImageElement | HTMLAudioElement) => {
    if (element instanceof HTMLMediaElement) {
        element.pause();
        element.removeAttribute('src');
        element.load();
    } else {
        element.removeAttribute('src');
    }
};

const PreviewPlayer = forwardRef<PreviewPlayerHandle, PreviewPlayerProps>(({
    timelineClips,
    timelineTracks,
    mediaItems,
    playheadPosition,
    isPlaying = false,
    onTogglePlayback,
    canvasWidth = 1280,
    canvasHeight = 720,
    aspectClassName = 'aspect-video',
    aspectStyle,
    showControls = true,
    showBrandKit = true,
    hideGuides = false,
}, ref) => {
    const brandKit = useActiveBrandKit();
    const canvasRef = useRef<HTMLCanvasElement>(null);
    // Monitor playback resolution (Voll/½/¼) caps the FX preview size; undefined = default.
    // While paused or scrubbing the separate pause resolution applies (fxMaxDimensionPaused).
    const { fxMaxDimension, fxMaxDimensionPaused } = useContext(PlaybackResolutionContext);
    const fxMaxDimensionRef = useRef(fxMaxDimension);
    fxMaxDimensionRef.current = isPlaying ? fxMaxDimension : fxMaxDimensionPaused;
    // Render cache (plan 89): a section that has a rendered file plays from the file instead of being drawn live. Sound stays live.
    const renderCache = useContext(RenderCacheContext);
    const renderCacheRef = useRef(renderCache);
    renderCacheRef.current = renderCache;
    const cacheVideosRef = useRef<Map<string, HTMLVideoElement>>(new Map());
    /** When each rendered file was last marked as in use (APP-906): the 7-day age prune looks at the file's date. */
    const cacheTouchedRef = useRef<Map<string, number>>(new Map());
    const cacheSegments = useMemo(
        () => (renderCache.enabled && renderCache.urls.size > 0
            ? buildSequenceSegments(timelineClips, timelineTracks, mediaItems, canvasWidth, canvasHeight, getActiveFrameRate().fps)
            : []),
        [renderCache.enabled, renderCache.urls, timelineClips, timelineTracks, mediaItems, canvasWidth, canvasHeight],
    );
    const cacheSegmentsRef = useRef(cacheSegments);
    cacheSegmentsRef.current = cacheSegments;
    const audioContextRef = useRef<AudioContext | null>(null);
    const mediaElementsRef = useRef<Map<string, HTMLVideoElement | HTMLImageElement | HTMLAudioElement>>(new Map());
    const mediaMapRef = useRef<Map<string, MediaItem>>(new Map());
    const trackMapRef = useRef<Map<string, TimelineTrack>>(new Map());
    const trackIndexMapRef = useRef<Map<string, number>>(new Map());
    const requestRef = useRef<number | null>(null);
    // Canvases and helpers the drawing code keeps between frames; the drawing itself lives in src/playback/compositor.ts.
    const scratchRef = useRef<CompositorScratch | null>(null);
    const playheadRef = useRef(playheadPosition);
    // Dropped-frame meter (UP-019): counts the sequence frames playback skipped, shown on the monitor while playing.
    const frameMeterRef = useRef<FrameMeter>(new FrameMeter(timelineFps()));
    const [meter, setMeter] = useState<FrameMeterSnapshot | null>(null);
    const [frameRevision, setFrameRevision] = useState(0);
    const [failedUrls, setFailedUrls] = useState<string[]>([]);
    const markFailed = useCallback((url: string) => {
        if (isLocalPicture(url)) setFailedUrls((prev) => prev.includes(url) ? prev : [...prev, url]);
    }, []);
    const requestRedraw = useCallback(() => {
        setFrameRevision((prev) => prev + 1);
    }, []);

    // Initialize Audio Context
    useEffect(() => {
        if (!audioContextRef.current) {
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        // Resume audio context if suspended (often happens on autoplay policies)
        if (isPlaying && audioContextRef.current?.state === 'suspended') {
            audioContextRef.current.resume();
        }
        return () => {
            // Don't close in effect cleanup if we want persistent audio, but for this component lifecycle, maybe ok.
            // Keeping it open for performance in this specific app structure.
        }
    }, [isPlaying]);

    // Expose canvas and audio context via ref for export
    useImperativeHandle(ref, () => ({
        getCanvas: () => canvasRef.current,
        getAudioContext: () => audioContextRef.current
    }));

    // The media that a clip of the timeline uses: only these are drawn or played (the compositor reads elements by clip.mediaId).
    const usedMediaIds = useMemo(() => {
        const ids = new Set<string>();
        timelineClips.forEach((clip) => { if (clip.mediaId) ids.add(clip.mediaId); });
        return ids;
    }, [timelineClips]);

    // Load Media Assets into Elements
    useEffect(() => {
        const map = new Map<string, MediaItem>();
        mediaItems.forEach(item => map.set(item.id, item));
        mediaMapRef.current = map;
        // Elements of media that no clip uses any more (or that left the project) are released.
        mediaElementsRef.current.forEach((element, id) => {
            if (usedMediaIds.has(id) && map.has(id)) return;
            releaseMediaElement(element);
            mediaElementsRef.current.delete(id);
        });
        mediaItems.forEach(item => {
            if (!usedMediaIds.has(item.id)) return;
            // A media item whose url changed (e.g. a proxy replaced the original ProRes file)
            // needs a fresh element, otherwise the viewer keeps the old, undecodable source.
            const existing = mediaElementsRef.current.get(item.id) as (HTMLElement & { dataset: DOMStringMap }) | undefined;
            if (existing && existing.dataset?.sourceUrl !== undefined && existing.dataset.sourceUrl !== item.url) {
                if (existing instanceof HTMLMediaElement) { existing.pause(); existing.removeAttribute('src'); existing.load(); }
                mediaElementsRef.current.delete(item.id);
            }
            if (!mediaElementsRef.current.has(item.id)) {
                if (item.type === 'video') {
                    const vid = document.createElement('video');
                    vid.src = item.url;
                    vid.crossOrigin = "anonymous";
                    vid.muted = false; // We control volume manually
                    vid.preload = 'auto';
                    vid.playsInline = true;
                    const onVideoReady = () => requestRedraw();
                    vid.addEventListener('loadedmetadata', onVideoReady);
                    vid.addEventListener('loadeddata', onVideoReady);
                    vid.addEventListener('canplay', onVideoReady);
                    vid.addEventListener('seeked', onVideoReady);
                    vid.dataset.sourceUrl = item.url;
                    vid.addEventListener('error', () => markFailed(item.url));
                    mediaElementsRef.current.set(item.id, vid);
                } else if (item.type === 'image') {
                    const img = new Image();
                    img.crossOrigin = "anonymous";
                    if (isExrMedia(item)) {
                        // OpenEXR: the browser cannot decode it, show the sRGB preview.
                        exrPreviewUrl(exrUrlOf(item)).then((url) => { img.src = url; }, () => { markFailed(item.url); requestRedraw(); });
                    } else {
                        img.src = item.url;
                    }
                    img.onload = () => requestRedraw();
                    img.onerror = () => { markFailed(item.url); requestRedraw(); };
                    img.dataset.sourceUrl = item.url;
                    mediaElementsRef.current.set(item.id, img);
                } else if (item.type === 'audio') {
                    const aud = new Audio(item.url);
                    aud.crossOrigin = "anonymous";
                    aud.addEventListener('canplay', () => requestRedraw());
                    aud.dataset.sourceUrl = item.url;
                    mediaElementsRef.current.set(item.id, aud);
                }
            }
        });
    }, [mediaItems, usedMediaIds, requestRedraw]);

    // Leaving the page lets go of every element at once.
    useEffect(() => {
        const elements = mediaElementsRef.current;
        return () => {
            elements.forEach((element) => releaseMediaElement(element));
            elements.clear();
        };
    }, []);

    useEffect(() => {
        const map = new Map<string, TimelineTrack>();
        const indexMap = new Map<string, number>();
        timelineTracks.forEach((track, index) => {
            map.set(track.id, track);
            indexMap.set(track.id, index);
        });
        trackMapRef.current = map;
        trackIndexMapRef.current = indexMap;
    }, [timelineTracks]);

    useEffect(() => {
        playheadRef.current = playheadPosition;
    }, [playheadPosition]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        const ms = Math.floor((seconds % 1) * 100);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}:${ms.toString().padStart(2, '0')}`;
    };

    // Let go of a rendered file as soon as it is not on the list any more (the cache was cleared or the section changed), so it can be deleted.
    useEffect(() => {
        cacheVideosRef.current.forEach((video, key) => {
            if (renderCache.enabled && renderCache.urls.get(key) === video.dataset.sourceUrl) return;
            video.pause();
            video.removeAttribute('src');
            video.load();
            cacheVideosRef.current.delete(key);
        });
    }, [renderCache]);
    useEffect(() => () => {
        cacheVideosRef.current.forEach((video) => { video.pause(); video.removeAttribute('src'); video.load(); });
        cacheVideosRef.current.clear();
    }, []);

    /** Draws the playhead's frame from the rendered file of its section. False when there is none or it is not ready (the frame is then drawn live). */
    const drawFromCache = (canvas: HTMLCanvasElement): boolean => {
        const cache = renderCacheRef.current;
        if (!cache.enabled || cache.urls.size === 0) return false;
        const playhead = playheadRef.current;
        const segment = cachedSegmentAt(cacheSegmentsRef.current, playhead, new Set(cache.urls.keys()));
        const url = segment ? cache.urls.get(segment.key) : undefined;
        if (!segment || !url) return false;
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;
        // The file is in use: its date moves to now (at most once an hour per file), so the 7-day prune never takes a section being played (APP-906).
        const lastTouch = cacheTouchedRef.current.get(segment.key) ?? 0;
        if (Date.now() - lastTouch > 60 * 60 * 1000) {
            cacheTouchedRef.current.set(segment.key, Date.now());
            void window.electron?.playbackCache?.touch?.([segment.key]);
        }
        let video = cacheVideosRef.current.get(segment.key);
        if (!video) {
            video = document.createElement('video');
            video.muted = true;
            video.preload = 'auto';
            video.playsInline = true;
            video.crossOrigin = 'anonymous';
            video.src = url;
            const redraw = () => requestRedraw();
            video.addEventListener('loadeddata', redraw);
            video.addEventListener('seeked', redraw);
            video.dataset.sourceUrl = url;
            cacheVideosRef.current.set(segment.key, video);
            // A few files are kept ready; the ones not used for a while are let go.
            if (cacheVideosRef.current.size > 6) {
                const oldest = cacheVideosRef.current.keys().next().value as string;
                const old = cacheVideosRef.current.get(oldest);
                if (old && oldest !== segment.key) { old.pause(); old.removeAttribute('src'); old.load(); cacheVideosRef.current.delete(oldest); }
            }
        }
        const local = Math.max(0, playhead - segment.start);
        const seekTime = isPlaying ? local : frameSeekTime(local, getActiveFrameRate().fps);
        const drift = Math.abs(video.currentTime - seekTime);
        if ((isPlaying && drift > 0.3) || (!isPlaying && drift > 0.02)) {
            try { video.currentTime = seekTime; } catch { /* not ready yet */ }
        }
        if (isPlaying && video.paused) video.play().catch(() => { });
        else if (!isPlaying && !video.paused) video.pause();
        if (video.readyState < 2 || video.seeking) return false;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        return true;
    };

    const draw = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        if (!scratchRef.current) scratchRef.current = createCompositorScratch();
        const fromCache = drawFromCache(canvas);
        if (canvas.dataset.pictureSource !== (fromCache ? 'cache' : 'live')) canvas.dataset.pictureSource = fromCache ? 'cache' : 'live';
        drawFrame({
            canvas,
            playhead: playheadRef.current,
            isPlaying,
            clips: timelineClips,
            trackMap: trackMapRef.current,
            trackIndexMap: trackIndexMapRef.current,
            mediaMap: mediaMapRef.current,
            elements: mediaElementsRef.current,
            fxMaxDimension: fxMaxDimensionRef.current,
            scratch: scratchRef.current,
            skipPicture: fromCache,
            hideGuides,
        });
    };

    // Redraw when an asynchronous (native OFX) effect frame arrives while paused.
    useEffect(() => {
        if (isPlaying) return;
        const handleFxFrame = () => draw();
        window.addEventListener(FX_PREVIEW_UPDATED_EVENT, handleFxFrame);
        return () => window.removeEventListener(FX_PREVIEW_UPDATED_EVENT, handleFxFrame);
    }, [isPlaying, draw]);

    // Animation Loop (only while playing)
    useEffect(() => {
        if (!isPlaying) {
            if (requestRef.current) {
                cancelAnimationFrame(requestRef.current);
                requestRef.current = null;
            }
            return;
        }

        let isActive = true;
        const frameMeter = frameMeterRef.current;
        frameMeter.sequenceFps = Math.max(1, getActiveFrameRate().fps);
        frameMeter.setPlaying(true);
        const readout = window.setInterval(() => setMeter(frameMeter.snapshot()), 500);
        const animate = () => {
            if (!isActive) return;
            const started = performance.now();
            draw();
            const finished = performance.now();
            frameMeter.record({ now: finished, playhead: playheadRef.current, drawMs: finished - started });
            requestRef.current = requestAnimationFrame(animate);
        };
        requestRef.current = requestAnimationFrame(animate);
        return () => {
            isActive = false;
            window.clearInterval(readout);
            frameMeter.setPlaying(false);
            if (requestRef.current) cancelAnimationFrame(requestRef.current);
        };
    }, [timelineClips, isPlaying, mediaItems]);

    // Draw a single frame when paused or scrubbing.
    useEffect(() => {
        if (isPlaying) return;
        draw();
    }, [isPlaying, playheadPosition, timelineClips, mediaItems, canvasWidth, canvasHeight, frameRevision]);

    // While paused, redraw periodically so freshly decoded video frames become visible immediately.
    useEffect(() => {
        if (isPlaying) return;
        const id = window.setInterval(() => draw(), 120);
        return () => window.clearInterval(id);
    }, [isPlaying, timelineClips, mediaItems, canvasWidth, canvasHeight, frameRevision]);

    // The canvas draws black for a file that is gone, so say why (APP-1095).
    const missingName = failedUrls.length ? mediaItems.find((item) => failedUrls.includes(item.url)
        && timelineClips.some((clip) => clip.mediaId === item.id && clip.start <= playheadPosition && playheadPosition < clip.end))?.name : undefined;

    const totalDuration = timelineClips.length > 0 ? Math.max(...timelineClips.map(c => c.end)) : 0;

    return (
        <div className="relative w-full h-full flex flex-col gap-2">
            <div className={`bg-black ${aspectClassName} rounded-lg flex items-center justify-center w-full h-full border border-line relative overflow-hidden`} style={aspectStyle}>
                <canvas
                    ref={canvasRef}
                    width={canvasWidth}
                    height={canvasHeight}
                    className="w-full h-full object-contain"
                />
                {showBrandKit && brandKit && <BrandLogoOverlay logos={brandKit.logos} frameWidth={canvasWidth} frameHeight={canvasHeight} />}
                {showBrandKit && brandKit && <BrandClipPreview kit={brandKit} />}
                {missingName && (
                    <div role="status" className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-black/70 px-3 py-1 text-xs text-fg-on-media" data-automation-id="pp.preview.missing">
                        File missing: {missingName}
                    </div>
                )}
                {isPlaying && meter && meter.shownFrames > 0 && (
                    <button
                        type="button"
                        className={`absolute right-2 top-2 rounded px-1.5 py-0.5 font-mono text-[10px] ${meter.droppedPercent <= 0.5 ? 'bg-black/80 text-green-300' : meter.droppedPercent <= 5 ? 'bg-black/80 text-yellow-300' : 'bg-danger/80 text-white'}`}
                        title={`Playback: ${meter.displayFps} of ${meter.sequenceFps} frames per second (${meter.realtimeFactor}x), ${meter.droppedFrames} skipped frames (${meter.droppedPercent} %), drawing on average ${meter.avgDrawMs} ms, at most ${meter.maxDrawMs} ms. Click to reset.`}
                        onClick={() => { frameMeterRef.current.reset(); setMeter(frameMeterRef.current.snapshot()); }}
                        data-automation-id="pp.program.droppedFrames"
                    >
                        {meter.displayFps} fps · {meter.droppedFrames} dropped
                    </button>
                )}
            </div>
            {showControls && (
                <div className="flex items-center justify-between bg-card/50 p-2 rounded-lg border border-line">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={onTogglePlayback}
                            className="w-8 h-8 bg-action hover:brightness-110 rounded-full flex items-center justify-center transition-transform transform active:scale-95"
                        >
                            {isPlaying ? (
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-fg" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            ) : (
                                <PlayIcon className="w-4 h-4 text-fg" />
                            )}
                        </button>
                        <div className="text-fg font-mono text-sm">
                            <span className="text-accent">{formatTime(playheadPosition)}</span>
                            <span className="text-fg-subtle mx-1">/</span>
                            <span className="text-fg-muted">{formatTime(totalDuration)}</span>
                        </div>
                    </div>
                    <div className="text-xs text-fg-subtle">
                        {timelineClips.length} Clips • Canvas Renderer
                    </div>
                </div>
            )}
        </div>
    );
});

export default PreviewPlayer;
