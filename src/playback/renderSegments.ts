/**
 * Render cache, stage 2 (plan 89): cut the timeline into sections where the
 * same picture layers are active, and give each section a content key.
 *
 * The key is a hash of everything that can change the picture of the section:
 * the whole clip (minus a short list of fields that cannot change a picture),
 * the media it plays, its track flags and the sequence size and frame rate.
 * Any edit that touches a section changes its key, so a stale cache file is
 * simply never found. New clip fields are part of the key by default.
 *
 * Pure code: no React, no files. The cache files and the player come later.
 */

type ClipLike = {
    id: string;
    mediaId?: string;
    trackId: string;
    start: number;
    end: number;
    disabled?: boolean;
    transitionOut?: { type?: string; duration?: number };
    fxStack?: unknown;
    effects?: unknown[];
    effect?: unknown;
    filters?: Record<string, unknown>;
    chromaKey?: unknown;
    blendMode?: string;
    speedRamp?: unknown;
    textConfig?: unknown;
    kenBurns?: unknown;
    keyframes?: unknown[];
    transform?: { opacity?: number };
} & Record<string, unknown>;

type TrackLike = { id: string; type: 'video' | 'audio'; isMuted?: boolean; isSolo?: boolean };
type MediaLike = { id: string; url?: string; duration?: number; type?: string };

export type RenderSequence = { width: number; height: number; fps: number };

export type RenderSegment = {
    /** Section start and end in timeline seconds. */
    start: number;
    end: number;
    /** Ids of the picture clips that take part, bottom track first. */
    clipIds: string[];
    /** Content key: same key means same picture. */
    key: string;
    /** 'heavy' when drawing it live is likely slow; 'light' otherwise. */
    weight: 'light' | 'heavy';
    /** Rough cost number the weight is based on. */
    cost: number;
};

/** Clip fields that never change a picture. Everything else is part of the key. */
const KEY_IGNORED_CLIP_FIELDS = new Set(['id', 'volume', 'disabled']);

/** Cost at or above which a section counts as heavy. */
export const HEAVY_COST = 4;

const EPS = 1e-6;
const round = (value: number): number => Math.round(value * 1e6) / 1e6;

