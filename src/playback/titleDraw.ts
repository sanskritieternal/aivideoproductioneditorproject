/**
 * How a title clip is drawn: its words, plate, place, motion (keyframes), blur and auto contrast.
 *
 * The Program monitor (compositor.ts) and the FFmpeg export (fx/titleBake.ts) both draw titles through `drawTitle`, so what the
 * monitor shows is what the exported file gets. Sizes are written for a picture 1080 lines high and scale with the picture that is
 * drawn, so a title takes the same share of the frame at every size.
 */
import type { Keyframe, TimelineClip } from '../types.ts';
import { interpolateKeyframes } from '../fx/keyframes.ts';

/** What auto contrast picked: dark words on a light picture, or light words on a dark one. Null: the clip's own colours. */
export type TitleContrast = 'dark-text' | 'light-text' | null;

export const titleScale = (pictureHeight: number) => pictureHeight / 1080;

const valueAt = (clip: TimelineClip, property: Keyframe['property'], time: number, fallback: number) => {
    const own = (clip.keyframes ?? []).filter((frame) => frame.property === property);
    return own.length === 0 ? fallback : interpolateKeyframes(own, time, fallback);
};

/** The animated values of a title at a clip-local time. */
export const titleMotionAt = (clip: TimelineClip, keyframeTime: number) => {
    const transform = clip.transform || { scale: 1, opacity: 1, position: { x: 50, y: 50 } };
    return {
        scale: Math.max(0.1, valueAt(clip, 'scale', keyframeTime, transform.scale)),
        x: valueAt(clip, 'x', keyframeTime, transform.position.x),
        y: valueAt(clip, 'y', keyframeTime, transform.position.y),
        opacity: Math.max(0, Math.min(1, valueAt(clip, 'opacity', keyframeTime, transform.opacity))),
        blur: Math.max(0, valueAt(clip, 'textBlur', keyframeTime, 0)),
    };
};

