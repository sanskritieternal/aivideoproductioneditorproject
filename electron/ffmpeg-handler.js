const ffmpeg = require('fluent-ffmpeg');
const { addLocalInput, LOCAL_ONLY_INPUT_OPTION } = require('./ffmpeg-protocols');
const { assertStillsReadable } = require('./still-check');
const { buildExportAss, isSubtitleClip } = require('../src/captionStyles/exportCaptions.ts');
const { getCaptionStyle, applyCaptionOverrides } = require('../src/captionStyles/captionStyles.ts');
const { assFilter } = require('../src/captionStyles/assFilter.ts');
const { captionFontsDir } = require('./caption-fonts');
const { captionLineMeasurer } = require('./caption-measure');
const ffmpegStatic = require('ffmpeg-static');
const path = require('path');
const { reserveOutputFile, reserveOutputFolder } = require('./export-output');
const os = require('os');
const fs = require('fs');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const extras = require('./export-extras');
const { needsShaping, complexTextAss } = require('./complex-text');
const { readTitleLayer, writeTitleSequence, buildTitleOverlay } = require('./title-layer');
const delivery = require('./export-settings');
const colorMatrix = require('./color-matrix');
const exportGuard = require('./export-guard');
const { createBatchGuard } = require('./batch-guard');
const speedRamp = require('./speed-ramp');
const { resolveProjectPath } = require('./projectPaths');
const { sensitiveReadReason } = require('./sensitive-paths');
const { isOldProxyName } = require('./proxy-remake');

const execFileAsync = promisify(execFile);
const ffmpegBinaryPath = ffmpegStatic ? ffmpegStatic.replace('app.asar', 'app.asar.unpacked') : 'ffmpeg';

if (ffmpegBinaryPath) {
    ffmpeg.setFfmpegPath(ffmpegBinaryPath);
}

