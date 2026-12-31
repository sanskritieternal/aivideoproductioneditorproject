/**
 * Test harness for the compositor (plan 89, stage 1): a recording 2D context and mock media elements, plus the scenarios whose draw
 * calls are compared with a stored golden log (src/playback/compositor.golden.json).
 *
 * The golden log was recorded from the drawing code as it was inside PreviewPlayer.tsx before it was pulled out. The test runs the
 * compositor on the same scenarios and compares every canvas call, every property set and every change to a media element, in order.
 * Not used by the app.
 */
import { EffectType, TransitionType } from '../types.ts';

export type DrawEnv = {
    canvas: HTMLCanvasElement;
    playhead: number;
    isPlaying: boolean;
    clips: any[];
    trackMap: Map<string, any>;
    trackIndexMap: Map<string, number>;
    mediaMap: Map<string, any>;
    elements: Map<string, any>;
    fxMaxDimension: number | undefined;
};

export type DrawFn = (env: DrawEnv) => void;

const r4 = (n: number) => Math.round(n * 10000) / 10000;

let counter = 0;

const fmt = (value: unknown): string => {
    if (typeof value === 'number') return String(r4(value));
    if (typeof value === 'string') return JSON.stringify(value);
    if (value === null || value === undefined) return String(value);
    if (typeof value === 'boolean') return String(value);
    const tag = (value as { __tag?: string }).__tag;
    if (tag) return tag;
    if (value instanceof Float32Array || value instanceof Uint8ClampedArray) return `array(${value.length})`;
    return `object`;
};

const STATE_PROPS = ['filter', 'globalAlpha', 'globalCompositeOperation', 'fillStyle', 'strokeStyle', 'font', 'lineWidth', 'textAlign', 'textBaseline', 'shadowBlur', 'shadowColor'];

const checksum = (data: Uint8ClampedArray) => {
    let sum = 0;
    for (let i = 0; i < data.length; i += 1) sum = (sum + data[i] * ((i % 7) + 1)) % 1000003;
    return sum;
};

class FakeCanvas {
    width = 300;
    height = 150;
    __tag: string;
    private context: any;
    constructor(private log: string[]) {
        counter += 1;
        this.__tag = `canvas#${counter}`;
    }
    getContext() {
        if (!this.context) this.context = makeContext(this.log, this);
        return this.context;
    }
}

function makeContext(log: string[], canvas: FakeCanvas) {
    const state: Record<string, unknown> = {
        filter: 'none', globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000000', strokeStyle: '#000000',
        font: '10px sans-serif', lineWidth: 1, textAlign: 'start', textBaseline: 'alphabetic', shadowBlur: 0, shadowColor: 'rgba(0,0,0,0)',
    };
    const stack: Array<Record<string, unknown>> = [];
    const owner = canvas.__tag;
    const record = (name: string, args: unknown[]) => log.push(`${owner}.${name}(${args.map(fmt).join(',')})`);
    const gradient = (kind: string, args: unknown[]) => {
        counter += 1;
        const id = `${kind}#${counter}`;
        record(kind, args);
        return { __tag: id, addColorStop: (offset: number, color: string) => log.push(`${id}.addColorStop(${fmt(offset)},${fmt(color)})`) };
    };
    const methods: Record<string, (...args: any[]) => unknown> = {
        save: () => { stack.push({ ...state }); },
        restore: () => { const top = stack.pop(); if (top) Object.assign(state, top); },
        getImageData: (x: number, y: number, w: number, h: number) => {
            const data = new Uint8ClampedArray(Math.max(0, w * h * 4));
            for (let i = 0; i < data.length; i += 4) {
                const k = (i / 4 + x + y) % 5;
                data[i] = k === 0 ? 0 : (i * 7) % 256;
                data[i + 1] = k === 0 ? 255 : (i * 13) % 256;
                data[i + 2] = k === 0 ? 0 : (i * 29) % 256;
                data[i + 3] = k === 4 ? 0 : 255;
            }
            return { data, width: w, height: h };
        },
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        putImageData: (imageData: { data: Uint8ClampedArray }, x: number, y: number) => {
            log.push(`${owner}.putImageData(sum=${checksum(imageData.data)},${fmt(x)},${fmt(y)})`);
        },
        measureText: (text: string) => ({ width: String(text).length * (parseFloat(String(state.font)) || 10) * 0.5 }),
        createLinearGradient: (...args: unknown[]) => gradient('createLinearGradient', args),
        createRadialGradient: (...args: unknown[]) => gradient('createRadialGradient', args),
        createPattern: (source: unknown, repetition: unknown) => {
            counter += 1;
            const id = `pattern#${counter}`;
            record('createPattern', [source, repetition]);
            return { __tag: id };
        },
    };
    return new Proxy({} as Record<string, unknown>, {
        get(_target, prop) {
            if (typeof prop !== 'string') return undefined;
            if (prop === 'canvas') return canvas;
            if (prop in methods) {
                return (...args: unknown[]) => {
                    if (!['getImageData', 'putImageData', 'createImageData', 'measureText', 'createLinearGradient', 'createRadialGradient', 'createPattern'].includes(prop)) record(prop, args);
                    else if (prop === 'getImageData') record(prop, args);
                    return methods[prop](...args);
                };
            }
            if (STATE_PROPS.includes(prop)) return state[prop];
            return (...args: unknown[]) => { record(prop, args); return undefined; };
        },
        set(_target, prop, value) {
            if (typeof prop !== 'string') return true;
            log.push(`${owner}.${prop}=${fmt(value)}`);
            state[prop] = value;
            return true;
        },
    });
}

