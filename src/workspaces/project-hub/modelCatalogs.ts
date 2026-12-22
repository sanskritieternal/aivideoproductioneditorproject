// The Project Hub image, video and 3D model lists. They stay in one file so they register in the model capability registry in a fixed order.

import type { PriceAsk } from '../../services/priceLine';
import type { EndpointModelId } from '../../services/aiProviderDefaults';
import { endpointLabel, endpointOptions } from '../../services/endpointPages';
import { isTalkingPictureModel } from '../../data/talkingPictures';
import { defineModelCatalog } from '../../services/modelCapabilityRegistry';
import { FAL_VIDEO_CATALOG } from '../../services/falVideoCatalog';
import { DOP_ENTRY, HIGGSFIELD_IMAGE_MODELS } from '../../services/higgsfieldService';
import type { MachgenVideoModelId } from '../../services/machgenModels';
import logoGemini from '../../assets/logos/logo_gemini_1772276093848.png';
import logoNanabanana from '../../assets/logos/logo_nanabanana_1772276159682.png';
import logoOpenai from '../../assets/logos/logo_openai_1772276078244.png';
import logoGrok from '../../assets/logos/logo_grok_1772276108537.png';
import logoSeedream from '../../assets/logos/logo_seedream_1772276120681.png';
import logoBytedance from '../../assets/logos/logo_bytedance_1772276133419.png';
import logoQwen from '../../assets/logos/logo_qwen_1772276147335.png';

/**
 * Some catalog entries name the maker, not the service that runs the model. Each of these was traced to its call in the Project Hub's
 * generators (APP-281): the Seedream, Qwen, Seedance, Wan and Kling entries and GPT Image 1.5 all call Replicate models
 * (bytedance/*, qwen/*, wan-video/*, kwaivgi/*, openai/gpt-image-1.5); Nano Banana is the Gemini image model.
 * The label shown to the user stays the same; only the registry's "needs a key for" setting changes.
 */
export const HUB_SERVICE_BY_LABEL: Record<string, string> = { Bytedance: 'replicate', Qwen: 'replicate', Seedream: 'replicate', OpenAI: 'replicate', Banana: 'gemini' };

export const hubServiceFor = (provider: string): string => HUB_SERVICE_BY_LABEL[provider] || provider;
export const LOCAL_COMFY_IMAGE_MODELS = new Set<string>(['flux-3-klein-local', 'qwen-image-21-local', 'qwen-image-21-turbo-local', 'z-image-turbo-local', 'flux-2-klein-4b-local']);
export const isLocalImageModel = (model: string) => model === 'draw-things' || LOCAL_COMFY_IMAGE_MODELS.has(model);

/** Concept models that take reference images next to the prompt, so the project's style frame can be sent along. */
export const STYLE_FRAME_CONCEPT_MODELS = new Set<string>(['veo-studio-image', 'gemini-pro', 'wan-v27-image-pro-replicate', 'wan-v27-pro-fal', 'nano-banana-2-fal', 'nano-banana-21-fal', 'firered', 'qwen-21-fal', 'machgen-flux2-dev', 'machgen-hidream-o1', 'gemini-flash', 'nano-21', 'seedream', 'gpt-image-2-fal-edit', 'seedream-v5-pro-fal-edit', 'krea-2-large-fal', 'krea-3-fal-edit', 'flux-3-fal-edit', 'flux-3-klein-fal-edit', 'wan-v27-pro-edit-fal', 'nano-banana-2-fal-edit', 'qwen-21-fal-edit', 'gpt-image-25-flare-fal-edit', 'gpt-image-25-sunburst-fal-edit', 'seedream-v55-fal-edit', 'gpt-image-26-flare-fal-edit', 'gpt-image-26-sunburst-fal-edit']);

/** Storyboard models that rework their first input image: a style frame in that slot would become the picture. */
export const STORYBOARD_FIRST_IMAGE_IS_BASE = new Set<string>(['flux-2-klein', 'flux-2-turbo', 'qwen-2512', 'qwen-2511', 'qwen-multiangle', 'qwen-max-fal-edit', 'z-turbo-img2img']);

/** Storyboard models that render from the prompt alone and never see the reference images. */
export const STORYBOARD_TEXT_ONLY_MODELS = new Set<string>(['qwen-max-fal-t2i', 'seedream-v5-lite-fal', 'seedream-v5-pro-fal', 'ideogram-v4-fal', 'krea-3-fal', 'flux-3-fal', 'gpt-image-2-fal', 'grok-image', 'grok-image-fal', 'z-image', 'krea-2-turbo-fal', 'midjourney', 'gen4-turbo', 'flux-3-klein-fal', 'gpt-image-25-flare-fal', 'gpt-image-25-sunburst-fal', 'seedream-v55-fal', 'gpt-image-26-flare-fal', 'gpt-image-26-sunburst-fal']);

/**
 * Models added from the Make Image page (APP-458), generated through `renderAddedImageModel` in the Project hub. The ones that take
 * pictures are listed separately: they need at least one reference (the edit models) or a base picture (Z-Image Turbo Img2Img).
 */
export const ADDED_IMAGE_MODELS_WITH_REFERENCES = new Set<string>(['flux-3-klein-fal-edit', 'wan-v27-pro-edit-fal', 'nano-banana-2-fal-edit', 'qwen-21-fal-edit', 'gpt-image-25-flare-fal-edit', 'gpt-image-25-sunburst-fal-edit', 'seedream-v55-fal-edit', 'gpt-image-26-flare-fal-edit', 'gpt-image-26-sunburst-fal-edit', 'z-turbo-img2img']);
export const ADDED_IMAGE_MODELS = new Set<string>(['gen4-turbo', 'flux-3-klein-fal', 'gpt-image-25-flare-fal', 'gpt-image-25-sunburst-fal', 'seedream-v55-fal', 'gpt-image-26-flare-fal', 'gpt-image-26-sunburst-fal', ...ADDED_IMAGE_MODELS_WITH_REFERENCES]);

