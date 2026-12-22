/**
 * The requests of Google's Interactions API (`ai.interactions.create`) for the models that take no other one, and how their answers are read
 * (plan 103, FIX-03). Read on 2026-12-23: aistudio.google.com/docs/omni, /docs/image-generation and /docs/speech-generation.
 * Pure: no key, no network, so the exact body can be tested.
 */
import { GEMINI_MODEL } from '../data/modelLifecycle.ts';

export type InlinePicture = { base64: string; mimeType: string };

/** Gemini Omni Flash 1.2 takes whole seconds from 3 to 15 (10 when none is given). */
export const OMNI_SECONDS = { min: 3, max: 15, fallback: 8 } as const;
export const OMNI_DURATIONS: number[] = Array.from({ length: OMNI_SECONDS.max - OMNI_SECONDS.min + 1 }, (_, index) => OMNI_SECONDS.min + index);
export const omniSeconds = (seconds?: number): number =>
  typeof seconds === 'number' && Number.isFinite(seconds) ? Math.max(OMNI_SECONDS.min, Math.min(OMNI_SECONDS.max, Math.round(seconds))) : OMNI_SECONDS.fallback;

const pictureItem = (picture: InlinePicture) => ({ type: 'image' as const, data: picture.base64, mime_type: picture.mimeType as 'image/png' | 'image/jpeg' | 'image/webp' });
const withPictures = (prompt: string, pictures: readonly InlinePicture[]) =>
  pictures.length ? [...pictures.map(pictureItem), { type: 'text' as const, text: prompt }] : prompt;

export const omniVideoRequest = (input: { prompt: string; aspectRatio: '16:9' | '9:16'; startImage?: InlinePicture; resolution?: '720p' | '1080p'; seconds?: number }) => ({
  model: GEMINI_MODEL.video,
  input: withPictures(input.prompt, input.startImage ? [input.startImage] : []),
  response_format: { type: 'video' as const, aspect_ratio: input.aspectRatio, duration: `${omniSeconds(input.seconds)}s`, resolution: input.resolution ?? '720p' as const },
});

export const nanoBanana3Request = (input: { prompt: string; aspectRatio: '1:1' | '16:9' | '9:16' | '4:3' | '3:4'; imageSize?: '1K' | '2K' | '4K' }) => ({
  model: GEMINI_MODEL.image3,
  input: input.prompt,
  response_format: { type: 'image' as const, aspect_ratio: input.aspectRatio, image_size: input.imageSize ?? '1K' as const },
});

/** `style` is how the line is said ("very sadly"); it travels beside the text, so it is never read aloud. */
export const speechRequest = (input: { text: string; voice: string; style?: string }) => {
  const style = input.style?.trim();
  return {
    model: GEMINI_MODEL.speech,
    input: [{
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: input.text, ...(style ? { annotations: [{ type: 'speech_metadata' as const, style }] } : {}) }],
    }],
    response_format: { type: 'audio' as const },
    generation_config: { speech_config: [{ voice: input.voice }] },
  };
};

export type InteractionMedia = { data: string; mimeType: string };

/** The first video, picture or sound of an answer: the SDK's shortcut field, or the model_output step of the raw answer. */
export const interactionMedia = (result: unknown, kind: 'video' | 'image' | 'audio'): InteractionMedia | null => {
  type Item = { type?: string; data?: string; mime_type?: string };
  const answer = (result ?? {}) as Record<string, unknown> & { steps?: Array<{ type?: string; content?: Item[] }> };
  const direct = answer[`output_${kind}`] as Item | undefined;
  const item = direct?.data ? direct : answer.steps?.filter((step) => step.type === 'model_output').flatMap((step) => step.content ?? []).find((entry) => entry.type === kind && entry.data);
  if (!item?.data) return null;
  return { data: item.data, mimeType: item.mime_type || { video: 'video/mp4', image: 'image/png', audio: 'audio/wav' }[kind] };
};

/** Speech comes back as a WAV file; a headerless answer (audio/l16) gets a header, 24 kHz, one channel, 16 bit. */
export const speechWavBytes = (bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> => {
  if (bytes.length > 12 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF') return bytes;
  const wav = new Uint8Array(44 + bytes.length);
  const view = new DataView(wav.buffer);
  const word = (offset: number, text: string) => { for (let i = 0; i < text.length; i += 1) wav[offset + i] = text.charCodeAt(i); };
  word(0, 'RIFF'); view.setUint32(4, 36 + bytes.length, true); word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true); view.setUint32(28, 48000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  word(36, 'data'); view.setUint32(40, bytes.length, true);
  wav.set(bytes, 44);
  return wav;
};

export type EmbeddingTask = 'RETRIEVAL_QUERY' | 'RETRIEVAL_DOCUMENT';
type EmbeddingContent = { role: 'user'; parts: Array<Record<string, any>> };

/** Gemini Embedding 2 has no task_type: the task stands in the text. Embedding 1 still takes the field. */
export const embeddingRequest = (model: string, contents: EmbeddingContent[], task: EmbeddingTask, outputDimensionality: number) => {
  if (model !== GEMINI_MODEL.embedding) return { model, contents, config: { taskType: task, outputDimensionality } };
  const lead = `task: search result | ${task === 'RETRIEVAL_QUERY' ? 'query' : 'text'}: `;
  return {
    model,
    contents: contents.map((content) => {
      const at = content.parts.findIndex((part) => typeof part.text === 'string');
      return { ...content, parts: at < 0 ? content.parts : content.parts.map((part, index) => (index === at ? { ...part, text: `${lead}${part.text}` } : part)) };
    }),
    config: { outputDimensionality },
  };
};
