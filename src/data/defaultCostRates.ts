import { FAL_VIDEO_CATALOG } from '../services/falVideoCatalog.ts';
import type { CostRate } from '../types.ts';

/** Default prices the app knows: a per-provider average and a list per model. Hosted price = provider price plus the 2% margin. */
export const withMargin = (providerCost: number) =>
    Number((providerCost * 1.02).toFixed(6));

export const DEFAULT_COST_RATES: CostRate[] = [
    { id: 'gemini-image', provider: 'gemini', kind: 'image', unitCost: withMargin(0.065), unitLabel: 'image', label: 'Gemini Image (avg)' },
    { id: 'gemini-video', provider: 'gemini', kind: 'video', unitCost: withMargin(0.275), unitLabel: 'second', label: 'Veo Video (avg/sec)' },
    { id: 'replicate-image', provider: 'replicate', kind: 'image', unitCost: withMargin(0.055), unitLabel: 'image', label: 'Replicate Image (avg)' },
    { id: 'replicate-video', provider: 'replicate', kind: 'video', unitCost: withMargin(0.115), unitLabel: 'second', label: 'Replicate Video (avg/sec)' },
    { id: 'replicate-edit', provider: 'replicate', kind: 'edit', unitCost: withMargin(0.042), unitLabel: 'image', label: 'Replicate Edit (avg)' },
    { id: 'fal-edit', provider: 'fal', kind: 'edit', unitCost: withMargin(0.075), unitLabel: 'request', label: 'FAL Edit (avg/request)' },
    { id: 'elevenlabs-audio', provider: 'elevenlabs', kind: 'audio', unitCost: withMargin(0.12), unitLabel: 'minute', label: 'ElevenLabs Audio (~1k chars)' },
    { id: 'sarvam-audio', provider: 'sarvam', kind: 'audio', unitCost: withMargin(0.034), unitLabel: 'minute', label: 'Sarvam voice (30 rupees per 10,000 characters, ~1k a minute)' },
    { id: 'sonauto-audio', provider: 'sonauto', kind: 'audio', unitCost: withMargin(0.06), unitLabel: 'clip', label: 'Sonauto Song (estimated/track)' },
    { id: 'xai-image', provider: 'xai', kind: 'image', unitCost: withMargin(0.07), unitLabel: 'image', label: 'xAI Grok Image (avg)' },
    { id: 'xai-video', provider: 'xai', kind: 'video', unitCost: withMargin(0.05), unitLabel: 'second', label: 'xAI Grok Video (avg/sec)' },
];

const lastSegment = (path: string) => path.split('/').pop() ?? path;
/** A catalog entry whose text and picture paths end the same way (LTX 2.5 Pro: .../pro) must not share an id; the id of the first path stays as it was, so saved rate edits keep matching. */
const falCatalogRateId = (entryId: string, path: string, endsLikeFirst: boolean) => {
  const parts = path.split('/');
  const last = parts[parts.length - 1];
  return endsLikeFirst ? `fal-catalog-${entryId}-${parts[parts.length - 2]}-${last}` : `fal-catalog-${entryId}-${last}`;
};

