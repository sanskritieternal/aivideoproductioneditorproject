
import { buildMusicInfo } from './musicInfo.ts';
import { BRIA_VIDEO_MODEL, briaScaleFactor } from '../data/briaVideo.ts';
import { providerFetch } from './providerAbort.ts';
import { spendExceeded } from './spendGuard.ts';
import { ReplicateHttpError, nextModelOnly, nextShapeOnly, keepingRequest, sameRequest, runReplicateJob, type ReplicateTransport } from './replicateJob.ts';
import { directProviderUrl } from './browserDirectCall.ts';
import { type MediaItem } from '../types.ts';
import type { LikenessConsent } from './aiChange.ts';
import { providerKeyHint } from './providerKeyHint.ts';
import { getVideoDuration } from '../utils/helpers.ts';
import { registerBlobUrl } from '../utils/blobRegistry.ts';
import { recordUsage, usageFields, type UsageTag } from '../utils/usageTracker.ts';
import { byokProxyBinaryUrl, byokProxyJson, shouldUseByokProxy } from './byokProxyClient.ts';
import { startTask, type TaskKind } from './taskCenter.ts';
import { buildKlingTurboInput, buildLtxAudioInput, buildPVideoInput, buildVeoReplicateInput, buildWanI2VInput, clampPVideoDuration, pickVeoDuration, pickKlingTurboDuration } from '../data/replicateVideoBodies.ts';

// Models
const MODELS = {
    FLUX_PRO: "black-forest-labs/flux-1.1-pro", // High quality generation
    FLUX_SCHNELL: "black-forest-labs/flux-schnell", // Fast generation
    FLUX_2_KLEIN_9B_BASE: "black-forest-labs/flux-2-klein-9b-base", // Flux 2 Klein 9B Base
    FLUX_2_TURBO: "prunaai/flux-2-turbo", // Flux 2 Turbo
    Z_IMAGE_TURBO: "prunaai/z-image-turbo", // Z-Image Turbo
    Z_IMAGE_TURBO_LORA: "prunaai/z-image-turbo-lora", // Z-Image Turbo LoRA
    Z_IMAGE_TURBO_IMG2IMG: "prunaai/z-image-turbo-img2img", // Z-Image Turbo Img2Img
    Z_IMAGE_TURBO_INPAINT: "prunaai/z-image-turbo-inpaint", // Z-Image Turbo Inpaint
    Z_IMAGE: "prunaai/z-image:eb865cc448032613678cd0e4e99548671cdff1286bc04f0f605b3fc10fffe3aa", // Z-Image (versioned)
    SEEDREAM_45: "bytedance/seedream-4.5", // Seedream 4.5
    WAN_2_7_IMAGE_PRO: "wan-video/wan-2.7-image-pro", // Wan 2.7 Image Pro
    NANO_BANANA_PRO: "google/nano-banana-pro", // Nano Banana Pro
    FLUX_2_PRO: "black-forest-labs/flux-2-pro", // Flux 2 Pro
    FLUX_FILL: "black-forest-labs/flux-fill-dev", // Inpainting/Editing
    QWEN_IMAGE_EDIT: "qwen/qwen-image-edit-2511", // Qwen Image Edit 2511
    QWEN_IMAGE_2512: "qwen/qwen-image-2512", // Qwen Image 2512
    QWEN_EDIT_MULTIANGLE: "qwen/qwen-edit-multiangle", // Qwen Edit Multi-Angle
    FIRERED_IMAGE_EDIT: "prunaai/firered-image-edit:778e5a9b1a1c75e0f8013e19db9a9e6ff456c46d796e31070fe740a2874daa96", // FireRed Image Edit (version-pinned to avoid 404 on model endpoint)
    GEMINI_2_5_FLASH_TEXT: "google/gemini-2.5-flash", // Gemini 2.5 Flash (text, fast)
    GEMINI_2_5_PRO_TEXT: "google/gemini-2.5-pro", // Gemini 2.5 Pro (text)
    GEMINI_3_1_PRO_TEXT: "google/gemini-3.1-pro-preview", // Gemini 3.1 Pro (text)
    GEMINI_3_PRO_IMAGE: "google/gemini-3-pro", // Gemini 3 Pro Image
    SEEDANCE_1_5_PRO: "bytedance/seedance-1.5-pro", // Seedance 1.5 Pro (video)
    VEO_3_1_FAST: "google/veo-3.1-fast", // Veo 3.1 Fast
    VEO_3_1: "google/veo-3.1", // Veo 3.1
    KLING_V2_5_TURBO_PRO: "kwaivgi/kling-v2.5-turbo-pro", // Kling 2.6 Turbo Pro
    KLING_V2_6: "kwaivgi/kling-v2.6", // Kling 2.6 Pro
    KLING_V2_6_MOTION_CONTROL: "kwaivgi/kling-v2.6-motion-control", // Kling 2.6 Motion Control
    OPENPOSE: "aiunivers/openpose", // OpenPose pose estimation
    REAL_ESRGAN: "nightmareai/real-esrgan", // Upscaling
    CRYSTAL_UPSCALER: "philz1337x/crystal-upscaler", // Crystal Upscaler
    CLARITY_UPSCALER: "philz1337x/clarity-upscaler", // Clarity Upscaler
    CRYSTAL_VIDEO_UPSCALER: "philz1337x/crystal-video-upscaler", // Crystal Video Upscaler
    TOPAZ_UPSCALER: "topazlabs/image-upscale", // Topaz Image Upscale
    BRIA_VIDEO_UPSCALER: BRIA_VIDEO_MODEL, // Bria Video Increase Resolution (2x or 4x, up to 8K)
    TOPAZ_VIDEO_UPSCALER: "topazlabs/video-upscale", // Topaz Video Upscale
    WAN_2_2_I2V_FAST: "wan-video/wan-2.2-i2v-fast", // Wan 2.2 Image-to-Video Fast
    WAN_2_2_ANIMATE_REPLACE: "wan-video/wan-2.2-animate-replace", // Wan 2.2 Animate Replace
    OMNI_HUMAN: "bytedance/omni-human", // OmniHuman avatar video
    LTX_2_FAST: "lightricks/ltx-2-fast", // LTX 2 Fast
    LTX_2_3_FAST: "lightricks/ltx-2.3-fast", // LTX 2.3 Fast
    LTX_2_3_PRO: "lightricks/ltx-2.3-pro", // LTX 2.3 Pro
    LTX_AUDIO_TO_VIDEO: "lightricks/audio-to-video", // Lightricks Audio-to-Video
    P_VIDEO: "prunaai/p-video", // P-Video
    GPT_IMAGE_1_5: "openai/gpt-image-1.5", // OpenAI GPT Image 1.5
    GPT_5_NANO: "openai/gpt-5-nano", // OpenAI GPT-5 Nano (text)
    CONTROLNET: "jagilley/controlnet", // ControlNet base
    CONTROLNET_SCRIBBLE: "jagilley/controlnet-scribble", // ControlNet Scribble
    CONTROLNET_NORMAL: "jagilley/controlnet-normal", // ControlNet Normal
    RODIN_3D: "hyper3d/rodin", // Rodin image-to-3D
    MINIMAX_SPEECH_02_HD: "minimax/speech-02-hd", // Minimax Speech 02 HD
    LYRIA_2: "google/lyria-2", // Google Lyria 2
    RUNWAY_GEN4_TURBO: "runwayml/gen4-image-turbo", // Runway Gen-4 Image Turbo
    DPT_DEPTH: "isl-org/dpt", // DPT depth map
    MIDAS_DEPTH: "intel-isl/midas", // MiDaS depth map
    RIFE: "sczhou/rife", // RIFE frame interpolation
    GFPGAN: "tencentarc/gfpgan", // GFPGAN face restoration
    RESTOREFORMER: "sczhou/restoreformer", // RestoreFormer face restoration
    REMBG: "cjwbw/rembg", // Background removal
    DEMUCS: "facebookresearch/demucs", // Demucs stem separation
};

const getReplicateKeyOptional = () => {
    return localStorage.getItem('replicate_api_key');
};

const inferReplicateKind = (model: string): 'image' | 'edit' | 'video' | 'audio' | 'analysis' | 'other' => {
    const normalized = (model || '').toLowerCase();
    if (normalized.includes('wan-2.7-image')) {
        return 'image';
    }
    if (
        normalized.includes('video') ||
        normalized.includes('kling') ||
        normalized.includes('wan-') ||
        normalized.includes('seedance') ||
        normalized.includes('omni-human') ||
        normalized.includes('ltx') ||
        normalized.includes('rife')
    ) {
        return 'video';
    }
    if (
        normalized.includes('speech') ||
        normalized.includes('lyria') ||
        normalized.includes('demucs') ||
        normalized.includes('audio')
    ) {
        return 'audio';
    }
    if (
        normalized.includes('edit') ||
        normalized.includes('inpaint') ||
        normalized.includes('fill') ||
        normalized.includes('upscale') ||
        normalized.includes('restore') ||
        normalized.includes('rembg')
    ) {
        return 'edit';
    }
    if (
        normalized.includes('gpt-5') ||
        normalized.includes('gemini-3-pro') ||
        normalized.includes('gemini-3.1-pro')
    ) {
        return 'analysis';
    }
    if (normalized.includes('flux') || normalized.includes('image') || normalized.includes('seedream')) {
        return 'image';
    }
    return 'other';
};

const normalizeReplicateModelForUsage = (model: string) => {
    if (model.startsWith('prunaai/z-image:')) return 'prunaai/z-image';
    if (model.startsWith('prunaai/firered-image-edit:')) return 'prunaai/firered-image-edit';
    if (model.startsWith('prunaai/z-image-turbo-lora')) return 'prunaai/z-image-turbo';
    return model;
};

const buildReplicateUsage = (model: string, input: Record<string, any> | undefined) => {
    const normalizedModel = (model || '').toLowerCase();
    let kind = inferReplicateKind(model);
    if (normalizedModel.includes('wan-2.7-image')) {
        const hasReferences = Array.isArray(input?.images)
            ? input!.images.filter(Boolean).length > 0
            : false;
        kind = hasReferences ? 'edit' : 'image';
    }
    const baseUnits = Number(input?.num_outputs || input?.num_images || input?.n || 1);
    const units = Number.isFinite(baseUnits) ? Math.max(1, Math.ceil(baseUnits)) : 1;
    return {
        model: normalizeReplicateModelForUsage(model),
        kind,
        units,
    };
};

// Helper to proxy requests if running in browser to avoid CORS.
// If running in Electron, we can skip the proxy if webSecurity is disabled or handled in main process.
const proxyUrl = (url: string) => directProviderUrl(url, 'Replicate');

const pickBestImageUrl = (output: any): string => {
    if (!output) return '';
    if (typeof output === 'string') return output;

    if (Array.isArray(output)) {
        for (let i = output.length - 1; i >= 0; i--) {
            const item = output[i];
            if (typeof item === 'string') return item;
            if (item && typeof item === 'object' && typeof item.url === 'string') return item.url;
        }
        return String(output[0] ?? '');
    }

    if (typeof output === 'object') {
        if (typeof output.url === 'string') return output.url;
        if (Array.isArray((output as any).images)) return pickBestImageUrl((output as any).images);
        if (Array.isArray((output as any).output)) return pickBestImageUrl((output as any).output);
    }

    return String(output);
};

const normalizeImageUrls = (output: any): string[] => {
    if (!output) return [];
    if (typeof output === 'string') return [output];

    if (Array.isArray(output)) {
        const urls: string[] = [];
        output.forEach((item) => {
            if (typeof item === 'string') {
                urls.push(item);
                return;
            }
            if (item && typeof item === 'object' && typeof (item as any).url === 'string') {
                urls.push((item as any).url);
                return;
            }
            if (Array.isArray(item)) {
                urls.push(...normalizeImageUrls(item));
                return;
            }
            if (item && typeof item === 'object') {
                if (Array.isArray((item as any).images)) {
                    urls.push(...normalizeImageUrls((item as any).images));
                    return;
                }
                if (Array.isArray((item as any).output)) {
                    urls.push(...normalizeImageUrls((item as any).output));
                }
            }
        });
        return urls.filter(Boolean);
    }

    if (typeof output === 'object') {
        if (typeof (output as any).url === 'string') return [(output as any).url];
        if (Array.isArray((output as any).images)) return normalizeImageUrls((output as any).images);
        if (Array.isArray((output as any).output)) return normalizeImageUrls((output as any).output);
        if (Array.isArray((output as any).result)) return normalizeImageUrls((output as any).result);
    }

    return [];
};

const collectOutputUrls = (output: any, urls: string[] = []): string[] => {
    if (!output) return urls;
    if (typeof output === 'string') {
        urls.push(output);
        return urls;
    }
    if (Array.isArray(output)) {
        output.forEach((item) => collectOutputUrls(item, urls));
        return urls;
    }
    if (typeof output === 'object') {
        Object.values(output).forEach((value) => collectOutputUrls(value, urls));
    }
    return urls;
};

const pickBestUrlByExtension = (output: any, extensions: string[]): string => {
    const urls = collectOutputUrls(output, []);
    const match = urls.find((url) => extensions.some((ext) => url.toLowerCase().includes(ext)));
    return match || '';
};