// 23.976, 29.97 and 59.94 are 24, 30 and 60 divided by 1.001. A typed 29.97 would be read as 2997/100 by FFmpeg, so the NTSC rates are
// snapped to the exact number (30000/1001), which FFmpeg turns back into the exact fraction.
const exactFps = (value) => {
    const fps = Math.max(1, Number(value) || 30);
    for (const nominal of [24, 30, 60]) {
        if (Math.abs(fps - (nominal * 1000) / 1001) < 0.01) return (nominal * 1000) / 1001;
    }
    return fps;
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const formatNumber = (value, precision = 6) => Number(value || 0).toFixed(precision).replace(/\.?0+$/, '');

const DEFAULT_CLIP_FILTERS = {
    brightness: 100,
    contrast: 100,
    saturate: 100,
    hueRotate: 0,
    grain: 0,
    halation: 0,
    bloom: 0,
    vignette: 0,
    lut: 'none',
    lutIntensity: 100,
};

const FILM_LUT_DELTA = {
    'kodak-2383': { brightness: -2, contrast: 18, saturate: 8, hueRotate: 3 },
    'kodak-portra-400': { brightness: 4, contrast: -6, saturate: 14, hueRotate: 5 },
    'fuji-400h': { brightness: 2, contrast: -8, saturate: 6, hueRotate: -6 },
    'fuji-3513': { brightness: -1, contrast: 14, saturate: 5, hueRotate: -4 },
    'cinestill-800t': { brightness: -3, contrast: 12, saturate: 12, hueRotate: 8 },
    'ilford-hp5': { brightness: -4, contrast: 22, saturate: -100, hueRotate: 0 },
    'bleach-bypass': { brightness: -6, contrast: 24, saturate: -55, hueRotate: 0 },
};

// 0 is a real value (black and white, a look at 0 %); only a value that is missing or not a number takes the default (audit F-0029).
const numberOr = (value, fallback) => (value === null || value === '' || !Number.isFinite(Number(value)) ? fallback : Number(value));

const normalizeClipFilters = (filters) => {
    const normalized = { ...DEFAULT_CLIP_FILTERS, ...(filters || {}) };
    normalized.brightness = clamp(numberOr(normalized.brightness, 100), 0, 200);
    normalized.contrast = clamp(numberOr(normalized.contrast, 100), 0, 200);
    normalized.saturate = clamp(numberOr(normalized.saturate, 100), 0, 200);
    normalized.hueRotate = Number(normalized.hueRotate) || 0;
    normalized.grain = clamp(Number(normalized.grain) || 0, 0, 100);
    normalized.halation = clamp(Number(normalized.halation) || 0, 0, 100);
    normalized.bloom = clamp(Number(normalized.bloom) || 0, 0, 100);
    normalized.vignette = clamp(Number(normalized.vignette) || 0, 0, 100);
    normalized.lut = typeof normalized.lut === 'string' ? normalized.lut : 'none';
    normalized.lutIntensity = clamp(numberOr(normalized.lutIntensity, 100), 0, 100);
    return normalized;
};

const applyFilmLutDelta = (filters) => {
    if (!filters || filters.lut === 'none' || filters.lut === 'custom' || filters.lutIntensity <= 0) return filters;
    const delta = FILM_LUT_DELTA[filters.lut];
    if (!delta) return filters;
    const strength = clamp(filters.lutIntensity, 0, 100) / 100;
    return {
        ...filters,
        brightness: clamp(filters.brightness + delta.brightness * strength, 0, 200),
        contrast: clamp(filters.contrast + delta.contrast * strength, 0, 200),
        saturate: clamp(filters.saturate + delta.saturate * strength, 0, 200),
        hueRotate: filters.hueRotate + delta.hueRotate * strength,
    };
};

const getClipEffectLayers = (clip) => {
    const raw = Array.isArray(clip?.effects) && clip.effects.length > 0
        ? clip.effects
        : clip?.effect
            ? [{ id: `legacy:${clip.effect}`, effect: clip.effect, intensity: 100, enabled: true }]
            : [];
    return raw
        .map((entry, index) => ({
            id: typeof entry.id === 'string' && entry.id ? entry.id : `fx-${index + 1}`,
            effect: entry.effect,
            intensity: clamp(numberOr(entry.intensity ?? 100, 100), 0, 100),
            enabled: entry.enabled !== false,
        }))
        .filter((entry) => typeof entry.effect === 'string' && entry.effect.length > 0);
};

const getEffectFilterChain = (effect) => {
    switch (effect) {
        case 'Grayscale':
            return 'hue=s=0';
        case 'Sepia':
            return 'colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131';
        case 'Invert':
            return 'negate';
        case 'Blur':
            return 'gblur=sigma=8';
        case 'Vibrant':
            return 'eq=saturation=1.65:contrast=1.12';
        case 'Warm Tone':
            return 'eq=saturation=1.28,curves=all=0/0 0.35/0.38 0.7/0.76 1/1,colorbalance=rs=0.06:gs=0.02:bs=-0.02';
        case 'Cool Tone':
            return 'eq=saturation=1.02:contrast=1.04,hue=h=0.314';
        case 'Noir High Contrast':
            return 'hue=s=0,eq=contrast=1.4:brightness=-0.08';
        case 'VHS Texture':
            return 'eq=contrast=1.2:saturation=0.8,gblur=sigma=1.2,noise=alls=8:allf=t';
        case 'Van Gogh Stylize':
            return 'eq=saturation=1.55:contrast=1.32:brightness=0.08,hue=h=-0.1745,unsharp=5:5:1.3';
        case 'Anime Stylize':
            return 'eq=saturation=1.48:contrast=1.42:brightness=0.04,unsharp=5:5:1.1';
        case 'Watercolor Stylize':
            return 'eq=saturation=1.2:contrast=0.96:brightness=0.06,gblur=sigma=0.9';
        case 'Comic Ink Stylize':
            return 'eq=contrast=1.65:saturation=1.22:brightness=-0.02,unsharp=7:7:1.6';
        case 'Glitch Distortion':
            return 'rgbashift=rh=2:gh=1:bh=-2,noise=alls=6:allf=t';
        case 'Fire Overlay':
            return 'eq=saturation=1.2:contrast=1.08:brightness=0.04,colorbalance=rs=0.18:gs=0.04:bs=-0.08';
        case 'Lightning Overlay':
            return 'eq=brightness=0.06:contrast=1.2,colorbalance=rs=-0.02:gs=0.02:bs=0.16';
        case 'Explosion Burst':
            return 'eq=brightness=0.12:contrast=1.25:saturation=1.15,colorbalance=rs=0.2:gs=0.05:bs=-0.03';
        default:
            return '';
    }
};

const buildEasedProgressExpr = (progressExpr, easing) => {
    switch (easing) {
        case 'ease-in':
            return `((${progressExpr})*(${progressExpr}))`;
        case 'ease-out':
            return `((${progressExpr})*(2-(${progressExpr})))`;
        case 'ease-in-out':
            return `if(lt(${progressExpr},0.5),2*(${progressExpr})*(${progressExpr}),-1+(4-2*(${progressExpr}))*(${progressExpr}))`;
        default:
            return `(${progressExpr})`;
    }
};

const buildIntensityExpression = ({ baseIntensity, keyframes, speed }) => {
    const base = clamp(Number(baseIntensity) || 0, 0, 100) / 100;
    if (!Array.isArray(keyframes) || keyframes.length === 0) {
        return formatNumber(base);
    }

    const normalized = keyframes
        .filter((entry) => Number.isFinite(entry?.time) && Number.isFinite(entry?.value))
        .map((entry) => ({
            time: Math.max(0, Number(entry.time) / Math.max(0.05, Number(speed) || 1)),
            value: clamp(Number(entry.value) || 0, 0, 100) / 100,
            easing: entry.easing || 'linear',
        }))
        .sort((a, b) => a.time - b.time);

    if (normalized.length === 0) return formatNumber(base);
    if (normalized.length === 1) return formatNumber(normalized[0].value);

    let expr = formatNumber(normalized[normalized.length - 1].value);
    for (let index = normalized.length - 2; index >= 0; index -= 1) {
        const left = normalized[index];
        const right = normalized[index + 1];
        const duration = Math.max(0.0001, right.time - left.time);
        const progress = `((T-${formatNumber(left.time)})/${formatNumber(duration)})`;
        const eased = buildEasedProgressExpr(progress, right.easing);
        // 'hold' keyframes keep their value until the next keyframe (step), see src/fx/keyframes.ts.
        const segmentValue = left.easing === 'hold'
            ? formatNumber(left.value)
            : `(${formatNumber(left.value)}+(${formatNumber(right.value - left.value)})*(${eased}))`;
        expr = `if(lt(T,${formatNumber(right.time)}),${segmentValue},${expr})`;
    }
    expr = `if(lt(T,${formatNumber(normalized[0].time)}),${formatNumber(normalized[0].value)},${expr})`;
    return `max(0,min(1,${expr}))`;
};

const buildAnimatedValueExpression = ({ baseValue, keyframes, speed, timeVar = 't', minValue, maxValue }) => {
    const base = Number.isFinite(Number(baseValue)) ? Number(baseValue) : 0;
    if (!Array.isArray(keyframes) || keyframes.length === 0) {
        let expr = formatNumber(base);
        if (Number.isFinite(minValue)) expr = `max(${formatNumber(minValue)},${expr})`;
        if (Number.isFinite(maxValue)) expr = `min(${formatNumber(maxValue)},${expr})`;
        return expr;
    }

    const normalized = keyframes
        .filter((entry) => Number.isFinite(entry?.time) && Number.isFinite(entry?.value))
        .map((entry) => ({
            time: Math.max(0, Number(entry.time) / Math.max(0.05, Number(speed) || 1)),
            value: Number(entry.value) || 0,
            easing: entry.easing || 'linear',
        }))
        .sort((a, b) => a.time - b.time);

    if (normalized.length === 0) {
        let expr = formatNumber(base);
        if (Number.isFinite(minValue)) expr = `max(${formatNumber(minValue)},${expr})`;
        if (Number.isFinite(maxValue)) expr = `min(${formatNumber(maxValue)},${expr})`;
        return expr;
    }

    let expr = formatNumber(normalized[normalized.length - 1].value);
    for (let index = normalized.length - 2; index >= 0; index -= 1) {
        const left = normalized[index];
        const right = normalized[index + 1];
        const duration = Math.max(0.0001, right.time - left.time);
        const progress = `(((${timeVar})-${formatNumber(left.time)})/${formatNumber(duration)})`;
        const eased = buildEasedProgressExpr(progress, right.easing);
        const segmentValue = left.easing === 'hold'
            ? formatNumber(left.value)
            : `(${formatNumber(left.value)}+(${formatNumber(right.value - left.value)})*(${eased}))`;
        expr = `if(lt(${timeVar},${formatNumber(right.time)}),${segmentValue},${expr})`;
    }
    expr = `if(lt(${timeVar},${formatNumber(normalized[0].time)}),${formatNumber(normalized[0].value)},${expr})`;
    if (Number.isFinite(minValue)) expr = `max(${formatNumber(minValue)},${expr})`;
    if (Number.isFinite(maxValue)) expr = `min(${formatNumber(maxValue)},${expr})`;
    return expr;
};

const buildKenBurnsExpression = ({ startValue, endValue, speed, sourceRange, timeVar = 't', minValue, maxValue }) => {
    const safeStart = Number(startValue) || 0;
    const safeEnd = Number(endValue) || safeStart;
    const safeSourceRange = Math.max(0.001, Number(sourceRange) || 0.001);
    const safeSpeed = Math.max(0.05, Number(speed) || 1);
    const progress = `max(0,min(1,(((${timeVar})*${formatNumber(safeSpeed)})/${formatNumber(safeSourceRange)})))`;
    let expr = `(${formatNumber(safeStart)}+(${formatNumber(safeEnd - safeStart)})*(${progress}))`;
    if (Number.isFinite(minValue)) expr = `max(${formatNumber(minValue)},${expr})`;
    if (Number.isFinite(maxValue)) expr = `min(${formatNumber(maxValue)},${expr})`;
    return expr;
};

/** FFmpeg darkens a corner to cos^4(angle); the preview darkens it by min(0.7, 0.75 x strength). This is the angle that gives the same. */
const vignetteAngle = (strength) => {
    const dark = Math.min(0.7, Math.min(1, Math.max(0, Number(strength) / 100)) * 0.75);
    return Math.acos(Math.pow(1 - dark, 0.25));
};

const buildClipBaseFilters = (rawFilters) => {
    const normalized = applyFilmLutDelta(normalizeClipFilters(rawFilters));
    const filters = [];

    const brightness = (normalized.brightness - 100) / 100;
    const contrast = normalized.contrast / 100;
    const saturation = normalized.saturate / 100;
    if (normalized.brightness <= 0.0001) {
        // Match CSS filter: brightness(0), which multiplies every channel to pure black (APP-1215).
        filters.push('lutyuv=y=0:u=128:v=128');
    } else if (
        Math.abs(brightness) > 0.0001 ||
        Math.abs(contrast - 1) > 0.0001 ||
        Math.abs(saturation - 1) > 0.0001
    ) {
        filters.push(`eq=brightness=${formatNumber(brightness)}:contrast=${formatNumber(contrast)}:saturation=${formatNumber(saturation)}`);
    }

    if (Math.abs(normalized.hueRotate) > 0.0001) {
        const hueRad = (normalized.hueRotate * Math.PI) / 180;
        filters.push(`hue=h=${formatNumber(hueRad)}`);
    }

    if (normalized.grain > 0) {
        const grainStrength = 2 + normalized.grain * 0.35;
        filters.push(`noise=alls=${formatNumber(grainStrength, 3)}:allf=t`);
    }

    if (normalized.vignette > 0) {
        filters.push(`vignette=angle=${formatNumber(vignetteAngle(normalized.vignette), 4)}`);
    }

    return filters;
};

// The same numbers the preview uses (PreviewPlayer drawGlowOverlay), with the blur scaled from a 1280 px wide preview to the export width.
const buildGlowFilters = (kind, strength, width) => {
    const intensity = clamp((Number(strength) || 0) / 100, 0, 1);
    if (intensity <= 0) return null;
    const halation = kind === 'halation';
    const blur = (halation ? 8 + intensity * 18 : 6 + intensity * 20) * (Math.max(16, Number(width) || 1280) / 1280);
    const opacity = Math.min(0.45, intensity * (halation ? 0.4 : 0.5));
    const chain = `gblur=sigma=${formatNumber(Math.max(0.5, blur), 3)}${halation ? ',eq=saturation=1.4,hue=h=-8' : ''}`;
    return { chain, opacity };
};

const fileUrlToPath = (value) => {
    if (typeof value !== 'string' || !value.startsWith('file://')) return null;
    const decoded = decodeURIComponent(value.replace('file://', ''));
    return process.platform === 'win32' && decoded.startsWith('/')
        ? decoded.slice(1)
        : decoded;
};

const resolveSourcePath = (folderPath, mediaItem) => {
    if (!mediaItem) return null;
    if (mediaItem.path) {
        // mediaItem.path is renderer-supplied (project state, possibly from someone else's
        // project.json) — contain it to the project folder like every other relativePath use,
        // rather than letting ffmpeg be pointed at an arbitrary file via '../..'.
        try {
            const projectPath = resolveProjectPath(folderPath, mediaItem.path);
            if (fs.existsSync(projectPath)) {
                return projectPath;
            }
        } catch {
            // Falls through to the url/sourceUrl checks below.
        }
    }
    const safeExistingPath = (candidate) => {
        if (!candidate || !fs.existsSync(candidate)) return null;
        let real = candidate;
        try { real = fs.realpathSync(candidate); } catch { /* fall back to candidate */ }
        if (sensitiveReadReason(real, { home: os.homedir(), platform: process.platform })) return null;
        return candidate;
    };
    // A proxy-backed item shows a smaller stand-in in `url`: only the original may be rendered (APP-391).
    const localUrlPath = mediaItem.proxyPreview ? null : safeExistingPath(fileUrlToPath(mediaItem.url));
    if (localUrlPath) {
        return localUrlPath;
    }
    const sourcePath = safeExistingPath(fileUrlToPath(mediaItem.sourceUrl));
    if (sourcePath) {
        return sourcePath;
    }
    return null;
};

/** Containers that can carry an alpha master (ProRes 4444, VP9/PNG alpha, image sequences). */
const ALPHA_MASTER_EXTENSIONS = new Set(['.mov', '.mxf', '.webm', '.mkv', '.png', '.tif', '.tiff', '.exr']);

/**
 * Source for the export render. The project copy of an imported clip (`path`) can be a
 * playback transcode (e.g. VP9 that FFmpeg's native decoder reads without alpha); the
 * imported master next to it (`sourceUrl` / `originUrl`, e.g. a ProRes 4444 title) keeps
 * its alpha and full quality, so it wins when it exists and is in another container.
 */
const resolveExportSourcePath = (folderPath, mediaItem) => {
    const projectCopy = resolveSourcePath(folderPath, mediaItem);
    if (!mediaItem || mediaItem.type !== 'video') return projectCopy;
    const copyExt = projectCopy ? path.extname(projectCopy).toLowerCase() : '';
    for (const url of [mediaItem.sourceUrl, mediaItem.originUrl]) {
        const master = fileUrlToPath(url);
        if (!master || master === projectCopy || !fs.existsSync(master)) continue;
        const masterExt = path.extname(master).toLowerCase();
        if (!ALPHA_MASTER_EXTENSIONS.has(masterExt) || masterExt === copyExt) continue;
        return master;
    }
    return projectCopy;
};

/** FFmpeg's native VP9 decoder drops the alpha plane; libvpx-vp9 keeps it. */
const needsLibvpxAlphaDecode = (info) => Boolean(info && info.codec === 'vp9' && info.alphaMode);

const buildStyleFilter = (preset, strengthPercent) => {
    const strength = clamp(Number(strengthPercent) || 0, 0, 100) / 100;
    if (!preset || preset === 'none' || strength <= 0) return '';

    switch (preset) {
        case 'van-gogh':
            return [
                `eq=saturation=${(1 + 0.55 * strength).toFixed(3)}:contrast=${(1 + 0.30 * strength).toFixed(3)}:brightness=${(0.02 * strength).toFixed(3)}`,
                `unsharp=5:5:${(1.0 + 1.2 * strength).toFixed(3)}:3:3:0.0`,
                `gblur=sigma=${(0.25 + 0.65 * strength).toFixed(3)}`,
                `colorbalance=rs=${(0.05 * strength).toFixed(3)}:gs=${(0.02 * strength).toFixed(3)}:bs=${(-0.03 * strength).toFixed(3)}`,
            ].join(',');
        case 'anime':
            return [
                `eq=saturation=${(1 + 0.48 * strength).toFixed(3)}:contrast=${(1 + 0.35 * strength).toFixed(3)}:gamma=${(1 + 0.04 * strength).toFixed(3)}`,
                `unsharp=7:7:${(1.2 + 1.0 * strength).toFixed(3)}:5:5:0.0`,
                `hue=s=${(1 + 0.20 * strength).toFixed(3)}`,
            ].join(',');
        case 'watercolor':
            return [
                `gblur=sigma=${(0.8 + 1.6 * strength).toFixed(3)}`,
                `smartblur=lr=${(0.3 + 1.0 * strength).toFixed(3)}:ls=-1:lt=${(2.0 + 12 * strength).toFixed(3)}`,
                `eq=saturation=${(1 + 0.22 * strength).toFixed(3)}:contrast=${(1 - 0.08 * strength).toFixed(3)}`,
            ].join(',');
        case 'comic':
            return [
                `eq=contrast=${(1 + 0.45 * strength).toFixed(3)}:saturation=${(1 + 0.30 * strength).toFixed(3)}`,
                `unsharp=5:5:${(1.3 + 1.2 * strength).toFixed(3)}:5:5:0.0`,
                `lutrgb=r='clip(val*${(1.05 + 0.05 * strength).toFixed(3)},0,255)':g='clip(val*${(1.05 + 0.05 * strength).toFixed(3)},0,255)':b='clip(val*${(1.03 + 0.05 * strength).toFixed(3)},0,255)'`,
            ].join(',');
        case 'cinematic-noir':
            return [
                'hue=s=0',
                `eq=contrast=${(1 + 0.55 * strength).toFixed(3)}:brightness=${(-0.05 * strength).toFixed(3)}`,
                'vignette=PI/4',
                `noise=alls=${(8 + 20 * strength).toFixed(2)}:allf=t`,
            ].join(',');
        default:
            return '';
    }
};

const sanitizeFileStem = (value) => String(value || 'video')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'video';

const pixelFormatHasAlpha = (pixelFormat) => /^(yuva|rgba|bgra|argb|abgr|gbrap|ya\d)/i.test(String(pixelFormat || ''));

// A proxy is seeked a lot by the render cache (hidden video elements decode from the last key frame), so it gets a key frame every 12 frames
// (APP-903). Only proxies made from now on carry this tag in the file name ("name-k12-<key>.mp4"); older proxies (a long key-frame interval)
// are still found and used, and are not remade by Make proxies.
const PROXY_KEYFRAME_INTERVAL = 12;
const PROXY_SETTINGS_TAG = `k${PROXY_KEYFRAME_INTERVAL}`;
const buildProxyH264Args = ({ sourcePath, proxyPath, maxWidth = 1280, crf = 23, preset = 'veryfast' }) => [
    '-hide_banner',
    '-y',
    '-i',
    sourcePath,
    '-map',
    '0:v:0',
    '-map',
    '0:a?',
    '-vf',
    `scale=min(${Math.max(640, Number(maxWidth) || 1280)}\\,iw):-2`,
    '-c:v',
    'libx264',
    '-preset',
    preset,
    '-crf',
    String(Math.max(16, Math.min(32, Number(crf) || 23))),
    '-g',
    String(PROXY_KEYFRAME_INTERVAL),
    '-keyint_min',
    String(PROXY_KEYFRAME_INTERVAL),
    '-sc_threshold',
    '0',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-movflags',
    '+faststart',
    proxyPath,
];

// `remake` (APP-917): an MP4 proxy made without the short key-frame interval does not count; a new one is made next to it. The old files are
// not deleted here: `replaced` lists them, and the editor removes them once the new proxy is in use (removeOldProxyFiles).
const prepareVideoProxy = async ({ sourcePath, cacheRoot, fileName, maxWidth = 1280, crf = 23, preset = 'veryfast', reuseOnly = false, alsoFrom = [], remake = false }) => {
    if (!sourcePath || !fs.existsSync(sourcePath)) {
        throw new Error('Source video file is missing.');
    }

    await fs.promises.mkdir(cacheRoot, { recursive: true });

    const stats = await fs.promises.stat(sourcePath);
    const proxyKeyOf = (file, info) => crypto
        .createHash('sha1')
        .update(`${file}:${info.size}:${info.mtimeMs}`)
        .digest('hex')
        .slice(0, 12);
    const cacheKey = proxyKeyOf(sourcePath, stats);

    if (reuseOnly) {
        // Only looks for a proxy that was made before (whatever file name it was made under): nothing is made. The key comes from the
        // source's path, size and date, so a changed file finds no proxy. `alsoFrom`: other files that may be the same video (the file
        // the project copied it from); one only counts when it has the same size. Used when a project is opened (APP-893).
        const names = await fs.promises.readdir(cacheRoot);
        const keys = [cacheKey];
        for (const other of alsoFrom) {
            const otherPath = typeof other === 'string' && other ? path.resolve(other) : '';
            const otherInfo = otherPath && otherPath !== sourcePath ? await fs.promises.stat(otherPath).catch(() => null) : null;
            if (otherInfo && otherInfo.isFile() && otherInfo.size === stats.size) keys.push(proxyKeyOf(otherPath, otherInfo));
        }
        for (const key of keys) {
            for (const name of names) {
                if (!name.endsWith(`-${key}.mp4`) && !name.endsWith(`-${key}-alpha.webm`)) continue;
                const found = path.join(cacheRoot, name);
                const info = await fs.promises.stat(found).catch(() => null);
                if (info && info.size > 0) return { proxyPath: found, durationSeconds: null };
            }
        }
        return { proxyPath: null, durationSeconds: null };
    }

    const stem = sanitizeFileStem(fileName || path.basename(sourcePath));
    const sourceInfo = await inspectVideoStream(sourcePath);
    // A proxy made earlier (any file name, any settings) still works: it is used as it is and not remade.
    const cacheNames = await fs.promises.readdir(cacheRoot);
    const replaced = remake ? cacheNames.filter((name) => isOldProxyName(name) && name.endsWith(`-${cacheKey}.mp4`)).map((name) => path.join(cacheRoot, name)) : [];
    const earlier = cacheNames.filter((name) => (name.endsWith(`-${cacheKey}.mp4`) || name.endsWith(`-${cacheKey}-alpha.webm`)) && !(remake && isOldProxyName(name)));
    for (const name of earlier) {
        const found = path.join(cacheRoot, name);
        const info = await fs.promises.stat(found).catch(() => null);
        if (info && info.size > 0) return { proxyPath: found, durationSeconds: sourceInfo?.durationSeconds ?? null, replaced: found.endsWith('.mp4') ? replaced : [] };
    }
    // Sources with an alpha channel (e.g. ProRes 4444 titles) need a proxy that keeps it,
    // otherwise an overlay track turns into an opaque frame. Chromium plays VP9 alpha in WebM.
    const hasAlpha = pixelFormatHasAlpha(sourceInfo?.pixelFormat);
    const proxyPath = path.join(cacheRoot, hasAlpha ? `${stem}-${cacheKey}-alpha.webm` : `${stem}-${PROXY_SETTINGS_TAG}-${cacheKey}.mp4`);
    const scaleFilter = `scale=min(${Math.max(640, Number(maxWidth) || 1280)}\\,iw):-2`;

    if (hasAlpha && !fs.existsSync(proxyPath)) {
        await execFileAsync(ffmpegBinaryPath, [
            '-hide_banner', '-y',
            '-i', sourcePath,
            '-map', '0:v:0', '-map', '0:a?',
            '-vf', `${scaleFilter},format=yuva420p`,
            '-c:v', 'libvpx-vp9',
            '-pix_fmt', 'yuva420p',
            '-auto-alt-ref', '0',
            '-b:v', '0',
            '-crf', '30',
            '-deadline', 'realtime',
            '-cpu-used', '8',
            '-row-mt', '1',
            '-c:a', 'libopus', '-b:a', '160k',
            proxyPath,
        ]);
    }

    if (!fs.existsSync(proxyPath)) {
        await execFileAsync(ffmpegBinaryPath, buildProxyH264Args({ sourcePath, proxyPath, maxWidth, crf, preset }));
    }

    return {
        proxyPath,
        durationSeconds: sourceInfo?.durationSeconds ?? null,
        replaced: hasAlpha ? [] : replaced,
    };
};

const runFfmpegCommand = async (command, onProgress, progressWindow = { start: 0, end: 100 }, meta = {}) => {
    await assertStillsReadable(command, ffmpegBinaryPath);
    return new Promise((resolve, reject) => {
        command
            .on('progress', (progress) => {
                if (!onProgress) return;
                const rawPercent = clamp(Number(progress?.percent) || 0, 0, 100);
                const scaledPercent = progressWindow.start + (rawPercent / 100) * (progressWindow.end - progressWindow.start);
                onProgress({ ...progress, ...meta, percent: scaledPercent });
            })
            .on('error', (err) => reject(err))
            .on('end', () => resolve())
            .run();
    });
};

let cachedEncodersPromise = null;

const parseEncoderList = (raw) => {
    const lines = String(raw || '').split(/\r?\n/);
    const result = new Set();
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('--') || trimmed.startsWith('Encoders:')) continue;
        const parts = trimmed.split(/\s+/);
        if (parts.length < 2) continue;
        const token = parts[1];
        if (token && /^[a-z0-9_]+$/i.test(token)) result.add(token);
    }
    return result;
};