class MockMedia {}
class MockVideo extends MockMedia {}
class MockAudio extends MockMedia {}
class MockImage {}

/** A media element whose property writes and calls are logged. */
function watch(log: string[], id: string, target: Record<string, any>, proto: object) {
    Object.setPrototypeOf(target, proto);
    return new Proxy(target, {
        set(t, prop, value) {
            if (typeof prop === 'string') log.push(`el:${id}.${prop}=${fmt(value)}`);
            t[prop as string] = value;
            return true;
        },
        get(t, prop) {
            if (prop === '__tag') return `${id}`;
            return t[prop as string];
        },
    });
}

export type Scenario = {
    name: string;
    width: number;
    height: number;
    tracks: any[];
    media: any[];
    clips: any[];
    steps: Array<{ playhead: number; isPlaying: boolean; fxMaxDimension?: number }>;
};

const baseClip = (id: string, trackId: string, mediaId: string, start: number, end: number, extra: Record<string, unknown> = {}) => ({
    id, trackId, mediaId, start, end, duration: end - start, sourceIn: 0, sourceOut: end - start, speed: 1, volume: 1,
    transform: { scale: 1, opacity: 1, position: { x: 50, y: 50 } },
    ...extra,
});

const tracks = () => [
    { id: 'V1', type: 'video', name: 'V1' },
    { id: 'V2', type: 'video', name: 'V2' },
    { id: 'A1', type: 'audio', name: 'A1' },
];
const media = () => [
    { id: 'm1', type: 'video', url: 'file:///a.mp4', name: 'a' },
    { id: 'm2', type: 'video', url: 'file:///b.mp4', name: 'b' },
    { id: 'i1', type: 'image', url: 'file:///c.png', name: 'c' },
    { id: 'au1', type: 'audio', url: 'file:///d.wav', name: 'd' },
];

const LUT = { size: 2, domainMin: [0, 0, 0], domainMax: [1, 1, 1], is3d: true, data: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1]) };