/** JSON with sorted keys, so the same data always gives the same text. */
export function stableStringify(value: unknown): string {
    if (value === undefined) return 'null';
    if (value === null || typeof value !== 'object') {
        if (typeof value === 'number') return Number.isFinite(value) ? String(round(value)) : 'null';
        return JSON.stringify(value);
    }
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).filter((key) => record[key] !== undefined).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`;
}

/** 53-bit string hash (cyrb53). Not secret, only a file-name key. */
export function hashText(text: string): string {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i += 1) {
        const ch = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    const value = 4294967296 * (2097151 & h2) + (h1 >>> 0);
    return value.toString(16).padStart(14, '0');
}

function clipFingerprint(clip: ClipLike, media: MediaLike | undefined): unknown {
    const rest: Record<string, unknown> = {};
    for (const key of Object.keys(clip)) {
        if (!KEY_IGNORED_CLIP_FIELDS.has(key)) rest[key] = clip[key];
    }
    // The media behind the clip: a changed file (for example a proxy swap) changes the picture.
    return { clip: rest, media: media ? { id: media.id, url: media.url, duration: media.duration, type: media.type } : null };
}

/** How expensive one clip is to draw live. Counts the things that cost GPU or CPU time. */
export function clipCost(clip: ClipLike): number {
    let cost = 0;
    const fxCount = Array.isArray((clip.fxStack as { effects?: unknown[] } | undefined)?.effects)
        ? (clip.fxStack as { effects: unknown[] }).effects.length
        : Array.isArray(clip.fxStack) ? (clip.fxStack as unknown[]).length : clip.fxStack ? 1 : 0;
    cost += fxCount * 2;
    if (clip.effect) cost += 1;
    if (Array.isArray(clip.effects)) cost += clip.effects.length;
    if (clip.filters && Object.keys(clip.filters).length > 0) cost += 1;
    if (clip.chromaKey) cost += 2;
    if (clip.speedRamp) cost += 1;
    if (clip.blendMode && clip.blendMode !== 'normal') cost += 1;
    if (clip.kenBurns) cost += 1;
    return cost;
}

export type BuildSegmentsInput = {
    clips: ClipLike[];
    tracks: TrackLike[];
    media: MediaLike[];
    sequence: RenderSequence;
    /** Anything else outside the clips that changes the picture (for example a look applied to the whole sequence). */
    extraKey?: string;
};

/**
 * Cut the timeline into sections and key them.
 * Sections with no picture layer are left out. Neighbouring pieces with the
 * same layers are merged into one section.
 */
export function buildRenderSegments(input: BuildSegmentsInput): RenderSegment[] {
    const trackById = new Map(input.tracks.map((track) => [track.id, track] as const));
    const mediaById = new Map(input.media.map((item) => [item.id, item] as const));
    const trackOrder = new Map(input.tracks.map((track, index) => [track.id, index] as const));
    const anySolo = input.tracks.some((track) => track.type === 'video' && track.isSolo);

    // Picture clips: enabled clips on video tracks (sound stays live and never enters a cached picture).
    const picture = input.clips.filter((clip) => {
        if (clip.disabled === true) return false;
        const track = trackById.get(clip.trackId);
        if (!track || track.type !== 'video') return false;
        if (track.isMuted) return false;
        if (anySolo && !track.isSolo) return false;
        return clip.end - clip.start > EPS;
    });
    if (picture.length === 0) return [];

    // A clip with a transition also draws the clip that starts where it ends, during the transition window.
    const involvedWith = new Map<string, ClipLike[]>();
    const windows: Array<{ clip: ClipLike; from: number; to: number; partners: ClipLike[] }> = [];
    for (const clip of picture) {
        const duration = Number(clip.transitionOut?.duration ?? 0);
        if (!clip.transitionOut || !(duration > 0)) continue;
        const partners = picture.filter((other) => other.id !== clip.id && Math.abs(other.start - clip.end) < 1e-3);
        if (partners.length === 0) continue;
        const from = Math.max(clip.start, clip.end - duration);
        windows.push({ clip, from, to: clip.end, partners });
        involvedWith.set(clip.id, partners);
    }

    const points = new Set<number>();
    for (const clip of picture) { points.add(round(clip.start)); points.add(round(clip.end)); }
    for (const window of windows) points.add(round(window.from));
    const cuts = Array.from(points).sort((a, b) => a - b);

    type Piece = { start: number; end: number; layers: ClipLike[] };
    const pieces: Piece[] = [];
    for (let i = 0; i + 1 < cuts.length; i += 1) {
        const start = cuts[i];
        const end = cuts[i + 1];
        if (end - start <= EPS) continue;
        const mid = (start + end) / 2;
        const layers = new Map<string, ClipLike>();
        for (const clip of picture) {
            if (clip.start <= mid && clip.end >= mid) layers.set(clip.id, clip);
        }
        for (const window of windows) {
            if (mid >= window.from && mid <= window.to) {
                layers.set(window.clip.id, window.clip);
                for (const partner of window.partners) layers.set(partner.id, partner);
            }
        }
        if (layers.size === 0) continue;
        const ordered = Array.from(layers.values()).sort((a, b) => {
            const ta = trackOrder.get(a.trackId) ?? 0;
            const tb = trackOrder.get(b.trackId) ?? 0;
            return ta !== tb ? ta - tb : a.start - b.start;
        });
        pieces.push({ start, end, layers: ordered });
    }

    // Merge neighbours that have exactly the same layers and touch each other.
    const merged: Piece[] = [];
    for (const piece of pieces) {
        const last = merged[merged.length - 1];
        const sameLayers = last && last.layers.length === piece.layers.length && last.layers.every((clip, index) => clip.id === piece.layers[index].id);
        if (last && sameLayers && Math.abs(last.end - piece.start) < EPS) last.end = piece.end;
        else merged.push({ ...piece });
    }

    const sequenceKey = stableStringify(input.sequence);
    return merged.map((piece) => {
        const trackIds = Array.from(new Set(piece.layers.map((clip) => clip.trackId)));
        const body = stableStringify({
            range: [round(piece.start), round(piece.end)],
            sequence: input.sequence,
            layers: piece.layers.map((clip) => clipFingerprint(clip, clip.mediaId ? mediaById.get(clip.mediaId) : undefined)),
            tracks: trackIds.map((id) => {
                const track = trackById.get(id);
                return { id, muted: Boolean(track?.isMuted), solo: Boolean(track?.isSolo), order: trackOrder.get(id) ?? 0 };
            }),
            anySolo,
            extra: input.extraKey ?? '',
            // Raised when the drawing code changes, so sections rendered by the old code are not reused (2: title sizes follow the picture height).
            drawing: 2,
        });
        const cost = piece.layers.reduce((sum, clip) => sum + clipCost(clip), 0) + (piece.layers.length > 2 ? piece.layers.length - 2 : 0);
        return {
            start: round(piece.start),
            end: round(piece.end),
            clipIds: piece.layers.map((clip) => clip.id),
            key: `${hashText(body)}-${hashText(`${sequenceKey}|${body.length}`).slice(0, 6)}`,
            weight: cost >= HEAVY_COST ? 'heavy' : 'light',
            cost,
        } satisfies RenderSegment;
    });
}

export type SegmentStatus = 'light' | 'heavy' | 'rendered';

/** What the bar over the ruler shows for a section. */
export function segmentStatus(segment: RenderSegment, cachedKeys: ReadonlySet<string>): SegmentStatus {
    if (cachedKeys.has(segment.key)) return 'rendered';
    return segment.weight;
}

/** The sections inside the In-Out range (all of them when no range is set). Partly covered sections count. */
export function segmentsInRange(segments: RenderSegment[], rangeIn: number | null, rangeOut: number | null): RenderSegment[] {
    if (rangeIn === null || rangeOut === null || !(rangeOut > rangeIn)) return segments;
    return segments.filter((segment) => segment.end > rangeIn + EPS && segment.start < rangeOut - EPS);
}

/** The section that has a cached file at this time, if any. Used by the player to choose live or cached drawing. */
export function cachedSegmentAt(segments: RenderSegment[], time: number, cachedKeys: ReadonlySet<string>): RenderSegment | null {
    for (const segment of segments) {
        if (time >= segment.start - EPS && time < segment.end - EPS && cachedKeys.has(segment.key)) return segment;
    }
    return null;
}
