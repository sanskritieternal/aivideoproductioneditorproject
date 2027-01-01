/**
 * Shared pure clip math & keyframe-preserving operations reused across
 * cut-pro, edit-pro, and sound-pro editOps modules (PKG-04).
 *
 * No React / DOM. Every function returns new objects/arrays and never mutates inputs.
 */

import { sliceKeyframes } from '../fx/keyframes.ts';

export const CLIP_EPS = 1e-6;

export type ClipKeyframeLike = { id: string; time: number };

export type BaseClip = {
    id: string;
    trackId: string;
    start: number;
    end: number;
    duration?: number;
    speed?: number;
    sourceIn?: number;
    sourceOut?: number;
    keyframes?: ClipKeyframeLike[];
};

export const clipSpeedOf = (clip: Pick<BaseClip, 'speed'>): number =>
    Math.max(0.05, clip.speed || 1);

export const clipSourceInOf = (clip: Pick<BaseClip, 'sourceIn'>, clampNonNegative = false): number =>
    clampNonNegative ? Math.max(0, clip.sourceIn ?? 0) : (clip.sourceIn ?? 0);

export const clipSourceOutOf = (clip: Pick<BaseClip, 'start' | 'end' | 'speed' | 'sourceIn' | 'sourceOut'>, clampNonNegative = false): number =>
    clip.sourceOut ?? (clipSourceInOf(clip, clampNonNegative) + (clip.end - clip.start) * clipSpeedOf(clip));

/**
 * Keeps keyframes anchored to the same source frames when a clip's head moves.
 * Positive `sourceOffset` slices & shifts left; negative shifts right (pulling head back out).
 */
export function shiftClipKeyframes<T extends BaseClip>(clip: T, sourceOffset: number): T {
    if (!clip.keyframes || Math.abs(sourceOffset) < CLIP_EPS) return clip;
    if (sourceOffset < 0) {
        return {
            ...clip,
            keyframes: clip.keyframes.map((frame) => ({ ...frame, time: frame.time - sourceOffset })),
        };
    }
    return { ...clip, keyframes: sliceKeyframes(clip.keyframes, sourceOffset) };
}

/**
 * Splits a clip at sequence time `at`. Returns null when `at` is not strictly inside.
 * Left keeps `clip.id`; right gets `rightId`. Keyframes follow their half.
 */
export function splitClipCore<T extends BaseClip>(
    clip: T,
    at: number,
    rightId: string,
    options: { clampSourceIn?: boolean; clearTransitionOut?: boolean } = {},
): [T, T] | null {
    if (!(at > clip.start + CLIP_EPS && at < clip.end - CLIP_EPS)) return null;
    const speed = clipSpeedOf(clip);
    const sIn = clipSourceInOf(clip, options.clampSourceIn);
    const sOut = clipSourceOutOf(clip, options.clampSourceIn);
    const offset = (at - clip.start) * speed;
    const sourceAt = sIn + offset;
    const left: T = { ...clip, end: at, sourceIn: sIn, sourceOut: sourceAt, duration: sourceAt - sIn };
    const right: T = { ...clip, id: rightId, start: at, sourceIn: sourceAt, sourceOut: sOut, duration: sOut - sourceAt };
    if (options.clearTransitionOut) {
        delete (left as { transitionOut?: unknown }).transitionOut;
    }
    if (clip.keyframes) {
        left.keyframes = sliceKeyframes(clip.keyframes, 0, offset);
        right.keyframes = sliceKeyframes(clip.keyframes, offset).map((frame) => ({ ...frame, id: `${frame.id}-r` }));
    }
    return [left, right];
}

/**
 * Restricts a clip to the sequence range [from, to] (subset of its own span)
 * while keeping keyframes anchored to the same source frames.
 */
export function cropClipCore<T extends BaseClip>(
    clip: T,
    from: number,
    to: number,
    options: { clampSourceIn?: boolean } = {},
): T {
    const speed = clipSpeedOf(clip);
    const head = Math.max(0, from - clip.start);
    const sIn = clipSourceInOf(clip, options.clampSourceIn) + head * speed;
    const sOut = sIn + (to - from) * speed;
    return shiftClipKeyframes(
        { ...clip, start: from, end: to, sourceIn: sIn, sourceOut: sOut, duration: sOut - sIn },
        head * speed,
    );
}