const discoverEncoders = async () => {
    if (!cachedEncodersPromise) {
        cachedEncodersPromise = execFileAsync(ffmpegBinaryPath, ['-hide_banner', '-encoders'])
            .then(({ stdout, stderr }) => parseEncoderList(`${stdout || ''}\n${stderr || ''}`))
            .catch(() => new Set());
    }
    return cachedEncodersPromise;
};

const buildEncoderConfig = (codec, label, fallbackReason) => ({ codec, label, fallbackReason });

const COLOR_PROFILE_PRESETS = {
    'rec709': {
        colorspace: 'bt709',
        colorPrimaries: 'bt709',
        colorTrc: 'bt709',
        colorRange: 'tv',
    },
    'rec2020-hlg': {
        colorspace: 'bt2020nc',
        colorPrimaries: 'bt2020',
        colorTrc: 'arib-std-b67',
        colorRange: 'tv',
    },
    'rec2020-pq': {
        colorspace: 'bt2020nc',
        colorPrimaries: 'bt2020',
        colorTrc: 'smpte2084',
        colorRange: 'tv',
    },
};

const SOURCE_COLORSPACE_TOKENS = new Set(['bt709', 'bt2020nc', 'bt2020ncl', 'bt470bg', 'smpte170m', 'fcc']);
const SOURCE_PRIMARIES_TOKENS = new Set(['bt709', 'bt2020', 'bt470bg', 'smpte170m', 'smpte431', 'smpte432']);
const SOURCE_TRC_TOKENS = new Set(['bt709', 'arib-std-b67', 'smpte2084', 'linear', 'gamma22', 'gamma28', 'iec61966-2-1']);

const normalizeOutputCodec = (value) => {
    const normalized = String(value || 'h264').toLowerCase();
    if (normalized === 'hevc' || normalized === 'h265') return 'hevc';
    if (normalized === 'prores') return 'prores';
    return 'h264';
};

const normalizeOutputContainer = (value, codec) => {
    if (codec === 'prores') return 'mov';
    const normalized = String(value || 'mp4').toLowerCase();
    return normalized === 'mov' ? 'mov' : 'mp4';
};

const ensureFilenameExtension = (filename, ext) => {
    // filename is a renderer-supplied export setting; without stripping to its basename first,
    // "../../../Windows/System32/evil" (or an absolute path) would carry straight through into
    // path.join(folderPath, 'exports', filename) below and write the render outside the project.
    // path.win32.basename understands both / and \\ on every platform, so a project moved between systems cannot smuggle a separator through.
    const base = path.win32.basename(String(filename || `export.${ext}`).trim()) || `export.${ext}`;
    return base.replace(/\.[^/.]+$/, '') + `.${ext}`;
};

const inferBitDepthFromPixelFormat = (pixelFormat) => {
    const lower = String(pixelFormat || '').toLowerCase();
    if (/(12le|12be|p012)/.test(lower)) return 12;
    if (/(10le|10be|p010|p210)/.test(lower)) return 10;
    if (/(16le|16be|p216|p416)/.test(lower)) return 16;
    return 8;
};

const parseDurationSeconds = (raw) => {
    const match = String(raw || '').match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i);
    if (!match) return null;
    const hours = Number(match[1]) || 0;
    const minutes = Number(match[2]) || 0;
    const seconds = Number(match[3]) || 0;
    return (hours * 3600) + (minutes * 60) + seconds;
};

const normalizeOutputBitDepth = (value, codec, sourceBitDepth) => {
    const normalized = String(value ?? '').toLowerCase();
    let bitDepth = normalized === 'source'
        ? Number(sourceBitDepth) || (codec === 'h264' ? 8 : 10)
        : Number(value) || (codec === 'h264' ? 8 : 10);

    bitDepth = Math.max(8, Math.min(12, bitDepth));

    if (codec === 'prores') return 10;
    if (codec === 'h264') return bitDepth >= 10 ? 10 : 8;
    if (codec === 'hevc') return bitDepth >= 12 ? 12 : bitDepth >= 10 ? 10 : 8;
    return 8;
};

const parseSourceColorMetadata = (pixelMeta) => {
    const rawTokens = String(pixelMeta || '')
        .split(',')
        .flatMap((entry) => entry.trim().split('/'))
        .map((entry) => entry.trim().toLowerCase())
        .filter(Boolean);

    const firstShared = rawTokens.find((entry) => entry === 'bt709');
    return {
        colorRange: rawTokens.includes('pc') ? 'pc' : rawTokens.includes('tv') ? 'tv' : undefined,
        colorspace: rawTokens.find((entry) => SOURCE_COLORSPACE_TOKENS.has(entry)) || firstShared,
        colorPrimaries: rawTokens.find((entry) => SOURCE_PRIMARIES_TOKENS.has(entry)) || firstShared,
        colorTrc: rawTokens.find((entry) => SOURCE_TRC_TOKENS.has(entry)) || firstShared,
    };
};

const videoStreamInfoCache = new Map();

const inspectVideoStream = async (sourcePath) => {
    if (!sourcePath) return null;
    if (videoStreamInfoCache.has(sourcePath)) {
        return videoStreamInfoCache.get(sourcePath);
    }

    let combinedOutput = '';
    try {
        const { stdout, stderr } = await execFileAsync(ffmpegBinaryPath, ['-hide_banner', '-i', sourcePath]);
        combinedOutput = `${stdout || ''}\n${stderr || ''}`;
    } catch (error) {
        combinedOutput = `${error?.stdout || ''}\n${error?.stderr || ''}`;
    }

    const videoLine = combinedOutput
        .split(/\r?\n/)
        .map((entry) => entry.trim())
        .find((entry) => entry.includes('Video:'));

    if (!videoLine) {
        videoStreamInfoCache.set(sourcePath, null);
        return null;
    }

    const descriptor = videoLine.split('Video:')[1] || '';
    const descriptorParts = descriptor.split(',').map((entry) => entry.trim()).filter(Boolean);
    const pixelDescriptor = descriptorParts[1] || '';
    const pixelMatch = pixelDescriptor.match(/^([a-z0-9_]+)(?:\(([^)]*)\))?/i);
    const pixelFormat = pixelMatch?.[1] || '';
    const codec = (descriptorParts[0] || '').split(/\s+/)[0].toLowerCase();
    const alphaMode = /alpha_mode\s*:\s*1/.test(combinedOutput);
    const sourceColor = parseSourceColorMetadata(pixelMatch?.[2] || '');
    const durationSeconds = parseDurationSeconds(combinedOutput);
    const size = descriptor.match(/,\s*(\d{2,5})x(\d{2,5})(?=[\s,[]|$)/);
    const hasAudio = /Stream #\d+:\d+(?:\[[^\]]*\])?(?:\([^)]*\))?: Audio:/.test(combinedOutput);

    const info = {
        durationSeconds,
        hasAudio,
        pixelFormat,
        codec,
        alphaMode,
        bitDepth: inferBitDepthFromPixelFormat(pixelFormat),
        ...(size ? { width: Number(size[1]), height: Number(size[2]) } : {}),
        ...sourceColor,
    };

    videoStreamInfoCache.set(sourcePath, info);
    return info;
};

const resolveSourceColorMetadata = (profile, sourceInfo) => {
    const normalized = String(profile || 'source').toLowerCase();
    if (normalized !== 'source') {
        return COLOR_PROFILE_PRESETS[normalized] || COLOR_PROFILE_PRESETS['rec709'];
    }
    if (!sourceInfo) return null;

    const metadata = {
        colorRange: sourceInfo.colorRange,
        colorspace: sourceInfo.colorspace,
        colorPrimaries: sourceInfo.colorPrimaries,
        colorTrc: sourceInfo.colorTrc,
    };

    if (metadata.colorRange || metadata.colorspace || metadata.colorPrimaries || metadata.colorTrc) {
        return metadata;
    }
    return null;
};

const buildColorMetadataOptions = (metadata) => {
    if (!metadata) return [];

    const options = [];
    if (metadata.colorRange) options.push(`-color_range ${metadata.colorRange}`);
    if (metadata.colorspace) options.push(`-colorspace ${metadata.colorspace}`);
    if (metadata.colorPrimaries) options.push(`-color_primaries ${metadata.colorPrimaries}`);
    if (metadata.colorTrc) options.push(`-color_trc ${metadata.colorTrc}`);
    return options;
};

const hardwareEncoders = require('./hardware-encoders.js');

const getEncoderPreference = async (preference = 'auto', outputCodec = 'h264', bitDepth = 8) => {
    const pref = String(preference || 'auto').toLowerCase();
    const codec = normalizeOutputCodec(outputCodec);
    const encoders = await discoverEncoders();
    const hasH264VideoToolbox = encoders.has('h264_videotoolbox');
    // NVIDIA, AMD and Intel encoders are only used when a one-picture try shows they run on this PC (audit E-012).
    const hardwareFamilies = hardwareEncoders.HARDWARE_FAMILIES.map((family) => family.id);
    const chooseHardware = (kind, preference, exclude = []) => hardwareEncoders.chooseHardwareEncoder({
        codec: kind, preference, exclude, compiled: encoders, works: (name) => hardwareEncoders.probeEncoder(ffmpegBinaryPath, name),
    });
    const hasHevcVideoToolbox = encoders.has('hevc_videotoolbox');
    const hasProresVideoToolbox = encoders.has('prores_videotoolbox');
    const hasProresKs = encoders.has('prores_ks');
    const hasProres = encoders.has('prores');

    if (codec === 'prores') {
        if (pref === 'videotoolbox') {
            if (hasProresVideoToolbox) return buildEncoderConfig('prores_videotoolbox', 'VideoToolbox ProRes', null);
            if (hasProresKs) return buildEncoderConfig('prores_ks', 'CPU ProRes', 'VideoToolbox ProRes unavailable, fallback to CPU ProRes.');
            return buildEncoderConfig('prores', 'CPU ProRes', 'VideoToolbox ProRes unavailable, fallback to CPU ProRes.');
        }

        if (pref === 'off' || pref === 'nvenc') {
            if (hasProresKs) return buildEncoderConfig('prores_ks', 'CPU ProRes', pref === 'nvenc' ? 'NVENC does not support ProRes, fallback to CPU ProRes.' : null);
            return buildEncoderConfig('prores', 'CPU ProRes', pref === 'nvenc' ? 'NVENC does not support ProRes, fallback to CPU ProRes.' : null);
        }

        if (process.platform === 'darwin' && hasProresVideoToolbox) {
            return buildEncoderConfig('prores_videotoolbox', 'VideoToolbox ProRes', null);
        }
        if (hasProresKs) return buildEncoderConfig('prores_ks', 'CPU ProRes', null);
        return buildEncoderConfig(hasProres ? 'prores' : 'prores_ks', 'CPU ProRes', null);
    }

    if (codec === 'hevc') {
        if (bitDepth > 10) {
            return buildEncoderConfig('libx265', 'CPU x265', pref !== 'off' ? '12-bit HEVC requires CPU x265, hardware encoding disabled.' : null);
        }

        if (pref === 'videotoolbox') {
            if (hasHevcVideoToolbox) return buildEncoderConfig('hevc_videotoolbox', 'VideoToolbox HEVC', null);
            return buildEncoderConfig('libx265', 'CPU x265', 'VideoToolbox HEVC unavailable, fallback to CPU x265.');
        }

        if (hardwareFamilies.includes(pref)) {
            const hw = await chooseHardware('hevc', pref, bitDepth > 8 ? ['amf'] : []);
            if (hw.name) return buildEncoderConfig(hw.name, hw.label, null);
            return buildEncoderConfig('libx265', 'CPU x265', `${hw.reason || 'That hardware encoder is not available.'} Using CPU x265.`);
        }

        if (pref === 'off') {
            return buildEncoderConfig('libx265', 'CPU x265', null);
        }

        if (process.platform === 'darwin' && hasHevcVideoToolbox) {
            return buildEncoderConfig('hevc_videotoolbox', 'VideoToolbox HEVC', null);
        }
        const hwAuto = await chooseHardware('hevc', 'auto', bitDepth > 8 ? ['amf'] : []);
        if (hwAuto.name) return buildEncoderConfig(hwAuto.name, hwAuto.label, null);
        return buildEncoderConfig('libx265', 'CPU x265', null);
    }

    if (bitDepth > 8) {
        return buildEncoderConfig('libx264', 'CPU x264 10-bit', pref !== 'off' ? '10-bit H.264 requires CPU x264, hardware encoding disabled.' : null);
    }

    if (pref === 'off') {
        return buildEncoderConfig('libx264', 'CPU x264', null);
    }

    if (pref === 'videotoolbox') {
        if (hasH264VideoToolbox) return buildEncoderConfig('h264_videotoolbox', 'VideoToolbox H.264', null);
        return buildEncoderConfig('libx264', 'CPU x264', 'VideoToolbox H.264 unavailable, fallback to CPU x264.');
    }

    if (hardwareFamilies.includes(pref)) {
        const hw = await chooseHardware('h264', pref);
        if (hw.name) return buildEncoderConfig(hw.name, hw.label, null);
        return buildEncoderConfig('libx264', 'CPU x264', `${hw.reason || 'That hardware encoder is not available.'} Using CPU x264.`);
    }

    if (process.platform === 'darwin' && hasH264VideoToolbox) {
        return buildEncoderConfig('h264_videotoolbox', 'VideoToolbox H.264', null);
    }
    const hwAuto = await chooseHardware('h264', 'auto');
    if (hwAuto.name) return buildEncoderConfig(hwAuto.name, hwAuto.label, null);
    return buildEncoderConfig('libx264', 'CPU x264', null);
};