export const DEFAULT_MODEL_RATES: CostRate[] = [
    // Gemini
    { id: 'gemini-flash-image', provider: 'gemini', model: 'gemini-3.1-flash-image', kind: 'image', unitCost: withMargin(0.067), unitLabel: 'image', label: 'Nano Banana 2 (Gemini API, 1K)' },
    { id: 'gemini-nano-banana-21', provider: 'gemini', model: 'gemini-nano-banana-2.1', kind: 'image', unitCost: withMargin(0.059), unitLabel: 'image', label: 'Nano Banana 2.1 (Gemini API)' },
    { id: 'gemini-pro-image', provider: 'gemini', model: 'gemini-3-pro-image', kind: 'image', unitCost: withMargin(0.134), unitLabel: 'image', label: 'Gemini 3 Pro Image' },
    { id: 'gemini-imagen', provider: 'gemini', model: 'gemini-nano-banana-3', kind: 'image', unitCost: withMargin(0.0336), unitLabel: 'image', label: 'Nano Banana 3' },
    { id: 'gemini-omni-flash', provider: 'gemini', model: 'gemini-omni-1.2-flash', kind: 'video', unitCost: withMargin(0.07), unitLabel: 'second', label: 'Gemini Omni Flash (720p)' },
    { id: 'gemini-veo-hq', provider: 'gemini', model: 'veo-3.1-generate-preview', kind: 'video', unitCost: withMargin(0.4), unitLabel: 'second', label: 'Veo 3.1 HQ' },
    { id: 'gemini-tts', provider: 'gemini', model: 'gemini-3.8-flash-tts', kind: 'audio', unitCost: withMargin(0.027), unitLabel: 'minute', label: 'Gemini 3.8 Flash TTS' },
    { id: 'gemini-live', provider: 'gemini', model: 'gemini-live-1', kind: 'audio', unitCost: withMargin(0.023), unitLabel: 'minute', label: 'Gemini Live (listening and speaking)' },

    // xAI
    { id: 'xai-grok-image', provider: 'xai', model: 'grok-2-image', kind: 'image', unitCost: withMargin(0.07), unitLabel: 'image', label: 'Grok 2 Image' },
    { id: 'xai-grok-video', provider: 'xai', model: 'grok-imagine-video', kind: 'video', unitCost: withMargin(0.05), unitLabel: 'second', label: 'Grok Imagine Video (estimated/sec)' },

    // FAL
    { id: 'fal-qwen-max-t2i', provider: 'fal', model: 'fal-ai/qwen-image-max/text-to-image', kind: 'image', unitCost: withMargin(0.075), unitLabel: 'image', label: 'FAL Qwen Image Max T2I' },
    { id: 'fal-qwen-multi', provider: 'fal', model: 'fal-ai/qwen-image-max/edit', kind: 'edit', unitCost: withMargin(0.075), unitLabel: 'request', label: 'FAL Qwen Image Max Edit' },
    // Qwen Image 2.1 bills $0.02 per output megapixel, rounded up (Oct 2026); usage records one unit per billed MP.
    { id: 'fal-qwen-21-t2i', provider: 'fal', model: 'fal-ai/qwen-image-2.1', kind: 'image', unitCost: withMargin(0.02), unitLabel: 'image', label: 'FAL Qwen Image 2.1 T2I ($0.02/MP)' },
    { id: 'fal-qwen-21-edit', provider: 'fal', model: 'fal-ai/qwen-image-2.1/edit', kind: 'edit', unitCost: withMargin(0.02), unitLabel: 'request', label: 'FAL Qwen Image 2.1 Edit ($0.02/MP)' },
    { id: 'fal-gpt-image-2', provider: 'fal', model: 'openai/gpt-image-2', kind: 'image', unitCost: withMargin(0.15), unitLabel: 'image', label: 'FAL GPT Image 2 T2I' },
    { id: 'fal-gpt-image-26-sunburst-edit', provider: 'fal', model: 'openai/gpt-image-2.6/sunburst/edit', kind: 'edit', unitCost: withMargin(0.15), unitLabel: 'request', label: 'FAL GPT Image 2.6 Sunburst Edit' },
    { id: 'fal-gpt-image-26-sunburst', provider: 'fal', model: 'openai/gpt-image-2.6/sunburst/text-to-image', kind: 'image', unitCost: withMargin(0.15), unitLabel: 'image', label: 'FAL GPT Image 2.6 Sunburst T2I' },
    { id: 'fal-gpt-image-26-flare-edit', provider: 'fal', model: 'openai/gpt-image-2.6/flare/edit', kind: 'edit', unitCost: withMargin(0.08), unitLabel: 'request', label: 'FAL GPT Image 2.6 Flare Edit' },
    { id: 'fal-gpt-image-26-flare', provider: 'fal', model: 'openai/gpt-image-2.6/flare/text-to-image', kind: 'image', unitCost: withMargin(0.08), unitLabel: 'image', label: 'FAL GPT Image 2.6 Flare T2I' },
    { id: 'fal-gpt-image-25-flare', provider: 'fal', model: 'openai/gpt-image-2.5/flare/text-to-image', kind: 'image', unitCost: withMargin(0.08), unitLabel: 'image', label: 'FAL GPT Image 2.5 Flare T2I' },
    { id: 'fal-gpt-image-25-flare-edit', provider: 'fal', model: 'openai/gpt-image-2.5/flare/edit', kind: 'edit', unitCost: withMargin(0.08), unitLabel: 'request', label: 'FAL GPT Image 2.5 Flare Edit' },
    { id: 'fal-gpt-image-25-sunburst', provider: 'fal', model: 'openai/gpt-image-2.5/sunburst/text-to-image', kind: 'image', unitCost: withMargin(0.15), unitLabel: 'image', label: 'FAL GPT Image 2.5 Sunburst T2I' },
    { id: 'fal-gpt-image-25-sunburst-edit', provider: 'fal', model: 'openai/gpt-image-2.5/sunburst/edit', kind: 'edit', unitCost: withMargin(0.15), unitLabel: 'request', label: 'FAL GPT Image 2.5 Sunburst Edit' },
    { id: 'fal-gpt-image-2-edit', provider: 'fal', model: 'openai/gpt-image-2/edit', kind: 'edit', unitCost: withMargin(0.15), unitLabel: 'request', label: 'FAL GPT Image 2 Edit' },
    { id: 'fal-nano-banana-2-t2i', provider: 'fal', model: 'fal-ai/nano-banana-2', kind: 'image', unitCost: withMargin(0.08), unitLabel: 'image', label: 'FAL Nano Banana 2 T2I' },
    // Nano Banana 2.1 is billed per token; these are fal's 2K reference prices (Oct 2026).
    { id: 'fal-nano-banana-21-t2i', provider: 'fal', model: 'google/nano-banana-2.1', kind: 'image', unitCost: withMargin(0.059), unitLabel: 'image', label: 'FAL Nano Banana 2.1 T2I' },
    { id: 'fal-nano-banana-21-edit', provider: 'fal', model: 'google/nano-banana-2.1/edit', kind: 'edit', unitCost: withMargin(0.063), unitLabel: 'request', label: 'FAL Nano Banana 2.1 Edit' },
    { id: 'fal-nano-banana-2-edit', provider: 'fal', model: 'fal-ai/nano-banana-2/edit', kind: 'edit', unitCost: withMargin(0.08), unitLabel: 'request', label: 'FAL Nano Banana 2 Edit' },
    { id: 'fal-seedream-v5-lite-t2i', provider: 'fal', model: 'fal-ai/bytedance/seedream/v5/lite/text-to-image', kind: 'image', unitCost: withMargin(0.035), unitLabel: 'image', label: 'FAL Seedream v5 Lite T2I' },
    { id: 'fal-wan-v27-pro-t2i', provider: 'fal', model: 'fal-ai/wan/v2.7/pro/text-to-image', kind: 'image', unitCost: withMargin(0.075), unitLabel: 'image', label: 'FAL WAN 2.7 Pro T2I' },
    { id: 'fal-wan-v27-pro-edit', provider: 'fal', model: 'fal-ai/wan/v2.7/pro/edit', kind: 'edit', unitCost: withMargin(0.075), unitLabel: 'request', label: 'FAL WAN 2.7 Pro Edit' },
    { id: 'fal-wan-v27-t2v', provider: 'fal', model: 'fal-ai/wan/v2.7/text-to-video', kind: 'video', unitCost: withMargin(0.1), unitLabel: 'second', label: 'FAL WAN 2.7 T2V' },
    { id: 'fal-wan-v27-i2v', provider: 'fal', model: 'fal-ai/wan/v2.7/image-to-video', kind: 'video', unitCost: withMargin(0.1), unitLabel: 'second', label: 'FAL WAN 2.7 I2V' },
    { id: 'fal-wan-30-t2v', provider: 'fal', model: 'alibaba/wan-3.0/text-to-video', kind: 'video', unitCost: withMargin(0.2), unitLabel: 'second', label: 'FAL Wan 3.0 T2V (1080p)' },
    { id: 'fal-wan-30-i2v', provider: 'fal', model: 'alibaba/wan-3.0/image-to-video', kind: 'video', unitCost: withMargin(0.2), unitLabel: 'second', label: 'FAL Wan 3.0 I2V (1080p)' },
    ...FAL_VIDEO_CATALOG.flatMap((entry) => [entry.paths.text, entry.paths.image].filter((path): path is string => Boolean(path)).map((path, index, paths) => ({ id: falCatalogRateId(entry.id, path, index > 0 && lastSegment(paths[0]) === lastSegment(path)), provider: 'fal' as const, model: path, kind: 'video' as const, unitCost: withMargin(entry.costPerSecond), unitLabel: 'second' as const, label: entry.label }))),
    { id: 'fal-happy-horse-t2v', provider: 'fal', model: 'alibaba/happy-horse/text-to-video', kind: 'video', unitCost: withMargin(0.28), unitLabel: 'second', label: 'FAL Happy Horse 1.0 T2V (1080p)' },
    { id: 'fal-happy-horse-i2v', provider: 'fal', model: 'alibaba/happy-horse/image-to-video', kind: 'video', unitCost: withMargin(0.28), unitLabel: 'second', label: 'FAL Happy Horse 1.0 I2V (1080p)' },
    { id: 'fal-seedance-2-i2v', provider: 'fal', model: 'bytedance/seedance-2.0/image-to-video', kind: 'video', unitCost: withMargin(0.3024), unitLabel: 'second', label: 'FAL Seedance 2.0 I2V (720p)' },
    { id: 'fal-seedance-2-ref', provider: 'fal', model: 'bytedance/seedance-2.0/reference-to-video', kind: 'video', unitCost: withMargin(0.3024), unitLabel: 'second', label: 'FAL Seedance 2.0 Reference-to-Video (720p)' },
    { id: 'fal-seedance-25-t2v', provider: 'fal', model: 'bytedance/seedance-2.5/text-to-video', kind: 'video', unitCost: withMargin(0.473), unitLabel: 'second', label: 'FAL Seedance 2.5 T2V (720p)' },
    { id: 'fal-seedance-25-i2v', provider: 'fal', model: 'bytedance/seedance-2.5/image-to-video', kind: 'video', unitCost: withMargin(0.473), unitLabel: 'second', label: 'FAL Seedance 2.5 I2V (720p)' },
    { id: 'fal-seedance-25-ref', provider: 'fal', model: 'bytedance/seedance-2.5/reference-to-video', kind: 'video', unitCost: withMargin(0.473), unitLabel: 'second', label: 'FAL Seedance 2.5 Reference-to-Video (720p)' },
    // With a video input: $0.0128 per 1,000 tokens, 21,600 tokens a second at 720p, for the seconds in and out together (src/momentEdit/momentPlan.ts).
    { id: 'fal-seedance-25-edit', provider: 'fal', model: 'bytedance/seedance-2.5/reference-to-video (video edit)', kind: 'video', unitCost: withMargin(0.27648), unitLabel: 'second', label: 'FAL Seedance 2.5 video edit (720p, seconds in and out)' },
    { id: 'fal-seedream-v55-edit', provider: 'fal', model: 'bytedance/seedream/v5.5/edit', kind: 'edit', unitCost: withMargin(0.0525), unitLabel: 'request', label: 'FAL Seedream 5.5 Edit ($0.0525 at 2K)' },
    { id: 'fal-seedream-v55-t2i', provider: 'fal', model: 'bytedance/seedream/v5.5/text-to-image', kind: 'image', unitCost: withMargin(0.0525), unitLabel: 'image', label: 'FAL Seedream 5.5 T2I ($0.0525 at 2K)' },
    { id: 'fal-seedream-v5-pro-t2i', provider: 'fal', model: 'bytedance/seedream/v5/pro/text-to-image', kind: 'image', unitCost: withMargin(0.0675), unitLabel: 'image', label: 'FAL Seedream 5.0 Pro T2I' },
    { id: 'fal-seedream-v5-pro-edit', provider: 'fal', model: 'bytedance/seedream/v5/pro/edit', kind: 'edit', unitCost: withMargin(0.0675), unitLabel: 'request', label: 'FAL Seedream 5.0 Pro Edit' },
    { id: 'fal-krea-2-large', provider: 'fal', model: 'krea/v2/large/text-to-image', kind: 'image', unitCost: withMargin(0.05), unitLabel: 'image', label: 'FAL Krea 2 Large T2I' },
    { id: 'fal-krea-2-turbo', provider: 'fal', model: 'fal-ai/krea-2/turbo', kind: 'image', unitCost: withMargin(0.02), unitLabel: 'image', label: 'FAL Krea 2 Turbo T2I' },
    { id: 'fal-ideogram-v4', provider: 'fal', model: 'ideogram/v4', kind: 'image', unitCost: withMargin(0.06), unitLabel: 'image', label: 'FAL Ideogram 4 T2I' },
    // Krea 3 bills $0.025 per megapixel; auto size is about 4 MP, and an edit also pays for its references.
    { id: 'fal-krea-3-t2i', provider: 'fal', model: 'krea/v3/text-to-image', kind: 'image', unitCost: withMargin(0.1), unitLabel: 'image', label: 'FAL Krea 3 T2I (~4 MP)' },
    { id: 'fal-krea-3-edit', provider: 'fal', model: 'krea/v3/edit', kind: 'edit', unitCost: withMargin(0.2), unitLabel: 'request', label: 'FAL Krea 3 Edit (~4 MP + 1 ref)' },
    // FLUX.3 bills per image by resolution tier; these are the 1K prices.
    { id: 'fal-flux-3-t2i', provider: 'fal', model: 'blackforestlabs/flux-3/text-to-image', kind: 'image', unitCost: withMargin(0.048), unitLabel: 'image', label: 'FAL FLUX.3 T2I (1K)' },
    { id: 'fal-flux-3-edit', provider: 'fal', model: 'blackforestlabs/flux-3/edit-image', kind: 'edit', unitCost: withMargin(0.048), unitLabel: 'request', label: 'FAL FLUX.3 Edit (1K)' },
    { id: 'fal-flux-3-klein-t2i', provider: 'fal', model: 'blackforestlabs/flux-3/klein/text-to-image', kind: 'image', unitCost: withMargin(0.009), unitLabel: 'image', label: 'FAL FLUX.3 Klein T2I (1K)' },
    { id: 'fal-flux-3-klein-edit', provider: 'fal', model: 'blackforestlabs/flux-3/klein/edit-image', kind: 'edit', unitCost: withMargin(0.009), unitLabel: 'request', label: 'FAL FLUX.3 Klein Edit (1K)' },
    { id: 'fal-flux-3-t2v', provider: 'fal', model: 'blackforestlabs/flux-3/text-to-video', kind: 'video', unitCost: withMargin(0.29), unitLabel: 'second', label: 'FAL FLUX.3 Video T2V (1080p)' },
    { id: 'fal-flux-3-i2v', provider: 'fal', model: 'blackforestlabs/flux-3/image-to-video', kind: 'video', unitCost: withMargin(0.29), unitLabel: 'second', label: 'FAL FLUX.3 Video I2V (1080p)' },
    // MachGen (machgen.ai) pricebook, October 2026. Images bill per megapixel; these are ~1 MP prices.
    { id: 'machgen-minimax-h3-turbo', provider: 'machgen', model: 'MiniMax-H3-Turbo', kind: 'video', unitCost: withMargin(0.02), unitLabel: 'second', label: 'MachGen MiniMax H3 Turbo (480/768p; $0.01/s promo until Nov 1)' },
    { id: 'machgen-minimax-h3', provider: 'machgen', model: 'MiniMax-H3', kind: 'video', unitCost: withMargin(0.04), unitLabel: 'second', label: 'MachGen MiniMax H3 (768p, 1-15 s)' },
    { id: 'machgen-ltx-23-pro', provider: 'machgen', model: 'LTX-2.3-Pro', kind: 'video', unitCost: withMargin(0.03), unitLabel: 'second', label: 'MachGen LTX-2.3 Pro (1080p)' },
    { id: 'machgen-vidu-q3-turbo', provider: 'machgen', model: 'Vidu-Q3-Turbo', kind: 'video', unitCost: withMargin(0.04), unitLabel: 'second', label: 'MachGen Vidu Q3 Turbo (720p, 6-10 s)' },
    { id: 'machgen-wan22-a14b', provider: 'machgen', model: 'Wan2.2-A14B', kind: 'video', unitCost: withMargin(0.036), unitLabel: 'second', label: 'MachGen Wan 2.2 A14B (720p)' },
    { id: 'machgen-flux2-dev', provider: 'machgen', model: 'FLUX.2-dev', kind: 'image', unitCost: withMargin(0.004), unitLabel: 'image', label: 'MachGen FLUX.2 dev ($0.004/MP)' },
    { id: 'machgen-flux2-dev-edit', provider: 'machgen', model: 'FLUX.2-dev', kind: 'edit', unitCost: withMargin(0.004), unitLabel: 'image', label: 'MachGen FLUX.2 dev edit ($0.004/MP)' },
    { id: 'machgen-hidream-o1', provider: 'machgen', model: 'HiDream-O1-Image', kind: 'image', unitCost: withMargin(0.003), unitLabel: 'image', label: 'MachGen HiDream O1 ($0.003/MP)' },
    { id: 'fal-hunyuan3d-v3', provider: 'fal', model: 'fal-ai/hunyuan3d-v3/image-to-3d', kind: 'edit', unitCost: withMargin(0.3), unitLabel: 'request', label: 'FAL Hunyuan3D v3 Image-to-3D' },
    { id: 'fal-trellis-2', provider: 'fal', model: 'fal-ai/trellis-2', kind: 'edit', unitCost: withMargin(0.1), unitLabel: 'request', label: 'FAL Trellis 2 Image-to-3D' },
    // Convert to SVG (plan 69). Prices are from fal's model pages, read 2026-12-10; not yet confirmed by a real call (O-85).
    { id: 'fal-recraft-vectorize', provider: 'fal', model: 'fal-ai/recraft/vectorize', kind: 'edit', unitCost: withMargin(0.01), unitLabel: 'request', label: 'FAL Recraft Vectorize (Convert to SVG)' },
    { id: 'fal-unlimited-svg', provider: 'fal', model: 'baidu/unlimited-svg', kind: 'edit', unitCost: withMargin(0.1), unitLabel: '1k tokens', label: 'FAL Unlimited-SVG (Convert to SVG, per 1,000 tokens)' },
    { id: 'fal-rodin-v25', provider: 'fal', model: 'fal-ai/hyper3d/rodin/v2.5', kind: 'edit', unitCost: withMargin(0.4), unitLabel: 'request', label: 'FAL Rodin 2.5 Image-to-3D' },
    { id: 'runway-ruby', provider: 'runway', model: 'ruby', kind: 'edit', unitCost: withMargin(0.5), unitLabel: 'clip', label: 'Runway Ruby SDR to HDR' },
    { id: 'fal-kling-o3', provider: 'fal', model: 'fal-ai/kling-video/o3/pro/image-to-video', kind: 'video', unitCost: withMargin(0.28), unitLabel: 'second', label: 'FAL Kling O3 Pro I2V' },
    { id: 'fal-kling-o3-ref', provider: 'fal', model: 'fal-ai/kling-video/o3/pro/reference-to-video', kind: 'video', unitCost: withMargin(0.28), unitLabel: 'second', label: 'FAL Kling O3 Pro Reference-to-Video' },
    { id: 'fal-kling-v3-i2v', provider: 'fal', model: 'fal-ai/kling-video/v3/pro/image-to-video', kind: 'video', unitCost: withMargin(0.336), unitLabel: 'second', label: 'FAL Kling v3 Pro I2V' },
    { id: 'fal-kling-v3-t2v', provider: 'fal', model: 'fal-ai/kling-video/v3/pro/text-to-video', kind: 'video', unitCost: withMargin(0.336), unitLabel: 'second', label: 'FAL Kling v3 Pro T2V' },
    { id: 'fal-pixverse-c1-ref', provider: 'fal', model: 'fal-ai/pixverse/c1/reference-to-video', kind: 'video', unitCost: withMargin(0.05), unitLabel: 'second', label: 'FAL PixVerse C1 Reference-to-Video (720p base)' },
    { id: 'fal-aurora', provider: 'fal', model: 'fal-ai/creatify/aurora', kind: 'video', unitCost: withMargin(0.14), unitLabel: 'second', label: 'FAL Creatify Aurora (720p)' },
    { id: 'fal-h3-lip-sync', provider: 'fal', model: 'minimax/h3-max/lip-sync/image-to-video', kind: 'video', unitCost: withMargin(0.08), unitLabel: 'second', label: 'MiniMax H3 Max Lip Sync (768p)' },
    { id: 'fal-latentsync', provider: 'fal', model: 'fal-ai/latentsync', kind: 'video', unitCost: withMargin(0.2), unitLabel: 'clip', label: 'LatentSync lip sync (up to 40 s)' },
    { id: 'fal-veed-lipsync', provider: 'fal', model: 'veed/lipsync', kind: 'video', unitCost: withMargin(0.4), unitLabel: 'minute', label: 'VEED Lipsync' },
    { id: 'fal-heygen-lipsync', provider: 'fal', model: 'fal-ai/heygen/v3/lipsync/precision', kind: 'video', unitCost: withMargin(0.1), unitLabel: 'second', label: 'HeyGen Precision lip sync' },
    { id: 'fal-sync-3', provider: 'fal', model: 'fal-ai/sync-lipsync/v3', kind: 'video', unitCost: withMargin(8), unitLabel: 'minute', label: 'sync-3 lip sync' },
    { id: 'fal-h3-recast', provider: 'fal', model: 'minimax/h3-max/recast', kind: 'video', unitCost: withMargin(0.2335), unitLabel: 'second', label: 'H3 Max Recast character swap (768p)' },
    { id: 'fal-kling3-motion-pro', provider: 'fal', model: 'fal-ai/kling-video/v3/pro/motion-control', kind: 'video', unitCost: withMargin(0.168), unitLabel: 'second', label: 'Kling 3 Motion Control Pro' },
    { id: 'fal-kling3-motion-standard', provider: 'fal', model: 'fal-ai/kling-video/v3/standard/motion-control', kind: 'video', unitCost: withMargin(0.126), unitLabel: 'second', label: 'Kling 3 Motion Control Standard' },
    { id: 'fal-h3-reframe', provider: 'fal', model: 'minimax/h3-max/reframe-video', kind: 'video', unitCost: withMargin(0.08), unitLabel: 'second', label: 'MiniMax H3 Max Reframe (768p)' },
    { id: 'fal-mirelo-sfx-2', provider: 'fal', model: 'mirelo-ai/sfx2.0/video-to-audio', kind: 'audio', unitCost: withMargin(0.015), unitLabel: 'second', label: 'Mirelo SFX 2.0 (each variant)' },
    // Grok Imagine Image on fal.ai is listed at $0.02 per image (fal.ai model page and xAI's own docs, Dec 2026).
    { id: 'fal-grok-image-t2i', provider: 'fal', model: 'xai/grok-imagine-image', kind: 'image', unitCost: withMargin(0.02), unitLabel: 'image', label: 'FAL Grok Imagine Image T2I' },
    { id: 'fal-grok-i2v', provider: 'fal', model: 'xai/grok-imagine-video/image-to-video', kind: 'video', unitCost: withMargin(0.05), unitLabel: 'second', label: 'FAL Grok Imagine I2V' },

    // Replicate image generation
    { id: 'replicate-z-image', provider: 'replicate', model: 'prunaai/z-image-turbo', kind: 'image', unitCost: withMargin(0.004), unitLabel: 'image', label: 'Z-Image Turbo' },
    { id: 'replicate-z-image-base', provider: 'replicate', model: 'prunaai/z-image', kind: 'image', unitCost: withMargin(0.006), unitLabel: 'image', label: 'Z-Image' },
    { id: 'replicate-z-image-versioned', provider: 'replicate', model: 'prunaai/z-image:eb865cc448032613678cd0e4e99548671cdff1286bc04f0f605b3fc10fffe3aa', kind: 'image', unitCost: withMargin(0.006), unitLabel: 'image', label: 'Z-Image (versioned)' },
    { id: 'replicate-z-img2img', provider: 'replicate', model: 'prunaai/z-image-turbo-img2img', kind: 'image', unitCost: withMargin(0.005), unitLabel: 'image', label: 'Z-Image Turbo Img2Img' },
    { id: 'replicate-flux', provider: 'replicate', model: 'black-forest-labs/flux-1.1-pro', kind: 'image', unitCost: withMargin(0.04), unitLabel: 'image', label: 'Flux 1.1 Pro' },
    { id: 'replicate-flux-klein', provider: 'replicate', model: 'black-forest-labs/flux-2-klein-9b-base', kind: 'image', unitCost: withMargin(0.015), unitLabel: 'image', label: 'Flux 2 Klein 9B Base' },
    { id: 'replicate-flux-2-turbo', provider: 'replicate', model: 'prunaai/flux-2-turbo', kind: 'image', unitCost: withMargin(0.02), unitLabel: 'image', label: 'Flux 2 Turbo (estimated)' },
    { id: 'replicate-flux-schnell', provider: 'replicate', model: 'black-forest-labs/flux-schnell', kind: 'image', unitCost: withMargin(0.003), unitLabel: 'image', label: 'Flux Schnell' },
    { id: 'replicate-seedream', provider: 'replicate', model: 'bytedance/seedream-4.5', kind: 'image', unitCost: withMargin(0.04), unitLabel: 'image', label: 'Seedream 4.5' },
    { id: 'replicate-wan27-image-pro', provider: 'replicate', model: 'wan-video/wan-2.7-image-pro', kind: 'image', unitCost: withMargin(0.06), unitLabel: 'image', label: 'WAN 2.7 Image Pro (estimated)' },
    { id: 'replicate-qwen-image', provider: 'replicate', model: 'qwen/qwen-image-2512', kind: 'image', unitCost: withMargin(0.02), unitLabel: 'image', label: 'Qwen Image 2512' },
    { id: 'replicate-gpt-image', provider: 'replicate', model: 'openai/gpt-image-1.5', kind: 'image', unitCost: withMargin(0.042), unitLabel: 'image', label: 'GPT Image 1.5' },
    { id: 'replicate-gemini3pro', provider: 'replicate', model: 'google/gemini-3-pro', kind: 'image', unitCost: withMargin(0.134), unitLabel: 'image', label: 'Gemini 3 Pro (Replicate)' },
    { id: 'replicate-nano-banana-image', provider: 'replicate', model: 'google/nano-banana-pro', kind: 'image', unitCost: withMargin(0.15), unitLabel: 'image', label: 'Nano Banana Pro (image)' },
    { id: 'replicate-openpose', provider: 'replicate', model: 'aiunivers/openpose', kind: 'image', unitCost: withMargin(0.009), unitLabel: 'image', label: 'OpenPose' },
    { id: 'replicate-dpt', provider: 'replicate', model: 'isl-org/dpt', kind: 'image', unitCost: withMargin(0.01), unitLabel: 'image', label: 'DPT Depth' },
    { id: 'replicate-midas', provider: 'replicate', model: 'intel-isl/midas', kind: 'image', unitCost: withMargin(0.01), unitLabel: 'image', label: 'MiDaS Depth' },
    { id: 'replicate-rembg', provider: 'replicate', model: 'cjwbw/rembg', kind: 'image', unitCost: withMargin(0.008), unitLabel: 'image', label: 'Background Removal (rembg)' },
    { id: 'replicate-gfpgan', provider: 'replicate', model: 'tencentarc/gfpgan', kind: 'image', unitCost: withMargin(0.01), unitLabel: 'image', label: 'GFPGAN Face Restore' },
    { id: 'replicate-restoreformer', provider: 'replicate', model: 'sczhou/restoreformer', kind: 'image', unitCost: withMargin(0.01), unitLabel: 'image', label: 'RestoreFormer' },
    { id: 'replicate-runway-gen4', provider: 'replicate', model: 'runwayml/gen4-image-turbo', kind: 'image', unitCost: withMargin(0.05), unitLabel: 'image', label: 'Runway Gen-4 Image Turbo' },
    { id: 'replicate-controlnet', provider: 'replicate', model: 'jagilley/controlnet', kind: 'image', unitCost: withMargin(0.015), unitLabel: 'image', label: 'ControlNet Base' },
    { id: 'replicate-controlnet-scribble', provider: 'replicate', model: 'jagilley/controlnet-scribble', kind: 'image', unitCost: withMargin(0.015), unitLabel: 'image', label: 'ControlNet Scribble' },
    { id: 'replicate-controlnet-normal', provider: 'replicate', model: 'jagilley/controlnet-normal', kind: 'image', unitCost: withMargin(0.015), unitLabel: 'image', label: 'ControlNet Normal' },
    { id: 'replicate-rodin', provider: 'replicate', model: 'hyper3d/rodin', kind: 'image', unitCost: withMargin(0.6), unitLabel: 'image', label: 'Rodin 3D' },

    // Replicate edit / upscaling
    { id: 'replicate-nano-banana-edit', provider: 'replicate', model: 'google/nano-banana-pro', kind: 'edit', unitCost: withMargin(0.15), unitLabel: 'image', label: 'Nano Banana Pro (edit)' },
    { id: 'replicate-flux-edit', provider: 'replicate', model: 'black-forest-labs/flux-fill-dev', kind: 'edit', unitCost: withMargin(0.05), unitLabel: 'image', label: 'Flux Fill' },
    { id: 'replicate-flux-2-pro', provider: 'replicate', model: 'black-forest-labs/flux-2-pro', kind: 'edit', unitCost: withMargin(0.045), unitLabel: 'image', label: 'Flux 2 Pro (edit)' },
    { id: 'replicate-z-turbo-inpaint', provider: 'replicate', model: 'prunaai/z-image-turbo-inpaint', kind: 'edit', unitCost: withMargin(0.005), unitLabel: 'image', label: 'Z-Image Turbo Inpaint' },
    { id: 'replicate-firered-edit', provider: 'replicate', model: 'prunaai/firered-image-edit', kind: 'edit', unitCost: withMargin(0.016), unitLabel: 'image', label: 'FireRed Image Edit' },
    { id: 'replicate-qwen-edit', provider: 'replicate', model: 'qwen/qwen-image-edit-2511', kind: 'edit', unitCost: withMargin(0.02), unitLabel: 'image', label: 'Qwen Image Edit 2511' },
    { id: 'replicate-qwen-multi', provider: 'replicate', model: 'qwen/qwen-edit-multiangle', kind: 'edit', unitCost: withMargin(0.035), unitLabel: 'image', label: 'Qwen Multi-Angle Edit' },
    { id: 'replicate-upscale-real', provider: 'replicate', model: 'nightmareai/real-esrgan', kind: 'edit', unitCost: withMargin(0.015), unitLabel: 'image', label: 'Real-ESRGAN Upscale' },
    { id: 'replicate-upscale-crystal', provider: 'replicate', model: 'philz1337x/crystal-upscaler', kind: 'edit', unitCost: withMargin(0.02), unitLabel: 'image', label: 'Crystal Upscaler' },
    { id: 'replicate-upscale-clarity', provider: 'replicate', model: 'philz1337x/clarity-upscaler', kind: 'edit', unitCost: withMargin(0.02), unitLabel: 'image', label: 'Clarity Upscaler' },
    { id: 'replicate-upscale-topaz', provider: 'replicate', model: 'topazlabs/image-upscale', kind: 'edit', unitCost: withMargin(0.06), unitLabel: 'image', label: 'Topaz Image Upscale' },
    { id: 'replicate-video-upscale-crystal', provider: 'replicate', model: 'philz1337x/crystal-video-upscaler', kind: 'edit', unitCost: withMargin(0.03), unitLabel: 'second', label: 'Crystal Video Upscale' },
    { id: 'replicate-video-upscale-topaz', provider: 'replicate', model: 'topazlabs/video-upscale', kind: 'edit', unitCost: withMargin(0.08), unitLabel: 'second', label: 'Topaz Video Upscale' },
    { id: 'replicate-video-upscale-bria', provider: 'replicate', model: 'bria/video-increase-resolution', kind: 'edit', unitCost: withMargin(0.05), unitLabel: 'second', label: 'Bria Video Upscale (up to 8K)' },
    { id: 'ltx-video-to-video-hdr', provider: 'ltx', model: 'video-to-video-hdr', kind: 'edit', unitCost: withMargin(0.2), unitLabel: 'clip', label: 'LTX Color Science Upscale (ACES HDR)' },

    // Replicate video generation
    { id: 'replicate-veo-fast', provider: 'replicate', model: 'google/veo-3.1-fast', kind: 'video', unitCost: withMargin(0.15), unitLabel: 'second', label: 'Veo 3.1 Fast (Replicate)' },
    { id: 'replicate-veo-hq', provider: 'replicate', model: 'google/veo-3.1', kind: 'video', unitCost: withMargin(0.4), unitLabel: 'second', label: 'Veo 3.1 HQ (Replicate)' },
    { id: 'replicate-seedance', provider: 'replicate', model: 'bytedance/seedance-1.5-pro', kind: 'video', unitCost: withMargin(0.052), unitLabel: 'second', label: 'Seedance 1.5 Pro' },
    { id: 'replicate-wan-i2v', provider: 'replicate', model: 'wan-video/wan-2.2-i2v-fast', kind: 'video', unitCost: withMargin(0.05), unitLabel: 'second', label: 'Wan I2V' },
    { id: 'replicate-wan-replace', provider: 'replicate', model: 'wan-video/wan-2.2-animate-replace', kind: 'video', unitCost: withMargin(0.05), unitLabel: 'second', label: 'Wan Animate Replace' },
    { id: 'replicate-kling-26', provider: 'replicate', model: 'kwaivgi/kling-v2.6', kind: 'video', unitCost: withMargin(0.14), unitLabel: 'second', label: 'Kling 2.6 Pro' },
    { id: 'replicate-kling-turbo', provider: 'replicate', model: 'kwaivgi/kling-v2.5-turbo-pro', kind: 'video', unitCost: withMargin(0.07), unitLabel: 'second', label: 'Kling 2.5 Turbo Pro' },
    { id: 'replicate-kling-motion', provider: 'replicate', model: 'kwaivgi/kling-v2.6-motion-control', kind: 'video', unitCost: withMargin(0.18), unitLabel: 'second', label: 'Kling Motion Control' },
    { id: 'replicate-ltx', provider: 'replicate', model: 'lightricks/ltx-2-fast', kind: 'video', unitCost: withMargin(0.04), unitLabel: 'second', label: 'LTX 2 Fast' },
    { id: 'replicate-ltx-23-fast', provider: 'replicate', model: 'lightricks/ltx-2.3-fast', kind: 'video', unitCost: withMargin(0.05), unitLabel: 'second', label: 'LTX 2.3 Fast (estimated)' },
    { id: 'replicate-ltx-23-pro', provider: 'replicate', model: 'lightricks/ltx-2.3-pro', kind: 'video', unitCost: withMargin(0.08), unitLabel: 'second', label: 'LTX 2.3 Pro (estimated)' },
    { id: 'replicate-ltx-audio', provider: 'replicate', model: 'lightricks/audio-to-video', kind: 'video', unitCost: withMargin(0.08), unitLabel: 'second', label: 'LTX Audio-to-Video (estimated)' },
    { id: 'replicate-p-video', provider: 'replicate', model: 'prunaai/p-video', kind: 'video', unitCost: withMargin(0.02), unitLabel: 'second', label: 'P-Video 720p' },
    { id: 'replicate-omni', provider: 'replicate', model: 'bytedance/omni-human', kind: 'video', unitCost: withMargin(0.16), unitLabel: 'second', label: 'OmniHuman' },
    { id: 'replicate-rife', provider: 'replicate', model: 'sczhou/rife', kind: 'video', unitCost: withMargin(0.04), unitLabel: 'clip', label: 'RIFE Frame Interpolation' },

    // Replicate audio
    { id: 'replicate-minimax-speech', provider: 'replicate', model: 'minimax/speech-02-hd', kind: 'audio', unitCost: withMargin(0.02), unitLabel: 'clip', label: 'Minimax Speech 02 HD (clip)' },
    { id: 'replicate-lyria', provider: 'replicate', model: 'google/lyria-2', kind: 'audio', unitCost: withMargin(0.03), unitLabel: 'clip', label: 'Google Lyria 2 (clip)' },
    { id: 'replicate-demucs', provider: 'replicate', model: 'facebookresearch/demucs', kind: 'audio', unitCost: withMargin(0.009), unitLabel: 'stem', label: 'Demucs Stem Separation (per stem)' },

    // ElevenLabs (kept for manual estimates and invoice parity)
    { id: 'elevenlabs-tts', provider: 'elevenlabs', model: 'eleven_multilingual_v2', kind: 'audio', unitCost: withMargin(0.12), unitLabel: 'minute', label: 'ElevenLabs Multilingual v2' },
    { id: 'elevenlabs-turbo', provider: 'elevenlabs', model: 'turbo_v2.5', kind: 'audio', unitCost: withMargin(0.06), unitLabel: 'minute', label: 'ElevenLabs Turbo v2.5' },
  { id: 'elevenlabs-sfx', provider: 'elevenlabs', model: 'eleven_text_to_sound_v3', kind: 'audio', unitCost: withMargin(0.12), unitLabel: 'minute', label: 'ElevenLabs sound effects' },

    // Sonauto audio
    { id: 'sonauto-v3', provider: 'sonauto', model: 'v3-preview', kind: 'audio', unitCost: withMargin(0.05), unitLabel: 'clip', label: 'Sonauto v3 (estimated/track)' },
];

/** Provider prices that were in this list before and have changed: a project saved with one of them never had it typed in by hand. */
const OLD_PRICES: Record<string, number> = { 'gemini-flash-image': 0.039, 'gemini-imagen': 0.04, 'gemini-omni-flash': 0.10, 'gemini-tts': 0.02 };

/**
 * A project keeps the whole price list it was saved with. Opened later it takes the prices of models added since, and the new price or model of
 * an entry the user never changed; a price the user typed stays.
 */
export const mergeSavedRates = (saved: CostRate[] | undefined, current: CostRate[]): CostRate[] => {
  if (!saved?.length) return current;
  const now = new Map(current.map((rate) => [rate.id, rate]));
  const known = new Set(saved.map((rate) => rate.id));
  const kept = saved.map((rate) => {
    const fresh = now.get(rate.id);
    if (!fresh) return rate;
    const untouched = OLD_PRICES[rate.id] !== undefined && Math.abs(rate.unitCost - withMargin(OLD_PRICES[rate.id])) < 0.000001;
    return untouched ? fresh : rate.model === fresh.model ? rate : { ...rate, model: fresh.model, label: fresh.label };
  });
  return [...kept, ...current.filter((rate) => !known.has(rate.id))];
};