export const fillRoundedRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
) => {
    const safeRadius = Math.max(0, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    ctx.moveTo(x + safeRadius, y);
    ctx.lineTo(x + width - safeRadius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
    ctx.lineTo(x + width, y + height - safeRadius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height);
    ctx.lineTo(x + safeRadius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
    ctx.lineTo(x, y + safeRadius);
    ctx.quadraticCurveTo(x, y, x + safeRadius, y);
    ctx.closePath();
    ctx.fill();
};

export const sampleCanvasLuminance = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
) => {
    const sx = Math.max(0, Math.floor(x));
    const sy = Math.max(0, Math.floor(y));
    const sw = Math.max(1, Math.min(ctx.canvas.width - sx, Math.ceil(width)));
    const sh = Math.max(1, Math.min(ctx.canvas.height - sy, Math.ceil(height)));
    if (sw <= 0 || sh <= 0) return null;

    try {
        const imageData = ctx.getImageData(sx, sy, sw, sh);
        let total = 0;
        let pixels = 0;
        for (let index = 0; index < imageData.data.length; index += 4) {
            const alpha = imageData.data[index + 3] / 255;
            if (alpha <= 0.01) continue;
            const r = imageData.data[index] / 255;
            const g = imageData.data[index + 1] / 255;
            const b = imageData.data[index + 2] / 255;
            total += (0.2126 * r + 0.7152 * g + 0.0722 * b) * alpha;
            pixels += 1;
        }
        return pixels > 0 ? total / pixels : null;
    } catch {
        return null;
    }
};

/**
 * Draws one title clip onto a canvas of the given size. With `contrast` left out, auto contrast is decided from what is already on
 * the canvas; the export gives the decision, because its title canvas has no picture under the words. Returns the decision used.
 * The canvas state is restored; the caller has already reset filter and blend mode.
 */
export const drawTitle = (
    ctx: CanvasRenderingContext2D,
    clip: TimelineClip,
    keyframeTime: number,
    canvasWidth: number,
    canvasHeight: number,
    contrast?: TitleContrast,
): TitleContrast => {
    if (!clip.textConfig) return null;
    const { content, font, color, position, background, autoContrast } = clip.textConfig;
    const lines = content.split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length === 0) return null;

    const unit = titleScale(canvasHeight);
    const size = clip.textConfig.size * unit;
    const motion = titleMotionAt(clip, keyframeTime);
    const lineHeight = size * 1.12;
    const totalHeight = Math.max(lineHeight, lines.length * lineHeight);
    ctx.font = `${size}px ${font}`;
    const maxLineWidth = lines.reduce((max, line) => Math.max(max, ctx.measureText(line).width), size * 0.7);
    let baseBlockX = (canvasWidth - maxLineWidth) / 2;
    let baseBlockY = (canvasHeight - totalHeight) / 2;

    if (position.includes('left')) baseBlockX = canvasWidth * 0.08;
    if (position.includes('right')) baseBlockX = canvasWidth * 0.92 - maxLineWidth;
    if (position.includes('top')) baseBlockY = canvasHeight * 0.08;
    if (position.includes('bottom')) baseBlockY = canvasHeight * 0.9 - totalHeight;

    let decided: TitleContrast = null;
    if (autoContrast) {
        if (contrast !== undefined) {
            decided = contrast;
        } else {
            const samplePaddingX = ((background?.paddingX ?? 16) + 8) * unit;
            const samplePaddingY = ((background?.paddingY ?? 10) + 6) * unit;
            const luminance = sampleCanvasLuminance(
                ctx,
                baseBlockX - samplePaddingX,
                baseBlockY - samplePaddingY,
                maxLineWidth + samplePaddingX * 2,
                totalHeight + samplePaddingY * 2,
            );
            if (luminance !== null) decided = luminance > 0.58 ? 'dark-text' : 'light-text';
        }
    }

    const resolvedBackground = background ? { ...background } : undefined;
    let resolvedTextColor = color;
    let resolvedStroke = 'rgba(2, 6, 23, 0.92)';

    if (decided === 'dark-text') {
        resolvedTextColor = '#0f172a';
        resolvedStroke = 'rgba(248, 250, 252, 0.9)';
        if (resolvedBackground) {
            resolvedBackground.color = '#f8fafc';
            resolvedBackground.opacity = Math.max(0.78, resolvedBackground.opacity ?? 0.78);
        }
    } else if (decided === 'light-text') {
        resolvedTextColor = '#f8fafc';
        resolvedStroke = 'rgba(2, 6, 23, 0.96)';
        if (resolvedBackground) {
            resolvedBackground.color = '#020617';
            resolvedBackground.opacity = Math.max(0.72, resolvedBackground.opacity ?? 0.72);
        }
    }

    const baseCenterX = baseBlockX + maxLineWidth / 2 + ((motion.x - 50) * canvasWidth) / 100;
    const baseCenterY = baseBlockY + totalHeight / 2 + ((motion.y - 50) * canvasHeight) / 100;
    const localBlockX = -maxLineWidth / 2;
    const localBlockY = -totalHeight / 2;
    const textXLocal = position.includes('left')
        ? localBlockX
        : position.includes('right')
            ? localBlockX + maxLineWidth
            : 0;

    ctx.save();
    ctx.globalAlpha = motion.opacity;
    ctx.translate(baseCenterX, baseCenterY);
    ctx.scale(motion.scale, motion.scale);
    ctx.textAlign = position.includes('left') ? 'left' : position.includes('right') ? 'right' : 'center';
    ctx.textBaseline = 'top';
    ctx.lineWidth = size / 10;

    if (resolvedBackground && resolvedBackground.enabled !== false) {
        const paddingX = (resolvedBackground.paddingX ?? 16) * unit;
        const paddingY = (resolvedBackground.paddingY ?? 10) * unit;
        const radius = (resolvedBackground.radius ?? 16) * unit;
        const boxHeight = totalHeight + paddingY * 2;
        const boxWidth = maxLineWidth + paddingX * 2;
        const fillY = localBlockY - paddingY;
        let fillX = localBlockX - paddingX;
        let fillWidth = boxWidth;

        if (resolvedBackground.style === 'lower-third-bar') {
            fillWidth = Math.max(boxWidth, canvasWidth * 0.42);
            fillX = position.includes('right')
                ? localBlockX + maxLineWidth - fillWidth + paddingX
                : position.includes('center')
                    ? -fillWidth / 2
                    : localBlockX - paddingX;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, resolvedBackground.opacity ?? 0.72));
        ctx.fillStyle = resolvedBackground.color || '#020617';
        fillRoundedRect(ctx, fillX, fillY, fillWidth, boxHeight, radius);
        ctx.restore();
    }

    ctx.strokeStyle = resolvedStroke;
    ctx.fillStyle = resolvedTextColor;
    ctx.filter = motion.blur > 0.01 ? `blur(${(motion.blur * unit).toFixed(2)}px)` : 'none';
    lines.forEach((line, index) => {
        const lineY = localBlockY + index * lineHeight;
        ctx.strokeText(line, textXLocal, lineY);
        ctx.fillText(line, textXLocal, lineY);
    });
    ctx.restore();
    return decided;
};