const buildVideoEncodingOptions = (encoderConfig, outputSettings, bitrateKbps, stylePass = false) => {
    const codec = encoderConfig.codec;
    const bitDepth = normalizeOutputBitDepth(outputSettings?.bitDepth, outputSettings?.codec || 'h264');
    const colorOptions = buildColorMetadataOptions(outputSettings?.colorMetadata);
    const bitrate = Math.max(500, Number(bitrateKbps) || 8000);
    const maxrate = Math.round(bitrate * (stylePass ? 1.6 : 1.35));
    const bufsize = Math.round(bitrate * (stylePass ? 2.5 : 2.0));

    if (codec === 'h264_videotoolbox') {
        return [
            '-c:v h264_videotoolbox',
            '-allow_sw 1',
            `-b:v ${bitrate}k`,
            `-maxrate ${maxrate}k`,
            `-bufsize ${bufsize}k`,
            '-pix_fmt yuv420p',
            '-profile:v high',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'h264_nvenc') {
        return [
            '-c:v h264_nvenc',
            `-preset ${stylePass ? 'p5' : 'p4'}`,
            '-rc:v vbr',
            `-cq:v ${stylePass ? 19 : 21}`,
            `-b:v ${bitrate}k`,
            `-maxrate ${maxrate}k`,
            `-bufsize ${bufsize}k`,
            '-pix_fmt yuv420p',
            '-profile:v high',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'h264_qsv') {
        return [
            '-c:v h264_qsv',
            `-preset ${stylePass ? 'slower' : 'medium'}`,
            `-b:v ${bitrate}k`,
            `-maxrate ${maxrate}k`,
            `-bufsize ${bufsize}k`,
            '-pix_fmt nv12',
            '-profile:v high',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'h264_amf') {
        return [
            '-c:v h264_amf',
            `-quality ${stylePass ? 'quality' : 'balanced'}`,
            '-rc vbr_peak',
            `-b:v ${bitrate}k`,
            `-maxrate ${maxrate}k`,
            `-bufsize ${bufsize}k`,
            '-pix_fmt yuv420p',
            '-profile:v high',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'hevc_qsv') {
        return [
            '-c:v hevc_qsv',
            `-preset ${stylePass ? 'slower' : 'medium'}`,
            `-b:v ${bitrate}k`,
            `-maxrate ${maxrate}k`,
            `-bufsize ${bufsize}k`,
            `-pix_fmt ${bitDepth > 8 ? 'p010le' : 'nv12'}`,
            `-profile:v ${bitDepth > 8 ? 'main10' : 'main'}`,
            '-tag:v hvc1',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'hevc_amf') {
        return [
            '-c:v hevc_amf',
            `-quality ${stylePass ? 'quality' : 'balanced'}`,
            '-rc vbr_peak',
            `-b:v ${bitrate}k`,
            `-maxrate ${maxrate}k`,
            `-bufsize ${bufsize}k`,
            '-pix_fmt yuv420p',
            '-tag:v hvc1',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'hevc_videotoolbox') {
        return [
            '-c:v hevc_videotoolbox',
            '-allow_sw 1',
            `-b:v ${bitrate}k`,
            `-maxrate ${maxrate}k`,
            `-bufsize ${bufsize}k`,
            `-pix_fmt ${bitDepth > 8 ? 'p010le' : 'yuv420p'}`,
            `-profile:v ${bitDepth > 8 ? 'main10' : 'main'}`,
            '-tag:v hvc1',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'hevc_nvenc') {
        return [
            '-c:v hevc_nvenc',
            `-preset ${stylePass ? 'p5' : 'p4'}`,
            '-rc:v vbr',
            `-cq:v ${stylePass ? 18 : 20}`,
            `-b:v ${bitrate}k`,
            `-maxrate ${maxrate}k`,
            `-bufsize ${bufsize}k`,
            `-pix_fmt ${bitDepth > 8 ? 'p010le' : 'yuv420p'}`,
            `-profile:v ${bitDepth > 8 ? 'main10' : 'main'}`,
            '-tag:v hvc1',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'libx265') {
        const pixelFormat = bitDepth >= 12 ? 'yuv420p12le' : bitDepth > 8 ? 'yuv420p10le' : 'yuv420p';
        const profile = bitDepth >= 12 ? 'main12' : bitDepth > 8 ? 'main10' : 'main';
        return [
            '-c:v libx265',
            `-pix_fmt ${pixelFormat}`,
            `-preset ${stylePass ? 'slow' : 'medium'}`,
            `-profile:v ${profile}`,
            '-x265-params repeat-headers=1',
            `-b:v ${bitrate}k`,
            `-maxrate ${maxrate}k`,
            `-bufsize ${bufsize}k`,
            '-tag:v hvc1',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'prores_videotoolbox') {
        return [
            '-c:v prores_videotoolbox',
            '-profile:v 3',
            '-pix_fmt p210le',
            '-vendor apl0',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    if (codec === 'prores_ks' || codec === 'prores') {
        return [
            `-c:v ${codec}`,
            '-profile:v 3',
            '-pix_fmt yuv422p10le',
            '-vendor apl0',
            '-qscale:v 9',
            ...colorOptions,
            '-movflags +faststart',
            '-an',
            '-y',
        ];
    }

    return [
        '-c:v libx264',
        `-pix_fmt ${bitDepth > 8 ? 'yuv420p10le' : 'yuv420p'}`,
        `-preset ${stylePass ? 'veryslow' : 'slow'}`,
        `-profile:v ${bitDepth > 8 ? 'high10' : 'high'}`,
        stylePass ? '-level 4.2' : '-level 4.1',
        `-b:v ${bitrate}k`,
        `-maxrate ${maxrate}k`,
        `-bufsize ${bufsize}k`,
        ...colorOptions,
        '-movflags +faststart',
        '-an',
        '-y',
    ];
};

const describeClipForExport = (clip, mediaItem) => {
    const name = mediaItem?.name || clip?.id || 'clip';
    const start = Number.isFinite(Number(clip?.start)) ? formatNumber(clip.start, 2) : '?';
    return `${name} @ ${start}s`;
};

const formatPreflightIssues = (issues) => {
    const visibleIssues = issues.slice(0, 8);
    const hiddenCount = Math.max(0, issues.length - visibleIssues.length);
    return [
        'Export preflight failed:',
        ...visibleIssues.map((issue) => `- ${issue}`),
        hiddenCount > 0 ? `- ${hiddenCount} more issue(s)` : '',
    ].filter(Boolean).join('\n');
};

const createTrackVisibilityResolver = (timelineTracks) => {
    const tracks = Array.isArray(timelineTracks) ? timelineTracks : [];
    const trackMap = new Map(tracks.map((track) => [track.id, track]));
    const trackIndexMap = new Map(tracks.map((track, index) => [track.id, index]));
    const hasSoloVideo = tracks.some((track) => track.type === 'video' && track.isSolo);
    const hasSoloAudio = tracks.some((track) => track.type === 'audio' && track.isSolo);

    const isTrackActiveForMedia = (track, mediaType) => {
        if (!track) return true;
        if (track.isMuted) return false;
        if (mediaType === 'audio') {
            return hasSoloAudio ? Boolean(track.isSolo) : true;
        }
        return hasSoloVideo ? Boolean(track.isSolo) : true;
    };

    return { trackMap, trackIndexMap, isTrackActiveForMedia };
};

/** Standard .cube text for a parsed 3D LUT (title, size, domain, then the table with red changing fastest), or null when it is not a usable 3D LUT. */
const cubeLutText = (lut) => {
    if (!lut || lut.is3d === false) return null;
    const size = Number(lut.size);
    const table = lut.data && typeof lut.data === 'object' ? (Array.isArray(lut.data) || ArrayBuffer.isView(lut.data) ? lut.data : Object.values(lut.data)) : null;
    if (!Number.isInteger(size) || size < 2 || size > 128 || !table || table.length < size * size * size * 3) return null;
    const domain = (value, fallback) => (Array.isArray(value) && value.length === 3 ? value : fallback).map((n) => Number(n));
    const lines = [`TITLE "${String(lut.title || 'LUT').replace(/[\r\n"]/g, ' ')}"`, `LUT_3D_SIZE ${size}`,
        `DOMAIN_MIN ${domain(lut.domainMin, [0, 0, 0]).join(' ')}`, `DOMAIN_MAX ${domain(lut.domainMax, [1, 1, 1]).join(' ')}`];
    for (let i = 0; i < size * size * size; i += 1) lines.push(`${table[i * 3]} ${table[i * 3 + 1]} ${table[i * 3 + 2]}`);
    return `${lines.join('\n')}\n`;
};

const hasCustomLut = (clip) => Boolean(
    clip?.filters?.lut === 'custom'
    && clip?.filters?.customLut
    && Number(clip?.filters?.lutIntensity) > 0,
);

const computeClipTiming = (clip, end, start) => {
    const ramp = speedRamp.normalizeSpeedRamp(clip.speedRamp);
    const constantSpeed = Math.max(0.05, Number(clip.speed) || 1);
    const sourceIn = Math.max(0, Number(clip.sourceIn) || 0);
    const sourceOut = Math.max(
        sourceIn + 0.01,
        Number(clip.sourceOut) || (sourceIn + Math.max(0.01, Number(clip.duration) || (end - start))),
    );
    const visibleDuration = Math.max(0.05, end - start);
    const sourceRange = Math.max(0.01, sourceOut - sourceIn);
    if (ramp) {
        // A ramped clip plays its source in a time worked out from the ramp, not from one speed. Keyframes and Ken Burns
        // see the average speed, so they still run across the whole clip.
        const playbackDuration = speedRamp.speedRampDuration(ramp, sourceRange);
        return { speed: sourceRange / playbackDuration, speedRamp: ramp, sourceIn, sourceOut, visibleDuration, sourceRange, playbackDuration };
    }
    const speed = constantSpeed;
    const playbackDuration = sourceRange / speed;
    return { speed, sourceIn, sourceOut, visibleDuration, sourceRange, playbackDuration };
};

/**
 * Validates the timeline and resolves sources. Options (all optional, defaults = classic HQ export):
 * - includeAudio: also collect audio clips as `audioEntries` (sources must exist).
 * - audioOnly: skip picture-only checks; video clips are kept only as audio sources.
 * - allowEmptyVisual: don't throw when no picture clip is active (delivery handles black/silence).
 */
const buildRenderPlan = ({ folderPath, project, includeAudio = false, audioOnly = false, allowEmptyVisual = false }) => {
    // Disabled clips (Edit page "D") stay on the timeline but are not rendered.
    const timelineClips = (Array.isArray(project?.timelineClips) ? project.timelineClips : []).filter((clip) => clip && clip.disabled !== true);
    const mediaItems = Array.isArray(project?.mediaItems) ? project.mediaItems : [];
    const mediaById = new Map(mediaItems.map((item) => [item.id, item]));
    const { trackMap, trackIndexMap, isTrackActiveForMedia } = createTrackVisibilityResolver(project?.timelineTracks);
    const issues = [];
    const visualEntries = [];
    const textEntries = [];
    const audioEntries = [];
    let hasActiveAudio = false;

    for (const clip of timelineClips) {
        const mediaItem = mediaById.get(clip.mediaId);
        if (!mediaItem) {
            if (audioOnly && clip.textConfig) continue;
            issues.push(`Missing media for clip ${clip.id}.`);
            continue;
        }

        const track = trackMap.get(clip.trackId);
        if (!isTrackActiveForMedia(track, mediaItem.type)) {
            continue;
        }

        if (mediaItem.type === 'audio') {
            hasActiveAudio = true;
            if (includeAudio) {
                const clipLabel = describeClipForExport(clip, mediaItem);
                const start = Number(clip.start);
                const end = Number(clip.end);
                if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
                    issues.push(`${clipLabel}: invalid timeline range.`);
                    continue;
                }
                const sourcePath = resolveSourcePath(folderPath, mediaItem);
                if (!sourcePath) {
                    issues.push(`${clipLabel}: source file is missing or offline.`);
                    continue;
                }
                audioEntries.push({ clip, mediaItem, sourcePath, trackIndex: trackIndexMap.get(clip.trackId) ?? 0, start, end, ...computeClipTiming(clip, end, start) });
            }
            continue;
        }

        if (audioOnly && (mediaItem.type !== 'video' || clip.textConfig)) {
            continue;
        }

        const clipLabel = describeClipForExport(clip, mediaItem);
        const start = Number(clip.start);
        const end = Number(clip.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
            issues.push(`${clipLabel}: invalid timeline range.`);
            continue;
        }

        if (!audioOnly) {
            if (clip.textConfig) {
                // Drawn over the finished picture by drawtext; no source file is needed.
                const config = clip.textConfig;
                const content = String(config.content ?? '').trim();
                if (content) {
                    textEntries.push({
                        clip, start, end, content,
                        font: config.font, size: config.size, color: config.color, position: config.position, background: config.background,
                        trackIndex: trackIndexMap.get(clip.trackId) ?? 0,
                    });
                }
                continue;
            }


            if (clip.blendMode && clip.blendMode !== 'normal' && !BLEND_MODES[clip.blendMode]) {
                issues.push(`${clipLabel}: blend mode "${clip.blendMode}" is not known to the HQ FFmpeg export.`);
                continue;
            }

            // A custom LUT is written as a .cube file for the lut3d filter; only a 3D LUT with its table can be.
            if (hasCustomLut(clip) && !cubeLutText(clip.filters.customLut)) {
                issues.push(`${clipLabel}: this custom LUT is not a usable 3D LUT, so the HQ FFmpeg export cannot render it.`);
                continue;
            }
        }

        const sourcePath = resolveExportSourcePath(folderPath, mediaItem);
        if (!sourcePath || !fs.existsSync(sourcePath)) {
            issues.push(`${clipLabel}: source file is missing or offline.`);
            continue;
        }

        visualEntries.push({
            clip,
            mediaItem,
            sourcePath,
            trackIndex: trackIndexMap.get(clip.trackId) ?? 0,
            start,
            end,
            ...computeClipTiming(clip, end, start),
        });
    }

    if (issues.length > 0) {
        throw new Error(formatPreflightIssues(issues));
    }

    if (visualEntries.length === 0 && !allowEmptyVisual) {
        throw new Error(hasActiveAudio
            ? 'No active video/image clips to render. Audio-only export is not supported yet.'
            : 'No active video/image clips to render.');
    }

    visualEntries.sort((a, b) => {
        if (a.trackIndex !== b.trackIndex) return a.trackIndex - b.trackIndex;
        if (a.start !== b.start) return a.start - b.start;
        return String(a.clip.id).localeCompare(String(b.clip.id));
    });

    const totalDuration = [...visualEntries, ...audioEntries, ...textEntries].reduce((max, entry) => Math.max(max, entry.end), 0);
    return {
        visualEntries: extras.planTransitions(visualEntries),
        textEntries,
        audioEntries,
        totalDuration: Math.max(0.05, totalDuration),
        hasActiveAudio,
    };
};

// Blend modes: the clip is flattened onto a layer of the colour that leaves the picture unchanged for that mode (black for screen, white for
// multiply, mid grey for overlay), then the blend filter mixes the layer with the canvas only while the clip is on screen.
const BLEND_MODES = {
    screen: { mode: 'screen', neutral: '0x000000' },
    multiply: { mode: 'multiply', neutral: '0xffffff' },
    overlay: { mode: 'overlay', neutral: '0x808080' },
    darken: { mode: 'darken', neutral: '0xffffff' },
    lighten: { mode: 'lighten', neutral: '0x000000' },
    'color-dodge': { mode: 'dodge', neutral: '0x000000' },
    'soft-light': { mode: 'softlight', neutral: '0x808080' },
    difference: { mode: 'difference', neutral: '0x000000' },
};

const CLASSIC_FIT_FILTER = (width, height) => `scale=${width}:${height}:force_original_aspect_ratio=decrease,setsar=1`;

/**
 * Builds the compositing graph. Without `deliveryJob` this is the classic HQ export (unchanged).
 * With it (Export page), clips use the chosen scale mode, only clips touching the range are
 * decoded, and finishDeliveryCommand() adds range trim, burn-ins, LUT, audio and output options.
 */
/** The work folder for burned-in captions: captions.ass and (when they are installed) the bundled fonts as `fonts`. */
const prepareWorkDir = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'export-work-'));
    return { dir, hasFonts: false, cleanup: () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* left for the system */ } } };
};

const prepareCaptionsDir = (captions) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'export-captions-'));
    fs.writeFileSync(path.join(dir, 'captions.ass'), captions.assText, 'utf8');
    const fontsFrom = captionFontsDir();
    if (fontsFrom) fs.cpSync(fontsFrom, path.join(dir, 'fonts'), { recursive: true });
    return { dir, hasFonts: Boolean(fontsFrom), cleanup: () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* left for the system */ } } };
};