export type Environment3dEngine = 'hunyuan3d-v3' | 'rodin-v2.5' | 'trellis-2' | 'marble-views';

export const ENVIRONMENT_3D_ENGINES: Array<{ id: Environment3dEngine; label: string; short: string }> = defineModelCatalog(['project-hub', 'assistant'], '3d', [
    { id: 'hunyuan3d-v3', label: 'Blockout · Hunyuan3D v3 (front/back/left/right)', short: 'Hunyuan3D v3' },
    { id: 'rodin-v2.5', label: 'Blockout · Rodin 2.5 (up to 5 views)', short: 'Rodin 2.5' },
    { id: 'trellis-2', label: 'Blockout · Trellis 2 (base image)', short: 'Trellis 2' },
    { id: 'marble-views', label: 'World · Marble from views', short: 'Marble world' },
], (option) => ({
    tasks: ['object-generation'],
    inputs: { prompt: true, image: 'required', references: option.id !== 'trellis-2' },
    availability: { kind: 'provider-configuration', providerSetting: option.id === 'marble-views' ? 'worldlabs' : 'fal' },
    notes: option.id === 'marble-views'
        ? 'World Labs route is integrated but has no live returned-world evidence in this environment.'
        : 'Cloud mesh route is integrated but has no live mesh artifact evidence in this environment.',
}));

export const ENVIRONMENT_3D_STORAGE_KEY = 'environment_3d_engine_v1';

export type ReferenceImageModel =
    | EndpointModelId
    | 'auto'
    | 'imagen'
    | 'gemini-flash'
    | 'gemini-pro'
    | 'veo-studio-image'
    | 'grok-image'
    | 'grok-image-fal'
    | 'wan-v27-image-pro-replicate'
    | 'wan-v27-pro-fal'
    | 'nano-banana-2-fal'
    | 'nano-21'
    | 'nano-banana-21-fal'
    | 'firered'
    | 'z-image'
    | 'z-turbo'
    | 'flux-pro'
    | 'flux-2-klein'
    | 'flux-2-turbo'
    | 'gpt-image-2-fal'
    | 'gpt-image-2-fal-edit'
    | 'gpt-image-1-5'
    | 'seedream'
    | 'seedream-v5-lite-fal'
    | 'seedream-v5-pro-fal'
    | 'seedream-v5-pro-fal-edit'
    | 'seedream-v55-fal'
    | 'seedream-v55-fal-edit'
    | 'krea-2-large-fal'
    | 'krea-2-turbo-fal'
    | 'ideogram-v4-fal'
    | 'krea-3-fal'
    | 'krea-3-fal-edit'
    | 'flux-3-fal'
    | 'flux-3-fal-edit'
    | 'qwen-2511'
    | 'qwen-2512'
    | 'qwen-max-fal-t2i'
    | 'qwen-multiangle'
    | 'qwen-max-fal-edit'
    | 'qwen-21-fal'
    | 'machgen-flux2-dev'
    | 'machgen-hidream-o1'
    | 'gen4-turbo'
    | 'flux-3-klein-fal'
    | 'flux-3-klein-fal-edit'
    | 'wan-v27-pro-edit-fal'
    | 'nano-banana-2-fal-edit'
    | 'qwen-21-fal-edit'
    | 'gpt-image-25-flare-fal'
    | 'gpt-image-25-flare-fal-edit'
    | 'gpt-image-25-sunburst-fal'
    | 'gpt-image-25-sunburst-fal-edit'
    | 'gpt-image-26-flare-fal'
    | 'gpt-image-26-flare-fal-edit'
    | 'gpt-image-26-sunburst-fal'
    | 'gpt-image-26-sunburst-fal-edit'
    | 'z-turbo-img2img'
    | 'midjourney'
    | 'draw-things'
    | 'flux-3-klein-local'
    | 'qwen-image-21-local'
    | 'qwen-image-21-turbo-local'
    | 'z-image-turbo-local'
    | 'flux-2-klein-4b-local'
    | 'soul-standard-hf'
    | 'soul-2-hf'
    | 'soul-cinema-hf';

export type MarketingImageModel = ReferenceImageModel | 'nano-banana-pro';

export type FilmingVideoModel =
    | EndpointModelId
    | 'auto'
    | 'custom-video'
    | 'ltx-23-local'
    | 'gemini-omni'
    | 'veo-fast'
    | 'veo'
    | 'seedance'
    | 'seedance-2-fal'
    | 'seedance-2-omni-fal'
    | 'seedance-25-t2v-fal'
    | 'seedance-25-i2v-fal'
    | 'seedance-25-ref-fal'
    | 'minimax-h3-reference-fal'
    | 'wan-i2v'
    | 'wan-v27-t2v-fal'
    | 'wan-v27-i2v-fal'
    | 'ltx'
    | 'ltx-23-fast'
    | 'ltx-23-pro'
    | 'ltx-audio'
    | 'p-video'
    | 'kling-25'
    | 'kling-motion'
    | 'kling-o3-pro-fal'
    | 'kling-v3-pro-i2v-fal'
    | 'kling-v3-pro-t2v-fal'
    | 'pixverse-c1-ref-fal'
    | 'grok-imagine-i2v-fal'
    | 'aurora-fal'
    | 'h3-lipsync-fal'
    | 'grok-video'
    | 'kling-v3-std-fal'
    | 'kling-v3-4k-fal'
    | 'minimax-h3-fal'
    | 'hailuo-2.3-fal'
    | 'pixverse-v6-fal'
    | 'ltx-2.5-pro-fal'
    | 'wan-3.0-fal'
    | 'wan-3.0-prime-fal'
    | 'magi-2-fal'
    | 'happy-wan-fal'
    | 'happy-horse-t2v-fal'
    | 'happy-horse-i2v-fal'
    | 'flux-3-t2v-fal'
    | 'flux-3-i2v-fal'
    | 'kling-26'
    | 'machgen-minimax-h3-turbo'
    | 'machgen-minimax-h3'
    | 'machgen-ltx-23-pro'
    | 'machgen-vidu-q3-turbo'
    | 'machgen-wan22-a14b'
    | 'higgsfield-dop-lite';

