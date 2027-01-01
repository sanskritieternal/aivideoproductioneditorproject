/**
 * The drawing code of the Program monitor (plan 89, stage 1), pulled out of PreviewPlayer.tsx without any change of behaviour.
 *
 * `drawFrame` draws one frame of the timeline onto a canvas: it picks the clips that are active at the playhead, keeps their media
 * elements in step (sound, speed, seeking), and paints every layer with its transform, keyframes, colour filters, custom LUT, chroma key,
 * FX stack, overlays, text and transitions. PreviewPlayer calls it once per animation frame while playing and on every change while paused.
 * The render cache (stage 4) calls the same function to draw a section offline, so a cached section looks like the live one.
 *
 * src/playback/compositor.test.ts compares every canvas call of this code with a log recorded from the code as it was inside the player.
 */
import { type ClipEffectLayer, type MediaItem, type TimelineClip, type TimelineTrack, EffectType, type Keyframe, TransitionType } from '../types.ts';
import { buildFilterString, getBloomStrength, getGrainStrength, getHalationStrength, getVignetteStrength, normalizeFilters } from '../utils/colorGrading.ts';
import { applyCubeLutToImageData } from '../utils/lut.ts';
import { applyColorKeyToImageData, isUsableColorKey } from '../utils/colorKey.ts';
import { buildStyleFilterForEffect, getClipEffectLayers, hasOverlayRenderer, mergeFilterChunk } from '../utils/effects.ts';
import { applyFxStack } from '../fx/preview.ts';
import { interpolateKeyframes } from '../fx/keyframes.ts';
import { drawTitle, type TitleContrast } from './titleDraw.ts';
import { slideFrame } from '../utils/slideTransitions.ts';
import { getActiveFrameRate } from '../utils/timecode.ts';
import { frameSeekTime } from '../utils/frameRate.ts';
import { normalizeSpeedRamp, speedRampAt, speedRampAverage } from '../utils/speedRamp.ts';

// Interpolation (incl. 'hold') lives in src/fx/keyframes.ts, shared with FX param keyframes.
export const getKeyframeValue = (
    keyframes: Keyframe[] | undefined,
    property: Keyframe['property'],
    currentTime: number,
    defaultValue: number,
    targetEffectId?: string,
) => {
    if (!keyframes || keyframes.length === 0) return defaultValue;
    const props = keyframes.filter((k) =>
        k.property === property &&
        (property !== 'effectIntensity' || !targetEffectId || k.targetEffectId === targetEffectId));
    return interpolateKeyframes(props, currentTime, defaultValue);
};

export type ActiveClipEffect = ClipEffectLayer & { resolvedIntensity: number };

export const appendStyleEffectFilters = (base: string, effects: ActiveClipEffect[]) => {
    let next = base;
    effects.forEach((entry) => {
        const chunk = buildStyleFilterForEffect(entry.effect, entry.resolvedIntensity);
        next = mergeFilterChunk(next, chunk);
    });
    return next;
};

export const drawTitleSafeGuides = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    const outer = { x: width * 0.08, y: height * 0.08, w: width * 0.84, h: height * 0.84 };
    const inner = { x: width * 0.14, y: height * 0.14, w: width * 0.72, h: height * 0.72 };
    const anchorPoints = [
        { x: outer.x, y: outer.y + outer.h, label: 'L' },
        { x: outer.x + outer.w / 2, y: outer.y + outer.h, label: 'C' },
        { x: outer.x + outer.w, y: outer.y + outer.h, label: 'R' },
        { x: outer.x + outer.w / 2, y: outer.y, label: 'T' },
    ];

    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.52)';
    ctx.strokeRect(outer.x, outer.y, outer.w, outer.h);
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.28)';
    ctx.strokeRect(inner.x, inner.y, inner.w, inner.h);
    ctx.setLineDash([]);
    ctx.font = '11px Arial';
    ctx.fillStyle = 'rgba(16, 185, 129, 0.92)';
    ctx.fillText('Title Safe', outer.x + 8, outer.y + 14);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
    anchorPoints.forEach((point) => {
        ctx.beginPath();
        ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillText(point.label, point.x + 6, point.y - 6);
    });
    ctx.restore();
};

const pseudoNoise = (seed: number) => {
    const x = Math.sin(seed * 127.1 + 19.19) * 43758.5453123;
    return x - Math.floor(x);
};