const pickBestAudioUrl = (output: any): string => {
    return pickBestUrlByExtension(output, ['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac']);
};

const collectAudioUrls = (output: any): string[] => {
    return collectOutputUrls(output, [])
        .filter((url) => /\.(mp3|wav|flac|ogg|m4a|aac)$/i.test(url.split('?')[0]));
};

const isProtectedReplicateFileUrl = (url: string) => {
    try {
        const u = new URL(url);
        return u.hostname === 'replicate.com' || u.hostname === 'api.replicate.com';
    } catch {
        return false;
    }
};

const ensureDisplayableFileUrl = async (url: string, opts?: { forceDownload?: boolean }): Promise<string> => {
    if (!url) throw new Error("Replicate returned an empty file URL.");
    const forceDownload = !!opts?.forceDownload;
    const isProtected = isProtectedReplicateFileUrl(url);
    const localKey = getReplicateKeyOptional();
    const useByokProxy = !localKey && shouldUseByokProxy('replicate');

    if (!forceDownload && !isProtected) return url;

    if (useByokProxy && isProtected) {
        return byokProxyBinaryUrl({
            provider: 'replicate',
            url,
            method: 'GET',
            usage: {
                kind: 'other',
                model: 'replicate/file-download',
                units: 1,
            },
            meta: {
                billable: false,
                note: 'Replicate protected file download',
            },
        });
    }

    const headers: Record<string, string> = {};
    if (isProtected) {
        if (!localKey) {
            throw new Error("Replicate API Token is missing. Please add it in settings.");
        }
        headers['Authorization'] = `Bearer ${localKey}`;
    }
    const response = await providerFetch(proxyUrl(url), { headers });

    if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Replicate file download failed (${response.status}): ${body || response.statusText}`);
    }

    const blob = await response.blob();
    return registerBlobUrl(blob);
};

// Replicate deletes a result about an hour after it was made, so a picture is always downloaded at once (F-0095).
const ensureDisplayableImageUrl = async (url: string): Promise<string> => {
    return ensureDisplayableFileUrl(url, { forceDownload: true });
};

const parseAspectRatio = (aspectRatio: string) => {
    const match = aspectRatio.trim().match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/);
    if (!match) return null;
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
    return width / height;
};

const normalizeAspectRatio = (aspectRatio: string, fallback: string = '16:9') => {
    return parseAspectRatio(aspectRatio) ? aspectRatio : fallback;
};

const parseLoraValues = (opts?: { loraUrl?: string; loraScale?: number }) => {
    const urls = (opts?.loraUrl || '')
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);
    if (urls.length === 0) return undefined;
    const scale = Number.isFinite(opts?.loraScale) ? Number(opts?.loraScale) : 0.75;
    return {
        loraWeights: urls,
        loraScales: urls.map(() => scale),
    };
};

const aspectRatioToSize = (aspectRatio: string, longSide: number) => {
    const ratio = parseAspectRatio(aspectRatio);
    if (ratio) {
        if (ratio >= 1) {
            return { width: longSide, height: Math.max(1, Math.round(longSide / ratio)) };
        }
        return { width: Math.max(1, Math.round(longSide * ratio)), height: longSide };
    }
    switch (aspectRatio) {
        case '9:16':
            return { width: Math.round((longSide * 9) / 16), height: longSide };
        case '4:3':
            return { width: longSide, height: Math.round((longSide * 3) / 4) };
        case '3:4':
            return { width: Math.round((longSide * 3) / 4), height: longSide };
        case '1:1':
            return { width: longSide, height: longSide };
        case '16:9':
        default:
            return { width: longSide, height: Math.round((longSide * 9) / 16) };
    }
};

const clampToStep = (value: number, step: number, min = step) => {
    if (!Number.isFinite(value)) return min;
    return Math.max(min, Math.round(value / step) * step);
};

const toReplicateDataUri = (image: { base64: string; mimeType: string }) =>
    image.base64.startsWith('data:')
        ? image.base64
        : `data:${image.mimeType};base64,${image.base64}`;

const mapWan27ImageSize = (
    aspectRatio: string,
    size: '1K' | '2K' | '4K',
    opts?: { hasReferences?: boolean }
) => {
    const effectiveSize = size === '4K' && opts?.hasReferences ? '2K' : size;
    const longSide = effectiveSize === '4K' ? 4096 : effectiveSize === '2K' ? 2048 : 1024;
    const { width, height } = aspectRatioToSize(normalizeAspectRatio(aspectRatio), longSide);
    const roundedWidth = Math.min(longSide, clampToStep(width, 32));
    const roundedHeight = Math.min(longSide, clampToStep(height, 32));
    return `${roundedWidth}*${roundedHeight}`;
};

const replicateCreateRequest = (model: string, input: any) => {
    const modelParts = model.split('/');
    const owner = modelParts[0];
    const nameWithVersion = modelParts.slice(1).join('/');
    const versionSeparator = nameWithVersion.includes('@') ? '@' : nameWithVersion.includes(':') ? ':' : null;
    const [name, version] = versionSeparator
        ? nameWithVersion.split(versionSeparator)
        : [nameWithVersion, undefined];
    return {
        url: version
            ? 'https://api.replicate.com/v1/predictions'
            : `https://api.replicate.com/v1/models/${owner}/${name}/predictions`,
        body: version ? { version, input } : { input },
    };
};

const byokTransport = (model: string, input: any, signal?: AbortSignal): ReplicateTransport => {
    const request = replicateCreateRequest(model, input);
    return {
        create: () => {
            const decision = spendExceeded();
            if (!decision.ok) throw new Error(decision.reason);
            return byokProxyJson<any>({
                provider: 'replicate',
                url: request.url,
                method: 'POST',
                body: request.body,
                signal,
                usage: buildReplicateUsage(model, input),
                meta: {
                    billable: true,
                    note: `Replicate generation ${normalizeReplicateModelForUsage(model)}`,
                },
            });
        },
        check: (url) => byokProxyJson<any>({
            provider: 'replicate',
            url,
            method: 'GET',
            signal,
            usage: { kind: 'other', model: 'replicate/poll', units: 1 },
            meta: { billable: false, note: 'Replicate prediction polling' },
        }),
    };
};

const directTransport = (model: string, input: any, token: string, signal?: AbortSignal): ReplicateTransport => {
    const request = replicateCreateRequest(model, input);
    const headers = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };
    return {
        create: async () => {
            const decision = spendExceeded();
            if (!decision.ok) throw new Error(decision.reason);
            const response = await providerFetch(proxyUrl(request.url), { method: 'POST', headers, body: JSON.stringify(request.body), signal });
            if (response.ok) return response.json();
            const errorText = await response.text().catch(() => '');
            throw new ReplicateHttpError(`Replicate API Error (${response.status}): ${errorText}${providerKeyHint('Replicate', token, response.status)}`, response.status);
        },
        check: async (url) => {
            const response = await providerFetch(proxyUrl(url), { headers, signal });
            if (response.ok) return response.json();
            throw new ReplicateHttpError(`Replicate Polling Error: ${response.statusText || response.status}`, response.status);
        },
    };
};

const runReplicateInner = async (model: string, input: any, isCancelled?: () => boolean, onCreated?: (cancel: () => void) => void, signal?: AbortSignal): Promise<any> => {
    const token = getReplicateKeyOptional();
    const managed = !token && shouldUseByokProxy('replicate');
    if (!token && !managed) {
        throw new Error("Replicate API Token is missing. Please add it in settings.");
    }
    return runReplicateJob({
        model,
        input,
        transport: token ? directTransport(model, input, token, signal) : byokTransport(model, input, signal),
        maxChecks: replicateMaxChecks(model),
        isCancelled,
        // Lets Stop on a shot tell Replicate to drop the prediction (plan 99). Plain fetch: the run's own abort signal must not cancel this request.
        onJob: token
            ? ({ cancelUrl }) => onCreated?.(() => { fetch(proxyUrl(cancelUrl), { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } }).catch(() => undefined); })
            : undefined,
    });
};

const describeReplicateModel = (model: string) => {
    const name = model.split('/').pop() || model;
    return name.split(/[@:]/)[0].replace(/-/g, ' ').replace(/^\w/, (char) => char.toUpperCase());
};

const PICTURE_CHECKS = 300;
const SOUND_CHECKS = 900;
const VIDEO_CHECKS = 900;
const LONG_CHECKS = 3600;

/** What each model makes and how many checks (about one a second) to wait for it. Listed per model: a name like "omni-human" says neither. */
const MODEL_WAIT: Record<keyof typeof MODELS, readonly [TaskKind, number]> = {
    FLUX_PRO: ['image', PICTURE_CHECKS], FLUX_SCHNELL: ['image', PICTURE_CHECKS], FLUX_2_KLEIN_9B_BASE: ['image', PICTURE_CHECKS], FLUX_2_TURBO: ['image', PICTURE_CHECKS],
    Z_IMAGE_TURBO: ['image', PICTURE_CHECKS], Z_IMAGE_TURBO_LORA: ['image', PICTURE_CHECKS], Z_IMAGE_TURBO_IMG2IMG: ['image', PICTURE_CHECKS], Z_IMAGE_TURBO_INPAINT: ['image', PICTURE_CHECKS], Z_IMAGE: ['image', PICTURE_CHECKS],
    SEEDREAM_45: ['image', PICTURE_CHECKS], WAN_2_7_IMAGE_PRO: ['image', PICTURE_CHECKS], NANO_BANANA_PRO: ['image', PICTURE_CHECKS], FLUX_2_PRO: ['image', PICTURE_CHECKS], FLUX_FILL: ['image', PICTURE_CHECKS],
    QWEN_IMAGE_EDIT: ['image', PICTURE_CHECKS], QWEN_IMAGE_2512: ['image', PICTURE_CHECKS], QWEN_EDIT_MULTIANGLE: ['image', PICTURE_CHECKS], FIRERED_IMAGE_EDIT: ['image', PICTURE_CHECKS],
    GEMINI_3_PRO_IMAGE: ['image', PICTURE_CHECKS], GPT_IMAGE_1_5: ['image', PICTURE_CHECKS], RUNWAY_GEN4_TURBO: ['image', PICTURE_CHECKS],
    CONTROLNET: ['image', PICTURE_CHECKS], CONTROLNET_SCRIBBLE: ['image', PICTURE_CHECKS], CONTROLNET_NORMAL: ['image', PICTURE_CHECKS], OPENPOSE: ['image', PICTURE_CHECKS],
    DPT_DEPTH: ['image', PICTURE_CHECKS], MIDAS_DEPTH: ['image', PICTURE_CHECKS], GFPGAN: ['image', PICTURE_CHECKS], RESTOREFORMER: ['image', PICTURE_CHECKS], REMBG: ['image', PICTURE_CHECKS],
    REAL_ESRGAN: ['image', PICTURE_CHECKS], CRYSTAL_UPSCALER: ['image', SOUND_CHECKS], CLARITY_UPSCALER: ['image', SOUND_CHECKS], TOPAZ_UPSCALER: ['image', SOUND_CHECKS],
    GEMINI_2_5_FLASH_TEXT: ['other', PICTURE_CHECKS], GEMINI_2_5_PRO_TEXT: ['other', PICTURE_CHECKS], GEMINI_3_1_PRO_TEXT: ['other', PICTURE_CHECKS], GPT_5_NANO: ['other', PICTURE_CHECKS],
    SEEDANCE_1_5_PRO: ['video', VIDEO_CHECKS], VEO_3_1_FAST: ['video', VIDEO_CHECKS], VEO_3_1: ['video', VIDEO_CHECKS], KLING_V2_5_TURBO_PRO: ['video', VIDEO_CHECKS], KLING_V2_6: ['video', VIDEO_CHECKS],
    WAN_2_2_I2V_FAST: ['video', VIDEO_CHECKS], LTX_2_FAST: ['video', VIDEO_CHECKS], LTX_2_3_FAST: ['video', VIDEO_CHECKS], LTX_2_3_PRO: ['video', VIDEO_CHECKS], LTX_AUDIO_TO_VIDEO: ['video', VIDEO_CHECKS], P_VIDEO: ['video', VIDEO_CHECKS],
    KLING_V2_6_MOTION_CONTROL: ['video', LONG_CHECKS], WAN_2_2_ANIMATE_REPLACE: ['video', LONG_CHECKS], OMNI_HUMAN: ['video', LONG_CHECKS],
    CRYSTAL_VIDEO_UPSCALER: ['video', LONG_CHECKS], BRIA_VIDEO_UPSCALER: ['video', LONG_CHECKS], TOPAZ_VIDEO_UPSCALER: ['video', LONG_CHECKS], RIFE: ['video', LONG_CHECKS],
    MINIMAX_SPEECH_02_HD: ['audio', SOUND_CHECKS], LYRIA_2: ['audio', SOUND_CHECKS], DEMUCS: ['audio', SOUND_CHECKS],
    RODIN_3D: ['3d', VIDEO_CHECKS],
};
const WAIT_BY_MODEL = new Map<string, readonly [TaskKind, number]>((Object.keys(MODELS) as (keyof typeof MODELS)[]).map((key) => [MODELS[key], MODEL_WAIT[key]]));