export const REFERENCE_MODEL_LABELS: Record<ReferenceImageModel, string> = {
    'veo-studio-image': 'VEO Studio Nano Banana Pro',
    auto: 'Auto (best for the shot)',
    imagen: 'Nano Banana 3',
    'gemini-pro': 'Gemini 3 Pro',
    'gemini-flash': 'Nano Banana 2 (fast)',
    'grok-image': 'Grok Image',
    'grok-image-fal': 'Grok Imagine (FAL)',
    'wan-v27-image-pro-replicate': 'WAN 2.7 Image Pro',
    'wan-v27-pro-fal': 'WAN 2.7 Pro (FAL)',
    'nano-banana-2-fal': 'Nano Banana 2 (FAL)',
    'nano-21': 'Nano Banana 2.1',
    'nano-banana-21-fal': 'Nano Banana 2.1 (FAL)',
    'draw-things': 'Draw Things (Local)',
    'flux-3-klein-local': 'FLUX.3 Klein (Local)',
    'qwen-image-21-local': 'Qwen Image 2.1 (Local)',
    'qwen-image-21-turbo-local': 'Qwen Image 2.1 Turbo (Local)',
    'z-image-turbo-local': 'Z-Image Turbo (Local)',
    'flux-2-klein-4b-local': 'FLUX.2 Klein 4B (Local)',
    firered: 'FireRed Edit',
    'z-image': 'Z-Image',
    'z-turbo': 'Z-Turbo',
    'flux-pro': 'Flux 1.1 Pro',
    'flux-2-klein': 'Flux 2 Klein',
    'flux-2-turbo': 'Flux 2 Turbo',
    'gpt-image-2-fal': 'GPT Image 2 (FAL)',
    'gpt-image-2-fal-edit': 'GPT Image 2 Edit (FAL)',
    'gpt-image-1-5': 'GPT Image 1.5',
    seedream: 'Seedream 4.5',
    'seedream-v5-lite-fal': 'Seedream v5 Lite (FAL)',
    'seedream-v5-pro-fal': 'Seedream 5.0 Pro (FAL)',
    'seedream-v5-pro-fal-edit': 'Seedream 5.0 Pro Edit (FAL)',
    'seedream-v55-fal': 'Seedream 5.5 (FAL)',
    'seedream-v55-fal-edit': 'Seedream 5.5 Edit (FAL)',
    'krea-2-large-fal': 'Krea 2 Large (FAL)',
    'krea-2-turbo-fal': 'Krea 2 Turbo (FAL)',
    'ideogram-v4-fal': 'Ideogram 4 (FAL)',
    'krea-3-fal': 'Krea 3 (FAL)',
    'krea-3-fal-edit': 'Krea 3 Edit (FAL)',
    'flux-3-fal': 'FLUX.3 (FAL)',
    'flux-3-fal-edit': 'FLUX.3 Edit (FAL)',
    midjourney: 'Midjourney · Jeff',
    'soul-standard-hf': 'Higgsfield Soul (Higgsfield)',
    'soul-2-hf': 'Higgsfield Soul 2 (Higgsfield)',
    'soul-cinema-hf': 'Higgsfield Soul Cinema (Higgsfield)',
    'qwen-2511': 'Qwen 2511',
    'qwen-2512': 'Qwen Image 2512',
    'qwen-max-fal-t2i': 'Qwen Image Max (FAL)',
    'qwen-multiangle': 'Qwen Multi-Angle',
    'qwen-max-fal-edit': 'Qwen Image Max Edit (FAL)',
    'qwen-21-fal': 'Qwen Image 2.1 (FAL)',
    'machgen-flux2-dev': 'FLUX.2 dev (MachGen)',
    'machgen-hidream-o1': 'HiDream O1 (MachGen)',
    'gen4-turbo': 'Runway Gen-4 Turbo',
    'flux-3-klein-fal': 'FLUX.3 Klein (FAL)',
    'flux-3-klein-fal-edit': 'FLUX.3 Klein Edit (FAL)',
    'wan-v27-pro-edit-fal': 'WAN 2.7 Pro Edit (FAL)',
    'nano-banana-2-fal-edit': 'Nano Banana 2 Edit (FAL)',
    'qwen-21-fal-edit': 'Qwen Image 2.1 Edit (FAL)',
    'gpt-image-25-flare-fal': 'GPT Image 2.5 Flare (FAL)',
    'gpt-image-25-flare-fal-edit': 'GPT Image 2.5 Flare Edit (FAL)',
    'gpt-image-25-sunburst-fal': 'GPT Image 2.5 Sunburst (FAL)',
    'gpt-image-25-sunburst-fal-edit': 'GPT Image 2.5 Sunburst Edit (FAL)',
    'gpt-image-26-flare-fal': 'GPT Image 2.6 Flare (FAL)',
    'gpt-image-26-flare-fal-edit': 'GPT Image 2.6 Flare Edit (FAL)',
    'gpt-image-26-sunburst-fal': 'GPT Image 2.6 Sunburst (FAL)',
    'gpt-image-26-sunburst-fal-edit': 'GPT Image 2.6 Sunburst Edit (FAL)',
    'z-turbo-img2img': 'Z-Image Turbo Img2Img',
};

export const MARKETING_MODEL_LABELS: Record<MarketingImageModel, string> = {
    ...REFERENCE_MODEL_LABELS,
    'nano-banana-pro': 'Nano Banana Pro',
};