/**
 * The captions of a delivery job: the project's subtitle clips in the chosen look, cut to the exported range. When there is a look and at
 * least one subtitle clip, the subtitle clips are taken out of the plain text entries (they are burned in by the look instead).
 */
const applyExportCaptions = ({ deliveryJob, options, project, width, height }) => {
    if (options.outputKind !== 'video' || !options.captions || !options.captions.styleId) return;
    const clips = (project.timelineClips || []).filter(isSubtitleClip);
    if (!clips.length) return;
    const style = applyCaptionOverrides(getCaptionStyle(options.captions.styleId), options.captions.overrides);
    // Times stay on the whole timeline, like the text overlays: the exported range is cut afterwards by the final trim.
    // The bundled fonts are copied next to the subtitle file (prepareCaptionsDir), so Urdu and Arabic lines and the looks with a Latin stand-in
    // may use them when they are installed.
    const assText = buildExportAss(clips, style, { width, height, title: 'Export captions', bundledFonts: Boolean(captionFontsDir()), measureLine: captionLineMeasurer() });
    if (!assText) return;
    deliveryJob.captions = { assText };
    deliveryJob.textEntries = deliveryJob.textEntries.filter((entry) => !(entry.clip && isSubtitleClip(entry.clip)));
};

const buildTimelineCommand = ({ renderPlan, width, height, fps, outputPath, encoderConfig, outputSettings, bitrateKbps, deliveryJob = null }) => {
    // Captions in a look: the subtitle file and a copy of the caption fonts sit in a work folder that ffmpeg runs in, so the filter uses the short
    // names captions.ass and fonts and no absolute path (an apostrophe in a user name cannot break it).
    const textEntries = deliveryJob ? deliveryJob.textEntries : renderPlan.textEntries;
    const hasText = Boolean(textEntries && textEntries.length > 0);
    // The text files of title clips live in the same kind of work folder and are named by their short names, for the same reason.
    const captionsDir = deliveryJob && deliveryJob.captions ? prepareCaptionsDir(deliveryJob.captions) : null;
    const lutClipCount = (deliveryJob ? deliveryJob.visualEntries : renderPlan.visualEntries).filter((entry) => hasCustomLut(entry.clip) && cubeLutText(entry.clip.filters.customLut)).length;
    const titleLayer = deliveryJob?.titleLayer || null;
    const workDir = captionsDir || ((hasText || titleLayer || lutClipCount > 0) ? prepareWorkDir() : null);
    const cmd = workDir ? ffmpeg({ cwd: workDir.dir }) : ffmpeg();
    if (workDir) { cmd.on('end', workDir.cleanup); cmd.on('error', workDir.cleanup); }
    const canvasDuration = deliveryJob ? deliveryJob.canvasDuration : renderPlan.totalDuration;
    const fitFilter = deliveryJob ? delivery.buildClipFitFilter(deliveryJob.options.scaleMode, width, height) : CLASSIC_FIT_FILTER(width, height);
    const complexFilter = [
        `color=c=black:s=${width}x${height}:r=${fps}:d=${formatNumber(canvasDuration, 5)}[canvas0]`,
    ];
    let inputIndex = 0;
    let canvasLabel = 'canvas0';
    const targetMatrix = colorMatrix.outputMatrix(outputSettings?.colorMetadata, width, height);

    const addSimpleStep = (inputLabel, filterBody, clipTag, stepIndex) => {
        const outLabel = `${clipTag}_s${stepIndex}`;
        complexFilter.push(`[${inputLabel}]${filterBody}[${outLabel}]`);
        return outLabel;
    };

    const addBlendEffectStep = (inputLabel, effectFilter, intensityExpr, clipTag, effectIndex) => {
        const baseLabel = `${clipTag}_e${effectIndex}_base`;
        const fxInputLabel = `${clipTag}_e${effectIndex}_fxin`;
        const fxProcessedLabel = `${clipTag}_e${effectIndex}_fx`;
        const outLabel = `${clipTag}_e${effectIndex}_out`;
        complexFilter.push(`[${inputLabel}]split[${baseLabel}][${fxInputLabel}]`);
        complexFilter.push(`[${fxInputLabel}]${effectFilter}[${fxProcessedLabel}]`);
        const blendExpr = `A*(1-(${intensityExpr}))+B*(${intensityExpr})`;
        complexFilter.push(`[${baseLabel}][${fxProcessedLabel}]blend=all_expr='${blendExpr}'[${outLabel}]`);
        return outLabel;
    };

    const trackOrderMap = deliveryJob?.trackOrderMap || null;
    let titleLayerInserted = false;
    const insertTitleLayer = () => {
        if (!titleLayer || titleLayerInserted) return;
        titleLayerInserted = true;
        const pattern = writeTitleSequence(titleLayer, workDir.dir);
        addLocalInput(cmd, path.join(workDir.dir, pattern), [`-framerate ${titleLayer.fps}`]);
        complexFilter.push(...buildTitleOverlay(titleLayer, { inputIndex, canvasLabel, outLabel: 'canvas_titles', width, height, conversion: colorMatrix.imageConversion(targetMatrix) }));
        canvasLabel = 'canvas_titles';
        inputIndex += 1;
    };

    (deliveryJob ? deliveryJob.visualEntries : renderPlan.visualEntries).forEach((entry, clipIndex) => {
        // Place drawn titles below any video/image clip on a strictly higher track (APP-1215).
        if (titleLayer && !titleLayerInserted && Number.isFinite(titleLayer.maxTrackOrder) && trackOrderMap) {
            const entryTrackOrder = trackOrderMap.get(entry.clip?.trackId);
            if (Number.isFinite(entryTrackOrder) && entryTrackOrder > titleLayer.maxTrackOrder) {
                insertTitleLayer();
            }
        }
        const { clip, mediaItem, sourcePath, sourceIn, sourceOut, sourceRange, speed, playbackDuration } = entry;
        // A transition holds the first or last frame for half the fade; the picture then starts earlier or ends later
        // than the clip does, while the sound (which uses entry.start and entry.end) stays where it is.
        const holdBefore = entry.holdBefore || 0;
        const holdAfter = entry.holdAfter || 0;
        const start = entry.start - holdBefore;
        const end = entry.end + holdAfter;
        const visibleDuration = entry.visibleDuration + holdBefore + holdAfter;
        const clipTag = `c${clipIndex}`;
        let currentLabel = `${clipTag}_fit`;
        let stepCounter = 0;

        const conversion = mediaItem.type === 'image' ? colorMatrix.imageConversion(targetMatrix) : colorMatrix.videoConversion(entry.streamInfo, targetMatrix);
        const fitted = conversion ? `${fitFilter},${conversion}` : fitFilter;

        if (mediaItem.type === 'image') {
            addLocalInput(cmd, sourcePath, ['-loop 1', `-t ${formatNumber(visibleDuration, 5)}`]);
            complexFilter.push(`[${inputIndex}:v]fps=${fps},${fitted}[${currentLabel}]`);
        } else {
            addLocalInput(cmd, sourcePath, entry.decodeAlphaWithLibvpx ? ['-c:v libvpx-vp9'] : []);
            const durationFilters = [];
            if (holdBefore > 0) durationFilters.push(`tpad=start_mode=clone:start_duration=${formatNumber(holdBefore, 5)}`);
            const playbackWithHold = playbackDuration + holdBefore;
            if (visibleDuration < playbackWithHold - 0.001) {
                durationFilters.push(`trim=duration=${formatNumber(visibleDuration, 5)}`);
            } else if (visibleDuration > playbackWithHold + 0.001) {
                durationFilters.push(`tpad=stop_mode=clone:stop_duration=${formatNumber(visibleDuration - playbackWithHold, 5)}`);
            }
            complexFilter.push(
                `[${inputIndex}:v]trim=start=${formatNumber(sourceIn, 5)}:end=${formatNumber(sourceOut, 5)},`
                + (entry.speedRamp
                    ? `setpts='${speedRamp.buildSpeedRampSetpts(entry.speedRamp, sourceRange)}',`
                    : `setpts=(PTS-STARTPTS)/${formatNumber(speed, 5)},`)
                + `fps=${fps},`
                + `${durationFilters.length > 0 ? `${durationFilters.join(',')},` : ''}`
                + `${fitted}[${currentLabel}]`,
            );
        }

        // Chroma key: the colour (and what is near it, by the tolerance) becomes transparent before anything else is done to the picture.
        if (clip.chromaKey && /^#[0-9a-f]{6}$/i.test(String(clip.chromaKey.color || ''))) {
            const tolerance = clamp(Number(clip.chromaKey.tolerance), 0.01, 1);
            currentLabel = addSimpleStep(currentLabel, `format=rgba,colorkey=0x${String(clip.chromaKey.color).slice(1)}:${formatNumber(Number.isFinite(tolerance) ? tolerance : 0.28, 3)}:0.08`, clipTag, stepCounter);
            stepCounter += 1;
        }

        const transform = clip.transform || { scale: 1, opacity: 1, position: { x: 50, y: 50 } };
        const scaleKeyframes = (clip.keyframes || []).filter((frame) => frame?.property === 'scale');
        const xKeyframes = (clip.keyframes || []).filter((frame) => frame?.property === 'x');
        const yKeyframes = (clip.keyframes || []).filter((frame) => frame?.property === 'y');
        const scaleExpr = clip.kenBurns?.enabled
            ? buildKenBurnsExpression({
                startValue: clip.kenBurns.start?.scale ?? transform.scale ?? 1,
                endValue: clip.kenBurns.end?.scale ?? transform.scale ?? 1,
                speed,
                sourceRange,
                timeVar: 't',
                minValue: 0.05,
            })
            : buildAnimatedValueExpression({
                baseValue: transform.scale ?? 1,
                keyframes: scaleKeyframes,
                speed,
                timeVar: 't',
                minValue: 0.05,
            });
        const xExpr = clip.kenBurns?.enabled
            ? buildKenBurnsExpression({
                startValue: clip.kenBurns.start?.x ?? transform.position?.x ?? 50,
                endValue: clip.kenBurns.end?.x ?? transform.position?.x ?? 50,
                speed,
                sourceRange,
                timeVar: `(t-${formatNumber(start, 5)})`,
            })
            : buildAnimatedValueExpression({
                baseValue: transform.position?.x ?? 50,
                keyframes: xKeyframes,
                speed,
                timeVar: `(t-${formatNumber(start, 5)})`,
            });
        const yExpr = clip.kenBurns?.enabled
            ? buildKenBurnsExpression({
                startValue: clip.kenBurns.start?.y ?? transform.position?.y ?? 50,
                endValue: clip.kenBurns.end?.y ?? transform.position?.y ?? 50,
                speed,
                sourceRange,
                timeVar: `(t-${formatNumber(start, 5)})`,
            })
            : buildAnimatedValueExpression({
                baseValue: transform.position?.y ?? 50,
                keyframes: yKeyframes,
                speed,
                timeVar: `(t-${formatNumber(start, 5)})`,
            });

        // Rotation (degrees, clockwise like the preview) about the clip centre. Rotating before the
        // scale step keeps the frame size constant for rotate; overlay centres via overlay_w/2.
        const rotationKeyframes = (clip.keyframes || []).filter((frame) => frame?.property === 'rotation');
        const staticRotation = Number(transform.rotation) || 0;
        if (rotationKeyframes.length > 0 || Math.abs(staticRotation) > 0.0001) {
            const rotationExpr = buildAnimatedValueExpression({
                baseValue: staticRotation,
                keyframes: rotationKeyframes,
                speed,
                timeVar: 't',
            });
            currentLabel = addSimpleStep(
                currentLabel,
                `format=rgba,rotate=a='(${rotationExpr})*PI/180':ow='hypot(iw,ih)':oh='hypot(iw,ih)':c=none`,
                clipTag,
                stepCounter,
            );
            stepCounter += 1;
        }

        const zoomFactor = extras.buildZoomFactor(entry, { visibleDuration });
        const fullScaleExpr = zoomFactor ? `(${scaleExpr})*${zoomFactor}` : scaleExpr;
        currentLabel = addSimpleStep(
            currentLabel,
            `scale=w='max(2,trunc(iw*(${fullScaleExpr})/2)*2)':h='max(2,trunc(ih*(${fullScaleExpr})/2)*2)':eval=frame`,
            clipTag,
            stepCounter,
        );
        stepCounter += 1;

        const opacityKeyframes = (clip.keyframes || []).filter((frame) => frame?.property === 'opacity');
        const rawOpacity = Number(transform.opacity);
        // 0 is a real opacity (fully transparent); only a missing value means 1.
        const staticOpacity = clamp(Number.isFinite(rawOpacity) ? rawOpacity : 1, 0, 1);
        if (opacityKeyframes.length > 0) {
            const opacityExpr = buildAnimatedValueExpression({ baseValue: staticOpacity, keyframes: opacityKeyframes, speed, timeVar: 'T', minValue: 0, maxValue: 1 });
            currentLabel = addSimpleStep(currentLabel, `format=gbrap,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*(${opacityExpr})',format=rgba`, clipTag, stepCounter);
            stepCounter += 1;
        } else if (Math.abs(staticOpacity - 1) > 0.0001) {
            currentLabel = addSimpleStep(currentLabel, `format=rgba,colorchannelmixer=aa=${formatNumber(staticOpacity, 4)}`, clipTag, stepCounter);
            stepCounter += 1;
        }

        const baseFilters = buildClipBaseFilters(clip.filters);
        baseFilters.forEach((filterBody) => {
            currentLabel = addSimpleStep(currentLabel, filterBody, clipTag, stepCounter);
            stepCounter += 1;
        });

        // A custom LUT (Color page / imported .cube) is written next to the render as a .cube file and applied by lut3d, mixed in by its intensity.
        if (hasCustomLut(clip) && workDir) {
            const cube = cubeLutText(clip.filters.customLut);
            if (cube) {
                const cubeName = `clip_lut_${clipIndex}.cube`;
                fs.writeFileSync(path.join(workDir.dir, cubeName), cube, 'utf8');
                const intensity = clamp(Number(clip.filters.lutIntensity) / 100, 0, 1);
                currentLabel = addBlendEffectStep(currentLabel, `format=rgba,lut3d=file=${cubeName}`, formatNumber(intensity, 4), clipTag, 90);
            }
        }

        // Halation (warm glow round bright areas) and bloom (soft glow): a blurred copy screened over the picture, like the preview draws them.
        const glowFilters = normalizeClipFilters(clip.filters);
        [['halation', glowFilters.halation], ['bloom', glowFilters.bloom]].forEach(([kind, strength], glowIndex) => {
            const glow = buildGlowFilters(kind, strength, width);
            if (!glow) return;
            const baseLabel = `${clipTag}_g${glowIndex}_base`;
            const glowIn = `${clipTag}_g${glowIndex}_in`;
            const glowOut = `${clipTag}_g${glowIndex}_fx`;
            const outLabel = `${clipTag}_g${glowIndex}_out`;
            complexFilter.push(`[${currentLabel}]format=gbrap,split[${baseLabel}][${glowIn}]`);
            complexFilter.push(`[${glowIn}]${glow.chain}[${glowOut}]`);
            complexFilter.push(`[${baseLabel}][${glowOut}]blend=all_mode=screen:all_opacity=${formatNumber(glow.opacity, 4)}[${outLabel}]`);
            currentLabel = outLabel;
        });

        const effectLayers = getClipEffectLayers(clip)
            .filter((layer) => layer.enabled !== false && layer.intensity > 0.001);

        effectLayers.forEach((layer, effectIndex) => {
            const effectFilter = getEffectFilterChain(layer.effect);
            if (!effectFilter) return;
            const effectKeyframes = (clip.keyframes || [])
                .filter((frame) => frame?.property === 'effectIntensity' && frame?.targetEffectId === layer.id);
            const intensityExpr = buildIntensityExpression({
                baseIntensity: layer.intensity,
                keyframes: effectKeyframes,
                speed,
            });
            currentLabel = addBlendEffectStep(currentLabel, effectFilter, intensityExpr, clipTag, effectIndex);
        });

        // Transitions: the incoming picture fades in over the outgoing one, or the outgoing picture fades out.
        if (entry.fadeIn > 0) {
            currentLabel = addSimpleStep(currentLabel, `format=rgba,fade=t=in:st=${formatNumber(entry.fadeInAt || 0, 5)}:d=${formatNumber(entry.fadeIn, 5)}:alpha=1`, clipTag, stepCounter);
            stepCounter += 1;
        }
        if (entry.fadeOut > 0) {
            currentLabel = addSimpleStep(currentLabel, `format=rgba,fade=t=out:st=${formatNumber(Math.max(0, visibleDuration - (entry.fadeOutLead || entry.fadeOut)), 5)}:d=${formatNumber(entry.fadeOut, 5)}:alpha=1`, clipTag, stepCounter);
            stepCounter += 1;
        }

        // Directional transitions (whip pans, pushes): blur along the move, then slide the picture across the canvas.
        extras.buildMotionBlurFilters(entry, { visibleDuration, width }).forEach((filterBody) => {
            currentLabel = addSimpleStep(currentLabel, filterBody, clipTag, stepCounter);
            stepCounter += 1;
        });
        const motion = extras.buildMotionOffsets(entry, { start, end });

        currentLabel = addSimpleStep(currentLabel, `setpts=PTS-STARTPTS+${formatNumber(start, 5)}/TB`, clipTag, stepCounter);
        stepCounter += 1;

        const nextCanvas = `canvas${clipIndex + 1}`;
        const blend = clip.blendMode && clip.blendMode !== 'normal' ? BLEND_MODES[clip.blendMode] : null;
        if (blend) {
            const layerBase = `blendbase${clipIndex}`;
            const layer = `blendlayer${clipIndex}`;
            complexFilter.push(`color=c=${blend.neutral}:s=${width}x${height}:r=${formatNumber(fps, 4)}:d=${formatNumber(end + 0.1, 5)},format=gbrap[${layerBase}]`);
            complexFilter.push(
                `[${layerBase}][${currentLabel}]overlay=`
                + `x='(main_w*(${xExpr})/100)-overlay_w/2${motion.x ? `+main_w*(${motion.x})` : ''}':`
                + `y='(main_h*(${yExpr})/100)-overlay_h/2${motion.y ? `+main_h*(${motion.y})` : ''}':`
                + `eof_action=pass:format=auto,format=gbrap[${layer}]`,
            );
            // The blend filter mixes the colour planes wrongly on packed rgba, so it runs on planar RGB with alpha (gbrap).
            complexFilter.push(`[${canvasLabel}]format=gbrap[${nextCanvas}in]`);
            complexFilter.push(`[${nextCanvas}in][${layer}]blend=all_mode=${blend.mode}:enable='between(t,${formatNumber(start, 5)},${formatNumber(end, 5)})':repeatlast=1[${nextCanvas}]`);
            canvasLabel = nextCanvas;
            inputIndex += 1;
            return;
        }
        complexFilter.push(
            `[${canvasLabel}][${currentLabel}]overlay=`
            + `x='(main_w*(${xExpr})/100)-overlay_w/2${motion.x ? `+main_w*(${motion.x})` : ''}':`
            + `y='(main_h*(${yExpr})/100)-overlay_h/2${motion.y ? `+main_h*(${motion.y})` : ''}':`
            + `enable='between(t,${formatNumber(start, 5)},${formatNumber(end, 5)})':`
            + `eof_action=pass[${nextCanvas}]`,
        );
        canvasLabel = nextCanvas;
        inputIndex += 1;
    });

    // Flashes and burns of transitions (Fade to White, Dip to White, Glitch Cut, Lightning Flash, Film Burn): a layer over the finished picture.
    extras.buildTransitionOverlays((deliveryJob ? deliveryJob.visualEntries : renderPlan.visualEntries) || []).forEach((overlay, index) => {
        complexFilter.push(`${extras.buildOverlayFilter(overlay, { width, height, fps })}[tov${index}]`);
        const next = `canvas_o${index}`;
        complexFilter.push(`[${canvasLabel}][tov${index}]overlay=format=auto:enable='between(t,${formatNumber(overlay.t0, 5)},${formatNumber(overlay.t0 + overlay.d, 5)})':eof_action=pass[${next}]`);
        canvasLabel = next;
    });

    // Titles and chapter cards: drawn over the finished picture for the time each text clip is on the timeline.
    if (hasText) {
        const files = extras.writeTextFiles(textEntries, workDir.dir);
        // Indian scripts need their letters joined, which drawtext cannot do (complex-text.js).
        const shaped = textEntries.filter((entry) => needsShaping(entry.content));
        if (shaped.length) {
            fs.writeFileSync(path.join(workDir.dir, 'titles.ass'), complexTextAss(shaped, { width, height }), 'utf8');
            complexFilter.push(`[${canvasLabel}]${assFilter('titles.ass', null)}[canvas_shaped]`);
            canvasLabel = 'canvas_shaped';
        }
        textEntries.forEach((entry, index) => {
            if (shaped.includes(entry)) return;
            const next = `canvas_t${index}`;
            complexFilter.push(`[${canvasLabel}]${extras.buildTextFilter(entry, { height, textFile: files.names[index], fontFile: extras.resolveTextFontFile(entry.font) })}[${next}]`);
            canvasLabel = next;
        });
    }

    // Titles the page drew itself (motion, keyframes, blur and auto contrast as in the monitor), one picture per frame.
    insertTitleLayer();

    // The chosen caption look, burned in over the finished picture (after any titles, before the bumpers).
    if (captionsDir) {
        const next = 'canvas_caps';
        complexFilter.push(`[${canvasLabel}]${assFilter('captions.ass', captionsDir.hasFonts ? 'fonts' : null)}[${next}]`);
        canvasLabel = next;
    }

    if (deliveryJob) {
        return finishDeliveryCommand({ cmd, complexFilter, canvasLabel, inputIndex, width, height, fps, outputPath, encoderConfig, outputSettings, bitrateKbps, deliveryJob });
    }

    // complexFilter(..., [canvasLabel]) already adds `-map [canvasN]`; a second explicit -map
    // made ffmpeg 6 fail with "Output with label ... was already used elsewhere".
    const outputOptions = [
        `-r ${fps}`,
        ...buildVideoEncodingOptions(encoderConfig, outputSettings, bitrateKbps, false),
    ];

    return cmd
        .complexFilter(complexFilter, [canvasLabel])
        .outputOptions(outputOptions)
        .output(outputPath);
};

