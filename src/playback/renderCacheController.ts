/**
 * Render cache, stages 4 and 5 (plan 89): the state behind the render bar and the playback menu.
 *
 * Knows which sections have a file, renders a queue of sections one after the other (cancel at any time), and clears the folder.
 * The drawing itself is passed in (`renderSection`), so the queue runs under node's test runner with a stand-in.
 */
import { encodeFilePath } from '../utils/fileUrl.ts';
import { segmentStatus, type RenderSegment, type SegmentStatus } from './renderSegments.ts';

export type CacheFileInfo = { key: string; bytes: number; mtimeMs: number };

export type PlaybackCacheListApi = {
    list: () => Promise<{ ok: boolean; dir?: string; files?: CacheFileInfo[]; totalBytes?: number; limitBytes?: number; error?: string }>;
    clear: () => Promise<{ ok: boolean; removed?: number; error?: string }>;
    setLimit?: (bytes: number) => Promise<{ ok: boolean; limitBytes?: number; removed?: string[]; error?: string }>;
    /** Deletes named files outright (not the 10 GB oldest-first eviction, which runs only on commit or a limit change). */
    remove?: (keys: string[]) => Promise<{ ok: boolean; removed?: number; error?: string }>;
};

export type RenderCacheSnapshot = {
    /** Files in the cache folder: key to file address. */
    urls: ReadonlyMap<string, string>;
    cachedKeys: ReadonlySet<string>;
    totalBytes: number;
    limitBytes: number;
    fileCount: number;
    /** Key of the section being rendered and how far it is. */
    rendering: { key: string; start: number; end: number; done: number; total: number } | null;
    queued: number;
    lastError: string;
    /** Bumps on every change; lets React see a new snapshot. */
    revision: number;
};

export type RenderOne = (segment: RenderSegment, signal: AbortSignal, onProgress: (done: number, total: number) => void) => Promise<unknown>;

/** The address of a cache file for a video element: file:///C:/dir/key.mp4. */
export function cacheFileUrl(dir: string, key: string): string {
    const normal = dir.replace(/\\/g, '/').replace(/\/+$/, '');
    const prefix = normal.startsWith('/') ? 'file://' : 'file:///';
    return `${prefix}${encodeFilePath(`${normal}/${key}.mp4`)}`;
}

export class RenderCacheController {
    private files = new Map<string, CacheFileInfo>();
    // Rebuilt only when the files change, so a progress update does not look like a new cache to the monitor.
    private urlMap: ReadonlyMap<string, string> = new Map();
    private keySet: ReadonlySet<string> = new Set();
    private dir = '';
    private totalBytes = 0;
    private limitBytes = 0;
    private queue: RenderSegment[] = [];
    private current: { segment: RenderSegment; abort: AbortController; done: number; total: number } | null = null;
    private lastError = '';
    private listeners = new Set<() => void>();
    private revision = 0;
    private snapshot: RenderCacheSnapshot;
    private running: Promise<void> | null = null;

    constructor(private readonly deps: {
        cacheApi: PlaybackCacheListApi | undefined;
        renderSection: RenderOne;
        /** The sections of the timeline as it is now; used to drop queued sections that an edit has made stale. */
        currentSegments: () => RenderSegment[];
    }) {
        this.snapshot = this.build();
    }

