// Aspect ratios, cinemascope cropping and the style and framing hints added to prompts.

import type { MediaItem } from '../../types';

export type AspectRatioOption = '16:9' | '9:16' | '4:3' | '3:4' | '1:1' | '21:9' | '2.39:1' | '235:100' | '239:100';
export const ASPECT_RATIO_VALUES: AspectRatioOption[] = ['16:9', '9:16', '4:3', '3:4', '1:1', '21:9', '2.39:1', '235:100', '239:100'];
export type ModelAspectRatio = '16:9' | '9:16' | '4:3' | '3:4' | '1:1';

export const CINEMASCOPE_RATIOS: Record<string, number> = {
    '21:9': 21 / 9,
    '2.39:1': 2.39,
    '239:100': 2.39,
    '235:100': 2.35,
};

export const PHOTOREALISM_HINT = 'realistic lighting, natural textures, real-world detail, lifelike skin tones, no illustration, no CGI';
export const isPhotorealisticStyle = (style: string) => /photo\s*real|photoreal/i.test(style);
export const isCinemascopeRatio = (ratio: AspectRatioOption) => ratio in CINEMASCOPE_RATIOS;

/** CSS aspect-ratio value for a project aspect option — frames and tiles follow the chosen format instead of a fixed 16:9. */
export const aspectRatioToCss = (ratio: AspectRatioOption | undefined): string => {
    switch (ratio) {
        case '9:16': return '9 / 16';
        case '4:3': return '4 / 3';
        case '3:4': return '3 / 4';
        case '1:1': return '1 / 1';
        case '21:9': return '21 / 9';
        case '2.39:1': return '2.39 / 1';
        case '235:100': return '2.35 / 1';
        case '239:100': return '2.39 / 1';
        default: return '16 / 9';
    }
};

export const isPortraitAspect = (ratio: AspectRatioOption | undefined) => ratio === '9:16' || ratio === '3:4';
export const getCinemascopeRatio = (ratio: AspectRatioOption) => CINEMASCOPE_RATIOS[ratio];

export const formatCinemascopeLabel = (ratio: AspectRatioOption) => {
    if (ratio === '235:100') return '2.35:1';
    if (ratio === '239:100') return '2.39:1';
    return ratio;
};

export const buildCinemascopeHint = (ratio: AspectRatioOption, override?: string) => {
    if (override) return override;
    return `cinemascope ${formatCinemascopeLabel(ratio)}, anamorphic de-squeezed, widescreen framing`;
};

export const buildVerticalCompositionHint = () =>
    'native 9:16 vertical composition, subject centered on the X-axis, eyeline near the upper third, minimal headroom, horizon near the lower third, vertical depth layers from bottom to top, favor 40mm-70mm lensing, avoid ultra-wide distortion and rapid horizontal pans, prioritize full-body singles or vertically isolated details, keep critical action inside the centered safe zone for 4:5 previews and mobile UI overlays';

export const buildAspectRatioPromptHint = (ratio: AspectRatioOption, override?: string) => {
    if (ratio === '9:16') {
        return buildVerticalCompositionHint();
    }
    if (isCinemascopeRatio(ratio)) {
        return `${buildCinemascopeHint(ratio, override)}, compose for width, lateral blocking, asymmetrical negative space, layered left-to-right depth, panoramic horizon, and deliberate side-to-side motion`;
    }
    return '';
};

export const buildStylePrompt = (style: string) => {
    const clean = style.trim();
    if (!clean) return '';
    if (isPhotorealisticStyle(clean)) {
        return `${clean}, ${PHOTOREALISM_HINT}`;
    }
    return clean;
};

export const resolveModelAspectRatio = (ratio: AspectRatioOption): ModelAspectRatio => (
    isCinemascopeRatio(ratio) ? '16:9' : (ratio as ModelAspectRatio)
);

export const cropImageToAspectRatio = async (url: string, targetRatio: number): Promise<string> => {
    try {
        const response = await fetch(url);
        const blob = await response.blob();
        const bitmap = await createImageBitmap(blob);
        const srcWidth = bitmap.width;
        const srcHeight = bitmap.height;
        const srcRatio = srcWidth / srcHeight;

        if (Math.abs(srcRatio - targetRatio) < 0.01) {
            bitmap.close();
            return url;
        }

        let cropWidth = srcWidth;
        let cropHeight = srcHeight;
        let sx = 0;
        let sy = 0;

        if (srcRatio > targetRatio) {
            cropWidth = Math.round(srcHeight * targetRatio);
            sx = Math.round((srcWidth - cropWidth) / 2);
        } else {
            cropHeight = Math.round(srcWidth / targetRatio);
            sy = Math.round((srcHeight - cropHeight) / 2);
        }

        const canvas = document.createElement('canvas');
        canvas.width = cropWidth;
        canvas.height = cropHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            bitmap.close();
            return url;
        }
        ctx.drawImage(bitmap, sx, sy, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);
        bitmap.close();

        // Project saves can run long after this crop finishes and may cross an
        // isolated Studio Connect execution boundary. A blob URL is tied to the
        // renderer that created it, so persisting one can later fail with
        // "Failed to fetch". Keep the cropped pixels in a durable data URL until
        // the project service collects them into the project's media folder.
        const outputMime = /^image\/(png|jpeg|webp)$/i.test(blob.type)
            ? blob.type
            : 'image/jpeg';
        return canvas.toDataURL(outputMime, 0.95);
    } catch (error) {
        console.warn('Aspect ratio crop failed, using original image.', error);
        return url;
    }
};

export const applyCinemascopeCrop = async (media: MediaItem, aspectRatio: AspectRatioOption): Promise<MediaItem> => {
    const targetRatio = getCinemascopeRatio(aspectRatio);
    if (!targetRatio) return media;
    const croppedUrl = await cropImageToAspectRatio(media.url, targetRatio);
    return { ...media, url: croppedUrl };
};

export const ASPECT_RATIO_OPTIONS: Array<{ value: AspectRatioOption; label: string; icon: { w: number; h: number } }> = [
    { value: '16:9', label: '16:9', icon: { w: 22, h: 12 } },
    { value: '9:16', label: '9:16', icon: { w: 10, h: 18 } },
    { value: '4:3', label: '4:3', icon: { w: 18, h: 14 } },
    { value: '3:4', label: '3:4', icon: { w: 14, h: 18 } },
    { value: '1:1', label: '1:1', icon: { w: 14, h: 14 } },
    { value: '21:9', label: '21:9', icon: { w: 24, h: 10 } },
    { value: '2.39:1', label: '2.39:1', icon: { w: 24, h: 10 } },
    { value: '235:100', label: '2.35:1', icon: { w: 24, h: 10 } },
];