export function buildScenarios(): Scenario[] {
    const W = 128;
    const H = 72;
    const plain = { width: W, height: H, tracks: tracks(), media: media() };
    const scenarios: Scenario[] = [];
    scenarios.push({
        ...plain, name: 'plain video, paused and playing',
        clips: [baseClip('c1', 'V1', 'm1', 0, 4), baseClip('a1', 'A1', 'au1', 0, 4, { speed: 1.5 })],
        steps: [{ playhead: 0, isPlaying: false }, { playhead: 1.5, isPlaying: false }, { playhead: 1.5, isPlaying: true }, { playhead: 1.52, isPlaying: true }, { playhead: 3.99, isPlaying: false }, { playhead: 6, isPlaying: false }],
    });
    scenarios.push({
        ...plain, name: 'filters, keyframes, rotation, blend mode, effects',
        clips: [
            baseClip('c1', 'V1', 'm1', 0, 4),
            baseClip('c2', 'V2', 'i1', 0.5, 3.5, {
                blendMode: 'screen',
                transform: { scale: 1.2, opacity: 0.8, position: { x: 40, y: 60 }, rotation: 12 },
                filters: { brightness: 120, contrast: 110, saturate: 90, hueRotate: 10, grain: 30, halation: 40, bloom: 50, vignette: 60, lut: 'none', lutIntensity: 100 },
                keyframes: [
                    { id: 'k1', property: 'scale', time: 0, value: 1 }, { id: 'k2', property: 'scale', time: 2, value: 1.5 },
                    { id: 'k3', property: 'x', time: 0, value: 30 }, { id: 'k4', property: 'x', time: 2, value: 70 },
                    { id: 'k5', property: 'opacity', time: 0, value: 0.2 }, { id: 'k6', property: 'opacity', time: 2, value: 1 },
                    { id: 'k7', property: 'rotation', time: 0, value: 0 }, { id: 'k8', property: 'rotation', time: 2, value: 45 },
                    { id: 'k9', property: 'volume', time: 0, value: 0.3 },
                ],
                effects: [
                    { id: 'e1', effect: EffectType.FIRE_OVERLAY, intensity: 80, enabled: true },
                    { id: 'e2', effect: EffectType.LIGHTNING_OVERLAY, intensity: 100, enabled: true },
                    { id: 'e3', effect: EffectType.EXPLOSION_OVERLAY, intensity: 100, enabled: true },
                    { id: 'e4', effect: EffectType.GLITCH_OVERLAY, intensity: 60, enabled: true },
                    { id: 'e5', effect: EffectType.COMIC, intensity: 90, enabled: true },
                    { id: 'e6', effect: EffectType.FIRE_OVERLAY, intensity: 50, enabled: false },
                ],
            }),
            baseClip('c3', 'V2', 'm2', 3.5, 4, { effect: EffectType.COMIC }),
        ],
        steps: [{ playhead: 0.7, isPlaying: false }, { playhead: 1.3, isPlaying: true }, { playhead: 1.9, isPlaying: false }, { playhead: 2.6, isPlaying: false, fxMaxDimension: 640 }, { playhead: 3.7, isPlaying: true }],
    });
    scenarios.push({
        ...plain, name: 'custom LUT, chroma key and Ken Burns',
        clips: [
            baseClip('c1', 'V1', 'm1', 0, 4, { filters: { brightness: 100, contrast: 100, saturate: 100, hueRotate: 0, grain: 0, halation: 30, bloom: 20, vignette: 0, lut: 'custom', lutIntensity: 70, customLut: LUT } }),
            baseClip('c2', 'V2', 'm2', 0, 4, { chromaKey: { color: '#00ff00', tolerance: 0.3 }, filters: { brightness: 100, contrast: 100, saturate: 100, hueRotate: 0, grain: 0, halation: 0, bloom: 0, vignette: 0, lut: 'none', lutIntensity: 0 } }),
            baseClip('c3', 'V1', 'i1', 4, 6, { kenBurns: { enabled: true, start: { scale: 1, x: 50, y: 50 }, end: { scale: 1.4, x: 60, y: 40 } }, chromaKey: { color: '#00ff00', tolerance: 0.2 } }),
        ],
        steps: [{ playhead: 1, isPlaying: false }, { playhead: 2, isPlaying: true }, { playhead: 5, isPlaying: false }, { playhead: 5.5, isPlaying: false }],
    });
    scenarios.push({
        // Title sizes are written for 1080 lines, so this one draws at 1080.
        ...plain, name: 'text overlays', width: 1920, height: 1080,
        clips: [
            baseClip('c1', 'V1', 'm1', 0, 4),
            baseClip('t1', 'V2', 'i1', 0.5, 3.5, {
                transform: { scale: 1, opacity: 0.9, position: { x: 50, y: 50 } },
                textConfig: { content: 'Hello\nWorld', font: 'Arial', size: 24, color: '#ffffff', position: 'bottom-center', autoContrast: true, background: { enabled: true, color: '#101010', opacity: 0.6, paddingX: 12, paddingY: 6, radius: 8, style: 'lower-third-bar' } },
                keyframes: [{ id: 'k1', property: 'textBlur', time: 0, value: 4 }, { id: 'k2', property: 'textBlur', time: 2, value: 0 }],
            }),
            baseClip('t2', 'V2', 'i1', 3.5, 4, { textConfig: { content: 'Left', font: 'Georgia', size: 16, color: '#ff0000', position: 'top-left', autoContrast: false } }),
            baseClip('t3', 'V2', 'i1', 4, 5, { textConfig: { content: 'Right', font: 'Georgia', size: 16, color: '#00ff00', position: 'bottom-right', autoContrast: false } }),
        ],
        steps: [{ playhead: 1, isPlaying: false }, { playhead: 2.5, isPlaying: true }, { playhead: 3.8, isPlaying: false }, { playhead: 4.5, isPlaying: false }],
    });
    scenarios.push({
        ...plain, name: 'track state, disabled clip, solo, mute, speed ramp',
        tracks: [
            { id: 'V1', type: 'video', name: 'V1' },
            { id: 'V2', type: 'video', name: 'V2', isMuted: true },
            { id: 'V3', type: 'video', name: 'V3', isSolo: true },
            { id: 'A1', type: 'audio', name: 'A1', isSolo: true },
        ],
        clips: [
            baseClip('c1', 'V1', 'm1', 0, 4),
            baseClip('c2', 'V2', 'm2', 0, 4),
            baseClip('c3', 'V3', 'm2', 0, 4, { speedRamp: { from: 0.5, to: 2, ease: 'ease-in' }, sourceIn: 1, sourceOut: 3 }),
            baseClip('c4', 'V3', 'i1', 0, 4, { disabled: true }),
            baseClip('a1', 'A1', 'au1', 0, 4, { speed: 2 }),
        ],
        steps: [{ playhead: 0.5, isPlaying: true }, { playhead: 1.7, isPlaying: true }, { playhead: 3.9, isPlaying: false }],
    });
    // Every transition, drawn at five points of its progress, on a single track and on separate tracks.
    const types = Object.values(TransitionType) as string[];
    for (const type of types) {
        scenarios.push({
            ...plain, name: `transition ${type}`,
            clips: [
                baseClip('c1', 'V1', 'm1', 0, 2, { transitionOut: { type, duration: 1 }, transform: { scale: 1.1, opacity: 1, position: { x: 52, y: 48 } } }),
                baseClip('c2', 'V1', 'm2', 2, 4, { transform: { scale: 1.3, opacity: 0.9, position: { x: 45, y: 55, }, rotation: 5 }, filters: { brightness: 110, contrast: 100, saturate: 100, hueRotate: 0, grain: 0, halation: 0, bloom: 0, vignette: 0, lut: 'none', lutIntensity: 0 } }),
                baseClip('c3', 'V2', 'i1', 0, 4),
            ],
            steps: [{ playhead: 0.9, isPlaying: false }, { playhead: 1.0, isPlaying: false }, { playhead: 1.25, isPlaying: true }, { playhead: 1.5, isPlaying: false }, { playhead: 1.8, isPlaying: true }, { playhead: 1.99, isPlaying: false }, { playhead: 2.01, isPlaying: false }],
        });
    }
    scenarios.push({
        ...plain, name: 'transition into an image and a speed ramp clip',
        clips: [
            baseClip('c1', 'V1', 'i1', 0, 2, { transitionOut: { type: TransitionType.CROSS_FADE, duration: 0.5 } }),
            baseClip('c2', 'V1', 'm2', 2, 4, { speedRamp: { from: 1, to: 3, ease: 'linear' }, sourceIn: 0, sourceOut: 4 }),
            baseClip('c3', 'V2', 'm1', 1, 3, { transitionOut: { type: TransitionType.DIP_TO_WHITE, duration: 0.5 } }),
            baseClip('c4', 'V2', 'i1', 3, 4),
        ],
        steps: [{ playhead: 1.6, isPlaying: false }, { playhead: 1.8, isPlaying: true }, { playhead: 2.7, isPlaying: false }, { playhead: 2.9, isPlaying: true }],
    });
    return scenarios;
}