export const drawFireOverlay = (ctx: CanvasRenderingContext2D, width: number, height: number, time: number, intensity = 1) => {
    const gain = Math.max(0, Math.min(1, intensity));
    if (gain <= 0) return;
    const top = -height / 2;
    const left = -width / 2;
    const flameHeight = Math.max(24, height * 0.34);
    const flicker = 0.18 + (Math.sin(time * 14) * 0.08);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const gradient = ctx.createLinearGradient(0, top + height, 0, top + height - flameHeight);
    gradient.addColorStop(0, `rgba(255, 82, 8, ${(0.42 + flicker) * gain})`);
    gradient.addColorStop(0.45, `rgba(255, 168, 38, ${(0.24 + flicker * 0.6) * gain})`);
    gradient.addColorStop(1, 'rgba(255, 220, 120, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(left, top + height - flameHeight, width, flameHeight);

    for (let i = 0; i < 10; i++) {
        const seed = time * 3 + i * 0.73;
        const px = left + width * pseudoNoise(seed);
        const py = top + height - flameHeight * (0.4 + pseudoNoise(seed + 2.1) * 0.6);
        const radius = 14 + pseudoNoise(seed + 4.2) * 34;
        const pulse = 0.18 + 0.22 * pseudoNoise(seed + 6.3);
        const ember = ctx.createRadialGradient(px, py, 0, px, py, radius);
        ember.addColorStop(0, `rgba(255, 229, 138, ${pulse * gain})`);
        ember.addColorStop(1, 'rgba(255, 120, 30, 0)');
        ctx.fillStyle = ember;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
};

export const drawLightningOverlay = (ctx: CanvasRenderingContext2D, width: number, height: number, time: number, intensityGain = 1) => {
    const gain = Math.max(0, Math.min(1, intensityGain));
    if (gain <= 0) return;
    const pulse = Math.max(0, Math.sin(time * 11.5) * 0.5 + 0.5);
    if (pulse < 0.72) return;
    const intensity = Math.min(1, (pulse - 0.72) / 0.28) * gain;
    const top = -height / 2;
    const left = -width / 2;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = `rgba(214, 235, 255, ${0.8 * intensity})`;
    ctx.lineWidth = 2.2 + intensity * 1.8;
    ctx.shadowBlur = 16;
    ctx.shadowColor = 'rgba(180, 210, 255, 0.95)';

    const bolts = 2 + Math.round(intensity);
    for (let bolt = 0; bolt < bolts; bolt++) {
        const startX = left + width * (0.2 + pseudoNoise(time * 12 + bolt * 4.1) * 0.6);
        const startY = top;
        const segments = 6;
        let prevX = startX;
        let prevY = startY;
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        for (let s = 1; s <= segments; s++) {
            const jitter = (pseudoNoise(time * 24 + bolt * 9 + s) - 0.5) * 54;
            const nextX = startX + jitter;
            const nextY = top + (height / segments) * s;
            ctx.lineTo(nextX, nextY);
            prevX = nextX;
            prevY = nextY;
        }
        ctx.stroke();
    }

    ctx.fillStyle = `rgba(220, 238, 255, ${0.22 * intensity})`;
    ctx.fillRect(left, top, width, height);
    ctx.restore();
};

export const drawExplosionOverlay = (ctx: CanvasRenderingContext2D, width: number, height: number, time: number, intensityGain = 1) => {
    const gain = Math.max(0, Math.min(1, intensityGain));
    if (gain <= 0) return;
    const burst = Math.max(0, Math.sin(time * 6.2) * 0.5 + 0.5);
    if (burst < 0.62) return;
    const intensity = Math.min(1, (burst - 0.62) / 0.38) * gain;
    const top = -height / 2;
    const left = -width / 2;
    const cx = left + width * (0.45 + pseudoNoise(time * 3.1) * 0.1);
    const cy = top + height * (0.5 + pseudoNoise(time * 4.2) * 0.08);
    const radius = Math.max(width, height) * (0.14 + intensity * 0.26);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const ring = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius);
    ring.addColorStop(0, `rgba(255, 250, 214, ${0.62 * intensity})`);
    ring.addColorStop(0.4, `rgba(255, 177, 90, ${0.38 * intensity})`);
    ring.addColorStop(1, 'rgba(255, 80, 16, 0)');
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 14; i++) {
        const angle = (Math.PI * 2 * i) / 14 + pseudoNoise(time * 12 + i) * 0.4;
        const dist = radius * (0.3 + pseudoNoise(time * 7 + i * 0.9));
        const px = cx + Math.cos(angle) * dist;
        const py = cy + Math.sin(angle) * dist;
        const pr = 6 + pseudoNoise(time * 10 + i * 1.3) * 14;
        const particle = ctx.createRadialGradient(px, py, 0, px, py, pr);
        particle.addColorStop(0, `rgba(255, 238, 156, ${0.45 * intensity})`);
        particle.addColorStop(1, 'rgba(255, 100, 20, 0)');
        ctx.fillStyle = particle;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
};

export const drawGlitchOverlay = (ctx: CanvasRenderingContext2D, width: number, height: number, time: number, intensity = 1) => {
    const gain = Math.max(0, Math.min(1, intensity));
    if (gain <= 0) return;
    const top = -height / 2;
    const left = -width / 2;
    const jitter = Math.sin(time * 70) * 8 * gain;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(80, 255, 236, ${0.06 * gain})`;
    for (let i = 0; i < 5; i++) {
        const y = top + height * pseudoNoise(time * 13 + i * 1.7);
        const h = 2 + Math.floor(pseudoNoise(time * 19 + i * 2.3) * 8);
        ctx.fillRect(left + jitter * (i % 2 === 0 ? 1 : -1), y, width, h);
    }
    ctx.fillStyle = `rgba(255, 50, 102, ${0.05 * gain})`;
    for (let i = 0; i < 4; i++) {
        const y = top + height * pseudoNoise(time * 17 + i * 2.1);
        const h = 2 + Math.floor(pseudoNoise(time * 23 + i * 3.1) * 7);
        ctx.fillRect(left - jitter * 0.8, y, width, h);
    }
    ctx.restore();
};

/** Canvases kept between frames (grain tile, LUT scratch, chroma key scratch) and the helpers that draw with them. One per player. */
export const createCompositorScratch = () => {
    const grainCanvasRef: { current: HTMLCanvasElement | null } = { current: null };
    const lutCanvasRef: { current: HTMLCanvasElement | null } = { current: null };
    const keyCanvasRef: { current: HTMLCanvasElement | null } = { current: null };

    const getGrainPattern = (ctx: CanvasRenderingContext2D) => {
        let grainCanvas = grainCanvasRef.current;
        if (!grainCanvas) {
            grainCanvas = document.createElement('canvas');
            grainCanvas.width = 96;
            grainCanvas.height = 96;
            grainCanvasRef.current = grainCanvas;
        }
        const grainCtx = grainCanvas.getContext('2d');
        if (!grainCtx) return null;
        const imageData = grainCtx.createImageData(grainCanvas.width, grainCanvas.height);
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
            const value = Math.floor(Math.random() * 255);
            data[i] = value;
            data[i + 1] = value;
            data[i + 2] = value;
            data[i + 3] = 255;
        }
        grainCtx.putImageData(imageData, 0, 0);
        return ctx.createPattern(grainCanvas, 'repeat');
    };

    const drawGrain = (ctx: CanvasRenderingContext2D, width: number, height: number, strength: number) => {
        if (strength <= 0) return;
        const pattern = getGrainPattern(ctx);
        if (!pattern) return;
        ctx.save();
        ctx.globalCompositeOperation = 'soft-light';
        const baseAlpha = ctx.globalAlpha;
        ctx.globalAlpha = baseAlpha * Math.min(0.6, (strength / 100) * 0.35);
        ctx.filter = 'none';
        ctx.fillStyle = pattern;
        ctx.fillRect(-width / 2, -height / 2, width, height);
        ctx.restore();
    };

    const getScratchCanvas = (width: number, height: number) => {
        let canvas = lutCanvasRef.current;
        if (!canvas) {
            canvas = document.createElement('canvas');
            lutCanvasRef.current = canvas;
        }
        const nextWidth = Math.max(1, Math.round(width));
        const nextHeight = Math.max(1, Math.round(height));
        if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
            canvas.width = nextWidth;
            canvas.height = nextHeight;
        }
        return canvas;
    };

    const mergeFilter = (base: string, extra: string) => (base ? `${base} ${extra}` : extra);

    const drawGlowOverlay = (
        ctx: CanvasRenderingContext2D,
        source: CanvasImageSource,
        width: number,
        height: number,
        baseFilter: string,
        strength: number,
        options: { blur: number; opacity: number; tint: boolean },
    ) => {
        if (strength <= 0) return;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = options.opacity;
        const blurFilter = `blur(${options.blur}px)`;
        const tintFilter = options.tint ? `${blurFilter} saturate(140%) hue-rotate(-8deg)` : blurFilter;
        ctx.filter = mergeFilter(baseFilter, tintFilter);
        ctx.drawImage(source, -width / 2, -height / 2, width, height);
        ctx.restore();
    };

    const drawVignette = (ctx: CanvasRenderingContext2D, width: number, height: number, strength: number) => {
        if (strength <= 0) return;
        const intensity = Math.min(1, Math.max(0, strength / 100));
        const maxRadius = Math.max(width, height) / 2;
        const innerRadius = maxRadius * (0.55 - intensity * 0.2);
        const outerRadius = maxRadius * 0.95;
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.filter = 'none';
        const gradient = ctx.createRadialGradient(0, 0, innerRadius, 0, 0, outerRadius);
        gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
        gradient.addColorStop(1, `rgba(0, 0, 0, ${Math.min(0.7, intensity * 0.75)})`);
        ctx.fillStyle = gradient;
        ctx.fillRect(-width / 2, -height / 2, width, height);
        ctx.restore();
    };

    return { grainCanvasRef, lutCanvasRef, keyCanvasRef, getGrainPattern, drawGrain, getScratchCanvas, drawGlowOverlay, drawVignette };
};

export type CompositorScratch = ReturnType<typeof createCompositorScratch>;

/** Everything one frame needs. The maps are built by the player from its props. */
export type FrameEnv = {
    canvas: HTMLCanvasElement;
    /** Timeline time in seconds. */
    playhead: number;
    isPlaying: boolean;
    clips: TimelineClip[];
    trackMap: Map<string, TimelineTrack>;
    trackIndexMap: Map<string, number>;
    mediaMap: Map<string, MediaItem>;
    elements: Map<string, HTMLVideoElement | HTMLImageElement | HTMLAudioElement>;
    /** Size cap of the FX preview (Playback resolution); undefined = default. */
    fxMaxDimension: number | undefined;
    scratch: CompositorScratch;
    /**
     * Keep the media elements in step (sound, speed, seeking) but draw no picture. The monitor uses this while a section plays from its
     * rendered file: the sound is still live, the picture comes from the file.
     */
    skipPicture?: boolean;
    /** Omit on-canvas title-safe guides (used when Fast browser export or PNG snapshot captures the canvas; APP-1215). */
    hideGuides?: boolean;
    /** Told what auto contrast picked for each title drawn (the export's title bake reads it). */
    onTitleDrawn?: (clipId: string, contrast: TitleContrast) => void;
};

/** Draws one frame of the timeline onto `env.canvas`. */
export const drawFrame = (env: FrameEnv): void => {
    const { keyCanvasRef, drawGrain, getScratchCanvas, drawGlowOverlay, drawVignette } = env.scratch;
    const canvas = env.canvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const playhead = env.playhead;


    // Clear canvas
    if (!env.skipPicture) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Filter clips active at current playhead
    const trackMap = env.trackMap;
    const trackIndexMap = env.trackIndexMap;
    const tracksSnapshot = Array.from(trackMap.values());
    const hasSoloVideo = tracksSnapshot.some((track) => track.type === 'video' && track.isSolo);
    const hasSoloAudio = tracksSnapshot.some((track) => track.type === 'audio' && track.isSolo);
    const isTrackActiveForMedia = (track: TimelineTrack | undefined, mediaType: MediaItem['type']) => {
        if (!track || track.isMuted) return false;
        if (mediaType === 'audio') {
            return hasSoloAudio ? Boolean(track.isSolo) : true;
        }
        return hasSoloVideo ? Boolean(track.isSolo) : true;
    };
    const activeClips: TimelineClip[] = [];
    for (const clip of env.clips) {
        const track = trackMap.get(clip.trackId);
        const media = env.mediaMap.get(clip.mediaId);
        if (!media || !isTrackActiveForMedia(track, media.type)) continue;
        if (clip.disabled === true) continue; // a disabled clip (Edit page "D") is skipped: the track below shows through
        if (playhead >= clip.start && playhead < clip.end) {
            activeClips.push(clip);
        }
    }
    activeClips.sort((a, b) => {
        const trackIndexA = trackIndexMap.get(a.trackId) ?? 0;
        const trackIndexB = trackIndexMap.get(b.trackId) ?? 0;
        if (trackIndexA !== trackIndexB) return trackIndexA - trackIndexB;
        if (a.start !== b.start) return a.start - b.start;
        return a.id.localeCompare(b.id);
    });
    const hasActiveTextOverlay = activeClips.some((clip) => Boolean(clip.textConfig));

    const visualTrackClips = new Map<string, TimelineClip[]>();
    env.clips.forEach((clip) => {
        const track = trackMap.get(clip.trackId);
        const media = env.mediaMap.get(clip.mediaId);
        if (!isTrackActiveForMedia(track, media?.type || 'image')) return;
        if (!media || (media.type !== 'image' && media.type !== 'video')) return;
        const list = visualTrackClips.get(clip.trackId) || [];
        list.push(clip);
        visualTrackClips.set(clip.trackId, list);
    });
    visualTrackClips.forEach((list) => list.sort((a, b) => a.start - b.start));

    activeClips.forEach(clip => {
        const media = env.mediaMap.get(clip.mediaId);
        const element = env.elements.get(clip.mediaId);

        if (!media || !element) return;

        const sourceIn = clip.sourceIn ?? 0;
        const sourceOut = clip.sourceOut ?? (sourceIn + clip.duration);
        const sourceRange = Math.max(0.001, sourceOut - sourceIn);
        // A speed ramp (video only) replaces the one speed: the source position and the pace come from the ramp.
        const ramp = media.type === 'video' ? normalizeSpeedRamp(clip.speedRamp) : null;
        const timelineLocalTime = Math.max(0, playhead - clip.start);
        const rampNow = ramp ? speedRampAt(ramp, sourceRange, timelineLocalTime) : null;
        const speed = ramp ? speedRampAverage(ramp, sourceRange) : Math.max(0.05, clip.speed || 1);
        const unclampedClipTime = sourceIn + (rampNow ? rampNow.sourceOffset : timelineLocalTime * speed);
        const clipTime = Math.max(sourceIn, Math.min(sourceOut, unclampedClipTime));
        const keyframeTime = timelineLocalTime * speed;
        const progress = (clipTime - sourceIn) / sourceRange;

        // Calculate Volume with Keyframes
        let volume = clip.volume !== undefined ? clip.volume : 1;
        if (clip.keyframes) {
            volume = getKeyframeValue(clip.keyframes, 'volume', keyframeTime, volume);
        }

        // Audio Handling
        if (media.type === 'audio' || media.type === 'video') {
            const mediaEl = element as HTMLMediaElement;
            // The sound of a ramped clip is muted (it cannot follow a changing speed); the export leaves it out too.
            mediaEl.volume = ramp ? 0 : Math.max(0, Math.min(1, volume));
            if (media.type === 'video') {
                // A ramped picture plays at the ramp's current pace so it does not jump; other video stays at normal rate.
                const videoRate = rampNow ? Math.min(8, Math.max(0.0625, rampNow.speed)) : 1;
                if (Math.abs(mediaEl.playbackRate - videoRate) > 0.01) mediaEl.playbackRate = videoRate;
            }
            // An audio clip played faster or slower (a dub line sped up to fit) plays at that speed with its pitch kept, so it stays in
            // step with the Timeline instead of being thrown back to where it should be every few seconds.
            if (media.type === 'audio') {
                const rate = Math.min(4, Math.max(0.25, speed));
                if (Math.abs(mediaEl.playbackRate - rate) > 0.001) mediaEl.playbackRate = rate;
                (mediaEl as HTMLMediaElement & { preservesPitch?: boolean }).preservesPitch = true;
            }

            // Sync Check
            // A paused picture is put in the middle of its frame: a time exactly on a boundary can show the frame before (APP-811).
            const seekTime = !env.isPlaying && media.type === 'video' ? frameSeekTime(clipTime, getActiveFrameRate().fps) : clipTime;
            const drift = Math.abs(mediaEl.currentTime - seekTime);
            if ((env.isPlaying && drift > 0.3) || (!env.isPlaying && drift > 0.02)) {
                mediaEl.currentTime = seekTime;
            }

            if (env.isPlaying && mediaEl.paused) {
                mediaEl.play().catch(() => { });
            } else if (!env.isPlaying && !mediaEl.paused) {
                mediaEl.pause();
            }
        }

        if (media.type === 'audio') return; // Don't draw audio
        if (env.skipPicture) return; // the picture comes from a rendered file

        // Visual Rendering
        ctx.save();

        // 0. Apply Blending Mode
        if (clip.blendMode && clip.blendMode !== 'normal') {
            ctx.globalCompositeOperation = clip.blendMode;
        }

        // 1. Base Transform
        const transform = clip.transform || { scale: 1, opacity: 1, position: { x: 50, y: 50 } };

        // 2. Keyframe Interpolation
        let kfScale = getKeyframeValue(clip.keyframes, 'scale', keyframeTime, transform.scale);
        let kfX = getKeyframeValue(clip.keyframes, 'x', keyframeTime, transform.position.x);
        let kfY = getKeyframeValue(clip.keyframes, 'y', keyframeTime, transform.position.y);
        let kfOpacity = getKeyframeValue(clip.keyframes, 'opacity', keyframeTime, transform.opacity);
        const kfRotation = getKeyframeValue(clip.keyframes, 'rotation', keyframeTime, transform.rotation ?? 0);

        // 3. Ken Burns (Additive if enabled, overrides keyframes for simplicity in this demo, or combines)
        // Let's prioritize Ken Burns if enabled, else Keyframes, else Static
        if (clip.kenBurns && clip.kenBurns.enabled) {
            const p = progress; // Linear interpolation for Ken Burns
            const start = clip.kenBurns.start;
            const end = clip.kenBurns.end;
            kfScale = start.scale + (end.scale - start.scale) * p;
            kfX = start.x + (end.x - start.x) * p;
            kfY = start.y + (end.y - start.y) * p;
        }

        let transitionProgress = 0;
        let transitionActive = false;
        let outgoingAlpha = 1;
        let outgoingXOffset = 0;
        let outgoingYOffset = 0;
        let outgoingBlur = 0;
        let outgoingScaleOffset = 0;
        let whiteOverlayAlpha = 0;
        let burnOverlayAlpha = 0;
        let nextTransitionClip: TimelineClip | null = null;
        const transitionType = clip.transitionOut?.type;
        const transitionDuration = Math.max(0, clip.transitionOut?.duration || 0);
        if (transitionType && transitionDuration > 0) {
            const transitionStart = clip.end - transitionDuration;
            if (playhead >= transitionStart && playhead <= clip.end) {
                transitionActive = true;
                transitionProgress = Math.min(1, Math.max(0, (playhead - transitionStart) / transitionDuration));
                const sameTrackClips = visualTrackClips.get(clip.trackId) || [];
                const currentIndex = sameTrackClips.findIndex((entry) => entry.id === clip.id);
                if (currentIndex >= 0) {
                    for (let i = currentIndex + 1; i < sameTrackClips.length; i++) {
                        const candidate = sameTrackClips[i];
                        if (candidate.start >= clip.end - 0.001) {
                            nextTransitionClip = candidate;
                            break;
                        }
                    }
                }
                const outgoingSlide = slideFrame(transitionType, transitionProgress);
                if (outgoingSlide) {
                    outgoingXOffset = outgoingSlide.outgoing.x * canvas.width;
                    outgoingYOffset = outgoingSlide.outgoing.y * canvas.height;
                    outgoingBlur = outgoingSlide.blur * (canvas.width / 80);
                }
                switch (transitionType) {
                    case TransitionType.CROSS_FADE:
                    case TransitionType.FADE_TO_BLACK:
                    case TransitionType.FADE_TO_WHITE:
                        outgoingAlpha = 1 - transitionProgress;
                        break;
                    case TransitionType.DIP_TO_WHITE:
                        outgoingAlpha = transitionProgress < 0.5 ? (1 - transitionProgress * 2) : 0;
                        whiteOverlayAlpha = Math.max(0, 1 - Math.abs(transitionProgress * 2 - 1)) * 0.8;
                        break;
                    case TransitionType.ZOOM_IN:
                        outgoingScaleOffset = transitionProgress * 0.12;
                        outgoingAlpha = 1;
                        break;
                    case TransitionType.GLITCH_CUT:
                        outgoingAlpha = 1 - transitionProgress;
                        outgoingXOffset = Math.sin(playhead * 120) * 34 * (1 - transitionProgress);
                        whiteOverlayAlpha = Math.max(whiteOverlayAlpha, Math.max(0, 0.28 - Math.abs(transitionProgress - 0.5) * 0.7));
                        break;
                    case TransitionType.LIGHTNING_FLASH:
                        outgoingAlpha = transitionProgress < 0.58 ? 1 - transitionProgress * 1.3 : 0;
                        whiteOverlayAlpha = Math.max(whiteOverlayAlpha, Math.sin(transitionProgress * Math.PI) * 0.95);
                        break;
                    case TransitionType.FILM_BURN:
                        outgoingAlpha = 1 - transitionProgress * 0.92;
                        burnOverlayAlpha = Math.max(burnOverlayAlpha, Math.sin(transitionProgress * Math.PI) * 0.85);
                        break;
                    default:
                        break;
                }
                if (transitionType === TransitionType.FADE_TO_WHITE) {
                    // Rises to 0.7 in the middle and falls back to 0 at the end, so the next shot does not appear from under a veil (APP-200).
                    whiteOverlayAlpha = Math.sin(transitionProgress * Math.PI) * 0.7;
                }
            }
        }

        // Apply Context Transformations
        ctx.globalAlpha = Math.max(0, Math.min(1, kfOpacity * outgoingAlpha));

        const filters = normalizeFilters(clip.filters);
        const activeEffects: ActiveClipEffect[] = getClipEffectLayers(clip)
            .filter((entry) => entry.enabled !== false)
            .map((entry) => {
                const baseIntensity = Math.max(0, Math.min(100, entry.intensity ?? 100));
                const keyframedIntensity = getKeyframeValue(
                    clip.keyframes,
                    'effectIntensity',
                    keyframeTime,
                    baseIntensity,
                    entry.id,
                );
                return {
                    ...entry,
                    resolvedIntensity: Math.max(0, Math.min(100, keyframedIntensity)) / 100,
                };
            })
            .filter((entry) => entry.resolvedIntensity > 0.001);

        let filterString = appendStyleEffectFilters(buildFilterString(filters), activeEffects);
        if (outgoingBlur > 0.05) filterString = `${filterString} blur(${outgoingBlur.toFixed(2)}px)`;

        const grainStrength = getGrainStrength(filters);
        const halationStrength = getHalationStrength(filters);
        const bloomStrength = getBloomStrength(filters);
        const vignetteStrength = getVignetteStrength(filters);
        const hasCustomLut = filters.lut === 'custom' && filters.customLut && filters.lutIntensity > 0;

        // Calculate positioning
        const centerX = (canvas.width * kfX) / 100 + outgoingXOffset;
        const centerY = (canvas.height * kfY) / 100 + outgoingYOffset;

        ctx.translate(centerX, centerY);
        // Rotation (degrees, clockwise) around the clip centre.
        if (kfRotation) ctx.rotate((kfRotation * Math.PI) / 180);
        ctx.scale(kfScale + outgoingScaleOffset, kfScale + outgoingScaleOffset);

        let drawW = 0;
        let drawH = 0;

        const drawWithCustomLut = (source: CanvasImageSource) => {
            const scratch = getScratchCanvas(drawW, drawH);
            const scratchCtx = scratch.getContext('2d');
            if (!scratchCtx) return;
            scratchCtx.clearRect(0, 0, scratch.width, scratch.height);
            scratchCtx.filter = filterString.trim() || 'none';
            scratchCtx.drawImage(source, 0, 0, scratch.width, scratch.height);
            try {
                const imageData = scratchCtx.getImageData(0, 0, scratch.width, scratch.height);
                applyCubeLutToImageData(imageData, filters.customLut!, filters.lutIntensity / 100);
                scratchCtx.putImageData(imageData, 0, 0);
            } catch (error) {
                console.warn('Custom LUT skipped (tainted canvas)', error);
            }
            ctx.filter = 'none';
            ctx.drawImage(scratch, -drawW / 2, -drawH / 2, drawW, drawH);
            const glowBaseFilter = '';
            const halationIntensity = Math.min(1, Math.max(0, halationStrength / 100));
            const bloomIntensity = Math.min(1, Math.max(0, bloomStrength / 100));
            drawGlowOverlay(ctx, scratch, drawW, drawH, glowBaseFilter, halationStrength, {
                blur: 8 + halationIntensity * 18,
                opacity: Math.min(0.45, halationIntensity * 0.4),
                tint: true,
            });
            drawGlowOverlay(ctx, scratch, drawW, drawH, glowBaseFilter, bloomStrength, {
                blur: 6 + bloomIntensity * 20,
                opacity: Math.min(0.45, bloomIntensity * 0.5),
                tint: false,
            });
        };

        const drawBase = (source: CanvasImageSource) => {
            ctx.filter = filterString.trim() || 'none';
            ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
            const halationIntensity = Math.min(1, Math.max(0, halationStrength / 100));
            const bloomIntensity = Math.min(1, Math.max(0, bloomStrength / 100));
            drawGlowOverlay(ctx, source, drawW, drawH, filterString.trim(), halationStrength, {
                blur: 8 + halationIntensity * 18,
                opacity: Math.min(0.45, halationIntensity * 0.4),
                tint: true,
            });
            drawGlowOverlay(ctx, source, drawW, drawH, filterString.trim(), bloomStrength, {
                blur: 6 + bloomIntensity * 20,
                opacity: Math.min(0.45, bloomIntensity * 0.5),
                tint: false,
            });
        };

        // Chroma key comes before everything else on the picture, as in the HQ export.
        const keyedSource = (source: CanvasImageSource, width: number, height: number): CanvasImageSource => {
            if (!isUsableColorKey(clip.chromaKey) || !width || !height) return source;
            const scale = Math.min(1, canvas.width / width, canvas.height / height);
            const keyed = keyCanvasRef.current ?? (keyCanvasRef.current = document.createElement('canvas'));
            keyed.width = Math.max(1, Math.round(width * scale));
            keyed.height = Math.max(1, Math.round(height * scale));
            const keyedCtx = keyed.getContext('2d', { willReadFrequently: true });
            if (!keyedCtx) return source;
            keyedCtx.drawImage(source, 0, 0, keyed.width, keyed.height);
            try {
                const imageData = keyedCtx.getImageData(0, 0, keyed.width, keyed.height);
                applyColorKeyToImageData(imageData, clip.chromaKey);
                keyedCtx.putImageData(imageData, 0, 0);
            } catch (error) {
                console.warn('Chroma key skipped (tainted canvas)', error);
                return source;
            }
            return keyed;
        };

        // Draw Video or Image
        if (media.type === 'video') {
            const videoEl = element as HTMLVideoElement;
            if (videoEl.readyState < 2) {
                // Keep seeking while paused so the current frame appears once decoded.
                const pausedSeek = frameSeekTime(clipTime, getActiveFrameRate().fps);
                if (!env.isPlaying && Number.isFinite(clipTime) && Math.abs(videoEl.currentTime - pausedSeek) > 0.04) {
                    try { videoEl.currentTime = pausedSeek; } catch {
                        // Ignore seek errors for not-yet-ready media.
                    }
                }
            }
            if (videoEl.readyState >= 2) {
                drawW = canvas.width;
                drawH = drawW / (videoEl.videoWidth / videoEl.videoHeight);
                const fxVideo = applyFxStack(keyedSource(videoEl, videoEl.videoWidth, videoEl.videoHeight), clip.fxStack, clipTime, { keyframeTime, maxDimension: env.fxMaxDimension });
                if (hasCustomLut) {
                    drawWithCustomLut(fxVideo);
                } else {
                    drawBase(fxVideo);
                }
            }
        } else if (media.type === 'image') {
            const imgEl = element as HTMLImageElement;
            if (imgEl.complete) {
                const ratio = imgEl.width / imgEl.height;
                const canvasRatio = canvas.width / canvas.height;

                if (ratio > canvasRatio) {
                    drawW = canvas.width;
                    drawH = canvas.width / ratio;
                } else {
                    drawH = canvas.height;
                    drawW = canvas.height * ratio;
                }
                const fxImage = applyFxStack(keyedSource(imgEl, imgEl.naturalWidth, imgEl.naturalHeight), clip.fxStack, keyframeTime, { keyframeTime, maxDimension: env.fxMaxDimension });
                if (hasCustomLut) {
                    drawWithCustomLut(fxImage);
                } else {
                    drawBase(fxImage);
                }
            }
        }

        if (drawW && drawH && grainStrength > 0) {
            drawGrain(ctx, drawW, drawH, grainStrength);
        }
        if (drawW && drawH && vignetteStrength > 0) {
            drawVignette(ctx, drawW, drawH, vignetteStrength);
        }

        if (drawW && drawH) {
            activeEffects.forEach((entry) => {
                if (!hasOverlayRenderer(entry.effect)) return;
                switch (entry.effect) {
                    case EffectType.FIRE_OVERLAY:
                        drawFireOverlay(ctx, drawW, drawH, playhead, entry.resolvedIntensity);
                        break;
                    case EffectType.LIGHTNING_OVERLAY:
                        drawLightningOverlay(ctx, drawW, drawH, playhead, entry.resolvedIntensity);
                        break;
                    case EffectType.EXPLOSION_OVERLAY:
                        drawExplosionOverlay(ctx, drawW, drawH, playhead, entry.resolvedIntensity);
                        break;
                    case EffectType.GLITCH_OVERLAY:
                        drawGlitchOverlay(ctx, drawW, drawH, playhead, entry.resolvedIntensity);
                        break;
                    case EffectType.COMIC:
                        ctx.save();
                        ctx.globalCompositeOperation = 'overlay';
                        ctx.globalAlpha = 0.12 * entry.resolvedIntensity;
                        ctx.fillStyle = 'rgba(10, 10, 10, 0.8)';
                        for (let y = -drawH / 2; y <= drawH / 2; y += 4) {
                            ctx.fillRect(-drawW / 2, y, drawW, 1);
                        }
                        ctx.restore();
                        break;
                    default:
                        break;
                }
            });
        }

        // Text Overlay
        if (clip.textConfig) {
            ctx.filter = 'none';
            ctx.globalCompositeOperation = 'source-over';
            ctx.restore();
            ctx.save();
            const contrast = drawTitle(ctx, clip, keyframeTime, canvas.width, canvas.height);
            env.onTitleDrawn?.(clip.id, contrast);
        }

        ctx.restore();

        if (transitionActive && nextTransitionClip && transitionType && transitionType !== TransitionType.FADE_TO_BLACK) {
            const nextMedia = env.mediaMap.get(nextTransitionClip.mediaId);
            const nextElement = env.elements.get(nextTransitionClip.mediaId);
            if (nextMedia && nextElement && (nextMedia.type === 'video' || nextMedia.type === 'image')) {
                const nextTransform = nextTransitionClip.transform || { scale: 1, opacity: 1, position: { x: 50, y: 50 } };
                const nextFilters = normalizeFilters(nextTransitionClip.filters);
                const nextRamp = nextMedia.type === 'video' ? normalizeSpeedRamp(nextTransitionClip.speedRamp) : null;
                const nextLocalTime = Math.max(0, playhead - nextTransitionClip.start);
                const nextRampRange = Math.max(0.001, (nextTransitionClip.sourceOut ?? ((nextTransitionClip.sourceIn ?? 0) + nextTransitionClip.duration)) - (nextTransitionClip.sourceIn ?? 0));
                const nextSpeed = nextRamp ? speedRampAverage(nextRamp, nextRampRange) : Math.max(0.05, nextTransitionClip.speed || 1);
                const nextKeyframeTime = nextLocalTime * nextSpeed;
                const nextEffects: ActiveClipEffect[] = getClipEffectLayers(nextTransitionClip)
                    .filter((entry) => entry.enabled !== false)
                    .map((entry) => {
                        const baseIntensity = Math.max(0, Math.min(100, entry.intensity ?? 100));
                        const keyframedIntensity = getKeyframeValue(
                            nextTransitionClip.keyframes,
                            'effectIntensity',
                            nextKeyframeTime,
                            baseIntensity,
                            entry.id,
                        );
                        return {
                            ...entry,
                            resolvedIntensity: Math.max(0, Math.min(100, keyframedIntensity)) / 100,
                        };
                    })
                    .filter((entry) => entry.resolvedIntensity > 0.001);
                const nextFilterString = appendStyleEffectFilters(buildFilterString(nextFilters), nextEffects);

                let incomingAlpha = transitionProgress;
                let incomingXOffset = 0;
                let incomingYOffset = 0;
                let incomingBlur = 0;
                let incomingScale = 1;
                switch (transitionType) {
                    case TransitionType.CROSS_FADE:
                    case TransitionType.FADE_TO_WHITE:
                        incomingAlpha = transitionProgress;
                        break;
                    case TransitionType.DIP_TO_WHITE:
                        incomingAlpha = transitionProgress > 0.5 ? (transitionProgress - 0.5) * 2 : 0;
                        break;
                    case TransitionType.ZOOM_IN:
                        incomingAlpha = transitionProgress;
                        incomingScale = 1.08 - transitionProgress * 0.08;
                        break;
                    case TransitionType.GLITCH_CUT:
                        incomingAlpha = transitionProgress;
                        incomingXOffset = Math.sin(playhead * 130 + 1.7) * 26 * transitionProgress;
                        break;
                    case TransitionType.LIGHTNING_FLASH:
                        incomingAlpha = transitionProgress > 0.34 ? (transitionProgress - 0.34) / 0.66 : 0;
                        incomingXOffset = Math.sin(playhead * 80) * 8 * (1 - transitionProgress);
                        break;
                    case TransitionType.FILM_BURN:
                        incomingAlpha = transitionProgress > 0.18 ? (transitionProgress - 0.18) / 0.82 : 0;
                        burnOverlayAlpha = Math.max(burnOverlayAlpha, Math.sin(transitionProgress * Math.PI) * 0.85);
                        break;
                    default:
                        incomingAlpha = transitionProgress;
                        break;
                }

                const incomingSlide = slideFrame(transitionType, transitionProgress);
                if (incomingSlide) {
                    incomingAlpha = 1;
                    incomingXOffset = incomingSlide.incoming.x * canvas.width;
                    incomingYOffset = incomingSlide.incoming.y * canvas.height;
                    incomingBlur = incomingSlide.blur * (canvas.width / 80);
                }

                let nextDrawW = 0;
                let nextDrawH = 0;
                let drawableSource: CanvasImageSource | null = null;

                if (nextMedia.type === 'video') {
                    const nextVideo = nextElement as HTMLVideoElement;
                    const nextSourceIn = nextTransitionClip.sourceIn ?? 0;
                    const nextSourceOut = nextTransitionClip.sourceOut ?? (nextSourceIn + nextTransitionClip.duration);
                    const nextClipTime = Math.max(
                        nextSourceIn,
                        Math.min(nextSourceOut, nextSourceIn + (nextRamp ? speedRampAt(nextRamp, nextRampRange, nextLocalTime).sourceOffset : nextLocalTime * nextSpeed)),
                    );
                    if (nextVideo.readyState >= 2) {
                        const drift = Math.abs(nextVideo.currentTime - nextClipTime);
                        if (drift > 0.08) {
                            nextVideo.currentTime = nextClipTime;
                        }
                        nextDrawW = canvas.width;
                        nextDrawH = nextDrawW / (nextVideo.videoWidth / nextVideo.videoHeight);
                        drawableSource = applyFxStack(nextVideo, nextTransitionClip.fxStack, nextClipTime, { keyframeTime: nextKeyframeTime, maxDimension: env.fxMaxDimension });
                    }
                } else if (nextMedia.type === 'image') {
                    const nextImage = nextElement as HTMLImageElement;
                    if (nextImage.complete) {
                        const ratio = nextImage.width / nextImage.height;
                        const canvasRatio = canvas.width / canvas.height;
                        if (ratio > canvasRatio) {
                            nextDrawW = canvas.width;
                            nextDrawH = canvas.width / ratio;
                        } else {
                            nextDrawH = canvas.height;
                            nextDrawW = canvas.height * ratio;
                        }
                        drawableSource = applyFxStack(nextImage, nextTransitionClip.fxStack, nextLocalTime, { keyframeTime: nextKeyframeTime, maxDimension: env.fxMaxDimension });
                    }
                }

                if (drawableSource && nextDrawW > 0 && nextDrawH > 0) {
                    ctx.save();
                    ctx.globalCompositeOperation = 'source-over';
                    ctx.globalAlpha = Math.max(0, Math.min(1, incomingAlpha * (nextTransform.opacity || 1)));
                    const nextCenterX = (canvas.width * nextTransform.position.x) / 100 + incomingXOffset;
                    const nextCenterY = (canvas.height * nextTransform.position.y) / 100 + incomingYOffset;
                    ctx.translate(nextCenterX, nextCenterY);
                    if (nextTransform.rotation) ctx.rotate((nextTransform.rotation * Math.PI) / 180);
                    ctx.scale((nextTransform.scale || 1) * incomingScale, (nextTransform.scale || 1) * incomingScale);
                    ctx.filter = `${nextFilterString}${incomingBlur > 0.05 ? ` blur(${incomingBlur.toFixed(2)}px)` : ''}`.trim() || 'none';
                    ctx.drawImage(drawableSource, -nextDrawW / 2, -nextDrawH / 2, nextDrawW, nextDrawH);
                    ctx.restore();
                }
            }
        }

        if (transitionActive && whiteOverlayAlpha > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = Math.max(0, Math.min(1, whiteOverlayAlpha));
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.restore();
        }

        if (transitionActive && burnOverlayAlpha > 0) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = Math.max(0, Math.min(1, burnOverlayAlpha));
            const burnGradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
            burnGradient.addColorStop(0, 'rgba(255, 245, 190, 0.9)');
            burnGradient.addColorStop(0.38, 'rgba(255, 180, 66, 0.62)');
            burnGradient.addColorStop(0.72, 'rgba(255, 86, 28, 0.45)');
            burnGradient.addColorStop(1, 'rgba(20, 5, 0, 0.15)');
            ctx.fillStyle = burnGradient;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.restore();
        }
    });

    if (hasActiveTextOverlay && !env.skipPicture && !env.hideGuides) {
        drawTitleSafeGuides(ctx, canvas.width, canvas.height);
    }

    // Pause inactive media
    env.elements.forEach((el, id) => {
        const isUsedActive = activeClips.some(c => c.mediaId === id);
        if (!isUsedActive) {
            if (el instanceof HTMLVideoElement && !el.paused) el.pause();
            if (el instanceof HTMLAudioElement && !el.paused) el.pause();
        }
    });
};