// ─── Delivery pipeline (Export page) ────────────────────────────────────────────────

// Optional mixdown hook from the Sound workspace (electron/sound/mixdown.js, other branch):
//   mixdownAudio({ folderPath, project, range: { start, end }, sampleRate, channels, onProgress?(0..1), signal? })
//     => Promise<{ path, loudness? }>
// Static require so esbuild bundles it; the WAV lives in os.tmpdir() and is deleted after the mux.
let soundMixdown = null;
try {
    // eslint-disable-next-line global-require
    soundMixdown = require('./sound/mixdown');
} catch {
    soundMixdown = null;
}
let soundMixdownOverride;
const getSoundMixdown = () => {
    const mod = soundMixdownOverride !== undefined ? soundMixdownOverride : soundMixdown;
    return mod && typeof mod.mixdownAudio === 'function' ? mod : null;
};
/** Test seam: pass `{ mixdownAudio }` to fake the Sound module, null to disable, undefined to restore. */
const setSoundMixdownForTests = (mod) => { soundMixdownOverride = mod; };

/** Used when the module exists AND (project.soundMix exists OR "Audio aus Mixer" is on). */
const resolveSoundMixEntry = async ({ folderPath, project, range, options, onProgress, sentinelPath }) => {
    if (!options.audio.enabled) return null;
    const mod = getSoundMixdown();
    if (delivery.describeAudioSource({ mixdownAvailable: Boolean(mod), hasSoundMix: Boolean(project?.soundMix), fromMixer: Boolean(options.audio.fromMixer) }).source !== 'mixer') return null;
    const controller = new AbortController();
    const timer = sentinelPath
        ? setInterval(() => { if (fs.existsSync(sentinelPath)) controller.abort(); }, 300)
        : null;
    let result;
    try {
        if (onProgress) onProgress({ stage: 'audio-mixdown', percent: 0, jobId: options.jobId, note: 'Audio mixdown…' });
        result = await mod.mixdownAudio({
            folderPath,
            project,
            range: { start: range.start, end: range.end },
            sampleRate: options.audio.sampleRate,
            channels: options.audio.channels,
            onProgress: (fraction) => {
                if (onProgress) onProgress({ stage: 'audio-mixdown', percent: clamp(Number(fraction) || 0, 0, 1) * 100, jobId: options.jobId });
            },
            signal: controller.signal,
        });
    } catch (error) {
        if (controller.signal.aborted) throw new Error(delivery.CANCELLED_MESSAGE);
        throw error;
    } finally {
        if (timer) clearInterval(timer);
    }
    if (!result?.path || !fs.existsSync(result.path)) {
        throw new Error('Sound mixdown did not produce a WAV file.');
    }
    // The mixdown already covers [start, end]; place it at range.start on the timeline.
    return {
        clip: { volume: 1 },
        sourcePath: result.path,
        start: range.start,
        end: range.end,
        sourceIn: 0,
        sourceOut: range.duration,
        speed: 1,
        loudness: result.loudness ?? null,
    };
};

const OVERLAY_FONT_CANDIDATES = {
    darwin: ['/System/Library/Fonts/Supplemental/Arial.ttf', '/System/Library/Fonts/Helvetica.ttc', '/Library/Fonts/Arial.ttf'],
    win32: ['C:\\Windows\\Fonts\\arial.ttf', 'C:\\Windows\\Fonts\\segoeui.ttf'],
    linux: ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/TTF/DejaVuSans.ttf', '/usr/share/fonts/dejavu/DejaVuSans.ttf'],
};

/** drawtext falls back to fontconfig when no file is found; an explicit font is more robust. */
const resolveOverlayFontFile = () => (OVERLAY_FONT_CANDIDATES[process.platform] || [])
    .find((candidate) => {
        try { return fs.existsSync(candidate); } catch { return false; }
    }) || null;

const autoDuckModule = require('./export-autoduck.js');
/** The dip under voices when it is switched on in the export settings, else null. */
const autoDuckSetting = (audio) => (audio?.autoDuck ? { ...autoDuckModule.DEFAULT_DUCK, amountDb: audio.autoDuckDb } : null);

const toAudioGraphEntry = (entry, inputIndex) => {
    const clip = entry.clip || {};
    const volume = clip.volume !== undefined ? clamp(Number(clip.volume) || 0, 0, 1) : 1;
    const volumeKeyframes = (clip.keyframes || []).filter((frame) => frame?.property === 'volume');
    return {
        inputIndex,
        start: entry.start,
        end: entry.end,
        sourceIn: entry.sourceIn,
        sourceOut: entry.sourceOut,
        speed: entry.speed,
        volume,
        // Audit E-025: which audio clips are voices and which are background, for the optional dip under voices.
        role: autoDuckModule.audioRoleOf(entry.mediaItem),
        speechRuns: Array.isArray(entry.mediaItem?.speechRuns) ? entry.mediaItem.speechRuns : null,
        volumeExpr: volumeKeyframes.length > 0
            ? buildAnimatedValueExpression({ baseValue: volume, keyframes: volumeKeyframes, speed: entry.speed, timeVar: 't', minValue: 0, maxValue: 1 })
            : null,
    };
};