    get available(): boolean { return Boolean(this.deps.cacheApi); }

    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    };

    getSnapshot = (): RenderCacheSnapshot => this.snapshot;

    private build(): RenderCacheSnapshot {
        return {
            urls: this.urlMap,
            cachedKeys: this.keySet,
            totalBytes: this.totalBytes,
            limitBytes: this.limitBytes,
            fileCount: this.files.size,
            rendering: this.current ? { key: this.current.segment.key, start: this.current.segment.start, end: this.current.segment.end, done: this.current.done, total: this.current.total } : null,
            queued: this.queue.length,
            lastError: this.lastError,
            revision: this.revision,
        };
    }

    private emit(): void {
        this.revision += 1;
        this.snapshot = this.build();
        this.listeners.forEach((listener) => listener());
    }

    async refresh(): Promise<void> {
        const api = this.deps.cacheApi;
        if (!api) return;
        const result = await api.list();
        if (result.ok) {
            this.files = new Map((result.files ?? []).map((file) => [file.key, file] as const));
            this.dir = result.dir ?? this.dir;
            this.totalBytes = result.totalBytes ?? 0;
            this.limitBytes = result.limitBytes ?? 0;
            const same = this.keySet.size === this.files.size && Array.from(this.files.keys()).every((key) => this.keySet.has(key)) && this.urlMap.size === this.files.size;
            if (!same || this.urlMap.size === 0) {
                const urls = new Map<string, string>();
                this.files.forEach((_info, key) => urls.set(key, cacheFileUrl(this.dir, key)));
                this.urlMap = urls;
                this.keySet = new Set(this.files.keys());
            }
        } else {
            this.lastError = result.error ?? 'The render cache could not be read.';
        }
        this.emit();
    }

    status(segment: RenderSegment): SegmentStatus | 'rendering' | 'queued' {
        if (this.current?.segment.key === segment.key) return 'rendering';
        if (this.queue.some((entry) => entry.key === segment.key)) return 'queued';
        return segmentStatus(segment, new Set(this.files.keys()));
    }

    /** Queues sections that have no file yet and are not queued. Returns how many were added. */
    enqueue(segments: RenderSegment[]): number {
        let added = 0;
        for (const segment of segments) {
            if (this.files.has(segment.key)) continue;
            if (this.current?.segment.key === segment.key) continue;
            if (this.queue.some((entry) => entry.key === segment.key)) continue;
            this.queue.push(segment);
            added += 1;
        }
        if (added > 0) { this.lastError = ''; this.emit(); void this.run(); }
        return added;
    }

    private run(): Promise<void> {
        if (this.running) return this.running;
        this.running = (async () => {
            try {
                while (this.queue.length > 0) {
                    const segment = this.queue.shift()!;
                    // An edit since it was queued may have changed or removed the section; its old key can never be played again.
                    if (!this.deps.currentSegments().some((entry) => entry.key === segment.key)) continue;
                    const abort = new AbortController();
                    this.current = { segment, abort, done: 0, total: 1 };
                    this.emit();
                    try {
                        await this.deps.renderSection(segment, abort.signal, (done, total) => {
                            if (!this.current) return;
                            this.current.done = done;
                            this.current.total = total;
                            this.emit();
                        });
                    } catch (error) {
                        const cancelled = abort.signal.aborted || (error instanceof Error && error.name === 'RenderCancelled');
                        if (!cancelled) {
                            this.lastError = error instanceof Error ? error.message : String(error);
                            this.queue = [];
                        }
                    }
                    this.current = null;
                    await this.refresh();
                }
            } finally {
                this.current = null;
                this.running = null;
                this.emit();
            }
        })();
        return this.running;
    }

    /** Stops the section being rendered and empties the queue. */
    cancel(): void {
        this.queue = [];
        this.current?.abort.abort();
        this.emit();
    }

    /** Resolves when the queue is empty and nothing renders. */
    async idle(): Promise<void> {
        while (this.running) await this.running;
    }

    async clear(): Promise<number> {
        this.cancel();
        await this.idle();
        const api = this.deps.cacheApi;
        if (!api) return 0;
        const result = await api.clear();
        await this.refresh();
        return result.ok ? result.removed ?? 0 : 0;
    }

    async setLimitGigabytes(gigabytes: number): Promise<void> {
        const api = this.deps.cacheApi;
        if (!api?.setLimit) return;
        await api.setLimit(Math.round(Math.max(0.25, gigabytes) * 1024 * 1024 * 1024));
        await this.refresh();
    }

    /**
     * Deletes cache files whose key is not among `currentKeys`. An edit that changes a section's content key leaves its old
     * file stranded: the key is a hash of the section's own range and content, so once it is gone no timeline state can ever
     * ask for that file again. Rather than letting it sit until the 10 GB oldest-first limit happens to reach it (a size
     * mechanism, not a staleness one), the file is removed as soon as the edit that stranded it is seen. A file mid-render or
     * still queued is left alone, even if its key is not (yet) current, since the render in flight may be exactly what makes it current.
     */
    async pruneStale(currentKeys: ReadonlySet<string>): Promise<number> {
        const api = this.deps.cacheApi;
        if (!api?.remove) return 0;
        const busy = new Set(this.queue.map((entry) => entry.key));
        if (this.current) busy.add(this.current.segment.key);
        const stale = Array.from(this.files.keys()).filter((key) => !currentKeys.has(key) && !busy.has(key));
        if (stale.length === 0) return 0;
        const result = await api.remove(stale);
        await this.refresh();
        return result.ok ? result.removed ?? 0 : 0;
    }
}
