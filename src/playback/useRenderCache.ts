/**
 * Render cache for the Edit page (plan 89, stages 4 and 5): the sections of the timeline, which of them have a rendered file, the
 * queue that renders them, and the value the Program monitor reads. Desktop app only: in a browser `available` is false.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';
import { RenderCacheController, type RenderCacheSnapshot } from './renderCacheController';
import { renderSegmentToCache, type RenderSceneInput } from './renderCacheRunner';
import type { RenderCacheValue } from './RenderCacheContext';
import { segmentsInRange, type RenderSegment } from './renderSegments';
import { buildSequenceSegments } from './sequenceSegments';

export const RENDER_CACHE_ENABLED_KEY = 'avpe.playback.renderCache';

export type RenderCacheState = {
    available: boolean;
    enabled: boolean;
    setEnabled: (enabled: boolean) => void;
    segments: RenderSegment[];
    snapshot: RenderCacheSnapshot;
    /** What the Program monitor reads. */
    value: RenderCacheValue;
    /** Queues the sections that touch In to Out (all of them when no range is set). Returns how many were queued. */
    renderRange: (rangeIn: number | null, rangeOut: number | null) => number;
    /** Queues only the heavy sections. */
    renderHeavy: (rangeIn: number | null, rangeOut: number | null) => number;
    cancel: () => void;
    clear: () => Promise<number>;
    setLimitGigabytes: (gigabytes: number) => Promise<void>;
    refresh: () => Promise<void>;
    statusOf: (segment: RenderSegment) => ReturnType<RenderCacheController['status']>;
};

const readEnabled = (): boolean => {
    try { return window.localStorage?.getItem(RENDER_CACHE_ENABLED_KEY) !== 'off'; } catch { return true; }
};

const EMPTY_SNAPSHOT: RenderCacheSnapshot = {
    urls: new Map(), cachedKeys: new Set(), totalBytes: 0, limitBytes: 0, fileCount: 0, rendering: null, queued: 0, lastError: '', revision: 0,
};

export function useRenderCache(input: { clips: TimelineClip[]; tracks: TimelineTrack[]; media: MediaItem[]; width: number; height: number; fps: number }): RenderCacheState {
    const api = typeof window !== 'undefined' ? window.electron?.playbackCache : undefined;
    const [enabled, setEnabledState] = useState<boolean>(readEnabled);
    const [suspended, setSuspended] = useState(false);
    const setEnabled = useCallback((next: boolean) => {
        setEnabledState(next);
        try { window.localStorage?.setItem(RENDER_CACHE_ENABLED_KEY, next ? 'on' : 'off'); } catch { /* ignore */ }
    }, []);

    const segments = useMemo(
        () => (api ? buildSequenceSegments(input.clips, input.tracks, input.media, input.width, input.height, input.fps) : []),
        [api, input.clips, input.tracks, input.media, input.width, input.height, input.fps],
    );
    const segmentsRef = useRef(segments);
    segmentsRef.current = segments;
    const sceneRef = useRef<RenderSceneInput>({ clips: input.clips, tracks: input.tracks, media: input.media, width: input.width, height: input.height, fps: input.fps });
    sceneRef.current = { clips: input.clips, tracks: input.tracks, media: input.media, width: input.width, height: input.height, fps: input.fps };

    const controllerRef = useRef<RenderCacheController | null>(null);
    if (!controllerRef.current) {
        controllerRef.current = new RenderCacheController({
            cacheApi: api,
            currentSegments: () => segmentsRef.current,
            renderSection: (segment, signal, onProgress) => renderSegmentToCache({ api: window.electron!.playbackCache!.render, segment, scene: sceneRef.current, signal, onProgress }),
        });
    }
    const controller = controllerRef.current;
    const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, () => EMPTY_SNAPSHOT);
    useEffect(() => { void controller.refresh(); }, [controller]);
    useEffect(() => () => controller.cancel(), [controller]);

    // An edit that changes a section's content key strands its old cache file: no timeline state will ever match that key
    // again. Clean it up as soon as the edit is seen, rather than waiting for the 10 GB oldest-first limit to reach it.
    // Skipped on the first render (controller.refresh() has not read the folder yet, and nothing has been edited).
    const prunedOnce = useRef(false);
    useEffect(() => {
        if (!prunedOnce.current) { prunedOnce.current = true; return; }
        void controller.pruneStale(new Set(segments.map((segment) => segment.key)));
    }, [controller, segments]);

    const value = useMemo<RenderCacheValue>(
        () => ({ enabled: enabled && !suspended && Boolean(api), urls: snapshot.urls }),
        [enabled, suspended, api, snapshot.urls],
    );

    const renderRange = useCallback((rangeIn: number | null, rangeOut: number | null) => controller.enqueue(segmentsInRange(segmentsRef.current, rangeIn, rangeOut)), [controller]);
    const renderHeavy = useCallback((rangeIn: number | null, rangeOut: number | null) => controller.enqueue(segmentsInRange(segmentsRef.current, rangeIn, rangeOut).filter((segment) => segment.weight === 'heavy')), [controller]);
    const clear = useCallback(async () => {
        // The monitor lets go of the files first, otherwise Windows will not delete a file that is open.
        setSuspended(true);
        await new Promise((resolve) => window.setTimeout(resolve, 200));
        try { return await controller.clear(); } finally { setSuspended(false); }
    }, [controller]);

    return {
        available: Boolean(api),
        enabled,
        setEnabled,
        segments,
        snapshot,
        value,
        renderRange,
        renderHeavy,
        cancel: useCallback(() => controller.cancel(), [controller]),
        clear,
        setLimitGigabytes: useCallback((gigabytes: number) => controller.setLimitGigabytes(gigabytes), [controller]),
        refresh: useCallback(() => controller.refresh(), [controller]),
        statusOf: useCallback((segment: RenderSegment) => controller.status(segment), [controller]),
    };
}