const finishDeliveryCommand = ({ cmd, complexFilter, canvasLabel, inputIndex, width, height, fps, outputPath, encoderConfig, outputSettings, bitrateKbps, deliveryJob }) => {
    const { options, range, styleFilter, fontFile } = deliveryJob;
    const logoConversion = colorMatrix.imageConversion(colorMatrix.outputMatrix(outputSettings?.colorMetadata, width, height));
    let nextInput = inputIndex;
    let label = 'prog';
    const chain = delivery.buildFinalVideoChain({
        range, fps, width, height, hideCornerMark: options.hideCornerMark, outputLut: options.outputLut, overlays: options.overlays, styleFilter, fontFile,
    });
    complexFilter.push(`[${canvasLabel}]${chain.join(',')}[${label}]`);

    if (options.overlays.image.enabled) {
        addLocalInput(cmd, options.overlays.image.path, ['-loop 1']);
        complexFilter.push(...delivery.buildImageOverlayGraph({ baseLabel: label, inputIndex: nextInput, outLabel: 'progimg', image: options.overlays.image, width, conversion: logoConversion }));
        label = 'progimg';
        nextInput += 1;
    }

    // Brand kit logos. A logo whose file is gone is left out instead of failing the export.
    const brandLogos = (options.overlays.brandLogos || []).filter((logo) => fs.existsSync(logo.path));
    if (brandLogos.length > 0) {
        brandLogos.forEach((logo) => addLocalInput(cmd, logo.path, ['-loop 1']));
        const brand = delivery.buildBrandLogoGraph({ baseLabel: label, firstInputIndex: nextInput, logos: brandLogos, width, conversion: logoConversion });
        complexFilter.push(...brand.filters);
        label = brand.outLabel;
        nextInput += brandLogos.length;
    }

    const isImageOutput = options.outputKind === 'still' || options.outputKind === 'sequence';
    let audioLabel = null;
    if (!isImageOutput && options.audio.enabled) {
        const graphEntries = [];
        deliveryJob.visualEntries.forEach((entry, index) => {
            if (entry.hasAudio) graphEntries.push(toAudioGraphEntry(entry, index));
        });
        deliveryJob.audioEntries.forEach((entry) => {
            addLocalInput(cmd, entry.sourcePath);
            graphEntries.push(toAudioGraphEntry(entry, nextInput));
            nextInput += 1;
        });
        const graph = delivery.buildAudioGraph({
            entries: graphEntries,
            range,
            sampleRate: options.audio.sampleRate,
            channels: options.audio.channels,
            limiter: options.audio.limiter,
            loudnessLufs: options.audio.loudnessLufs,
            autoDuck: autoDuckSetting(options.audio),
        });
        complexFilter.push(...graph.filters);
        audioLabel = graph.outLabel;
    }

    // Brand kit opening and closing clips, joined around the finished program (logos included).
    const bumpers = isImageOutput ? [] : (deliveryJob.bumpers || []);
    if (bumpers.length > 0) {
        const placed = bumpers.map((bumper) => {
            addLocalInput(cmd, bumper.path);
            nextInput += 1;
            return { ...bumper, inputIndex: nextInput - 1 };
        });
        const joined = delivery.buildBumperGraph({
            videoLabel: label, audioLabel, bumpers: placed, width, height, fps,
            sampleRate: options.audio.sampleRate, channels: options.audio.channels,
        });
        complexFilter.push(...joined.filters);
        label = joined.videoLabel;
        audioLabel = joined.audioLabel;
    }

    if (nextInput === 0) {
        // fluent-ffmpeg requires at least one input; the range only covers empty timeline.
        cmd.input(`color=c=black:s=16x16:r=${fps}:d=0.1`).inputFormat('lavfi');
    }

    cmd.complexFilter(complexFilter);
    cmd.outputOptions(['-map', `[${label}]`]);
    if (audioLabel) cmd.outputOptions(['-map', `[${audioLabel}]`]);

    if (isImageOutput) {
        cmd.outputOptions(delivery.buildImageOutputOptions(options.imageFormat, options.outputKind));
        if (options.outputKind === 'sequence') cmd.outputOptions([`-r ${fps}`]);
        cmd.outputOptions(['-y']);
        return cmd.output(outputPath);
    }

    let videoOptions = buildVideoEncodingOptions(encoderConfig, outputSettings, bitrateKbps, false);
    videoOptions = delivery.applyBitrateMode(videoOptions, { bitrateMode: options.bitrateMode, bitrateKbps, maxBitrateKbps: options.maxBitrateKbps });
    videoOptions = delivery.applyProfileOverrides(videoOptions, {
        codec: encoderConfig.codec, profile: options.profile, level: options.level, proresProfile: options.proresProfile,
    });
    if (audioLabel) {
        videoOptions = delivery.stripVideoOnlyFlags(videoOptions);
    }
    cmd.outputOptions([`-r ${fps}`, ...videoOptions]);
    if (audioLabel) {
        cmd.outputOptions(...delivery.buildAudioEncodingOptions(options.audio, outputSettings.container));
    }
    const metadataArgs = delivery.buildMetadataArgs(options.metadata);
    if (metadataArgs.length > 1) cmd.outputOptions(...metadataArgs);
    return cmd.output(outputPath);
};

const buildAudioOnlyCommand = ({ deliveryJob, outputPath }) => {
    const { options, range } = deliveryJob;
    const cmd = ffmpeg();
    const graphEntries = [];
    let inputIndex = 0;
    deliveryJob.visualEntries.forEach((entry) => {
        if (!entry.hasAudio) return;
        addLocalInput(cmd, entry.sourcePath);
        graphEntries.push(toAudioGraphEntry(entry, inputIndex));
        inputIndex += 1;
    });
    deliveryJob.audioEntries.forEach((entry) => {
        addLocalInput(cmd, entry.sourcePath);
        graphEntries.push(toAudioGraphEntry(entry, inputIndex));
        inputIndex += 1;
    });
    if (graphEntries.length === 0) {
        throw new Error('The selected range contains no audible clips, so audio-only export is unavailable.');
    }
    const graph = delivery.buildAudioGraph({ entries: graphEntries, range, sampleRate: options.audio.sampleRate, channels: options.audio.channels, limiter: options.audio.limiter, loudnessLufs: options.audio.loudnessLufs, autoDuck: autoDuckSetting(options.audio) });
    cmd.complexFilter(graph.filters);
    cmd.outputOptions(['-map', `[${graph.outLabel}]`, '-vn']);
    cmd.outputOptions(...delivery.buildAudioEncodingOptions(options.audio, 'audio'));
    const metadataArgs = delivery.buildMetadataArgs(options.metadata);
    if (metadataArgs.length > 1) cmd.outputOptions(...metadataArgs);
    cmd.outputOptions(['-y']);
    return cmd.output(outputPath);
};

/**
 * A timeline of about twenty clips or more made a filter graph so long that Windows refused to start ffmpeg (spawn ENAMETOOLONG, a limit of
 * about 32,000 characters for the whole command line). The error came from inside a callback, so the render never ended: the job showed
 * "running" for hours. A long graph is now written to a file and ffmpeg reads it with -filter_complex_script; the `-map` options stay.
 * Returns the file to delete when the command ends, or null when the graph is short.
 */
const SPILL_GRAPH_OVER = 12000;
const spillLongFilterGraph = (cmd) => {
    const holder = cmd && cmd._complexFilters;
    const list = holder && typeof holder.get === 'function' ? holder.get() : null;
    if (!Array.isArray(list)) return null;
    const at = list.indexOf('-filter_complex');
    if (at < 0 || typeof list[at + 1] !== 'string' || list[at + 1].length <= SPILL_GRAPH_OVER) return null;
    const file = path.join(os.tmpdir(), `filtergraph-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.txt`);
    fs.writeFileSync(file, list[at + 1], 'utf8');
    const rest = list.filter((_, index) => index !== at && index !== at + 1);
    holder.clear();
    holder('-filter_complex_script', file);
    for (let index = 0; index < rest.length; index += 2) holder(rest[index], rest[index + 1]);
    return file;
};

const runDeliveryCommand = async (cmd, options) => {
    await assertStillsReadable(cmd, ffmpegBinaryPath);
    return runCheckedDeliveryCommand(cmd, options);
};

const runCheckedDeliveryCommand = (cmd, { durationSeconds, onProgress, meta = {}, sentinelPath }) => new Promise((resolve, reject) => {
    let cancelled = false;
    const graphFile = spillLongFilterGraph(cmd);
    const dropGraphFile = () => { if (graphFile) { try { fs.unlinkSync(graphFile); } catch { /* already gone */ } } };
    let timer = null;
    const cleanup = () => {
        if (timer) clearInterval(timer);
        timer = null;
        dropGraphFile();
    };
    if (sentinelPath) {
        if (fs.existsSync(sentinelPath)) {
            dropGraphFile();
            reject(new Error(delivery.CANCELLED_MESSAGE));
            return;
        }
        timer = setInterval(() => {
            if (!cancelled && fs.existsSync(sentinelPath)) {
                cancelled = true;
                try { cmd.kill('SIGKILL'); } catch { /* process already gone */ }
            }
        }, 300);
    }
    cmd
        .on('progress', (progress) => {
            if (!onProgress) return;
            const seconds = delivery.parseTimemark(progress?.timemark);
            const percent = clamp((seconds / Math.max(0.001, durationSeconds)) * 100, 0, 99.5);
            onProgress({ ...meta, percent, timemark: progress?.timemark });
        })
        .on('error', (error) => {
            cleanup();
            reject(cancelled ? new Error(delivery.CANCELLED_MESSAGE) : error);
        })
        .on('end', () => {
            cleanup();
            if (onProgress) onProgress({ ...meta, percent: 100 });
            resolve();
        })
        .run();
});

const describeDelivery = (options, outputSettings, encoderConfig) => {
    if (options.outputKind === 'audio') return `Audio ${options.audio.codec} ${options.audio.sampleRate / 1000} kHz`;
    if (options.outputKind === 'still') return `Still image ${options.imageFormat.toUpperCase()}`;
    if (options.outputKind === 'sequence') return `Image sequence ${options.imageFormat.toUpperCase()}`;
    return describeOutputFormat(outputSettings, encoderConfig);
};

/**
 * Export-page renderer: one destination per call (media file, still, image sequence or audio).
 * Triggered by `settings.delivery`; renderTimeline() without it keeps the classic behaviour.
 */