export const REFERENCE_MODEL_OPTIONS: Array<{ id: ReferenceImageModel; label: string; provider: string; icon?: string; goodFor?: string; badge?: string }> = defineModelCatalog(['project-hub', 'auto-routing', 'assistant'], 'image', [
    { id: 'veo-studio-image', label: 'VEO Studio Nano Banana Pro', provider: 'VEO Studio', goodFor: 'Uses the saved local VEO Studio API connection' },
    { id: 'auto', label: 'Auto (best for the shot)', provider: 'Studio', goodFor: 'Picks Nano Banana / GPT Image 2 for people, Krea 2 for creatures and stylised art, Seedream 5 Pro for environments, Ideogram for typography', badge: '✨ Auto' },
    { id: 'imagen', label: 'Nano Banana 3', provider: 'Google', icon: logoNanabanana, goodFor: 'Cinematic quality and stylized artistic renders' },
    { id: 'gemini-pro', label: 'Gemini 3 Pro', provider: 'Google', icon: logoGemini, goodFor: 'Prompt adherence and complex reasoning' },
    { id: 'nano-21', label: 'Nano Banana 2.1', provider: 'Google', icon: logoNanabanana, goodFor: 'Newest Nano Banana: conversational editing, up to 14 references, up to 4K', badge: '🆕 New' },
    { id: 'gemini-flash', label: 'Nano Banana 2 (fast)', provider: 'Banana', icon: logoNanabanana, goodFor: 'Speed, photorealism and detailed context', badge: '⭐ Recommended' },
    { id: 'wan-v27-image-pro-replicate', label: 'WAN 2.7 Image Pro', provider: 'Replicate', icon: logoBytedance, goodFor: '4K-capable generation and multi-image editing in one model' },
    { id: 'nano-banana-21-fal', label: 'Nano Banana 2.1 (FAL)', provider: 'FAL', icon: logoNanabanana, goodFor: 'Newest Nano Banana through FAL, up to 14 references and 4K', badge: '🆕 New' },
    { id: 'nano-banana-2-fal', label: 'Nano Banana 2 (FAL)', provider: 'FAL', icon: logoNanabanana, goodFor: 'Fast and photorealistic generation' },
    { id: 'wan-v27-pro-fal', label: 'WAN 2.7 Pro (FAL)', provider: 'FAL', icon: logoBytedance, goodFor: 'High-detail cinematic generation with reference-aware editing' },
    { id: 'grok-image', label: 'Grok Image', provider: 'xAI', icon: logoGrok, goodFor: 'Creative and diverse artistic generations' },
    { id: 'grok-image-fal', label: 'Grok Imagine (FAL)', provider: 'FAL', icon: logoGrok, goodFor: 'Creative rendering through FAL' },
    { id: 'z-image', label: 'Z-Image', provider: 'Replicate', goodFor: 'Fast and general-purpose', badge: '⭐ Recommended' },
    { id: 'z-turbo', label: 'Z-Turbo', provider: 'Replicate', goodFor: 'Maximum speed lightweight generation', badge: '⚡ Fastest' },
    { id: 'flux-pro', label: 'Flux 1.1 Pro', provider: 'Replicate', goodFor: 'High fidelity and prompt adherence' },
    { id: 'flux-2-klein', label: 'Flux 2 Klein', provider: 'Replicate', goodFor: 'Fast and reliable standard generation' },
    { id: 'flux-2-turbo', label: 'Flux 2 Turbo', provider: 'Replicate', goodFor: 'Extremely fast real-time image generation', badge: '⚡ Fast' },
    { id: 'firered', label: 'FireRed Edit', provider: 'Replicate', goodFor: 'Multi-reference contextual editing and continuity-preserving redraws' },
    { id: 'gpt-image-2-fal', label: 'GPT Image 2 (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'High-end text rendering, prompt adherence, and detailed photoreal generation' },
    { id: 'gpt-image-2-fal-edit', label: 'GPT Image 2 Edit (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'Reference-aware concept art and storyboard continuity with strong prompt adherence' },
    { id: 'gpt-image-1-5', label: 'GPT Image 1.5', provider: 'OpenAI', icon: logoOpenai, goodFor: 'Versatile and highly detailed artistic styles' },
    { id: 'seedream', label: 'Seedream 4.5', provider: 'Seedream', icon: logoSeedream, goodFor: 'Exceptional cinematic realism and depth' },
    { id: 'seedream-v5-lite-fal', label: 'Seedream v5 Lite (FAL)', provider: 'FAL', icon: logoSeedream, goodFor: 'Fast cinematic realism and detailed environments', badge: '⭐ Recommended' },
    { id: 'seedream-v5-pro-fal', label: 'Seedream 5.0 Pro (FAL)', provider: 'FAL', icon: logoSeedream, goodFor: 'Flagship realism, dense layouts and native text', badge: '⭐ Recommended' },
    { id: 'seedream-v5-pro-fal-edit', label: 'Seedream 5.0 Pro Edit (FAL)', provider: 'FAL', icon: logoSeedream, goodFor: 'Reference-aware storyboard continuity, keeps the rest of the frame intact' },
    { id: 'seedream-v55-fal', label: 'Seedream 5.5 (FAL)', provider: 'FAL', icon: logoSeedream, goodFor: 'Newest ByteDance image model: hard anatomy and creatures' },
    { id: 'seedream-v55-fal-edit', label: 'Seedream 5.5 Edit (FAL)', provider: 'FAL', icon: logoSeedream, goodFor: 'Combines up to 10 references and keeps the rest of the frame' },
    { id: 'krea-2-large-fal', label: 'Krea 2 Large (FAL)', provider: 'FAL', goodFor: 'Aesthetic-first concept art with film-stock looks' },
    { id: 'krea-2-turbo-fal', label: 'Krea 2 Turbo (FAL)', provider: 'FAL', goodFor: 'Fast Krea look for quick concept passes', badge: '⚡ Fast' },
    { id: 'ideogram-v4-fal', label: 'Ideogram 4 (FAL)', provider: 'FAL', goodFor: 'Typography, posters and title cards with clean text' },
    { id: 'krea-3-fal', label: 'Krea 3 (FAL)', provider: 'FAL', goodFor: 'Krea\'s newest model for polished, art-directed concept frames' },
    { id: 'krea-3-fal-edit', label: 'Krea 3 Edit (FAL)', provider: 'FAL', goodFor: 'Keeps characters and products consistent across shots from your concept refs (up to 8)' },
    { id: 'flux-3-fal', label: 'FLUX.3 (FAL)', provider: 'FAL', goodFor: 'Photoreal detail and prompt adherence, up to 4K' },
    { id: 'flux-3-fal-edit', label: 'FLUX.3 Edit (FAL)', provider: 'FAL', goodFor: 'Multi-reference continuity (up to 10 refs) that leaves the rest of the frame untouched' },
    { id: 'midjourney', label: 'Midjourney · Jeff', provider: 'Midjourney', goodFor: 'Your own Midjourney account, driven by a background browser agent. Returns the 4-grid as versions; storyboard shots get concept refs as --oref / --sref', badge: '🧭 Agent' },
    ...HIGGSFIELD_IMAGE_MODELS.map((model) => ({ id: model.id as ReferenceImageModel, label: model.label, provider: 'Higgsfield', goodFor: model.goodFor, badge: model.badge })),
    { id: 'draw-things', label: 'Draw Things (Local)', provider: 'Local', goodFor: 'Whatever model is loaded in Draw Things on this Mac; turn on its API server (Local AI → Draw Things)' },
    { id: 'flux-3-klein-local', label: 'FLUX.3 Klein (Local)', provider: 'Local', goodFor: 'ComfyUI on this machine; edits from a base image or sketch (download in Local AI)' },
    { id: 'qwen-image-21-local', label: 'Qwen Image 2.1 (Local)', provider: 'Local', goodFor: 'ComfyUI on this machine; text, layouts and reference edits (download in Local AI)' },
    { id: 'qwen-image-21-turbo-local', label: 'Qwen Image 2.1 Turbo (Local)', provider: 'Local', goodFor: 'Fast local Qwen passes through ComfyUI (download in Local AI)' },
    { id: 'z-image-turbo-local', label: 'Z-Image Turbo (Local)', provider: 'Local', goodFor: 'Fast local text-to-image through ComfyUI (download in Local AI)' },
    { id: 'flux-2-klein-4b-local', label: 'FLUX.2 Klein 4B (Local)', provider: 'Local', goodFor: 'Lightweight local FLUX through ComfyUI (download in Local AI)' },
    { id: 'qwen-2511', label: 'Qwen 2511', provider: 'Qwen', icon: logoQwen, goodFor: 'Strong multilingual support and diverse aesthetic styles' },
    { id: 'qwen-2512', label: 'Qwen Image 2512', provider: 'Qwen', icon: logoQwen, goodFor: 'Improved aesthetic logic and detailed composition' },
    { id: 'qwen-max-fal-t2i', label: 'Qwen Image Max (FAL)', provider: 'FAL', icon: logoQwen, goodFor: 'Maximum quality multilingual generation' },
    { id: 'qwen-multiangle', label: 'Qwen Multi-Angle', provider: 'Qwen', icon: logoQwen, goodFor: 'Consistent character generation across angles' },
    { id: 'qwen-max-fal-edit', label: 'Qwen Image Max Edit (FAL)', provider: 'FAL', icon: logoQwen, goodFor: 'High fidelity and detailed image editing workflows' },
    { id: 'qwen-21-fal', label: 'Qwen Image 2.1 (FAL)', provider: 'FAL', icon: logoQwen, goodFor: 'Generation and editing in one model: combines up to 10 concept refs, strong text, up to 2K', badge: '🆕 New' },
    { id: 'machgen-flux2-dev', label: 'FLUX.2 dev (MachGen)', provider: 'MachGen', goodFor: 'Open-weights FLUX.2 on your MachGen key; edits from up to 4 concept refs' },
    { id: 'machgen-hidream-o1', label: 'HiDream O1 (MachGen)', provider: 'MachGen', goodFor: 'Open-weights HiDream O1 on your MachGen key; text-to-image only' },
    { id: 'gen4-turbo', label: 'Runway Gen-4 Turbo', provider: 'Replicate', goodFor: 'High-quality structured generation with excellent lighting' },
    { id: 'flux-3-klein-fal', label: 'FLUX.3 Klein (FAL)', provider: 'FAL', goodFor: 'Small open-weights FLUX.3: fast, cheap drafts with prompt expansion' },
    { id: 'flux-3-klein-fal-edit', label: 'FLUX.3 Klein Edit (FAL)', provider: 'FAL', goodFor: 'Cheap multi-reference edits (up to 10 refs) with the open-weights FLUX.3' },
    { id: 'wan-v27-pro-edit-fal', label: 'WAN 2.7 Pro Edit (FAL)', provider: 'FAL', icon: logoBytedance, goodFor: 'Precise multi-reference image editing and transformations' },
    { id: 'nano-banana-2-fal-edit', label: 'Nano Banana 2 Edit (FAL)', provider: 'FAL', icon: logoNanabanana, goodFor: 'Fast and photorealistic contextual image editing' },
    { id: 'qwen-21-fal-edit', label: 'Qwen Image 2.1 Edit (FAL)', provider: 'FAL', icon: logoQwen, goodFor: 'Edits and combines up to 10 ordered reference images following the prompt' },
    { id: 'gpt-image-25-flare-fal', label: 'GPT Image 2.5 Flare (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'Fast default: natural lighting, rich textures, layouts and transparent backgrounds, up to 3840px' },
    { id: 'gpt-image-25-flare-fal-edit', label: 'GPT Image 2.5 Flare Edit (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'Fast multi-reference edits (up to 16 images) with optional mask' },
    { id: 'gpt-image-25-sunburst-fal', label: 'GPT Image 2.5 Sunburst (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'Intricate detail and precision for hero frames and key art' },
    { id: 'gpt-image-25-sunburst-fal-edit', label: 'GPT Image 2.5 Sunburst Edit (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'Precise, detail-preserving edits with references and mask' },
    { id: 'gpt-image-26-flare-fal', label: 'GPT Image 2.6 Flare (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'OpenAI default: plans before drawing, sharp type and natural light' },
    { id: 'gpt-image-26-flare-fal-edit', label: 'GPT Image 2.6 Flare Edit (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'Changes only what you ask; up to 16 references' },
    { id: 'gpt-image-26-sunburst-fal', label: 'GPT Image 2.6 Sunburst (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'Most detail for hero frames and key art' },
    { id: 'gpt-image-26-sunburst-fal-edit', label: 'GPT Image 2.6 Sunburst Edit (FAL)', provider: 'FAL', icon: logoOpenai, goodFor: 'Tightest edit control over several rounds of changes' },
    { id: 'z-turbo-img2img', label: 'Z-Image Turbo Img2Img', provider: 'Replicate', goodFor: 'Fast style transfer and image-to-image workflows' },
], (option) => {
    const editOnly = option.id.includes('edit') || option.id.includes('img2img') || option.id === 'firered' || option.id.includes('multiangle');
    return {
        tasks: editOnly ? ['image-edit'] : ['text-to-image'],
        inputs: { prompt: true, ...(editOnly ? { image: 'required' as const, references: true } : {}) },
        ...(option.id === 'veo-studio-image' ? {
            verification: 'live-output-verified' as const,
            evidence: {
                checkedAt: '2026-11-07', entryPoint: 'project-hub' as const,
                source: 'future-improve/provider-output-retest.md',
                artifactChecks: ['decoded JPEG output', 'reference regeneration', 'project save and reload'],
            },
        } : {}),
        availability: option.id === 'auto'
            ? { kind: 'built-in-routing' as const }
            : option.provider === 'Local'
                ? { kind: 'local-setup' as const, providerSetting: option.provider }
                : { kind: 'provider-configuration' as const, providerSetting: hubServiceFor(option.provider) },
    };
});

export const FILMING_VIDEO_MODELS: FilmingVideoModel[] = [
    'auto',
    'custom-video',
    'ltx-23-local',
    'gemini-omni',
    'veo-fast',
    'veo',
    'seedance',
    'seedance-2-fal',
    'seedance-2-omni-fal',
    'seedance-25-t2v-fal',
    'seedance-25-i2v-fal',
    'seedance-25-ref-fal',
    'minimax-h3-reference-fal',
    'wan-i2v',
    'wan-v27-t2v-fal',
    'wan-v27-i2v-fal',
    'ltx',
    'ltx-23-fast',
    'ltx-23-pro',
    'ltx-audio',
    'p-video',
    'kling-25',
    'kling-motion',
    'kling-o3-pro-fal',
    'kling-v3-pro-i2v-fal',
    'kling-v3-pro-t2v-fal',
    'pixverse-c1-ref-fal',
    'grok-imagine-i2v-fal',
    'aurora-fal',
    'h3-lipsync-fal',
    'grok-video',
    ...(FAL_VIDEO_CATALOG.map((entry) => entry.id) as FilmingVideoModel[]),
    'happy-horse-t2v-fal',
    'happy-horse-i2v-fal',
    'flux-3-t2v-fal',
    'flux-3-i2v-fal',
    'kling-26',
    'machgen-minimax-h3-turbo',
    'machgen-minimax-h3',
    'machgen-ltx-23-pro',
    'machgen-vidu-q3-turbo',
    'machgen-wan22-a14b',
    'higgsfield-dop-lite',
];

export const FILMING_VIDEO_MODEL_OPTIONS: Array<{ id: FilmingVideoModel; label: string; provider: string; icon?: string; goodFor?: string; badge?: string }> = defineModelCatalog(['project-hub', 'auto-routing', 'assistant'], 'video', [
    { id: 'custom-video', label: 'Custom self-hosted video', provider: 'Local', goodFor: 'Uses the custom API mapping in Settings → AI providers' },
    { id: 'auto', label: 'Auto (best for the shot)', provider: 'Studio', goodFor: 'Veo for dialogue, Kling v3 for human performance, Seedance 2.5 for action, commercial and long takes, Omni engines when references must match', badge: '✨ Auto' },
    { id: 'ltx-23-local', label: 'LTX-2.3 (Local ComfyUI)', provider: 'Local', goodFor: 'Self-hosted video through ComfyUI; install the model in Local AI first' },
    { id: 'gemini-omni', label: 'Gemini Omni Flash', provider: 'Google', icon: logoGemini, goodFor: 'Short video with audio from a prompt or image' },
    { id: 'veo-fast', label: 'Veo 3.1 Fast (Replicate)', provider: 'Replicate', icon: logoGemini, goodFor: 'Fast cinematic video with audio generation' },
    { id: 'veo', label: 'Veo 3.1 (Replicate)', provider: 'Replicate', icon: logoGemini, goodFor: 'Highest quality cinematic video with audio' },
    { id: 'grok-video', label: 'Grok Imagine (Text)', provider: 'xAI', icon: logoGrok, goodFor: 'Creative text-to-video generation' },
    { id: 'seedance', label: 'Seedance 1.5 Pro', provider: 'Bytedance', icon: logoBytedance, goodFor: 'Fluid motion and dance choreography' },
    { id: 'seedance-2-fal', label: 'Seedance 2.0 I2V (FAL)', provider: 'FAL', icon: logoBytedance, goodFor: 'Image-to-video with optional end frame and synced audio', badge: '⭐ Recommended' },
    { id: 'seedance-2-omni-fal', label: 'Seedance 2.0 Omni (FAL)', provider: 'FAL', icon: logoBytedance, goodFor: 'Native multi-reference video with optional audio/video refs' },
    { id: 'seedance-25-i2v-fal', label: 'Seedance 2.5 I2V (FAL)', provider: 'FAL', icon: logoBytedance, goodFor: 'Newest ByteDance model: 4-30s single shot, synced audio, up to 1080p', badge: '⭐ Recommended' },
    { id: 'seedance-25-ref-fal', label: 'Seedance 2.5 Omni (FAL)', provider: 'FAL', icon: logoBytedance, goodFor: 'Up to 30 image refs plus video and audio cues, 4-30s' },
    { id: 'minimax-h3-reference-fal', label: 'MiniMax H3 Reference (FAL)', provider: 'FAL', goodFor: 'Hailuo 3 from up to 9 reference images (cast, location, props), no start frame needed; 768P native, up to 4K' },
    { id: 'seedance-25-t2v-fal', label: 'Seedance 2.5 T2V (FAL)', provider: 'FAL', icon: logoBytedance, goodFor: 'Text-only shots with native audio, 4-30s' },
    { id: 'wan-i2v', label: 'Wan 2.2 I2V Fast', provider: 'Bytedance', icon: logoBytedance, goodFor: 'Fast image-to-video at low cost', badge: '💰 Cheapest' },
    { id: 'wan-v27-t2v-fal', label: 'WAN 2.7 (FAL) T2V', provider: 'FAL', icon: logoBytedance, goodFor: 'Cinematic text-to-video with optional driving audio' },
    { id: 'wan-v27-i2v-fal', label: 'WAN 2.7 (FAL) I2V', provider: 'FAL', icon: logoBytedance, goodFor: 'High-quality image-to-video with optional end frame and audio', badge: '⭐ Recommended' },
    { id: 'pixverse-c1-ref-fal', label: 'PixVerse C1 Reference (FAL)', provider: 'FAL', goodFor: 'Named subject/background reference video generation' },
    { id: 'grok-imagine-i2v-fal', label: 'Grok Imagine (FAL) I2V', provider: 'FAL', icon: logoGrok, goodFor: 'Creative image-to-video via FAL' },
    { id: 'kling-motion', label: 'Kling 2.6 Motion Control', provider: 'Bytedance', icon: logoBytedance, goodFor: 'Precise motion control with reference video' },
    { id: 'kling-25', label: 'Kling 2.5 Turbo', provider: 'Bytedance', icon: logoBytedance, goodFor: 'Fast turbo video generation' },
    { id: 'kling-o3-pro-fal', label: 'Kling O3 Pro (FAL)', provider: 'FAL', icon: logoBytedance, goodFor: 'High quality with optional reference video' },
    { id: 'kling-v3-pro-i2v-fal', label: 'Kling v3 Pro (FAL) I2V', provider: 'FAL', icon: logoBytedance, goodFor: 'Top-tier image-to-video quality', badge: '⭐ Recommended' },
    { id: 'kling-v3-pro-t2v-fal', label: 'Kling v3 Pro (FAL) T2V', provider: 'FAL', icon: logoBytedance, goodFor: 'Top-tier text-to-video quality' },
    { id: 'aurora-fal', label: 'Creatify Aurora (FAL)', provider: 'FAL', goodFor: 'Voice-driven avatar video generation' },
    { id: 'h3-lipsync-fal', label: 'MiniMax H3 Max Lip Sync (FAL)', provider: 'FAL', goodFor: 'A picture that speaks a recording of 5 seconds to 15 minutes' },
    { id: 'ltx', label: 'LTX 2 Fast', provider: 'Replicate', goodFor: 'Ultra-fast experimental video generation', badge: '⚡ Fast' },
    { id: 'ltx-23-fast', label: 'LTX 2.3 Fast', provider: 'Replicate', goodFor: 'Fast 2.3 generation with end-frame guidance', badge: '⚡ Fast' },
    { id: 'ltx-23-pro', label: 'LTX 2.3 Pro', provider: 'Replicate', goodFor: 'Higher quality multimodal generation with optional audio', badge: '⭐ Recommended' },
    { id: 'ltx-audio', label: 'LTX Audio-to-Video', provider: 'Replicate', goodFor: 'Drive shots from audio and optional key art' },
    { id: 'p-video', label: 'P-Video', provider: 'Replicate', goodFor: 'Flexible text/image/audio video generation with draft mode' },
    ...FAL_VIDEO_CATALOG.map((entry) => ({ id: entry.id as FilmingVideoModel, label: entry.label, provider: 'FAL', goodFor: entry.goodFor, badge: entry.badge })),
    { id: 'happy-horse-t2v-fal', label: 'Happy Horse 1.0 (Text-to-Video)', provider: 'FAL', goodFor: '1080p text-to-video with native audio, 3-15 s' },
    { id: 'happy-horse-i2v-fal', label: 'Happy Horse 1.0 (Image-to-Video)', provider: 'FAL', goodFor: '1080p image-to-video that starts on your frame, with native audio, 3-15 s' },
    { id: 'flux-3-t2v-fal', label: 'FLUX.3 Video (Text-to-Video)', provider: 'FAL', goodFor: 'One continuous 5-20 s shot with native audio' },
    { id: 'flux-3-i2v-fal', label: 'FLUX.3 Video (Image-to-Video)', provider: 'FAL', goodFor: 'Starts on your frame and unfolds the prompt, with native audio, 5-20 s' },
    { id: 'kling-26', label: 'Kling 2.6', provider: 'Replicate', icon: logoBytedance, goodFor: 'Kling 2.6 with an optional start frame and native audio, 5 or 10 s' },
    { id: 'machgen-minimax-h3-turbo', label: 'MiniMax H3 Turbo (MachGen, fast, audio)', provider: 'MachGen', goodFor: 'Fast and cheap MiniMax H3 on your MachGen key, native audio, start and end frame' },
    { id: 'machgen-minimax-h3', label: 'MiniMax H3 (MachGen, audio)', provider: 'MachGen', goodFor: 'MiniMax H3 on your MachGen key, native audio, start and end frame' },
    { id: 'machgen-ltx-23-pro', label: 'LTX-2.3 Pro 1080p (MachGen, audio)', provider: 'MachGen', goodFor: 'LTX-2.3 Pro on your MachGen key, 1080p 16:9 with native audio' },
    { id: 'machgen-vidu-q3-turbo', label: 'Vidu Q3 Turbo (MachGen, audio)', provider: 'MachGen', goodFor: 'Vidu Q3 Turbo on your MachGen key, native audio, start and end frame' },
    { id: 'machgen-wan22-a14b', label: 'Wan 2.2 A14B (MachGen)', provider: 'MachGen', goodFor: 'Open-weights Wan 2.2 A14B on your MachGen key, 16:9, start frame' },
    { id: 'higgsfield-dop-lite' as FilmingVideoModel, label: DOP_ENTRY.label, provider: 'Higgsfield', goodFor: DOP_ENTRY.goodFor },
], (option) => {
    const id = option.id;
    const imageRequired = id.includes('i2v') || id.includes('reference') || isTalkingPictureModel(id);
    const textOnly = id.includes('t2v') || id === 'grok-video';
    const audioRequired = id === 'ltx-audio' || isTalkingPictureModel(id);
    return {
        tasks: audioRequired ? ['audio-to-video'] : imageRequired ? ['image-to-video'] : textOnly ? ['text-to-video'] : ['text-to-video', 'image-to-video'],
        inputs: {
            prompt: true,
            ...(!textOnly ? { image: imageRequired ? 'required' as const : 'optional' as const } : {}),
            ...(audioRequired ? { audio: 'required' as const } : {}),
        },
        availability: id === 'auto'
            ? { kind: 'built-in-routing' as const }
            : id === 'custom-video'
                ? { kind: 'custom-configuration' as const, providerSetting: option.provider }
                : option.provider === 'Local'
                    ? { kind: 'local-setup' as const, providerSetting: option.provider }
                    : { kind: 'provider-configuration' as const, providerSetting: hubServiceFor(option.provider) },
    };
});

// The pickers also offer the models of the user's own endpoints. Auto never picks one, so they are kept out of the
// catalogs above and added here.
/** The hub's MachGen video models and the MachGen model each one runs (the same pairs as the Make Video page). */
export const MACHGEN_HUB_VIDEO_IDS: Partial<Record<FilmingVideoModel, MachgenVideoModelId>> = {
    'machgen-minimax-h3-turbo': 'MiniMax-H3-Turbo',
    'machgen-minimax-h3': 'MiniMax-H3',
    'machgen-ltx-23-pro': 'LTX-2.3-Pro',
    'machgen-vidu-q3-turbo': 'Vidu-Q3-Turbo',
    'machgen-wan22-a14b': 'Wan2.2-A14B',
};

/** The picture shapes each video model added from the Make Video page accepts (APP-458). */
export const ADDED_VIDEO_ASPECT_RATIOS: Partial<Record<FilmingVideoModel, string[]>> = {
    'happy-horse-t2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
    'happy-horse-i2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
    'flux-3-t2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
    'flux-3-i2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
    'kling-26': ['16:9', '9:16', '1:1'],
    'machgen-minimax-h3-turbo': ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
    'machgen-minimax-h3': ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
    'machgen-ltx-23-pro': ['16:9'],
    'machgen-vidu-q3-turbo': ['16:9', '9:16', '1:1', '4:3'],
    'machgen-wan22-a14b': ['16:9'],
};

/** The requested shape when the model takes it, otherwise 16:9. */
export const pickAddedVideoAspect = (model: string, requested: string | undefined): string => {
    const allowed = ADDED_VIDEO_ASPECT_RATIOS[model as FilmingVideoModel] || ['16:9'];
    return requested && allowed.includes(requested) ? requested : '16:9';
};

export const referenceModelOptions = (): typeof REFERENCE_MODEL_OPTIONS => [...REFERENCE_MODEL_OPTIONS, ...endpointOptions('image')];
export const filmingModelOptions = (): typeof FILMING_VIDEO_MODEL_OPTIONS => [...FILMING_VIDEO_MODEL_OPTIONS, ...endpointOptions('video')];
export const referenceModelName = (id: string): string => (REFERENCE_MODEL_LABELS as Record<string, string>)[id] || endpointLabel(id, 'image') || id;
export const marketingModelName = (id: string): string => (MARKETING_MODEL_LABELS as Record<string, string>)[id] || endpointLabel(id, 'image') || id;

const OWN_ENDPOINT: PriceAsk = { free: 'Your own endpoint: the app does not know its price' };
const VEO_STUDIO: PriceAsk = { free: 'Counts against your VEO Studio plan' };
/** What one picture of a project page costs (the line beside the picker). */
export const picturePrice = (id: string): PriceAsk => (id.startsWith('ep-') ? OWN_ENDPOINT : id === 'veo-studio-image' ? VEO_STUDIO
  : isLocalImageModel(id) ? { free: 'Runs on this computer: no cost' } : { label: referenceModelName(id) === id ? marketingModelName(id) : referenceModelName(id), kind: 'image' });
/** What one clip of the Filming page costs at this length. */
export const filmingPrice = (id: string, seconds: number): PriceAsk => (id.startsWith('ep-') || id === 'custom-video' ? OWN_ENDPOINT
  : id.endsWith('-local') ? { free: 'Runs on this computer: no cost' } : { label: filmingModelOptions().find((option) => option.id === id)?.label ?? id, kind: 'video', seconds });