const replicateTaskKind = (model: string): TaskKind => WAIT_BY_MODEL.get(model)?.[0] ?? 'image';
/** A model that is not in the list (a person's own model) may be anything, so it gets the video wait. */
const replicateMaxChecks = (model: string): number => WAIT_BY_MODEL.get(model)?.[1] ?? VIDEO_CHECKS;

/** Whether this person can call Replicate at all, checked before a paid chain starts. */
export const hasReplicateAccess = () => Boolean(getReplicateKeyOptional()) || shouldUseByokProxy('replicate');

const runReplicate = async (model: string, input: any, stopRequested?: () => boolean, signal?: AbortSignal): Promise<any> => {
    const kind = replicateTaskKind(model);
    let cancelled = false;
    let cancelPrediction: (() => void) | undefined;
    const task = startTask({
        label: describeReplicateModel(model),
        kind,
        provider: 'replicate',
        modelId: model,
        estimatedMs: kind === 'video' ? 120_000 : 30_000,
        message: 'Running…',
        // Without this, cancelling in the Task Center just hid the task while the poll loop
        // kept running (and billing) to completion in the background.
        cancel: () => { cancelled = true; cancelPrediction?.(); },
    });
    // The page's own Cancel reaches the provider too (audit F-0103).
    const watch = stopRequested ? setInterval(() => { if (!cancelled && stopRequested()) { cancelled = true; cancelPrediction?.(); } }, 500) : undefined;
    try {
        const output = await runReplicateInner(model, input, () => cancelled, (cancel) => { cancelPrediction = cancel; if (cancelled) cancel(); }, signal);
        task.complete();
        return output;
    } catch (error) {
        task.fail(error);
        throw error;
    } finally {
        if (watch) clearInterval(watch);
    }
};

const coerceTextOutput = (output: any): string => {
    if (typeof output === 'string') return output.trim();
    if (Array.isArray(output)) {
        const parts = output.map((item) => {
            if (typeof item === 'string') return item;
            if (item && typeof item === 'object') {
                if (typeof (item as any).text === 'string') return (item as any).text;
                if (typeof (item as any).content === 'string') return (item as any).content;
            }
            return '';
        }).filter(Boolean);
        return parts.join('').trim();
    }
    if (output && typeof output === 'object') {
        if (typeof (output as any).text === 'string') return (output as any).text.trim();
        if (typeof (output as any).output === 'string') return (output as any).output.trim();
        if (typeof (output as any).content === 'string') return (output as any).content.trim();
        if (Array.isArray((output as any).output)) {
            return coerceTextOutput((output as any).output);
        }
        if (Array.isArray((output as any).content)) {
            return coerceTextOutput((output as any).content);
        }
    }
    return '';
};

export const generateTextWithGemini3ProReplicate = async (
    prompt: string,
    opts?: { systemPrompt?: string; temperature?: number; maxTokens?: number; priority?: 'speed' | 'quality'; signal?: AbortSignal }
): Promise<string> => {
    const textModelCandidates = opts?.priority === 'speed'
        ? [MODELS.GEMINI_2_5_FLASH_TEXT, MODELS.GEMINI_3_1_PRO_TEXT, MODELS.GEMINI_2_5_PRO_TEXT, MODELS.GEMINI_3_PRO_IMAGE]
        : [MODELS.GEMINI_3_1_PRO_TEXT, MODELS.GEMINI_2_5_PRO_TEXT, MODELS.GEMINI_3_PRO_IMAGE, MODELS.GEMINI_2_5_FLASH_TEXT];
    const systemPrompt = opts?.systemPrompt?.trim();
    const payloads: Array<Record<string, any>> = [];

    if (systemPrompt) {
        payloads.push({ prompt, system: systemPrompt });
        payloads.push({ prompt, system_prompt: systemPrompt });
        payloads.push({ input: prompt, system_prompt: systemPrompt });
        payloads.push({
            contents: [
                { role: 'system', parts: [{ text: systemPrompt }] },
                { role: 'user', parts: [{ text: prompt }] }
            ],
        });
        payloads.push({
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: prompt }
            ],
        });
    }

    payloads.push({ prompt });
    payloads.push({ input: prompt });
    payloads.push({ text: prompt });
    payloads.push({ contents: [{ role: 'user', parts: [{ text: prompt }] }] });
    payloads.push({ messages: [{ role: 'user', content: prompt }] });
    payloads.push({ prompt, temperature: opts?.temperature, max_tokens: opts?.maxTokens });

    let lastError: any;
    for (const model of textModelCandidates) {
        for (const payload of payloads) {
            try {
                const output = await runReplicate(model, payload, undefined, opts?.signal);
                const text = coerceTextOutput(output);
                if (text) return text;
                throw new Error(`${describeReplicateModel(model)} returned no text.`); // a finished, paid job: not sent again in another shape
            } catch (error) {
                lastError = nextModelOnly(error);
            }
        }
    }

    throw lastError || new Error('Gemini 3.1 Pro (Replicate) text generation failed.');
};

export const generateTextWithGpt5NanoReplicate = async (
    prompt: string,
    opts?: { systemPrompt?: string; temperature?: number; maxTokens?: number; signal?: AbortSignal }
): Promise<string> => {
    const systemPrompt = opts?.systemPrompt?.trim();
    const payloads: Array<Record<string, any>> = [];

    if (systemPrompt) {
        payloads.push({ prompt, system: systemPrompt });
        payloads.push({ prompt, system_prompt: systemPrompt });
        payloads.push({ input: prompt, system_prompt: systemPrompt });
        payloads.push({
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: prompt },
            ],
        });
    }

    payloads.push({ prompt });
    payloads.push({ input: prompt });
    payloads.push({ text: prompt });
    payloads.push({ messages: [{ role: 'user', content: prompt }] });
    payloads.push({ prompt, temperature: opts?.temperature, max_tokens: opts?.maxTokens });

    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.GPT_5_NANO, payload, undefined, opts?.signal);
            const text = coerceTextOutput(output);
            if (text) return text;
            throw new Error('GPT-5 Nano returned no text.');
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }

    throw lastError || new Error('GPT-5 Nano (Replicate) text generation failed.');
};