const renderDelivery = async (folderPath, project, settings, onProgress) => {
    const options = delivery.normalizeDeliveryOptions(settings.delivery);
    const width = Math.max(16, Math.round((Number(settings?.width) || 1920) / 2) * 2);
    const height = Math.max(16, Math.round((Number(settings?.height) || 1080) / 2) * 2);
    const fps = exactFps(settings?.fps);
    const bitrateKbps = Math.max(500, Number(settings?.bitrateKbps) || 12000);
    const isAudio = options.outputKind === 'audio';
    const isImage = options.outputKind === 'still' || options.outputKind === 'sequence';

    if (!project?.timelineClips || project.timelineClips.length === 0) {
        throw new Error('No clips to render');
    }

    const renderPlan = buildRenderPlan({
        folderPath,
        project,
        includeAudio: options.audio.enabled,
        audioOnly: isAudio,
        allowEmptyVisual: true,
    });
    if (!isAudio && renderPlan.visualEntries.length === 0) {
        throw new Error('No active video/image clips to render.');
    }

    const range = delivery.resolveRenderRange(options.range, renderPlan.totalDuration, fps, options.outputKind);
    const withAudioInfo = async (entries) => Promise.all(entries.map(async (entry) => {
        if (entry.mediaItem?.type !== 'video') return { ...entry, hasAudio: false };
        const info = await inspectVideoStream(entry.sourcePath);
        // The sound of a ramped clip is left out: atempo takes one fixed factor and cannot follow a changing speed.
        return { ...entry, hasAudio: Boolean(info?.hasAudio) && !entry.speedRamp, decodeAlphaWithLibvpx: needsLibvpxAlphaDecode(info) };
    }));
    // Read before the clips are copied for the exported range: each video entry carries its own stream, which decides its colour conversion.
    const sourceStreamInfo = isAudio ? null : await resolveProjectSourceStreamInfo(renderPlan);
    const deliveryJob = {
        options,
        range,
        canvasDuration: Math.min(renderPlan.totalDuration, range.end) + 1 / fps,
        visualEntries: await withAudioInfo(delivery.filterEntriesForRange(renderPlan.visualEntries, range)),
        audioEntries: delivery.filterEntriesForRange(renderPlan.audioEntries, range),
        textEntries: delivery.filterEntriesForRange(renderPlan.textEntries || [], range),
        styleFilter: buildStyleFilter(String(settings?.styleTransferPreset || 'none'), Number(settings?.styleTransferStrength) || 0),
        fontFile: options.overlays.timecode.enabled || options.overlays.name.enabled || options.overlays.aiLabel.enabled ? resolveOverlayFontFile() : null,
    };

    const requestedCodec = normalizeOutputCodec(settings?.videoCodec || 'h264');
    const outputSettings = {
        codec: requestedCodec,
        container: normalizeOutputContainer(settings?.container || 'mp4', requestedCodec),
        bitDepth: normalizeOutputBitDepth(settings?.bitDepth ?? (requestedCodec === 'h264' ? 8 : 10), requestedCodec, sourceStreamInfo?.bitDepth),
        colorMetadata: resolveSourceColorMetadata(settings?.colorProfile || 'source', sourceStreamInfo),
    };

    const target = delivery.resolveDeliveryOutputPath({
        folderPath,
        outputDirectory: options.outputDirectory,
        filename: settings?.filename,
        outputKind: options.outputKind,
        imageFormat: options.imageFormat,
        container: outputSettings.container,
        audioCodec: options.audio.codec,
    });
    // Never over a file that is there: a numbered name, written beside it and renamed when finished (audit F-0031).
    const sequenceFolder = options.outputKind === 'sequence' ? reserveOutputFolder(target.directory) : null;
    if (sequenceFolder) {
        target.directory = sequenceFolder.folder;
        target.resultPath = sequenceFolder.folder;
        target.outputPath = path.join(sequenceFolder.folder, path.basename(target.outputPath));
    }
    await fs.promises.mkdir(target.directory, { recursive: true });
    const output = sequenceFolder ? null : reserveOutputFile(target.outputPath);
    if (output) target.outputPath = output.temp;
    const sentinelPath = options.jobId && folderPath
        ? path.join(folderPath, 'exports', delivery.cancelSentinelName(options.jobId))
        : null;

    applyExportCaptions({ deliveryJob, options, project, width, height });
    const titleLayer = isAudio ? null : readTitleLayer(folderPath, project.titleLayer);
    if (titleLayer) {
        const trackOrderMap = new Map((project.timelineTracks || []).map((track, idx) => [track.id, idx]));
        const titleOrders = (project.timelineClips || [])
            .filter((clip) => titleLayer.clipIds.has(clip?.id) && trackOrderMap.has(clip?.trackId))
            .map((clip) => trackOrderMap.get(clip.trackId));
        if (titleOrders.length > 0) titleLayer.maxTrackOrder = Math.max(...titleOrders);
        deliveryJob.trackOrderMap = trackOrderMap;
        deliveryJob.titleLayer = titleLayer;
        deliveryJob.textEntries = deliveryJob.textEntries.filter((entry) => !titleLayer.clipIds.has(entry.clip?.id));
    }

    const soundMixEntry = await resolveSoundMixEntry({ folderPath, project, range, options, onProgress, sentinelPath });
    if (soundMixEntry) {
        deliveryJob.visualEntries = deliveryJob.visualEntries.map((entry) => ({ ...entry, hasAudio: false }));
        deliveryJob.audioEntries = [soundMixEntry];
        deliveryJob.soundMix = true;
    }

    // Brand kit clips: a clip that is missing or unreadable is left out instead of failing the export.
    deliveryJob.bumpers = [];
    if (options.outputKind === 'video') {
        for (const position of ['intro', 'outro']) {
            const file = options.bumpers?.[position];
            if (!file || !fs.existsSync(file)) continue;
            const info = await inspectVideoStream(file);
            if (!info || !(info.durationSeconds > 0)) continue;
            deliveryJob.bumpers.push({ position, path: file, hasAudio: Boolean(info.hasAudio), durationSeconds: info.durationSeconds });
        }
    }
    const bumperSeconds = deliveryJob.bumpers.reduce((total, bumper) => total + bumper.durationSeconds, 0);
    const expectedSeconds = isImage ? 0 : range.duration + (isAudio ? 0 : bumperSeconds);

    // Room on the drive is checked before the render starts, not discovered at 90 % (E-010).
    exportGuard.assertRoomForExport(
        await createBatchGuard().freeSpace(target.directory),
        exportGuard.estimateExportBytes({
            outputKind: options.outputKind, codec: outputSettings.codec, proresProfile: options.proresProfile, bitrateKbps,
            audioKbps: options.audio.enabled ? options.audio.bitrateKbps : 0, imageFormat: options.imageFormat, width, height, fps,
            seconds: range.duration + bumperSeconds,
        }),
        target.directory,
    );

    let encoderConfig = isAudio || isImage
        ? buildEncoderConfig(isAudio ? options.audio.codec : options.imageFormat, isAudio ? 'Audio' : options.imageFormat.toUpperCase(), null)
        : await getEncoderPreference(settings?.gpuAcceleration || 'auto', outputSettings.codec, outputSettings.bitDepth);
    if (!isAudio && !isImage && options.proresProfile === '4444' && outputSettings.codec === 'prores' && encoderConfig.codec === 'prores_videotoolbox') {
        encoderConfig = buildEncoderConfig('prores_ks', 'CPU ProRes 4444', 'ProRes 4444 with alpha uses the CPU encoder.');
    }

    if (onProgress) {
        const note = [
            describeDelivery(options, outputSettings, encoderConfig),
            `Range ${formatNumber(range.start, 2)}–${formatNumber(range.end, 2)} s`,
            deliveryJob.soundMix ? 'Audio: Sound mixdown' : '',
            encoderConfig.fallbackReason,
        ].filter(Boolean).join(' · ');
        onProgress({ stage: 'init', percent: 0, encoder: encoderConfig.label, note, jobId: options.jobId });
    }

    const meta = (activeEncoder) => ({ stage: options.outputKind, encoder: activeEncoder.label, jobId: options.jobId });
    const runPass = async (activeEncoder) => {
        if (!target.outputPath.includes('%')) await safeUnlink(target.outputPath);
        const cmd = isAudio
            ? buildAudioOnlyCommand({ deliveryJob, outputPath: target.outputPath })
            : buildTimelineCommand({
                renderPlan, width, height, fps,
                outputPath: target.outputPath,
                encoderConfig: activeEncoder,
                outputSettings,
                bitrateKbps,
                deliveryJob,
            });
        await runDeliveryCommand(cmd, { durationSeconds: range.duration + (isAudio ? 0 : bumperSeconds), onProgress, meta: meta(activeEncoder), sentinelPath });
    };

    try {
        try {
            await runPass(encoderConfig);
        } catch (error) {
            const cancelled = error instanceof Error && error.message === delivery.CANCELLED_MESSAGE;
            if (cancelled || isAudio || isImage || error.stillUnreadable) throw error;
            const cpuFallbackEncoder = await getEncoderPreference('off', outputSettings.codec, outputSettings.bitDepth);
            if (encoderConfig.codec === cpuFallbackEncoder.codec) throw error;
            encoderConfig = buildEncoderConfig(cpuFallbackEncoder.codec, cpuFallbackEncoder.label, `Preferred encoder failed, switched to ${cpuFallbackEncoder.label}.`);
            if (onProgress) onProgress({ stage: 'fallback', percent: 0, encoder: encoderConfig.label, note: encoderConfig.fallbackReason, jobId: options.jobId });
            await runPass(encoderConfig);
        }
    } catch (error) {
        await output?.discard();
        sequenceFolder?.release();
        throw error;
    } finally {
        if (sentinelPath) await safeUnlink(sentinelPath);
        if (soundMixEntry) await safeUnlink(soundMixEntry.sourcePath);
    }

    // The finished file is read back before it is called saved (E-011).
    const expectAudio = options.audio.enabled && Boolean(soundMixEntry || deliveryJob.audioEntries.length
        || deliveryJob.visualEntries.some((entry) => entry.hasAudio) || deliveryJob.bumpers.some((bumper) => bumper.hasAudio));
    let warnings;
    try {
        warnings = await exportGuard.verifyExport({ ffmpegPath: ffmpegBinaryPath, outputPath: output ? output.temp : target.resultPath, outputKind: options.outputKind, expectedSeconds, expectAudio });
        if (output) target.resultPath = await output.publish();
    } catch (error) {
        await output?.discard();
        throw error;
    } finally {
        sequenceFolder?.release();
    }
    if (warnings.length && onProgress) onProgress({ stage: 'check', percent: 100, warnings, note: warnings.join(' '), jobId: options.jobId });

    // What the person should know about the finished file: the video encoder that really ran, and a duck setting the Sound mix ignored.
    const notices = delivery.buildExportNotices({
        encoder: isAudio || isImage ? null : encoderConfig,
        duckNotApplied: Boolean(deliveryJob.soundMix && options.audio.enabled && options.audio.autoDuck),
    });
    if (notices.length && onProgress) onProgress({ stage: 'notices', percent: 100, notices, jobId: options.jobId });

    // Check delivery (plan 97, stage 1): the finished video is read for frozen or black frames, silence, loudness and frame rate.
    // A finding is a warning only; it never fails or blocks the export, and a cancel (the same sentinel file) just ends the check.
    if (options.outputKind === 'video') {
        const checkController = new AbortController();
        const watcher = sentinelPath ? setInterval(() => { if (fs.existsSync(sentinelPath)) checkController.abort(); }, 300) : null;
        try {
            const inspected = await exportGuard.inspectFinishedFile({
                ffmpegPath: ffmpegBinaryPath,
                outputPath: target.resultPath,
                expected: { fps, loudnessLufs: options.audio.enabled ? options.audio.loudnessLufs : null },
                signal: checkController.signal,
            });
            if (onProgress && (inspected.findings.length || inspected.skipped.length)) {
                const messages = [...inspected.findings.map((finding) => finding.message), ...inspected.skipped];
                onProgress({ stage: 'check', percent: 100, findings: inspected.findings, skipped: inspected.skipped, note: messages.join(' '), jobId: options.jobId });
            }
        } catch {
            // Cancelled, or the file could not be read again: the export itself is finished and stays as it is.
        } finally {
            if (watcher) clearInterval(watcher);
            if (sentinelPath) await safeUnlink(sentinelPath);
        }
    }

    return target.resultPath;
};

const buildStyleCommand = ({ sourcePath, outputPath, styleFilter, fps, encoderConfig, outputSettings, bitrateKbps }) => {
    return ffmpeg()
        .input(sourcePath).inputOptions([LOCAL_ONLY_INPUT_OPTION])
        .outputOptions([
            `-vf ${styleFilter}`,
            `-r ${fps}`,
            ...buildVideoEncodingOptions(encoderConfig, outputSettings, Math.round(bitrateKbps * 1.1), true),
        ])
        .output(outputPath);
};

const safeUnlink = async (targetPath) => {
    if (!targetPath) return;
    try {
        await fs.promises.unlink(targetPath);
    } catch {
        // ignore
    }
};

/** The first video's stream, for the output's own settings; every video entry also gets its own, for its colours. */
const resolveProjectSourceStreamInfo = async (renderPlan) => {
    let first = null;
    for (const entry of renderPlan.visualEntries) {
        if (entry.mediaItem?.type !== 'video') continue;
        const info = await inspectVideoStream(entry.sourcePath);
        entry.streamInfo = info;
        if (info && !first) first = info;
    }
    return first;
};

const describeOutputFormat = (outputSettings, encoderConfig) => {
    const codecLabel = String(outputSettings.codec || 'h264').toUpperCase();
    const depthLabel = `${outputSettings.bitDepth}-bit`;
    const containerLabel = String(outputSettings.container || 'mp4').toUpperCase();
    return `${codecLabel} ${depthLabel} ${containerLabel}${encoderConfig?.label ? ` via ${encoderConfig.label}` : ''}`;
};

const renderTimeline = async (folderPath, project, settings, onProgress) => {
    if (settings && typeof settings.delivery === 'object' && settings.delivery !== null) {
        return renderDelivery(folderPath, project, settings, onProgress);
    }
    const width = Math.max(16, Number(settings?.width) || 1920);
    const height = Math.max(16, Number(settings?.height) || 1080);
    const fps = exactFps(settings?.fps);
    const bitrateKbps = Math.max(500, Number(settings?.bitrateKbps) || 12000);
    const requestedCodec = normalizeOutputCodec(settings?.videoCodec || 'h264');
    const requestedContainer = normalizeOutputContainer(settings?.container || 'mp4', requestedCodec);
    const stylePreset = String(settings?.styleTransferPreset || 'none');
    const styleStrength = Math.max(0, Math.min(100, Number(settings?.styleTransferStrength) || 0));
    const styleFilter = buildStyleFilter(stylePreset, styleStrength);

    if (!project.timelineClips || project.timelineClips.length === 0) {
        throw new Error('No clips to render');
    }

    const renderPlan = buildRenderPlan({ folderPath, project });
    const sourceStreamInfo = await resolveProjectSourceStreamInfo(renderPlan);
    const outputSettings = {
        codec: requestedCodec,
        container: requestedContainer,
        bitDepth: normalizeOutputBitDepth(settings?.bitDepth ?? (requestedCodec === 'h264' ? 8 : 10), requestedCodec, sourceStreamInfo?.bitDepth),
        colorMetadata: resolveSourceColorMetadata(settings?.colorProfile || 'source', sourceStreamInfo),
    };
    outputSettings.container = normalizeOutputContainer(outputSettings.container, outputSettings.codec);

    const filename = ensureFilenameExtension(
        String(settings?.filename || `export.${outputSettings.container}`),
        outputSettings.container,
    );
    const wantedPath = path.join(folderPath, 'exports', filename);
    const exportDir = path.dirname(wantedPath);
    if (!fs.existsSync(exportDir)) {
        fs.mkdirSync(exportDir, { recursive: true });
    }
    require('./export-temp-sweep').sweepStaleExportTemps(exportDir);
    const output = reserveOutputFile(wantedPath);
    const tempStyledSourcePath = path.join(folderPath, 'exports', `.tmp-base-${Date.now()}-${filename}`);
    const renderTargetPath = styleFilter ? tempStyledSourcePath : output.temp;

    let encoderConfig = await getEncoderPreference(
        settings?.gpuAcceleration || 'auto',
        outputSettings.codec,
        outputSettings.bitDepth,
    );
    const cpuFallbackEncoder = await getEncoderPreference('off', outputSettings.codec, outputSettings.bitDepth);

    if (onProgress) {
        const sourceLabel = sourceStreamInfo?.pixelFormat
            ? `Source ${sourceStreamInfo.pixelFormat}${sourceStreamInfo.colorspace ? ` · ${sourceStreamInfo.colorspace}` : ''}`
            : '';
        const note = [
            describeOutputFormat(outputSettings, encoderConfig),
            sourceLabel,
            renderPlan.hasActiveAudio ? 'Audio tracks are ignored in HQ FFmpeg export.' : '',
            encoderConfig.fallbackReason,
        ]
            .filter(Boolean)
            .join(' · ');
        onProgress({ stage: 'init', percent: 0, encoder: encoderConfig.label, note });
    }

    const runBasePass = async (activeEncoder) => {
        await safeUnlink(renderTargetPath);
        const cmd = buildTimelineCommand({
            renderPlan,
            width,
            height,
            fps,
            outputPath: renderTargetPath,
            encoderConfig: activeEncoder,
            outputSettings,
            bitrateKbps,
        });
        await runFfmpegCommand(
            cmd,
            onProgress,
            styleFilter ? { start: 0, end: 65 } : { start: 0, end: 100 },
            { stage: 'compose', encoder: activeEncoder.label, format: describeOutputFormat(outputSettings, activeEncoder) },
        );
    };

    try {
        await runBasePass(encoderConfig);
    } catch (error) {
        if (encoderConfig.codec !== cpuFallbackEncoder.codec) {
            encoderConfig = buildEncoderConfig(
                cpuFallbackEncoder.codec,
                cpuFallbackEncoder.label,
                `Preferred encoder failed, switched to ${cpuFallbackEncoder.label}.`,
            );
            if (onProgress) {
                onProgress({ stage: 'fallback', percent: 0, encoder: encoderConfig.label, note: encoderConfig.fallbackReason });
            }
            await runBasePass(encoderConfig).catch(async (again) => { await output.discard(); await safeUnlink(renderTargetPath); throw again; });
        } else {
            await output.discard();
            await safeUnlink(renderTargetPath);
            throw error;
        }
    }

    if (!styleFilter) {
        return output.publish();
    }

    const runStylePass = async (activeEncoder) => {
        await safeUnlink(output.temp);
        const styleCmd = buildStyleCommand({
            sourcePath: renderTargetPath,
            outputPath: output.temp,
            styleFilter,
            fps,
            encoderConfig: activeEncoder,
            outputSettings,
            bitrateKbps,
        });
        await runFfmpegCommand(styleCmd, onProgress, { start: 65, end: 100 }, { stage: 'style', encoder: activeEncoder.label, format: describeOutputFormat(outputSettings, activeEncoder) });
    };

    try {
        await runStylePass(encoderConfig);
    } catch (error) {
        if (encoderConfig.codec !== cpuFallbackEncoder.codec) {
            const cpuEncoder = buildEncoderConfig(
                cpuFallbackEncoder.codec,
                cpuFallbackEncoder.label,
                `Preferred style encoder failed, switched to ${cpuFallbackEncoder.label}.`,
            );
            if (onProgress) {
                onProgress({ stage: 'fallback', percent: 65, encoder: cpuEncoder.label, note: cpuEncoder.fallbackReason });
            }
            await runStylePass(cpuEncoder).catch(async (again) => { await output.discard(); throw again; });
        } else {
            await output.discard();
            throw error;
        }
    } finally {
        await safeUnlink(renderTargetPath);
    }

    return output.publish();
};

module.exports = {
    renderTimeline,
    spillLongFilterGraph,
    runDeliveryCommand,
    prepareVideoProxy,
    buildProxyH264Args,
    PROXY_KEYFRAME_INTERVAL,
    resolveSourcePath,
    resolveExportSourcePath,
    needsLibvpxAlphaDecode,
    ffmpegBinaryPath,
    // exposed for tests
    ensureFilenameExtension,
    buildRenderPlan,
    inspectVideoStream,
    setSoundMixdownForTests,
    getSoundMixdownForTests: getSoundMixdown,
    buildAnimatedValueExpression,
    buildGlowFilters,
    exactFps,
    BLEND_MODES,
    getEncoderPreference,
    buildVideoEncodingOptions,
};