export type Recorded = { name: string; log: string[] };

/** Run every scenario through `draw` and return the log of what happened. Math.random and the document are replaced meanwhile. */
export function recordScenarios(draw: DrawFn, makeScratch?: () => unknown): Recorded[] {
    const g = globalThis as Record<string, any>;
    const saved = { document: g.document, Math_random: Math.random, HTMLMediaElement: g.HTMLMediaElement, HTMLVideoElement: g.HTMLVideoElement, HTMLAudioElement: g.HTMLAudioElement, HTMLImageElement: g.HTMLImageElement, window: g.window };
    const out: Recorded[] = [];
    try {
        for (const scenario of buildScenarios()) {
            const log: string[] = [];
            counter = 0;
            let seed = 12345;
            Math.random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
            g.document = { createElement: () => new FakeCanvas(log) };
            g.HTMLMediaElement = MockMedia;
            g.HTMLVideoElement = MockVideo;
            g.HTMLAudioElement = MockAudio;
            g.HTMLImageElement = MockImage;
            const canvas = new FakeCanvas(log);
            canvas.width = scenario.width;
            canvas.height = scenario.height;
            const elements = new Map<string, any>();
            for (const item of scenario.media) {
                if (item.type === 'video') {
                    elements.set(item.id, watch(log, item.id, { readyState: 4, videoWidth: 1920, videoHeight: 1080, currentTime: 0, paused: true, volume: 1, playbackRate: 1, play() { log.push(`el:${item.id}.play()`); this.paused = false; return Promise.resolve(); }, pause() { log.push(`el:${item.id}.pause()`); this.paused = true; } }, MockVideo.prototype));
                } else if (item.type === 'image') {
                    elements.set(item.id, watch(log, item.id, { complete: true, width: 800, height: 800, naturalWidth: 800, naturalHeight: 800 }, MockImage.prototype));
                } else {
                    elements.set(item.id, watch(log, item.id, { readyState: 4, currentTime: 0, paused: true, volume: 1, playbackRate: 1, play() { log.push(`el:${item.id}.play()`); this.paused = false; return Promise.resolve(); }, pause() { log.push(`el:${item.id}.pause()`); this.paused = true; } }, MockAudio.prototype));
                }
            }
            const trackMap = new Map<string, any>();
            const trackIndexMap = new Map<string, number>();
            scenario.tracks.forEach((track, index) => { trackMap.set(track.id, track); trackIndexMap.set(track.id, index); });
            const mediaMap = new Map<string, any>(scenario.media.map((item) => [item.id, item] as const));
            const scratch = makeScratch ? makeScratch() : undefined;
            scenario.steps.forEach((step, index) => {
                log.push(`--- step ${index} playhead=${step.playhead} playing=${step.isPlaying}`);
                draw({ canvas: canvas as unknown as HTMLCanvasElement, playhead: step.playhead, isPlaying: step.isPlaying, clips: scenario.clips, trackMap, trackIndexMap, mediaMap, elements, fxMaxDimension: step.fxMaxDimension, ...(scratch ? { scratch } : {}) } as DrawEnv);
            });
            out.push({ name: scenario.name, log });
        }
    } finally {
        g.document = saved.document;
        Math.random = saved.Math_random;
        g.HTMLMediaElement = saved.HTMLMediaElement;
        g.HTMLVideoElement = saved.HTMLVideoElement;
        g.HTMLAudioElement = saved.HTMLAudioElement;
        g.HTMLImageElement = saved.HTMLImageElement;
        g.window = saved.window;
    }
    return out;
}