export const generateSpeechWithMinimax = async (
    prompt: string,
    opts?: { voice?: string; speed?: number; usage?: UsageTag }
): Promise<MediaItem> => {
    const payloads: Array<Record<string, any>> = [];
    const voice = opts?.voice?.trim();
    const speed = opts?.speed;

    payloads.push({ text: prompt, voice, speed });
    payloads.push({ prompt, voice, speed });
    payloads.push({ input: prompt, voice, speed });
    payloads.push({ input_text: prompt, voice, speed });
    payloads.push({ text: prompt });
    payloads.push({ prompt });

    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.MINIMAX_SPEECH_02_HD, payload, undefined, opts?.usage?.signal);
            const rawUrl = pickBestAudioUrl(output) || pickBestImageUrl(output);
            const audioUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });
            const item: MediaItem = {
                id: `minimax-voice-${Date.now()}`,
                name: `minimax_voice_${prompt.slice(0, 15)}.mp3`,
                type: 'audio',
                url: audioUrl,
                source: 'generated',
            };
            recordUsage({
                provider: 'replicate',
                model: MODELS.MINIMAX_SPEECH_02_HD,
                kind: 'audio',
                units: 1,
                unitLabel: 'clip',
                note: 'Minimax Speech 02 HD',
                ...usageFields(opts?.usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }

    throw lastError || new Error('Minimax Speech 02 HD failed.');
};

/** Lyria 2 always makes about 30 seconds: it has no length setting (its page, read 2026-12-23). A longer cue repeats the piece on the Timeline. */
export const LYRIA_2_SECONDS = 30;

export const generateMusicWithLyria2 = async (
    prompt: string,
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const payloads: Array<Record<string, any>> = [];
    payloads.push({ prompt });
    payloads.push({ text: prompt });

    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.LYRIA_2, payload, undefined, opts?.usage?.signal);
            const rawUrl = pickBestAudioUrl(output) || pickBestImageUrl(output);
            const audioUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });
            const item: MediaItem = {
                id: `lyria-${Date.now()}`,
                name: `lyria_${prompt.slice(0, 15)}.mp3`,
                type: 'audio',
                url: audioUrl,
                source: 'generated',
                duration: await getVideoDuration(audioUrl).then((seconds) => (seconds > 0 ? seconds : LYRIA_2_SECONDS)).catch(() => LYRIA_2_SECONDS),
                prompt,
                musicInfo: buildMusicInfo({ provider: 'Google Lyria on Replicate', model: MODELS.LYRIA_2 }),
            };
            recordUsage({
                provider: 'replicate',
                model: MODELS.LYRIA_2,
                kind: 'audio',
                units: 1,
                unitLabel: 'clip',
                note: 'Lyria 2',
                ...usageFields(opts?.usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }

    throw lastError || new Error('Lyria 2 generation failed.');
};

export const generateImageWithRunwayGen4Turbo = async (
    prompt: string,
    aspectRatio: string = '16:9',
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const payloads = [
        { prompt, aspect_ratio: normalizedRatio },
        { prompt, aspectRatio: normalizedRatio },
        { text: prompt, aspect_ratio: normalizedRatio },
        { input: prompt, aspect_ratio: normalizedRatio },
        { prompt },
    ];

    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.RUNWAY_GEN4_TURBO, payload, undefined, opts?.usage?.signal);
            const rawUrl = pickBestImageUrl(output);
            const imageUrl = await ensureDisplayableImageUrl(rawUrl);
            const item: MediaItem = {
                id: `gen4-turbo-${Date.now()}`,
                name: `gen4_turbo_${prompt.slice(0, 15)}.png`,
                type: 'image',
                url: imageUrl,
                source: 'generated',
            };
            recordUsage({
                provider: 'replicate',
                model: MODELS.RUNWAY_GEN4_TURBO,
                kind: 'image',
                units: 1,
                unitLabel: 'image',
                note: 'Runway Gen-4 Turbo',
                ...usageFields(opts?.usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }

    throw lastError || new Error('Runway Gen-4 Turbo failed.');
};

export const generateDepthMapWithDpt = async (
    image: { base64: string; mimeType: string },
    opts?: { model?: 'dpt' | 'midas'; usage?: UsageTag }
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const model = opts?.model === 'midas' ? MODELS.MIDAS_DEPTH : MODELS.DPT_DEPTH;
    const payloads = [
        { image: dataUri },
        { input_image: dataUri },
        { input: dataUri },
    ];

    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(model, payload, undefined, opts?.usage?.signal);
            const rawUrl = pickBestImageUrl(output);
            const imageUrl = await ensureDisplayableImageUrl(rawUrl);
            const item: MediaItem = {
                id: `depth-${Date.now()}`,
                name: `depth_${Date.now()}.png`,
                type: 'image',
                url: imageUrl,
                source: 'generated',
            };
            recordUsage({
                provider: 'replicate',
                model,
                kind: 'image',
                units: 1,
                unitLabel: 'image',
                note: 'Depth map',
                ...usageFields(opts?.usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    throw lastError || new Error('Depth map generation failed.');
};

export const removeBackgroundWithRembg = async (
    image: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const payloads = [
        { image: dataUri },
        { input_image: dataUri },
        { input: dataUri },
    ];
    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.REMBG, payload, undefined, opts?.usage?.signal);
            const rawUrl = pickBestImageUrl(output);
            const imageUrl = await ensureDisplayableImageUrl(rawUrl);
            const item: MediaItem = {
                id: `rembg-${Date.now()}`,
                name: `rembg_${Date.now()}.png`,
                type: 'image',
                url: imageUrl,
                source: 'generated',
            };
            recordUsage({
                provider: 'replicate',
                model: MODELS.REMBG,
                kind: 'image',
                units: 1,
                unitLabel: 'image',
                note: 'Background removal',
                ...usageFields(opts?.usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    throw lastError || new Error('Background removal failed.');
};

export const restoreFaceWithGfpgan = async (
    image: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const payloads = [
        { image: dataUri },
        { input_image: dataUri },
        { input: dataUri },
    ];
    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.GFPGAN, payload, undefined, opts?.usage?.signal);
            const rawUrl = pickBestImageUrl(output);
            const imageUrl = await ensureDisplayableImageUrl(rawUrl);
            const item: MediaItem = {
                id: `gfpgan-${Date.now()}`,
                name: `gfpgan_${Date.now()}.png`,
                type: 'image',
                url: imageUrl,
                source: 'generated',
            };
            recordUsage({
                provider: 'replicate',
                model: MODELS.GFPGAN,
                kind: 'image',
                units: 1,
                unitLabel: 'image',
                note: 'GFPGAN face restore',
                ...usageFields(opts?.usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    throw lastError || new Error('GFPGAN restore failed.');
};

export const restoreFaceWithRestoreFormer = async (
    image: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const payloads = [
        { image: dataUri },
        { input_image: dataUri },
        { input: dataUri },
    ];
    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.RESTOREFORMER, payload, undefined, opts?.usage?.signal);
            const rawUrl = pickBestImageUrl(output);
            const imageUrl = await ensureDisplayableImageUrl(rawUrl);
            const item: MediaItem = {
                id: `restoreformer-${Date.now()}`,
                name: `restoreformer_${Date.now()}.png`,
                type: 'image',
                url: imageUrl,
                source: 'generated',
            };
            recordUsage({
                provider: 'replicate',
                model: MODELS.RESTOREFORMER,
                kind: 'image',
                units: 1,
                unitLabel: 'image',
                note: 'RestoreFormer face restore',
                ...usageFields(opts?.usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    throw lastError || new Error('RestoreFormer failed.');
};

export const interpolateVideoWithRife = async (
    video: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag; isCancelled?: () => boolean }
): Promise<MediaItem> => {
    const dataUri = `data:${video.mimeType};base64,${video.base64}`;
    const payloads = [
        { video: dataUri },
        { input_video: dataUri },
        { input: dataUri },
    ];
    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.RIFE, payload, opts?.isCancelled, opts?.usage?.signal);
            const rawUrl = pickBestImageUrl(output);
            const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });
            const item: MediaItem = {
                id: `rife-${Date.now()}`,
                name: `rife_${Date.now()}.mp4`,
                type: 'video',
                url: videoUrl,
                source: 'generated',
            };
            recordUsage({
                provider: 'replicate',
                model: MODELS.RIFE,
                kind: 'video',
                units: 1,
                unitLabel: 'clip',
                note: 'RIFE interpolation',
                ...usageFields(opts?.usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    throw lastError || new Error('RIFE interpolation failed.');
};

export const separateAudioWithDemucs = async (
    audio: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem[]> => {
    const dataUri = `data:${audio.mimeType};base64,${audio.base64}`;
    const payloads = [
        { audio: dataUri },
        { input_audio: dataUri },
        { input: dataUri },
    ];
    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.DEMUCS, payload, undefined, opts?.usage?.signal);
            const urls = collectAudioUrls(output);
            if (urls.length === 0) {
                const fallbackUrl = pickBestAudioUrl(output) || pickBestImageUrl(output);
                if (fallbackUrl) {
                    urls.push(fallbackUrl);
                }
            }
            const resolved = await Promise.all(
                urls.map((url) => ensureDisplayableFileUrl(url, { forceDownload: true }))
            );
            const items = resolved.map((url, index) => ({
                id: `demucs-${Date.now()}-${index}`,
                name: `demucs_stem_${index + 1}.wav`,
                type: 'audio' as const,
                url,
                source: 'generated' as const,
            }));
            recordUsage({
                provider: 'replicate',
                model: MODELS.DEMUCS,
                kind: 'audio',
                units: items.length || 1,
                unitLabel: 'stem',
                note: 'Demucs stem separation',
                ...usageFields(opts?.usage),
            });
            return items;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    throw lastError || new Error('Demucs separation failed.');
};

const runControlNet = async (
    model: string,
    prompt: string,
    image: { base64: string; mimeType: string },
    usage?: UsageTag
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const payloads = [
        { prompt, image: dataUri },
        { prompt, control_image: dataUri },
        { prompt, input_image: dataUri },
        { prompt, image: dataUri, control_image: dataUri },
        { prompt, image: dataUri, structure_image: dataUri },
    ];

    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(model, payload);
            const rawUrl = pickBestImageUrl(output);
            const imageUrl = await ensureDisplayableImageUrl(rawUrl);
            const item: MediaItem = {
                id: `controlnet-${Date.now()}`,
                name: `controlnet_${prompt.slice(0, 15)}.png`,
                type: 'image',
                url: imageUrl,
                source: 'generated',
            };
            recordUsage({
                provider: 'replicate',
                model,
                kind: 'image',
                units: 1,
                unitLabel: 'image',
                note: 'ControlNet generation',
                ...usageFields(usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }

    throw lastError || new Error('ControlNet generation failed.');
};

export const generateImageWithControlNet = async (
    prompt: string,
    image: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    return runControlNet(MODELS.CONTROLNET, prompt, image, opts?.usage);
};

export const generateImageWithControlNetScribble = async (
    prompt: string,
    image: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    return runControlNet(MODELS.CONTROLNET_SCRIBBLE, prompt, image, opts?.usage);
};

export const generateImageWithControlNetNormal = async (
    prompt: string,
    image: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    return runControlNet(MODELS.CONTROLNET_NORMAL, prompt, image, opts?.usage);
};

export const generateModelWithRodin = async (
    prompt: string,
    image?: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const payloads: any[] = [];

    if (image) {
        const dataUri = `data:${image.mimeType};base64,${image.base64}`;
        payloads.push({ prompt, image: dataUri });
        payloads.push({ prompt, input_image: dataUri });
        payloads.push({ image: dataUri });
    } else {
        payloads.push({ prompt });
        payloads.push({ text: prompt });
    }

    let lastError: any;
    for (const payload of payloads) {
        try {
            const output = await runReplicate(MODELS.RODIN_3D, payload, undefined, opts?.usage?.signal);
            const modelUrl =
                (output && typeof output === 'object' && (output as any).model) ||
                (output && typeof output === 'object' && (output as any).mesh) ||
                pickBestUrlByExtension(output, ['.glb', '.gltf', '.obj', '.fbx', '.usdz', '.ply']);
            const rawUrl = modelUrl || pickBestImageUrl(output);
            const assetUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });
            const item: MediaItem = {
                id: `rodin-${Date.now()}`,
                name: `rodin_${Date.now()}.glb`,
                type: 'image',
                url: assetUrl,
                source: 'generated',
            };
            recordUsage({
                provider: 'replicate',
                model: MODELS.RODIN_3D,
                kind: 'image',
                units: 1,
                unitLabel: 'asset' as any,
                note: 'Rodin 3D model',
                ...usageFields(opts?.usage),
            });
            return item;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }

    throw lastError || new Error('Rodin 3D generation failed.');
};

export const generateImageWithFlux = async (
    prompt: string,
    aspectRatio: string = "16:9",
    opts?: { loraUrl?: string; loraScale?: number; usage?: UsageTag }
): Promise<MediaItem> => {
    const normalizedRatio = normalizeAspectRatio(aspectRatio);

    // Flux Pro inputs
    const payload: Record<string, any> = {
        prompt,
        aspect_ratio: normalizedRatio,
        safety_tolerance: 5,
        output_format: "jpg",
    };
    if (opts?.loraUrl) {
        payload.lora = opts.loraUrl;
    }
    if (typeof opts?.loraScale === 'number') {
        payload.lora_scale = opts.loraScale;
    }
    const output = await runReplicate(MODELS.FLUX_PRO, payload, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `flux-${Date.now()}`,
        name: `flux_${prompt.slice(0, 15)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.FLUX_PRO,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'Flux image generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithFluxKlein = async (
    prompt: string,
    aspectRatio: string = "16:9",
    image?: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag; loraUrl?: string; loraScale?: number }
): Promise<MediaItem> => {
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const dataUri = image
        ? (image.base64.startsWith('data:')
            ? image.base64
            : `data:${image.mimeType};base64,${image.base64}`)
        : undefined;

    const basePayload: Record<string, any> = {
        prompt,
        aspect_ratio: normalizedRatio,
        output_format: "jpg",
    };
    if (opts?.loraUrl) {
        basePayload.lora = opts.loraUrl;
    }
    if (typeof opts?.loraScale === 'number') {
        basePayload.lora_scale = opts.loraScale;
    }
    const initialPayload = dataUri ? { ...basePayload, image: dataUri } : basePayload;

    let output: any;
    try {
        output = await runReplicate(MODELS.FLUX_2_KLEIN_9B_BASE, initialPayload, undefined, opts?.usage?.signal);
    } catch (cancelCheck) {
        nextShapeOnly(cancelCheck);
        const { width, height } = aspectRatioToSize(aspectRatio, 1024);
        const fallbackPayload: Record<string, any> = {
            prompt,
            width,
            height,
            output_format: "jpg",
        };
        if (opts?.loraUrl) {
            fallbackPayload.lora = opts.loraUrl;
        }
        if (typeof opts?.loraScale === 'number') {
            fallbackPayload.lora_scale = opts.loraScale;
        }
        if (dataUri) fallbackPayload.image = dataUri;
        output = await runReplicate(MODELS.FLUX_2_KLEIN_9B_BASE, sameRequest(cancelCheck, initialPayload, fallbackPayload), undefined, opts?.usage?.signal);
    }

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `flux-klein-${Date.now()}`,
        name: `flux_klein_${prompt.slice(0, 15)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.FLUX_2_KLEIN_9B_BASE,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'Flux 2 Klein generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithFlux2Turbo = async (
    prompt: string,
    aspectRatio: string = "16:9",
    image?: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag; loraUrl?: string; loraScale?: number }
): Promise<MediaItem> => {
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const dataUri = image
        ? (image.base64.startsWith('data:')
            ? image.base64
            : `data:${image.mimeType};base64,${image.base64}`)
        : undefined;

    const basePayload: Record<string, any> = {
        prompt,
        aspect_ratio: normalizedRatio,
        output_format: "jpg",
    };
    if (opts?.loraUrl) {
        basePayload.lora = opts.loraUrl;
    }
    if (typeof opts?.loraScale === 'number') {
        basePayload.lora_scale = opts.loraScale;
    }
    const initialPayload = dataUri ? { ...basePayload, image: dataUri } : basePayload;

    let output: any;
    try {
        output = await runReplicate(MODELS.FLUX_2_TURBO, initialPayload, undefined, opts?.usage?.signal);
    } catch (cancelCheck) {
        nextShapeOnly(cancelCheck);
        const { width, height } = aspectRatioToSize(aspectRatio, 1024);
        const fallbackPayload: Record<string, any> = {
            prompt,
            width,
            height,
            output_format: "jpg",
        };
        if (opts?.loraUrl) {
            fallbackPayload.lora = opts.loraUrl;
        }
        if (typeof opts?.loraScale === 'number') {
            fallbackPayload.lora_scale = opts.loraScale;
        }
        if (dataUri) fallbackPayload.image = dataUri;
        output = await runReplicate(MODELS.FLUX_2_TURBO, sameRequest(cancelCheck, initialPayload, fallbackPayload), undefined, opts?.usage?.signal);
    }

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `flux-2-turbo-${Date.now()}`,
        name: `flux_2_turbo_${prompt.slice(0, 15)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.FLUX_2_TURBO,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'Flux 2 Turbo generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithZTurbo = async (
    prompt: string,
    aspectRatio: string = "16:9",
    opts?: { loraUrl?: string; loraScale?: number; usage?: UsageTag }
): Promise<MediaItem> => {
    // Uses prunaai/z-image-turbo
    // This model is incredibly fast (Lightning/Turbo)
    const { width, height } = aspectRatioToSize(aspectRatio, 1024);
    const loraValues = parseLoraValues(opts);
    const basePayload: Record<string, any> = {
        prompt,
        num_inference_steps: 8,
        guidance_scale: 0,
        output_format: "jpg",
        output_quality: 95,
    };
    if (loraValues) {
        basePayload.lora_weights = loraValues.loraWeights;
        basePayload.lora_scales = loraValues.loraScales;
    }
    const modelId = loraValues ? MODELS.Z_IMAGE_TURBO_LORA : MODELS.Z_IMAGE_TURBO;

    let output: any;
    try {
        output = await runReplicate(modelId, { ...basePayload, width, height }, undefined, opts?.usage?.signal);
    } catch (cancelCheck) {
        nextShapeOnly(cancelCheck);
        output = await runReplicate(modelId, sameRequest(cancelCheck, { ...basePayload, width, height }, basePayload), undefined, opts?.usage?.signal);
    }

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `z-turbo-${Date.now()}`,
        name: `turbo_${prompt.slice(0, 15)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: modelId,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: loraValues ? 'Z-Turbo LoRA image generation' : 'Z-Turbo image generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithZImage = async (
    prompt: string,
    aspectRatio: string = "16:9",
    opts?: { usage?: UsageTag; loraUrl?: string; loraScale?: number }
): Promise<MediaItem> => {
    // Uses prunaai/z-image (base)
    const { width, height } = aspectRatioToSize(aspectRatio, 1024);
    const loraValues = parseLoraValues(opts);
    const modelId = loraValues ? MODELS.Z_IMAGE_TURBO_LORA : MODELS.Z_IMAGE;
    const basePayload: Record<string, any> = {
        prompt,
        output_format: "jpg",
        output_quality: 95,
    };
    if (loraValues) {
        basePayload.lora_weights = loraValues.loraWeights;
        basePayload.lora_scales = loraValues.loraScales;
    }

    let output: any;
    try {
        output = await runReplicate(modelId, { ...basePayload, width, height }, undefined, opts?.usage?.signal);
    } catch (cancelCheck) {
        nextShapeOnly(cancelCheck);
        try {
            output = await runReplicate(modelId, sameRequest(cancelCheck, { ...basePayload, width, height }, basePayload), undefined, opts?.usage?.signal);
        } catch (error) {
            const msg = error instanceof Error ? error.message : String(error);
            if (msg.includes('404')) {
                throw new Error('Z-Image API endpoint not found. Open the Replicate model page and copy the Version ID, then provide it so we can set `prunaai/z-image:<version>`.');
            }
            throw error;
        }
    }

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `z-image-${Date.now()}`,
        name: `z_image_${prompt.slice(0, 15)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: modelId,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: loraValues ? 'Z-Image LoRA generation' : 'Z-Image generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithZTurboImg2Img = async (
    prompt: string,
    aspectRatio: string = "16:9",
    image?: { base64: string; mimeType: string },
    opts?: { loraUrl?: string; loraScale?: number; usage?: UsageTag }
): Promise<MediaItem> => {
    if (!image) {
        throw new Error('Z-Image Turbo Img2Img requires a reference image.');
    }
    const dataUri = image.base64.startsWith('data:')
        ? image.base64
        : `data:${image.mimeType};base64,${image.base64}`;
    const { width, height } = aspectRatioToSize(aspectRatio, 1024);
    const loraValues = parseLoraValues(opts);
    const basePayload: Record<string, any> = {
        prompt,
        image: dataUri,
        num_inference_steps: 8,
        guidance_scale: 0,
        output_format: "jpg",
        output_quality: 95,
    };
    if (loraValues) {
        basePayload.lora_weights = loraValues.loraWeights;
        basePayload.lora_scales = loraValues.loraScales;
    }

    let output: any;
    try {
        output = await runReplicate(MODELS.Z_IMAGE_TURBO_IMG2IMG, { ...basePayload, width, height }, undefined, opts?.usage?.signal);
    } catch (cancelCheck) {
        nextShapeOnly(cancelCheck);
        output = await runReplicate(MODELS.Z_IMAGE_TURBO_IMG2IMG, sameRequest(cancelCheck, { ...basePayload, width, height }, basePayload), undefined, opts?.usage?.signal);
    }

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `z-turbo-img2img-${Date.now()}`,
        name: `turbo_img2img_${prompt.slice(0, 15)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.Z_IMAGE_TURBO_IMG2IMG,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: loraValues ? 'Z-Image Turbo Img2Img LoRA generation' : 'Z-Image Turbo Img2Img generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithGptImage15 = async (
    prompt: string,
    aspectRatio: string = "16:9",
    referenceImages?: { base64: string; mimeType: string }[],
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const { width, height } = aspectRatioToSize(aspectRatio, 1024);
    const imageInput = referenceImages && referenceImages.length > 0
        ? referenceImages.map((img) => `data:${img.mimeType};base64,${img.base64}`)
        : null;
    const asked: Record<string, unknown> = { prompt, width, height, ...(imageInput ? { image_input: imageInput } : {}) };
    let output: any;
    try {
        const payload: Record<string, any> = {
            prompt,
            width,
            height,
        };
        if (imageInput) {
            payload.image_input = imageInput;
        }
        output = await runReplicate(MODELS.GPT_IMAGE_1_5, payload, undefined, opts?.usage?.signal);
    } catch (cancelCheck) {
        nextShapeOnly(cancelCheck);
        try {
            const payload: Record<string, any> = {
                prompt,
                width,
                height,
            };
            if (imageInput) {
                payload.image = imageInput[0];
            }
            output = await runReplicate(MODELS.GPT_IMAGE_1_5, sameRequest(cancelCheck, asked, payload), undefined, opts?.usage?.signal);
        } catch (cancelCheck) {
            nextShapeOnly(cancelCheck);
            const size = `${width}x${height}`;
            try {
                const payload: Record<string, any> = {
                    prompt,
                    size,
                };
                if (imageInput) {
                    payload.image_input = imageInput;
                }
                output = await runReplicate(MODELS.GPT_IMAGE_1_5, sameRequest(cancelCheck, asked, payload), undefined, opts?.usage?.signal);
            } catch (cancelCheck) {
                nextShapeOnly(cancelCheck);
                const payload: Record<string, any> = {
                    prompt,
                    size,
                };
                if (imageInput) {
                    payload.image = imageInput[0];
                }
                output = await runReplicate(MODELS.GPT_IMAGE_1_5, sameRequest(cancelCheck, asked, payload), undefined, opts?.usage?.signal);
            }
        }
    }

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `gpt-image-1.5-${Date.now()}`,
        name: `gpt_image_${prompt.slice(0, 15)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.GPT_IMAGE_1_5,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'GPT Image 1.5 generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithGemini3ProReplicate = async (
    prompt: string,
    aspectRatio: string = "16:9",
    imageSize: string = "1K",
    referenceImages?: { base64: string; mimeType: string }[],
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const normalizedSize = imageSize === '4K' ? '4K' : imageSize === '2K' ? '2K' : '1K';
    const imageInput = referenceImages && referenceImages.length > 0
        ? referenceImages.map((img) => `data:${img.mimeType};base64,${img.base64}`)
        : null;
    const { width, height } = aspectRatioToSize(aspectRatio, 1024);

    const nanoPayloads: Array<Record<string, any>> = [];
    nanoPayloads.push({
        prompt,
        aspect_ratio: normalizedRatio,
        resolution: normalizedSize,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    nanoPayloads.push({
        prompt,
        aspect_ratio: normalizedRatio,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    if (imageInput && imageInput.length > 0) {
        nanoPayloads.push({
            prompt,
            image_input: imageInput,
        });
        nanoPayloads.push({
            prompt,
            image: imageInput[0],
        });
    }
    nanoPayloads.push({ prompt });

    const geminiPayloads: Array<Record<string, any>> = [];
    geminiPayloads.push({
        prompt,
        aspect_ratio: normalizedRatio,
        image_size: normalizedSize,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    geminiPayloads.push({
        prompt,
        aspect_ratio: normalizedRatio,
        size: normalizedSize,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    geminiPayloads.push({
        prompt,
        width,
        height,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    if (imageInput && imageInput.length > 0) {
        geminiPayloads.push({
            prompt,
            width,
            height,
            image: imageInput[0],
        });
    }
    geminiPayloads.push({ prompt });

    let output: any;
    let lastError: any;
    let usedModel = MODELS.NANO_BANANA_PRO;
    for (const payload of keepingRequest(nanoPayloads)) {
        try {
            output = await runReplicate(MODELS.NANO_BANANA_PRO, payload, undefined, opts?.usage?.signal);
            break;
        } catch (error) {
            lastError = nextModelOnly(error);
        }
    }

    if (!output) {
        usedModel = MODELS.GEMINI_3_PRO_IMAGE;
        for (const payload of keepingRequest(geminiPayloads)) {
            try {
                output = await runReplicate(MODELS.GEMINI_3_PRO_IMAGE, payload, undefined, opts?.usage?.signal);
                break;
            } catch (error) {
                lastError = nextShapeOnly(error);
            }
        }
    }
    if (!output) {
        throw lastError || new Error('Gemini 3 Pro (Replicate) generation failed.');
    }

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `gemini-3-pro-${Date.now()}`,
        name: `gemini_3_pro_${prompt.slice(0, 15)}.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: usedModel,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'Gemini 3 Pro image generation (Replicate)',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithNanoBananaPro = async (
    prompt: string,
    aspectRatio: string = "16:9",
    imageSize: string = "1K",
    referenceImages?: { base64: string; mimeType: string }[],
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const normalizedSize = imageSize === '4K' ? '4K' : imageSize === '2K' ? '2K' : '1K';
    const imageInput = referenceImages && referenceImages.length > 0
        ? referenceImages.map((img) => `data:${img.mimeType};base64,${img.base64}`)
        : null;

    const payloads: Array<Record<string, any>> = [];
    payloads.push({
        prompt,
        aspect_ratio: normalizedRatio,
        resolution: normalizedSize,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    payloads.push({
        prompt,
        aspect_ratio: normalizedRatio,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    if (imageInput && imageInput.length > 0) {
        payloads.push({ prompt, image_input: imageInput });
        payloads.push({ prompt, image: imageInput[0] });
    }
    payloads.push({ prompt });

    let output: any;
    let lastError: any;
    for (const payload of keepingRequest(payloads)) {
        try {
            output = await runReplicate(MODELS.NANO_BANANA_PRO, payload, undefined, opts?.usage?.signal);
            break;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }

    if (!output) {
        throw lastError || new Error('Nano Banana Pro generation failed.');
    }

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `nano-banana-${Date.now()}`,
        name: `nano_banana_${prompt.slice(0, 15)}.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.NANO_BANANA_PRO,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'Nano Banana Pro image generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithGemini3ProReplicateOnly = async (
    prompt: string,
    aspectRatio: string = "16:9",
    imageSize: string = "1K",
    referenceImages?: { base64: string; mimeType: string }[],
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const normalizedSize = imageSize === '4K' ? '4K' : imageSize === '2K' ? '2K' : '1K';
    const { width, height } = aspectRatioToSize(aspectRatio, 1024);
    const imageInput = referenceImages && referenceImages.length > 0
        ? referenceImages.map((img) => `data:${img.mimeType};base64,${img.base64}`)
        : null;

    const payloads: Array<Record<string, any>> = [];
    payloads.push({
        prompt,
        aspect_ratio: normalizedRatio,
        image_size: normalizedSize,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    payloads.push({
        prompt,
        aspect_ratio: normalizedRatio,
        size: normalizedSize,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    payloads.push({
        prompt,
        width,
        height,
        ...(imageInput ? { image_input: imageInput } : {}),
    });
    if (imageInput && imageInput.length > 0) {
        payloads.push({
            prompt,
            width,
            height,
            image: imageInput[0],
        });
    }
    payloads.push({ prompt });

    let output: any;
    let lastError: any;
    for (const payload of keepingRequest(payloads)) {
        try {
            output = await runReplicate(MODELS.GEMINI_3_PRO_IMAGE, payload, undefined, opts?.usage?.signal);
            break;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }

    if (!output) {
        throw lastError || new Error('Gemini 3 Pro (Replicate) generation failed.');
    }

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `gemini-3-pro-${Date.now()}`,
        name: `gemini_3_pro_${prompt.slice(0, 15)}.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.GEMINI_3_PRO_IMAGE,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'Gemini 3 Pro image generation (Replicate)',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithQwenImage = async (
    prompt: string,
    aspectRatio: string = "16:9",
    image?: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const dataUri = image
        ? (image.base64.startsWith('data:')
            ? image.base64
            : `data:${image.mimeType};base64,${image.base64}`)
        : undefined;

    const inputPayload: Record<string, any> = {
        prompt,
        aspect_ratio: normalizedRatio,
        go_fast: true,
        output_format: "webp",
        output_quality: 95,
    };

    if (dataUri) {
        inputPayload.image = dataUri;
    }

    const output = await runReplicate(MODELS.QWEN_IMAGE_2512, inputPayload, undefined, opts?.usage?.signal);
    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `qwen-2512-${Date.now()}`,
        name: `qwen_2512_${prompt.slice(0, 15)}.webp`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.QWEN_IMAGE_2512,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'Qwen image generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithSeedream = async (
    prompt: string,
    aspectRatio: string = "16:9",
    size: '2K' | '4K' = '2K',
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const normalizedSize = size === '4K' ? '4K' : '2K';
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const output = await runReplicate(MODELS.SEEDREAM_45, {
        prompt,
        size: normalizedSize,
        aspect_ratio: normalizedRatio,
        max_images: 1,
        sequential_image_generation: "disabled"
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `seedream-${Date.now()}`,
        name: `seedream_${prompt.slice(0, 15)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.SEEDREAM_45,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'Seedream image generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithSeedreamReferences = async (
    prompt: string,
    referenceImages: { base64: string; mimeType: string }[],
    aspectRatio: string = "16:9",
    size: '2K' | '4K' = '2K',
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const normalizedSize = size === '4K' ? '4K' : '2K';
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const imageInput = referenceImages.map((img) => `data:${img.mimeType};base64,${img.base64}`);
    const output = await runReplicate(MODELS.SEEDREAM_45, {
        prompt,
        size: normalizedSize,
        aspect_ratio: normalizedRatio,
        max_images: 1,
        sequential_image_generation: "disabled",
        image_input: imageInput
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `seedream-ref-${Date.now()}`,
        name: `seedream_ref_${prompt.slice(0, 15)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.SEEDREAM_45,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'Seedream reference image generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateImageWithWan27ImagePro = async (
    prompt: string,
    aspectRatio: string = "16:9",
    size: '1K' | '2K' | '4K' = '1K',
    referenceImages?: { base64: string; mimeType: string }[],
    opts?: {
        usage?: UsageTag;
        thinkingMode?: boolean;
        seed?: number;
        numOutputs?: number;
        imageSetMode?: boolean;
    }
): Promise<MediaItem> => {
    const references = Array.isArray(referenceImages)
        ? referenceImages.filter((image) => !!image?.base64).slice(0, 9)
        : [];
    const hasReferences = references.length > 0;
    const input: Record<string, any> = {
        prompt,
        size: mapWan27ImageSize(aspectRatio, size, { hasReferences }),
        num_outputs: Math.max(1, Math.round(opts?.numOutputs || 1)),
    };

    if (hasReferences) {
        input.images = references.map((image) => toReplicateDataUri(image));
    }

    const thinkingMode = typeof opts?.thinkingMode === 'boolean' ? opts.thinkingMode : !hasReferences;
    if (thinkingMode) {
        input.thinking_mode = true;
    }
    if (typeof opts?.imageSetMode === 'boolean') {
        input.image_set_mode = opts.imageSetMode;
    }
    if (typeof opts?.seed === 'number' && Number.isFinite(opts.seed)) {
        input.seed = Math.round(opts.seed);
    }

    const output = await runReplicate(MODELS.WAN_2_7_IMAGE_PRO, input, undefined, opts?.usage?.signal);
    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `wan27-image-pro-${Date.now()}`,
        name: `wan27_image_pro_${prompt.slice(0, 15) || 'image'}.webp`,
        type: 'image',
        url: imageUrl,
        source: 'generated',
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.WAN_2_7_IMAGE_PRO,
        kind: hasReferences ? 'edit' : 'image',
        units: 1,
        unitLabel: 'image',
        note: hasReferences ? 'Wan 2.7 Image Pro edit' : 'Wan 2.7 Image Pro generation',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const inpaintWithNanoBanana = async (
    prompt: string,
    maskedImageDataUrl: string,
    resolution: '1K' | '2K' | '4K' = '2K',
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const output = await runReplicate(MODELS.NANO_BANANA_PRO, {
        prompt,
        image_input: [maskedImageDataUrl],
        aspect_ratio: 'match_input_image',
        resolution,
        output_format: 'png',
        safety_filter_level: 'block_only_high'
    }, undefined, opts?.usage?.signal);

    const imageUrl = await ensureDisplayableImageUrl(pickBestImageUrl(output));
    const item: MediaItem = {
        id: `nano-banana-${Date.now()}`,
        name: `nano_banana_${prompt.slice(0, 15)}.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.NANO_BANANA_PRO,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'Nano Banana inpaint',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const inpaintWithFlux2Pro = async (
    prompt: string,
    maskedImageDataUrl: string,
    resolution: 'match_input_image' | '0.5 MP' | '1 MP' | '2 MP' | '4 MP' = 'match_input_image',
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const output = await runReplicate(MODELS.FLUX_2_PRO, {
        prompt,
        input_images: [maskedImageDataUrl],
        aspect_ratio: 'match_input_image',
        resolution,
        output_format: 'png',
        safety_tolerance: 2
    }, undefined, opts?.usage?.signal);

    const imageUrl = await ensureDisplayableImageUrl(pickBestImageUrl(output));
    const item: MediaItem = {
        id: `flux2-pro-${Date.now()}`,
        name: `flux2_inpaint_${prompt.slice(0, 15)}.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.FLUX_2_PRO,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'Flux 2 Pro inpaint',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const inpaintWithZTurboInpaint = async (
    prompt: string,
    maskedImageDataUrl: string,
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const output = await runReplicate(MODELS.Z_IMAGE_TURBO_INPAINT, {
        prompt,
        image: maskedImageDataUrl,
        output_format: 'png',
    }, undefined, opts?.usage?.signal);

    const imageUrl = await ensureDisplayableImageUrl(pickBestImageUrl(output));
    const item: MediaItem = {
        id: `z-turbo-inpaint-${Date.now()}`,
        name: `z_turbo_inpaint_${prompt.slice(0, 15)}.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.Z_IMAGE_TURBO_INPAINT,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'Z-Image Turbo inpaint',
        ...usageFields(opts?.usage),
    });
    return item;
};

type UpscaleImageOptions = {
    isCancelled?: () => boolean;
    scale?: number;
    resolution?: string;
    usage?: UsageTag;
};

type UpscaleVideoOptions = {
    isCancelled?: () => boolean;
    scale?: number;
    resolution?: string;
    usage?: UsageTag;
};

const buildUpscalePayloads = (basePayloads: any[], opts?: UpscaleImageOptions | UpscaleVideoOptions) => {
    const payloads: any[] = [];
    const seen = new Set<string>();
    const push = (payload: any) => {
        const key = JSON.stringify(payload);
        if (!seen.has(key)) {
            seen.add(key);
            payloads.push(payload);
        }
    };

    const scaleValue = Number.isFinite(Number(opts?.scale)) ? Number(opts?.scale) : undefined;
    const resolutionValue = typeof opts?.resolution === 'string' ? opts.resolution.trim() : '';

    // Most specific payloads first: the caller stops at the first one the model accepts,
    // so trying the bare base payload first would silently drop the requested size.
    basePayloads.forEach((base) => {
        // The upscalers publish different field names; the first request carries them all, and unknown ones are ignored (audit F-0100).
        if (scaleValue !== undefined) {
            const upscale_factor = scaleValue > 4 ? '6x' : scaleValue > 2 ? '4x' : '2x';
            push({ ...base, scale: scaleValue, scale_factor: scaleValue, upscale_factor, ...(resolutionValue ? { resolution: resolutionValue, target_resolution: resolutionValue } : {}) });
        }
        if (scaleValue !== undefined && resolutionValue) {
            push({ ...base, scale: scaleValue, resolution: resolutionValue });
            push({ ...base, upscale: scaleValue, target_resolution: resolutionValue });
        }
        if (scaleValue !== undefined) {
            push({ ...base, scale: scaleValue });
            push({ ...base, upscale: scaleValue });
            push({ ...base, factor: scaleValue });
        }
        if (resolutionValue) {
            push({ ...base, resolution: resolutionValue });
            push({ ...base, target_resolution: resolutionValue });
            push({ ...base, output_resolution: resolutionValue });
        }
        push(base);
    });

    return payloads;
};

export const upscaleImage = async (
    image: { base64: string, mimeType: string },
    opts?: UpscaleImageOptions
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const payloads = buildUpscalePayloads(
        [{ image: dataUri, scale: 4, face_enhance: true }],
        opts
    );
    let output: any;
    let lastError: any;
    for (const payload of payloads) {
        try {
            output = await runReplicate(MODELS.REAL_ESRGAN, payload, opts?.isCancelled, opts?.usage?.signal);
            break;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    if (!output) {
        throw lastError || new Error('Real-ESRGAN upscale failed.');
    }

    const item: MediaItem = {
        id: `upscale-${Date.now()}`,
        name: `upscaled_image.png`,
        type: 'image',
        url: await ensureDisplayableImageUrl(output),
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.REAL_ESRGAN,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'Image upscale',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const upscaleImageWithCrystal = async (
    image: { base64: string; mimeType: string },
    opts?: UpscaleImageOptions
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const payloads = buildUpscalePayloads(
        [
            { image: dataUri },
            { input_image: dataUri },
            { input: dataUri },
        ],
        opts
    );

    let output: any;
    let lastError: any;
    for (const payload of payloads) {
        try {
            output = await runReplicate(MODELS.CRYSTAL_UPSCALER, payload, opts?.isCancelled, opts?.usage?.signal);
            break;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    if (!output) {
        throw lastError || new Error('Crystal upscale failed.');
    }

    const imageUrl = await ensureDisplayableImageUrl(pickBestImageUrl(output));
    const item: MediaItem = {
        id: `crystal-upscale-${Date.now()}`,
        name: `crystal_upscaled.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated',
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.CRYSTAL_UPSCALER,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'Crystal image upscale',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const upscaleImageWithClarity = async (
    image: { base64: string; mimeType: string },
    opts?: UpscaleImageOptions
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const payloads = buildUpscalePayloads(
        [
            { image: dataUri },
            { input_image: dataUri },
            { input: dataUri },
        ],
        opts
    );

    let output: any;
    let lastError: any;
    for (const payload of payloads) {
        try {
            output = await runReplicate(MODELS.CLARITY_UPSCALER, payload, opts?.isCancelled, opts?.usage?.signal);
            break;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    if (!output) {
        throw lastError || new Error('Clarity upscale failed.');
    }

    const imageUrl = await ensureDisplayableImageUrl(pickBestImageUrl(output));
    const item: MediaItem = {
        id: `clarity-upscale-${Date.now()}`,
        name: `clarity_upscaled.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated',
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.CLARITY_UPSCALER,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'Clarity image upscale',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const upscaleImageWithTopaz = async (
    image: { base64: string; mimeType: string },
    opts?: UpscaleImageOptions
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const payloads = buildUpscalePayloads(
        [
            { image: dataUri },
            { input_image: dataUri },
            { input: dataUri },
            { image: dataUri, scale: 4 },
            { input_image: dataUri, scale: 4 },
            { input: dataUri, scale: 4 },
        ],
        opts
    );

    let output: any;
    let lastError: any;
    for (const payload of payloads) {
        try {
            output = await runReplicate(MODELS.TOPAZ_UPSCALER, payload, opts?.isCancelled, opts?.usage?.signal);
            break;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    if (!output) {
        throw lastError || new Error('Topaz upscale failed.');
    }

    const imageUrl = await ensureDisplayableImageUrl(pickBestImageUrl(output));
    const item: MediaItem = {
        id: `topaz-upscale-${Date.now()}`,
        name: `topaz_upscaled.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated',
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.TOPAZ_UPSCALER,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'Topaz image upscale',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const upscaleVideoWithCrystal = async (
    video: { base64: string; mimeType: string },
    opts?: UpscaleVideoOptions
): Promise<MediaItem> => {
    const dataUri = `data:${video.mimeType};base64,${video.base64}`;
    const payloads = buildUpscalePayloads(
        [
            { video: dataUri },
            { input_video: dataUri },
            { input: dataUri },
        ],
        opts
    );

    let output: any;
    let lastError: any;
    for (const payload of payloads) {
        try {
            output = await runReplicate(MODELS.CRYSTAL_VIDEO_UPSCALER, payload, opts?.isCancelled, opts?.usage?.signal);
            break;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    if (!output) {
        throw lastError || new Error('Crystal video upscale failed.');
    }
    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 5;
    }

    const item: MediaItem = {
        id: `crystal-video-upscale-${Date.now()}`,
        name: `crystal_video_upscaled.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.CRYSTAL_VIDEO_UPSCALER,
        kind: 'edit',
        units: duration || 5,
        unitLabel: 'second',
        note: 'Crystal video upscale',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const upscaleVideoWithBria = async (
    video: { base64: string; mimeType: string },
    opts?: UpscaleVideoOptions
): Promise<MediaItem> => {
    const output = await runReplicate(MODELS.BRIA_VIDEO_UPSCALER, {
        video_url: `data:${video.mimeType};base64,${video.base64}`,
        desired_increase: briaScaleFactor(opts?.scale),
        output_container_and_codec: 'mp4_h264',
        preserve_audio: true,
    }, opts?.isCancelled, opts?.usage?.signal);
    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 5;
    }

    const item: MediaItem = {
        id: `bria-video-upscale-${Date.now()}`,
        name: `bria_video_upscaled.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.BRIA_VIDEO_UPSCALER,
        kind: 'edit',
        units: duration || 5,
        unitLabel: 'second',
        note: 'Bria video upscale',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const upscaleVideoWithTopaz = async (
    video: { base64: string; mimeType: string },
    opts?: UpscaleVideoOptions
): Promise<MediaItem> => {
    const dataUri = `data:${video.mimeType};base64,${video.base64}`;
    const payloads = buildUpscalePayloads(
        [
            { video: dataUri },
            { input_video: dataUri },
            { input: dataUri },
        ],
        opts
    );

    let output: any;
    let lastError: any;
    for (const payload of payloads) {
        try {
            output = await runReplicate(MODELS.TOPAZ_VIDEO_UPSCALER, payload, opts?.isCancelled, opts?.usage?.signal);
            break;
        } catch (error) {
            lastError = nextShapeOnly(error);
        }
    }
    if (!output) {
        throw lastError || new Error('Topaz video upscale failed.');
    }

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 5;
    }

    const item: MediaItem = {
        id: `topaz-video-upscale-${Date.now()}`,
        name: `topaz_video_upscaled.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.TOPAZ_VIDEO_UPSCALER,
        kind: 'edit',
        units: duration || 5,
        unitLabel: 'second',
        note: 'Topaz video upscale',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const editImageWithFlux = async (prompt: string, image: { base64: string, mimeType: string }, mask?: { base64: string, mimeType: string }, opts?: { usage?: UsageTag }): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const maskUri = mask ? `data:${mask.mimeType};base64,${mask.base64}` : undefined;

    // Flux Fill parameters
    const inputPayload: any = {
        image: dataUri,
        prompt: prompt,
        guidance: 30, // Higher guidance for editing usually
        output_format: "jpg"
    };

    if (maskUri) {
        inputPayload.mask = maskUri;
    }

    const output = await runReplicate(MODELS.FLUX_FILL, inputPayload, undefined, opts?.usage?.signal);

    const imageUrl = await ensureDisplayableImageUrl(Array.isArray(output) ? output[0] : output);

    const item: MediaItem = {
        id: `flux-edit-${Date.now()}`,
        name: `edit_${prompt.slice(0, 10)}.jpg`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.FLUX_FILL,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'Flux edit',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const editImageWithQwen = async (
    prompt: string,
    image: { base64: string; mimeType: string },
    opts?: {
        aspectRatio?: string;
        goFast?: boolean;
        outputFormat?: 'webp' | 'jpg' | 'png';
        outputQuality?: number;
        extraImages?: { base64: string; mimeType: string }[];
        usage?: UsageTag;
    }
): Promise<MediaItem> => {
    const allImages = [image, ...(opts?.extraImages || [])];
    const dataUris = allImages.map((img) =>
        img.base64.startsWith('data:')
            ? img.base64
            : `data:${img.mimeType};base64,${img.base64}`
    );

    const output = await runReplicate(MODELS.QWEN_IMAGE_EDIT, {
        prompt,
        image: dataUris,
        aspect_ratio: opts?.aspectRatio || 'match_input_image',
        go_fast: opts?.goFast ?? true,
        output_format: opts?.outputFormat || 'webp',
        output_quality: opts?.outputQuality ?? 95,
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `qwen-edit-${Date.now()}`,
        name: `qwen_edit_${prompt.slice(0, 10)}.webp`,
        type: 'image',
        url: imageUrl,
        source: 'generated'
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.QWEN_IMAGE_EDIT,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'Qwen image edit',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const editImageWithFireRed = async (
    prompt: string,
    images: { base64: string; mimeType: string }[],
    opts?: {
        aspectRatio?: '1:1' | '16:9' | '9:16' | '4:3' | '3:4' | 'match_input_image';
        goFast?: boolean;
        outputFormat?: 'webp' | 'jpg' | 'png';
        outputQuality?: number;
        trueCfgScale?: number;
        numInferenceSteps?: number;
        seed?: number;
        usage?: UsageTag;
    }
): Promise<MediaItem> => {
    if (!images.length) {
        throw new Error('FireRed Edit requires at least one reference image.');
    }

    const dataUris = images.map((img) =>
        img.base64.startsWith('data:')
            ? img.base64
            : `data:${img.mimeType};base64,${img.base64}`
    );

    const output = await runReplicate(MODELS.FIRERED_IMAGE_EDIT, {
        prompt,
        image: dataUris,
        aspect_ratio: opts?.aspectRatio || 'match_input_image',
        go_fast: opts?.goFast ?? true,
        output_format: opts?.outputFormat || 'webp',
        output_quality: opts?.outputQuality ?? 95,
        true_cfg_scale: opts?.trueCfgScale ?? 4,
        num_inference_steps: opts?.numInferenceSteps ?? 40,
        seed: opts?.seed,
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableImageUrl(rawUrl);

    const item: MediaItem = {
        id: `firered-edit-${Date.now()}`,
        name: `firered_edit_${prompt.slice(0, 10)}.webp`,
        type: 'image',
        url: imageUrl,
        source: 'generated',
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.FIRERED_IMAGE_EDIT,
        kind: 'edit',
        units: 1,
        unitLabel: 'image',
        note: 'FireRed image edit',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const relightImageWithReplicate = async (
    prompt: string,
    image: { base64: string; mimeType: string },
    opts?: { aspectRatio?: string }
): Promise<MediaItem> => {
    const item = await editImageWithQwen(prompt, image, {
        aspectRatio: opts?.aspectRatio || 'match_input_image',
        outputFormat: 'png',
        outputQuality: 95,
        goFast: true,
    });
    return {
        ...item,
        name: `relight_${Date.now()}.png`,
    };
};

export const editImageWithQwenMultiAngle = async (
    prompt: string,
    image: { base64: string; mimeType: string },
    opts?: { numOutputs?: number; usage?: UsageTag }
): Promise<MediaItem[]> => {
    const dataUri = image.base64.startsWith('data:')
        ? image.base64
        : `data:${image.mimeType};base64,${image.base64}`;
    const input: Record<string, any> = {
        prompt,
        image: dataUri,
    };
    if (opts?.numOutputs) {
        input.num_outputs = opts.numOutputs;
    }

    const output = await runReplicate(MODELS.QWEN_EDIT_MULTIANGLE, input, undefined, opts?.usage?.signal);
    let urls = normalizeImageUrls(output);
    if (urls.length === 0) {
        const fallback = pickBestImageUrl(output);
        if (fallback) urls = [fallback];
    }
    if (urls.length === 0) {
        throw new Error('Qwen multi-angle returned no images.');
    }

    const uniqueUrls = Array.from(new Set(urls));
    const displayUrls = await Promise.all(
        uniqueUrls.map((url) => ensureDisplayableImageUrl(url))
    );

    recordUsage({
        provider: 'replicate',
        model: MODELS.QWEN_EDIT_MULTIANGLE,
        kind: 'edit',
        units: displayUrls.length || 1,
        unitLabel: 'image',
        note: 'Qwen multi-angle edit',
        ...usageFields(opts?.usage),
    });

    return displayUrls.map((url, index) => ({
        id: `qwen-multi-${Date.now()}-${index}`,
        name: `qwen_multi_${prompt.slice(0, 10)}_${index + 1}.png`,
        type: 'image',
        url,
        source: 'generated'
    }));
};

export const generateVideoWithVeoReplicate = async (
    prompt: string,
    aspectRatio: string = '16:9',
    model: string = 'veo-3.1-fast-generate-preview',
    referenceImage?: { base64: string; mimeType: string },
    onProgress?: (message: string) => void,
    resolution: '720p' | '1080p' = '720p',
    /** false = ask Veo for a silent clip (its generate_audio switch, on by default). Left out when true or unset. */
    generateAudio?: boolean,
    usage?: UsageTag,
    /** The clip length in seconds; Veo takes 4, 6 or 8, so the nearest is sent. Left out = 8. */
    durationSeconds?: number
): Promise<MediaItem> => {
    const normalizedRatio = normalizeAspectRatio(aspectRatio);
    const imageUri = referenceImage ? `data:${referenceImage.mimeType};base64,${referenceImage.base64}` : undefined;
    const modelId = model.includes('fast') ? MODELS.VEO_3_1_FAST : MODELS.VEO_3_1;
    const veoSeconds = pickVeoDuration(durationSeconds);
    const basePayload = buildVeoReplicateInput(prompt, { aspectRatio: normalizedRatio, resolution, durationSeconds: veoSeconds, imageDataUri: imageUri, generateAudio });

    let output: any;
    onProgress?.('Starting Veo on Replicate...');
    try {
        output = await runReplicate(modelId, basePayload, undefined, usage?.signal);
    } catch (cancelCheck) {
        nextShapeOnly(cancelCheck);
        const fallbackPayload: Record<string, any> = { prompt };
        if (imageUri) {
            fallbackPayload.image = imageUri;
        }
        output = await runReplicate(modelId, sameRequest(cancelCheck, basePayload, fallbackPayload), undefined, usage?.signal);
    }

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = veoSeconds;
    }

    recordUsage({
        provider: 'replicate',
        model: modelId,
        kind: 'video',
        units: duration || veoSeconds,
        unitLabel: 'second',
        note: 'Veo video generation (Replicate)',
        ...usageFields(usage),
    });

    return {
        id: `veo-${Date.now()}`,
        name: `veo_video_${prompt.slice(0, 15)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithWanI2V = async (
    prompt: string,
    image: { base64: string; mimeType: string },
    opts?: { resolution?: '480p' | '720p'; numFrames?: number; fps?: number; interpolate?: boolean; usage?: UsageTag }
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    // The schema takes 81 to 121 frames; buildWanI2VInput clamps into that range (5 to 7 s at 16 fps).
    const output = await runReplicate(MODELS.WAN_2_2_I2V_FAST, buildWanI2VInput(prompt, dataUri, opts), undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 5;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.WAN_2_2_I2V_FAST,
        kind: 'video',
        units: duration || 5,
        unitLabel: 'second',
        note: 'Wan I2V',
        ...usageFields(opts?.usage),
    });

    return {
        id: `wan-${Date.now()}`,
        name: `wan_video_${prompt.slice(0, 15)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithSeedance = async (
    prompt: string,
    image?: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const imageUri = image ? `data:${image.mimeType};base64,${image.base64}` : undefined;
    const input: Record<string, any> = { prompt };
    if (imageUri) {
        input.image = imageUri;
    }

    const output = await runReplicate(MODELS.SEEDANCE_1_5_PRO, input, undefined, opts?.usage?.signal);
    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 5;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.SEEDANCE_1_5_PRO,
        kind: 'video',
        units: duration || 5,
        unitLabel: 'second',
        note: 'Seedance video',
        ...usageFields(opts?.usage),
    });

    return {
        id: `seedance-${Date.now()}`,
        name: `seedance_${prompt.slice(0, 15)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithWanAnimateReplace = async (
    video: { base64: string; mimeType: string },
    characterImage: { base64: string; mimeType: string },
    opts?: {
        resolution?: '480' | '720';
        fps?: number;
        refertNum?: 1 | 5;
        mergeAudio?: boolean;
        goFast?: boolean;
        seed?: number;
        usage?: UsageTag;
        /** The answer to "Who is in the video?" (checkLikeness). Nothing is sent without it. */
        consent?: LikenessConsent;
    }
): Promise<MediaItem> => {
    if (!opts?.consent) throw new Error('Say who is in the video first.');
    const videoUri = `data:${video.mimeType};base64,${video.base64}`;
    const imageUri = `data:${characterImage.mimeType};base64,${characterImage.base64}`;
    const output = await runReplicate(MODELS.WAN_2_2_ANIMATE_REPLACE, {
        video: videoUri,
        character_image: imageUri,
        resolution: opts?.resolution || '720',
        frames_per_second: opts?.fps || 24,
        refert_num: opts?.refertNum || 1,
        merge_audio: opts?.mergeAudio ?? true,
        go_fast: opts?.goFast ?? true,
        seed: opts?.seed,
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 5;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.WAN_2_2_ANIMATE_REPLACE,
        kind: 'video',
        units: duration || 5,
        unitLabel: 'second',
        note: 'Wan animate replace',
        ...usageFields(opts?.usage),
    });

    return {
        id: `wan-replace-${Date.now()}`,
        name: `wan_replace_${Date.now()}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
        aiChange: { kind: 'character-swap', provider: 'replicate', model: 'Wan 2.2 Animate Replace', at: new Date().toISOString(), consent: opts.consent },
    };
};

export const generateVideoWithOmniHuman = async (
    image: { base64: string; mimeType: string },
    audio: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag }
): Promise<MediaItem> => {
    const imageUri = `data:${image.mimeType};base64,${image.base64}`;
    const audioUri = `data:${audio.mimeType};base64,${audio.base64}`;
    const output = await runReplicate(MODELS.OMNI_HUMAN, {
        image: imageUri,
        audio: audioUri,
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 5;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.OMNI_HUMAN,
        kind: 'video',
        units: duration || 5,
        unitLabel: 'second',
        note: 'OmniHuman video',
        ...usageFields(opts?.usage),
    });

    return {
        id: `omni-human-${Date.now()}`,
        name: `omni_human_${Date.now()}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithKling26 = async (
    prompt: string,
    opts?: {
        startImage?: { base64: string; mimeType: string };
        aspectRatio?: '16:9' | '9:16' | '1:1';
        duration?: 5 | 10;
        negativePrompt?: string;
        generateAudio?: boolean;
        usage?: UsageTag;
    }
): Promise<MediaItem> => {
    const startImageUri = opts?.startImage
        ? `data:${opts.startImage.mimeType};base64,${opts.startImage.base64}`
        : undefined;
    const output = await runReplicate(MODELS.KLING_V2_6, {
        prompt,
        negative_prompt: opts?.negativePrompt || '',
        start_image: startImageUri,
        aspect_ratio: opts?.aspectRatio || '16:9',
        duration: opts?.duration || 5,
        generate_audio: opts?.generateAudio ?? true,
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 5;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.KLING_V2_6,
        kind: 'video',
        units: duration || 5,
        unitLabel: 'second',
        note: 'Kling 2.6 video',
        ...usageFields(opts?.usage),
    });

    return {
        id: `kling-26-${Date.now()}`,
        name: `kling_26_${prompt.slice(0, 15)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithKling = async (
    prompt: string,
    image: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag; /** 5 or 10; the nearest is sent. Left out = 5. */ durationSeconds?: number }
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const klingSeconds = pickKlingTurboDuration(opts?.durationSeconds);
    const output = await runReplicate(MODELS.KLING_V2_5_TURBO_PRO, buildKlingTurboInput(prompt, dataUri, klingSeconds), undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = klingSeconds;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.KLING_V2_5_TURBO_PRO,
        kind: 'video',
        units: duration || klingSeconds,
        unitLabel: 'second',
        note: 'Kling Turbo video',
        ...usageFields(opts?.usage),
    });

    return {
        id: `kling-${Date.now()}`,
        name: `kling_video_${prompt.slice(0, 15)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithKlingMotionControl = async (
    prompt: string,
    image: { base64: string; mimeType: string },
    video: { base64: string; mimeType: string },
    opts?: { usage?: UsageTag; mode?: 'std' | 'pro'; keepOriginalSound?: boolean; characterOrientation?: 'image' | 'video' }
): Promise<MediaItem> => {
    const imageUri = `data:${image.mimeType};base64,${image.base64}`;
    const videoUri = `data:${video.mimeType};base64,${video.base64}`;
    const output = await runReplicate(MODELS.KLING_V2_6_MOTION_CONTROL, {
        prompt,
        image: imageUri,
        video: videoUri,
        mode: opts?.mode || 'std',
        keep_original_sound: opts?.keepOriginalSound ?? true,
        character_orientation: opts?.characterOrientation || 'image',
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 5;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.KLING_V2_6_MOTION_CONTROL,
        kind: 'video',
        units: duration || 5,
        unitLabel: 'second',
        note: 'Kling motion control',
        ...usageFields(opts?.usage),
    });

    return {
        id: `kling-motion-${Date.now()}`,
        name: `kling_motion_${prompt.slice(0, 15)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateOpenPose = async (
    image: { base64: string; mimeType: string },
    opts?: { includeFace?: boolean; includeHands?: boolean; useOpenpose?: boolean; usage?: UsageTag }
): Promise<MediaItem> => {
    const dataUri = `data:${image.mimeType};base64,${image.base64}`;
    const output = await runReplicate(MODELS.OPENPOSE, {
        image: dataUri,
        use_openpose: opts?.useOpenpose ?? true,
        include_face: opts?.includeFace ?? true,
        include_hands: opts?.includeHands ?? true,
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const imageUrl = await ensureDisplayableFileUrl(rawUrl);

    const item: MediaItem = {
        id: `openpose-${Date.now()}`,
        name: `openpose_${Date.now()}.png`,
        type: 'image',
        url: imageUrl,
        source: 'generated',
    };
    recordUsage({
        provider: 'replicate',
        model: MODELS.OPENPOSE,
        kind: 'image',
        units: 1,
        unitLabel: 'image',
        note: 'OpenPose',
        ...usageFields(opts?.usage),
    });
    return item;
};

export const generateVideoWithLtx = async (
    prompt: string,
    opts?: {
        image?: { base64: string; mimeType: string };
        duration?: 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20;
        resolution?: '1080p' | '2k' | '4k';
        generateAudio?: boolean;
        usage?: UsageTag;
    }
): Promise<MediaItem> => {
    const dataUri = opts?.image ? `data:${opts.image.mimeType};base64,${opts.image.base64}` : undefined;
    const output = await runReplicate(MODELS.LTX_2_FAST, {
        prompt,
        image: dataUri,
        duration: opts?.duration || 6,
        resolution: opts?.resolution || '1080p',
        generate_audio: opts?.generateAudio ?? true,
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch (e) {
        duration = 6;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.LTX_2_FAST,
        kind: 'video',
        units: duration || 6,
        unitLabel: 'second',
        note: 'LTX video',
        ...usageFields(opts?.usage),
    });

    return {
        id: `ltx-${Date.now()}`,
        name: `ltx_video_${prompt.slice(0, 15)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithLtx23Fast = async (
    prompt: string,
    opts?: {
        image?: { base64: string; mimeType: string };
        lastFrameImage?: { base64: string; mimeType: string };
        aspectRatio?: '16:9' | '9:16';
        duration?: 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20;
        resolution?: '1080p' | '2k' | '4k';
        fps?: 24 | 25 | 48 | 50;
        loop?: boolean;
        seed?: number;
        usage?: UsageTag;
    }
): Promise<MediaItem> => {
    const imageUri = opts?.image ? `data:${opts.image.mimeType};base64,${opts.image.base64}` : undefined;
    const lastFrameUri = opts?.lastFrameImage ? `data:${opts.lastFrameImage.mimeType};base64,${opts.lastFrameImage.base64}` : undefined;
    const output = await runReplicate(MODELS.LTX_2_3_FAST, {
        prompt,
        image: imageUri,
        last_frame_image: lastFrameUri,
        aspect_ratio: opts?.aspectRatio || '16:9',
        duration: opts?.duration || 6,
        resolution: opts?.resolution || '1080p',
        fps: opts?.fps || 24,
        loop: opts?.loop ?? false,
        seed: opts?.seed,
    }, undefined, opts?.usage?.signal);

    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch {
        duration = opts?.duration || 6;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.LTX_2_3_FAST,
        kind: 'video',
        units: duration || opts?.duration || 6,
        unitLabel: 'second',
        note: 'LTX 2.3 Fast video',
        ...usageFields(opts?.usage),
    });

    return {
        id: `ltx23-fast-${Date.now()}`,
        name: `ltx23_fast_${prompt.slice(0, 18)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithLtx23Pro = async (
    prompt: string,
    opts?: {
        image?: { base64: string; mimeType: string };
        lastFrameImage?: { base64: string; mimeType: string };
        audio?: { base64: string; mimeType: string };
        task?: 'text_to_video' | 'image_to_video' | 'audio_to_video';
        aspectRatio?: '16:9' | '9:16';
        duration?: 6 | 8 | 10;
        resolution?: '1080p' | '2k' | '4k';
        fps?: 24 | 25 | 48 | 50;
        cameraMotion?: 'none' | 'low' | 'medium' | 'high';
        generateAudio?: boolean;
        seed?: number;
        usage?: UsageTag;
    }
): Promise<MediaItem> => {
    const imageUri = opts?.image ? `data:${opts.image.mimeType};base64,${opts.image.base64}` : undefined;
    const lastFrameUri = opts?.lastFrameImage ? `data:${opts.lastFrameImage.mimeType};base64,${opts.lastFrameImage.base64}` : undefined;
    const audioUri = opts?.audio ? `data:${opts.audio.mimeType};base64,${opts.audio.base64}` : undefined;
    const task = opts?.task || (audioUri ? 'audio_to_video' : imageUri ? 'image_to_video' : 'text_to_video');
    if (task === 'audio_to_video' && !audioUri) {
        throw new Error('LTX 2.3 Pro audio-to-video requires an audio track.');
    }
    if (lastFrameUri && !imageUri) {
        throw new Error('LTX 2.3 Pro end-frame guidance requires a start frame.');
    }

    const input: Record<string, any> = {
        task,
        prompt,
        image: imageUri,
        last_frame_image: lastFrameUri,
        audio: audioUri,
        aspect_ratio: opts?.aspectRatio || '16:9',
        duration: opts?.duration || 6,
        resolution: opts?.resolution || '1080p',
        fps: opts?.fps || 24,
        camera_motion: opts?.cameraMotion || 'medium',
        generate_audio: opts?.generateAudio ?? true,
        seed: opts?.seed,
    };

    const output = await runReplicate(MODELS.LTX_2_3_PRO, input, undefined, opts?.usage?.signal);
    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch {
        duration = opts?.duration || 6;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.LTX_2_3_PRO,
        kind: 'video',
        units: duration || opts?.duration || 6,
        unitLabel: 'second',
        note: `LTX 2.3 Pro ${task}`,
        ...usageFields(opts?.usage),
    });

    return {
        id: `ltx23-pro-${Date.now()}`,
        name: `ltx23_pro_${prompt.slice(0, 18)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithLtxAudioToVideo = async (
    audio: { base64: string; mimeType: string },
    opts?: {
        usage?: UsageTag;
        prompt?: string;
        image?: { base64: string; mimeType: string };
    }
): Promise<MediaItem> => {
    const imageUri = opts?.image ? `data:${opts.image.mimeType};base64,${opts.image.base64}` : undefined;
    const audioUri = `data:${audio.mimeType};base64,${audio.base64}`;
    // The model takes audio, image, prompt and guidance_scale only: the clip is as long as the audio and its size is the model's own.
    const input = buildLtxAudioInput(audioUri, { imageDataUri: imageUri, prompt: opts?.prompt });
    const output = await runReplicate(MODELS.LTX_AUDIO_TO_VIDEO, input, undefined, opts?.usage?.signal);
    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch {
        duration = 6;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.LTX_AUDIO_TO_VIDEO,
        kind: 'video',
        units: duration || 6,
        unitLabel: 'second',
        note: 'LTX audio-to-video',
        ...usageFields(opts?.usage),
    });

    return {
        id: `ltx-audio-${Date.now()}`,
        name: `ltx_audio_${Date.now()}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

export const generateVideoWithPVideo = async (
    prompt: string,
    opts?: {
        usage?: UsageTag;
        image?: { base64: string; mimeType: string };
        audio?: { base64: string; mimeType: string };
        duration?: number;
        aspectRatio?: '16:9' | '9:16' | '4:3' | '3:4' | '3:2' | '2:3' | '1:1';
        resolution?: '720p' | '1080p';
        fps?: 24 | 48;
        draftMode?: boolean;
        promptUpsampling?: boolean;
        seed?: number;
    }
): Promise<MediaItem> => {
    const imageUri = opts?.image ? `data:${opts.image.mimeType};base64,${opts.image.base64}` : undefined;
    const audioUri = opts?.audio ? `data:${opts.audio.mimeType};base64,${opts.audio.base64}` : undefined;
    const safeDuration = clampPVideoDuration(opts?.duration);
    const input = buildPVideoInput(prompt, {
        imageDataUri: imageUri, audioDataUri: audioUri, durationSeconds: safeDuration, aspectRatio: opts?.aspectRatio,
        resolution: opts?.resolution, fps: opts?.fps, draftMode: opts?.draftMode, promptUpsampling: opts?.promptUpsampling, seed: opts?.seed,
    });
    const output = await runReplicate(MODELS.P_VIDEO, input, undefined, opts?.usage?.signal);
    const rawUrl = pickBestImageUrl(output);
    const videoUrl = await ensureDisplayableFileUrl(rawUrl, { forceDownload: true });

    let duration: number | undefined;
    try {
        duration = await getVideoDuration(videoUrl);
    } catch {
        duration = audioUri ? undefined : safeDuration;
    }

    recordUsage({
        provider: 'replicate',
        model: MODELS.P_VIDEO,
        kind: 'video',
        units: duration || safeDuration,
        unitLabel: 'second',
        note: opts?.draftMode ? 'P-Video draft' : 'P-Video',
        ...usageFields(opts?.usage),
    });

    return {
        id: `p-video-${Date.now()}`,
        name: `p_video_${prompt.slice(0, 18)}.mp4`,
        type: 'video',
        url: videoUrl,
        source: 'generated',
        duration,
    };
};

const FAST_FLUX_TRAINER_MODEL = 'replicate/fast-flux-trainer';
const FAST_FLUX_TRAINER_VERSION = '8b10720c9270af0fce9f3afef0f04077bd7865f2f86608f0f6a0b17f97c8f83f';

export type ReplicateLoraTraining = {
    id: string;
    status?: string;
    destination?: string;
    error?: string;
    output?: any;
    logs?: string;
};

const mapReplicateTraining = (payload: any): ReplicateLoraTraining => ({
    id: payload?.id || '',
    status: payload?.status,
    destination: payload?.destination,
    error: payload?.error,
    output: payload?.output,
    logs: payload?.logs,
});

const requestReplicateTraining = async (
    url: string,
    method: 'GET' | 'POST',
    body?: Record<string, any>
) => {
    const token = getReplicateKeyOptional();
    if (!token && shouldUseByokProxy('replicate')) {
        return byokProxyJson<any>({
            provider: 'replicate',
            url,
            method,
            body,
            usage: {
                kind: 'other',
                model: method === 'POST' ? `${FAST_FLUX_TRAINER_MODEL}/train` : `${FAST_FLUX_TRAINER_MODEL}/status`,
                units: 1,
            },
            meta: {
                billable: method === 'POST',
                note: method === 'POST' ? 'Replicate LoRA training start' : 'Replicate LoRA training status',
            },
        });
    }
    if (!token) {
        throw new Error("Replicate API Token is missing. Please add it in settings.");
    }
    const response = await providerFetch(proxyUrl(url), {
        method,
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(`Replicate training request failed (${response.status}): ${errorText || response.statusText}`);
    }
    return response.json();
};

export const startFastFluxLoraTraining = async (opts: {
    destination: string;
    inputImagesUrl: string;
    triggerWord: string;
    loraType?: 'subject' | 'style';
}): Promise<ReplicateLoraTraining> => {
    const destination = (opts.destination || '').trim();
    const inputImagesUrl = (opts.inputImagesUrl || '').trim();
    const triggerWord = (opts.triggerWord || '').trim();
    if (!destination) throw new Error('LoRA destination is required (e.g. yourname/my-flux-lora).');
    if (!inputImagesUrl) throw new Error('Input ZIP URL is required.');
    if (!triggerWord) throw new Error('Trigger word is required.');

    const url = `https://api.replicate.com/v1/models/${FAST_FLUX_TRAINER_MODEL}/versions/${FAST_FLUX_TRAINER_VERSION}/trainings`;
    const payload = await requestReplicateTraining(url, 'POST', {
        destination,
        input: {
            input_images: inputImagesUrl,
            trigger_word: triggerWord,
            lora_type: opts.loraType || 'subject',
        },
    });
    return mapReplicateTraining(payload);
};

export const getReplicateTraining = async (trainingId: string): Promise<ReplicateLoraTraining> => {
    const id = (trainingId || '').trim();
    if (!id) throw new Error('Training ID is required.');
    const url = `https://api.replicate.com/v1/trainings/${id}`;
    const payload = await requestReplicateTraining(url, 'GET');
    return mapReplicateTraining(payload);
};
