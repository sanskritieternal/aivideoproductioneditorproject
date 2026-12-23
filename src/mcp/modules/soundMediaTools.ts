/**
 * MCP tools for the Sound browser: AI voice / music / SFX generation, Demucs
 * stem separation, the local mastering pipeline and project/library audio.
 *
 * Paid tools (provider credits) carry `cost: 'paid'` and refuse to run
 * without `confirm: true`. Results land in the media pool and, unless
 * `placeOnTimeline: false`, on the timeline (a free audio track at the given
 * time or the playhead), routed to the matching stem bus.
 */
import { fileUrlOf } from '../../utils/fileUrl.ts';
import { registerStudioToolModule, str, type JsonSchema, type StudioTool, type StudioToolContext } from '../toolModules.ts';
import { invokeLiveCommand } from '../liveCommands.ts';
import type { MediaItem, TimelineClip, TimelineTrack } from '../../types.ts';
import type { ElevenMusicPart } from '../../services/elevenMusicService.ts';
import { soundMatches } from '../../workspaces/sound-pro/soundSearch.ts';
import { resolveSamAudioPrompt, samAudioRoleForPrompt } from '../../services/falAudioHelpers.ts';
import { getSoundAudioServices, type AudioPayload } from '../../workspaces/sound-pro/audioServices.ts';
import { runSoundCommand } from '../../workspaces/sound-pro/commands.ts';
import type { StemRole } from '../../workspaces/sound-pro/model.ts';
import { ENGINE_SAMPLE_RATE, sourceCache } from '../../workspaces/sound-pro/engine/runtime.ts';
import { applySoundPatchToContext, readSoundMix } from './soundTools.ts';

const requireConfirm = (args: Record<string, unknown>, what: string) => {
  if (args.confirm !== true) {
    throw new Error(`${what} uses provider credits. After confirming with the user, call again with confirm: true.`);
  }
};

const CONFIRM: JsonSchema = { type: 'boolean', description: 'Must be true (consumes provider credits).' };
const PLACE_PROPS: Record<string, JsonSchema> = {
  placeOnTimeline: { type: 'boolean', description: 'Place result in the timeline (default: yes)' },
  trackId: { type: 'string', description: 'Optional destination track (default: an available audio track, otherwise a new track)' },
  start: { type: 'number', description: 'optional: start time in seconds (default: playhead position)' },
};

/** Media duration in seconds: from the item, else by decoding, else 5 s. */
const mediaDuration = async (item: MediaItem): Promise<number> => {
  if (typeof item.duration === 'number' && item.duration > 0) return item.duration;
  await sourceCache.ensure([item]);
  const src = sourceCache.get(item.id);
  return src ? src.channels[0].length / (src.sampleRate || ENGINE_SAMPLE_RATE) : 5;
};

/** Puts media on the timeline: given track, else a free unlocked audio track, else a new audio track. */
export const placeOnTimeline = async (
  ctx: StudioToolContext,
  item: MediaItem,
  opts: { trackId?: string; start?: number; role?: StemRole | null },
): Promise<{ clipId: string; trackId: string; start: number; end: number }> => {
  const state = ctx.getState();
  const start = Math.max(0, typeof opts.start === 'number' && Number.isFinite(opts.start) ? opts.start : state.playheadPosition);
  const length = await mediaDuration(item);
  const end = start + length;
  const free = (track: TimelineTrack) => !track.isLocked && !state.timelineClips.some((c) => c.trackId === track.id && c.start < end && c.end > start);
  let tracks = state.timelineTracks;
  let track: TimelineTrack | undefined;
  if (opts.trackId) {
    track = tracks.find((t) => t.id === opts.trackId);
    if (!track) throw new Error(`Track “${opts.trackId}” does not exist.`);
    if (track.isLocked) throw new Error(`Track “${track.name ?? track.id}” is locked.`);
  } else {
    track = tracks.find((t) => t.type === 'audio' && free(t));
  }
  if (!track) {
    const count = tracks.filter((t) => t.type === 'audio').length + 1;
    track = { id: `audio-${Date.now().toString(36)}-${count}`, name: `A${count}`, type: 'audio', isLocked: false, isMuted: false };
    tracks = [...tracks, track];
    ctx.actions.setTimelineTracks(tracks);
  }
  const clip: TimelineClip = {
    id: `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    mediaId: item.id,
    trackId: track.id,
    start,
    end,
    duration: length,
    speed: 1,
    sourceIn: 0,
    sourceOut: length,
    volume: 1,
    effect: null,
  };
  ctx.actions.setTimelineClips([...ctx.getState().timelineClips, clip]);
  if (opts.role) {
    const s = ctx.getState();
    const outcome = runSoundCommand({ mix: readSoundMix(ctx), clips: s.timelineClips, tracks: s.timelineTracks, media: s.mediaItems, playhead: s.playheadPosition }, 'mixer.setRole', { trackId: track.id, role: opts.role });
    if (outcome.ok && 'patch' in outcome) await applySoundPatchToContext(ctx, outcome.patch);
  }
  return { clipId: clip.id, trackId: track.id, start, end };
};

/** Adds generated media to the pool and optionally to the timeline. */
const deliver = async (ctx: StudioToolContext, items: MediaItem[], args: Record<string, unknown>, role: StemRole | null, label: string) => {
  const placed: Array<Record<string, unknown>> = [];
  let start = typeof args.start === 'number' ? args.start : undefined;
  for (const raw of items) {
    const item: MediaItem = { ...raw, generatedBy: raw.generatedBy || label };
    ctx.actions.addMediaItem(item);
    if (args.placeOnTimeline !== false) {
      const where = await placeOnTimeline(ctx, item, { trackId: typeof args.trackId === 'string' && items.length === 1 ? args.trackId : undefined, start, role });
      placed.push({ mediaId: item.id, ...where });
      start = where.start; // stems line up at the same start, each on its own free track
    } else {
      placed.push({ mediaId: item.id, name: item.name });
    }
  }
  return { media: items.map((m) => ({ id: m.id, name: m.name, duration: m.duration ?? null })), placed };
};

/** Resolves an audio source given as clipId, mediaId, assetId (library), url or filePath. */
const resolveSource = async (ctx: StudioToolContext, args: Record<string, unknown>): Promise<{ name: string; url: string; payload: () => Promise<AudioPayload>; startAt?: number }> => {
  const state = ctx.getState();
  const services = getSoundAudioServices();
  if (typeof args.clipId === 'string') {
    const clip = state.timelineClips.find((c) => c.id === args.clipId);
    if (!clip) throw new Error(`Clip "${args.clipId}" does not exist.`);
    const media = state.mediaItems.find((m) => m.id === clip.mediaId);
    if (!media || (media.type !== 'audio' && media.type !== 'video')) throw new Error('This clip has no audio.');
    return { name: media.name, url: media.url, payload: () => services.urlToPayload(media.url), startAt: clip.start };
  }
  if (typeof args.mediaId === 'string') {
    const media = state.mediaItems.find((m) => m.id === args.mediaId);
    if (!media) throw new Error(`Media item "${args.mediaId}" does not exist.`);
    return { name: media.name, url: media.url, payload: () => services.urlToPayload(media.url) };
  }
  if (typeof args.assetId === 'string') {
    const assets = await listLibraryAudio(ctx);
    const asset = assets.find((a) => a.id === args.assetId);
    if (!asset?.url) throw new Error(`Library asset "${args.assetId}" does not exist (sound_library_list).`);
    return { name: asset.name, url: asset.url, payload: () => services.urlToPayload(asset.url as string) };
  }
  // the MCP server turns *Path args into file:// URLs; both keys are accepted
  const url = typeof args.url === 'string' ? args.url : typeof args.filePath === 'string' ? (args.filePath.startsWith('/') ? fileUrlOf(args.filePath) : args.filePath) : null;
  if (url) return { name: url.split('/').pop() || 'audio', url, payload: () => services.urlToPayload(url) };
  throw new Error('Source missing: provide clipId, mediaId, assetId, url, or filePath.');
};

type LibraryAudio = { id: string; name: string; url?: string | null; duration?: number; projectName: string; origin: string; generatedBy?: string; prompt?: string };

/** Library audio comes from the Sound page (it loads recent projects); opens the page if needed. */
const listLibraryAudio = async (ctx: StudioToolContext): Promise<LibraryAudio[]> => {
  const result = await invokeLiveCommand('sound.library.list', {}, { openWorkspace: () => ctx.actions.setActiveWorkspace('SOUND'), workspace: 'SOUND' }) as { assets?: LibraryAudio[] };
  return Array.isArray(result?.assets) ? result.assets : [];
};

const SOURCE_PROPS: Record<string, JsonSchema> = {
  clipId: { type: 'string', description: 'Timeline clip to use as the source' },
  mediaId: { type: 'string', description: 'Media item from the Media Bin' },
  assetId: { type: 'string', description: 'Audio from the library (sound_library_list)' },
  url: { type: 'string', description: 'https, file, or data URL' },
  filePath: { type: 'string', description: 'local file path' },
};

/** Video source for Mirelo SFX: clipId (offset and length from the clip), mediaId, videoUrl or videoPath. */
const resolveVideoSource = (ctx: StudioToolContext, args: Record<string, unknown>): { name: string; url: string; startAt?: number; startOffset?: number; length?: number } | null => {
  const state = ctx.getState();
  if (typeof args.clipId === 'string') {
    const clip = state.timelineClips.find((c) => c.id === args.clipId);
    if (!clip) throw new Error(`Clip "${args.clipId}" does not exist.`);
    const media = state.mediaItems.find((m) => m.id === clip.mediaId);
    if (!media || media.type !== 'video') throw new Error('Mirelo SFX needs a video clip.');
    const sourceLength = typeof clip.sourceOut === 'number' && typeof clip.sourceIn === 'number' ? clip.sourceOut - clip.sourceIn : clip.end - clip.start;
    return { name: media.name, url: media.url, startAt: clip.start, startOffset: Math.max(0, clip.sourceIn ?? 0), length: sourceLength > 0 ? sourceLength : undefined };
  }
  if (typeof args.mediaId === 'string') {
    const media = state.mediaItems.find((m) => m.id === args.mediaId);
    if (!media) throw new Error(`Media item "${args.mediaId}" does not exist.`);
    if (media.type !== 'video') throw new Error('Mirelo SFX needs a video.');
    return { name: media.name, url: media.url, length: media.duration };
  }
  // the MCP server turns *Path args into file:// URLs; plain paths are accepted too
  const raw = typeof args.videoUrl === 'string' ? args.videoUrl : typeof args.videoPath === 'string' ? args.videoPath : null;
  if (!raw) return null;
  const url = raw.startsWith('/') ? fileUrlOf(raw) : raw;
  return { name: url.split(/[?#]/)[0].split('/').pop() || 'video', url };
};

const clampNumber = (value: unknown, min: number, max: number): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : undefined;

/** Checked before anything is spent: a part an agent wrote wrongly must not become a different song. */
const readParts = (value: unknown): ElevenMusicPart[] | undefined => {
  if (!Array.isArray(value) || !value.length) return undefined;
  const list = (entry: unknown) => (Array.isArray(entry) ? entry.filter((word): word is string => typeof word === 'string') : []);
  return value.map((raw, index) => {
    const part = (raw ?? {}) as Record<string, unknown>;
    if (typeof part.text !== 'string' || !part.text.trim() || typeof part.seconds !== 'number') throw new Error(`Part ${index + 1} needs text and seconds.`);
    return { text: part.text, seconds: part.seconds, styles: list(part.styles), avoid: list(part.avoid) };
  });
};

const tools: StudioTool[] = [
  {
    name: 'sound_generate_voice',
    description: 'Generates speech from text with ElevenLabs or MiniMax Speech 02 HD, adds it to the Media Bin, and places it at the playhead on an available audio track with the Dialog role. Uses credits and requires confirm: true.',
    writes: true,
    cost: 'paid',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'What the voice says' },
        provider: { type: 'string', enum: ['elevenlabs', 'minimax'], description: 'Default: elevenlabs' },
        voiceId: { type: 'string', description: 'ElevenLabs: Voice ID' },
        modelId: { type: 'string', description: 'ElevenLabs: Model (default eleven_multilingual_v2)' },
        outputFormat: { type: 'string', description: 'ElevenLabs: e.g. mp3_44100_128' },
        voice: { type: 'string', description: 'MiniMax: Voice' },
        speed: { type: 'number', minimum: 0.5, maximum: 1.5, description: 'MiniMax: Speed' },
        ...PLACE_PROPS,
        confirm: CONFIRM,
      },
      required: ['text', 'confirm'],
    },
    handler: async (args, ctx) => {
      const text = str(args, 'text');
      requireConfirm(args, 'Voice generation');
      const s = getSoundAudioServices();
      const provider = args.provider === 'minimax' ? 'minimax' : 'elevenlabs';
      const item = provider === 'minimax'
        ? await s.minimaxSpeech(text, { voice: typeof args.voice === 'string' ? args.voice : undefined, speed: typeof args.speed === 'number' ? Math.min(1.5, Math.max(0.5, args.speed)) : undefined })
        : await s.elevenLabsSpeech(text, { voiceId: typeof args.voiceId === 'string' ? args.voiceId : undefined, modelId: typeof args.modelId === 'string' ? args.modelId : undefined, outputFormat: typeof args.outputFormat === 'string' ? args.outputFormat : undefined });
      return { provider, ...(await deliver(ctx, [item], args, 'dialog', provider === 'minimax' ? 'Minimax Speech 02 HD' : 'ElevenLabs Voiceover')) };
    },
  },
  {
    name: 'sound_generate_music',
    description: 'Generates music (Lyria 2 for a cue of about 30 s; Sonauto v3 for a full song; Eleven Music for 3 s to 10 min, from a prompt or in parts with lyrics; both optionally instrumental), adds it to the Media Bin, and places it on an available audio track with the Music role. Uses credits and requires confirm: true.',
    writes: true,
    cost: 'paid',
    parameters: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Style, tempo, mood, instruments' },
        provider: { type: 'string', enum: ['lyria2', 'sonauto-v3', 'eleven-music'], description: 'Default: lyria2' },
        duration: { type: 'number', minimum: 3, maximum: 600, description: 'Sonauto: about how many seconds (30-300, steps of 30). Eleven Music: 3-600 (default 60). Lyria 2 always makes about 30 s' },
        instrumental: { type: 'boolean', description: 'Sonauto and Eleven Music: no vocals (default: yes)' },
        parts: {
          type: 'array',
          description: 'Eleven Music: the song in parts, in order. Replaces duration and instrumental; the prompt becomes a style of every part.',
          items: {
            type: 'object',
            properties: {
              text: { type: 'string', description: 'Lyrics or a direction; may start with a header such as [Verse]' },
              seconds: { type: 'number', minimum: 3, maximum: 120 },
              styles: { type: 'array', items: { type: 'string' } },
              avoid: { type: 'array', items: { type: 'string' } },
            },
            required: ['text', 'seconds'],
          },
        },
        ...PLACE_PROPS,
        confirm: CONFIRM,
      },
      required: ['prompt', 'confirm'],
    },
    handler: async (args, ctx) => {
      const prompt = str(args, 'prompt');
      requireConfirm(args, 'Music generation');
      const s = getSoundAudioServices();
      const provider = args.provider === 'sonauto-v3' || args.provider === 'eleven-music' ? args.provider : 'lyria2';
      const parts = provider === 'eleven-music' ? readParts(args.parts) : undefined;
      if (provider === 'sonauto-v3' && !(await s.sonautoAvailable())) throw new Error('The Sonauto API key is missing. Add it in Settings.');
      const item = provider === 'sonauto-v3'
        ? await s.sonautoMusic(prompt, { instrumental: args.instrumental !== false, seconds: typeof args.duration === 'number' ? args.duration : undefined })
        : provider === 'eleven-music'
          ? await s.elevenMusic(prompt, parts ? { parts } : { instrumental: args.instrumental !== false, seconds: clampNumber(args.duration, 3, 600) ?? 60 })
          : await s.lyriaMusic(prompt);
      return { provider, ...(item.musicInfo ? { musicInfo: item.musicInfo } : {}), ...(await deliver(ctx, [item], args, 'music', provider === 'sonauto-v3' ? 'Sonauto v3 Music' : provider === 'eleven-music' ? 'Eleven Music' : 'Lyria 2 Music')) };
    },
  },
  {
    name: 'sound_generate_sfx',
    description: 'Generates sound effects, adds them to the Media Bin and places them on an available audio track with the Effects role. model elevenlabs: from a description (prompt), 0.5 to 30 s, needs the ElevenLabs key. model mirelo (Mirelo SFX 2.0, video to audio): sound that follows the picture of a video (clipId, mediaId, videoUrl or videoPath), 1-10 s, several variants. Uses credits and requires confirm: true.',
    writes: true,
    cost: 'paid',
    parameters: {
      type: 'object',
      properties: {
        model: { type: 'string', enum: ['elevenlabs', 'mirelo'], description: 'Default elevenlabs; mirelo when a video source is given' },
        prompt: { type: 'string', description: 'For example "whoosh, impact, rain on a tin roof" (elevenlabs: required; mirelo: optional steering)' },
        duration: { type: 'number', minimum: 0.5, maximum: 30, description: 'seconds (elevenlabs: 0.5-30, default 6; mirelo: 1-10, default the clip length or 10)' },
        loop: { type: 'boolean', description: 'elevenlabs: make a sound that can repeat without a break, for ambience (default no)' },
        clipId: { type: 'string', description: 'mirelo: video clip on the timeline' },
        mediaId: { type: 'string', description: 'mirelo: video from the Media Bin' },
        videoUrl: { type: 'string', description: 'mirelo: https, file or data URL of the video' },
        videoPath: { type: 'string', description: 'mirelo: local video path' },
        startOffset: { type: 'number', minimum: 0, description: 'mirelo: start inside the video in seconds (with clipId: the clip in point)' },
        numSamples: { type: 'number', minimum: 1, maximum: 4, description: 'mirelo: number of variants (default 2)' },
        seed: { type: 'number', minimum: 1, description: 'mirelo: optional seed' },
        placeAllCandidates: { type: 'boolean', description: 'mirelo: put every variant on its own track (default: only the first; the others go to the Media Bin)' },
        ...PLACE_PROPS,
        confirm: CONFIRM,
      },
      required: ['confirm'],
    },
    handler: async (args, ctx) => {
      // 'lyria2' is the name older callers send; a music model no longer makes the effects.
      const fromWords = args.model === 'elevenlabs' || args.model === 'lyria2';
      const video = fromWords ? null : resolveVideoSource(ctx, args);
      const model = args.model === 'mirelo' || (!fromWords && video) ? 'mirelo' : 'elevenlabs';
      if (model === 'elevenlabs') {
        const prompt = str(args, 'prompt');
        requireConfirm(args, 'SFX generation');
        const item = await getSoundAudioServices().soundEffect(prompt, { duration: typeof args.duration === 'number' ? Math.min(30, Math.max(0.5, args.duration)) : 6, ...(args.loop === true ? { loop: true } : {}) });
        return { provider: 'elevenlabs', ...(await deliver(ctx, [item], args, 'effects', 'ElevenLabs SFX')) };
      }
      if (!video) throw new Error('Mirelo SFX needs a video: give clipId, mediaId, videoUrl or videoPath.');
      requireConfirm(args, 'SFX generation (Mirelo)');
      const duration = clampNumber(args.duration, 1, 10) ?? clampNumber(video.length, 1, 10) ?? 10;
      const startOffset = clampNumber(args.startOffset, 0, Number.MAX_SAFE_INTEGER) ?? video.startOffset ?? 0;
      const items = await getSoundAudioServices().mireloSfx(video.url, {
        textPrompt: typeof args.prompt === 'string' ? args.prompt : undefined,
        startOffset, duration, numSamples: clampNumber(args.numSamples, 1, 4), seed: clampNumber(args.seed, 1, Number.MAX_SAFE_INTEGER), sourceName: video.name,
      });
      if (!items.length) throw new Error('Mirelo SFX did not return any audio.');
      const at = { ...args, start: typeof args.start === 'number' ? args.start : video.startAt };
      const label = 'Mirelo SFX 2.0';
      if (args.placeAllCandidates === true) return { provider: 'mirelo', source: video.name, startOffset, duration, ...(await deliver(ctx, items, at, 'effects', label)) };
      const first = await deliver(ctx, [items[0]], at, 'effects', label);
      const rest = items.length > 1 ? await deliver(ctx, items.slice(1), { ...at, placeOnTimeline: false }, 'effects', label) : { media: [], placed: [] };
      return { provider: 'mirelo', source: video.name, startOffset, duration, media: [...first.media, ...rest.media], placed: [...first.placed, ...rest.placed] };
    },
  },
  {
    name: 'sound_stems_separate',
    description: 'Separates audio into stems. model demucs (default): Vocals, Drums, Bass, Other. model sam-audio (Meta SAM Audio): isolates one sound by prompt (music, sfx, dialogue or a free description such as "footsteps") and also returns the rest. Source can be clipId, mediaId, Library assetId, url, or filePath. Adds results to the Media Bin and, with placeOnTimeline, to audio tracks. Uses credits and requires confirm: true.',
    writes: true,
    cost: 'paid',
    parameters: {
      type: 'object',
      properties: {
        ...SOURCE_PROPS,
        model: { type: 'string', enum: ['demucs', 'sam-audio'], description: 'Default demucs; sam-audio when a prompt is given' },
        prompt: { type: 'string', description: 'sam-audio: music, sfx, dialogue or a free description of the sound' },
        includeResidual: { type: 'boolean', description: 'sam-audio: also return the rest (everything but the prompt), default yes' },
        acceleration: { type: 'string', enum: ['fast', 'balanced', 'quality'], description: 'sam-audio: default balanced' },
        predictSpans: { type: 'boolean', description: 'sam-audio: detect the time ranges of the sound automatically (default no)' },
        rerankingCandidates: { type: 'number', minimum: 1, maximum: 7, description: 'sam-audio: candidates for reranking (default 1; more is better and costs more)' },
        ...PLACE_PROPS,
        confirm: CONFIRM,
      },
      required: ['confirm'],
    },
    handler: async (args, ctx) => {
      const source = await resolveSource(ctx, args);
      const model = args.model === 'sam-audio' || (args.model !== 'demucs' && typeof args.prompt === 'string' && args.prompt.trim()) ? 'sam-audio' : 'demucs';
      if (model === 'sam-audio') {
        const prompt = resolveSamAudioPrompt(typeof args.prompt === 'string' ? args.prompt : '');
        requireConfirm(args, 'Stem separation (SAM Audio)');
        const items = await getSoundAudioServices().samAudio(source.url, String(args.prompt), {
          includeResidual: args.includeResidual !== false,
          acceleration: args.acceleration === 'fast' || args.acceleration === 'quality' || args.acceleration === 'balanced' ? args.acceleration : undefined,
          predictSpans: typeof args.predictSpans === 'boolean' ? args.predictSpans : undefined,
          rerankingCandidates: clampNumber(args.rerankingCandidates, 1, 7),
          sourceName: source.name,
        });
        if (!items.length) throw new Error('SAM Audio did not return any track.');
        const at = { ...args, start: typeof args.start === 'number' ? args.start : source.startAt, trackId: undefined };
        const target = await deliver(ctx, [items[0]], at, samAudioRoleForPrompt(String(args.prompt)), 'SAM Audio');
        const firstStart = (target.placed[0] as { start?: number } | undefined)?.start;
        const residual = items.length > 1 ? await deliver(ctx, items.slice(1), { ...at, start: typeof firstStart === 'number' ? firstStart : at.start }, null, 'SAM Audio (residual)') : { media: [], placed: [] };
        return { source: source.name, model, prompt, media: [...target.media, ...residual.media], placed: [...target.placed, ...residual.placed] };
      }
      requireConfirm(args, 'Stem separation');
      const stems = await getSoundAudioServices().demucs(await source.payload());
      if (!stems.length) throw new Error('Demucs did not return any stems.');
      const result = await deliver(ctx, stems, { ...args, start: typeof args.start === 'number' ? args.start : source.startAt, trackId: undefined }, null, 'Demucs Stem');
      return { source: source.name, model, ...result };
    },
  },
  {
    name: 'sound_mastering_status',
    description: 'Checks the local mastering environment (Python, pyloudnorm, and related dependencies): readiness, availability, paths, version, and errors.',
    parameters: { type: 'object', properties: {} },
    handler: async () => ({ status: await getSoundAudioServices().masteringStatus() }),
  },
  {
    name: 'sound_mastering_setup',
    description: 'Set up the local mastering environment (creates a Python environment and installs packages; takes a few minutes and uses no credits).',
    writes: true,
    parameters: { type: 'object', properties: {} },
    handler: async () => ({ status: await getSoundAudioServices().masteringSetup() }),
  },
  {
    name: 'sound_mastering_run',
    description: 'Masters an audio file locally using manual mode (reference EQ match, multiband compression, stereo width, limiter, target LUFS) or spotify_auto (automatic streaming profile). Uses the same source options as sound_stems_separate; reference can use referenceClipId, referenceMediaId, or referenceUrl. Adds the 24-bit WAV result to the Media Bin and optionally the timeline. Uses no credits.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['manual', 'spotify_auto'], description: 'Default: manual' },
        ...SOURCE_PROPS,
        referenceClipId: { type: 'string', description: 'optional: reference clip' },
        referenceMediaId: { type: 'string', description: 'optional: reference media' },
        referenceUrl: { type: 'string', description: 'optional: reference URL' },
        compressionStrength: { type: 'number', minimum: 0, maximum: 10, description: 'default 5' },
        stereoWidthPercent: { type: 'number', minimum: 0, maximum: 200, description: 'default 100' },
        targetLufs: { type: 'number', minimum: -30, maximum: -6, description: 'default −14' },
        eqMatchAmount: { type: 'number', minimum: 0, maximum: 1, description: 'optional' },
        limiterCeilingDbtp: { type: 'number', minimum: -6, maximum: 0, description: 'optional' },
        lowMidCrossoverHz: { type: 'number', description: 'optional' },
        midHighCrossoverHz: { type: 'number', description: 'optional' },
        placeOnTimeline: { type: 'boolean', description: 'Place result in the timeline (default: no)' },
        trackId: PLACE_PROPS.trackId,
        start: PLACE_PROPS.start,
      },
    },
    handler: async (args, ctx) => {
      const s = getSoundAudioServices();
      const status = await s.masteringStatus();
      if (!status.ready) throw new Error(`Mastering environment not ready${status.error ? `: ${status.error}` : ''}. Run sound_mastering_setup first.`);
      const target = await resolveSource(ctx, args);
      const refArgs = { clipId: args.referenceClipId, mediaId: args.referenceMediaId, url: args.referenceUrl };
      const reference = refArgs.clipId || refArgs.mediaId || refArgs.url ? await resolveSource(ctx, refArgs) : null;
      const mode = args.mode === 'spotify_auto' ? 'spotify_auto' : 'manual';
      const n = (key: string, fallback: number, min: number, max: number) => (typeof args[key] === 'number' && Number.isFinite(args[key]) ? Math.min(max, Math.max(min, args[key] as number)) : fallback);
      const opt = (key: string) => (typeof args[key] === 'number' && Number.isFinite(args[key]) ? (args[key] as number) : undefined);
      const result = await s.masteringRun({
        provider: 'local',
        mode,
        target: { ...(await target.payload()), name: target.name },
        reference: reference ? { ...(await reference.payload()), name: reference.name } : null,
        compressionStrength: n('compressionStrength', 5, 0, 10),
        stereoWidthPercent: n('stereoWidthPercent', 100, 0, 200),
        targetLufs: n('targetLufs', -14, -30, -6),
        advanced: { eqMatchAmount: opt('eqMatchAmount'), limiterCeilingDbtp: opt('limiterCeilingDbtp'), lowMidCrossoverHz: opt('lowMidCrossoverHz'), midHighCrossoverHz: opt('midHighCrossoverHz') },
        projectPath: ctx.getState().projectPath,
      });
      const item: MediaItem = {
        id: `audio-mastering-${Date.now()}`,
        name: result.outputName,
        type: 'audio',
        url: result.url,
        source: 'generated',
        generatedBy: mode === 'spotify_auto' ? 'Spotify Auto Master' : 'Custom DSP Mastering',
        prompt: `Song: ${target.name}; Reference: ${reference?.name || 'None'}`,
        originProjectPath: ctx.getState().projectPath,
      };
      const delivered = await deliver(ctx, [item], { ...args, placeOnTimeline: args.placeOnTimeline === true }, null, item.generatedBy as string);
      return {
        mode,
        outputName: result.outputName,
        beforeLufs: result.beforeLufs, afterLufs: result.afterLufs,
        beforeTruePeakDbtp: result.beforeTruePeakDbtp, afterTruePeakDbtp: result.afterTruePeakDbtp,
        spotifyReady: result.spotifyReady ?? null,
        warnings: result.warnings ?? [],
        ...delivered,
      };
    },
  },
  {
    name: 'sound_library_list',
    description: 'Lists audio from the project Media Bin and Library recent projects: id/assetId, name, description, duration, project, and origin. Filter with query.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'optional: search words (name, description, maker, project, song tags and lyrics); every word must be found' },
        scope: { type: 'string', enum: ['project', 'library', 'all'], description: 'Default: all' },
      },
    },
    handler: async (args, ctx) => {
      const q = typeof args.query === 'string' ? args.query : '';
      const scope = args.scope === 'project' || args.scope === 'library' ? args.scope : 'all';
      const project = scope === 'library' ? [] : ctx.getState().mediaItems
        .filter((m) => m.type === 'audio' && soundMatches(m, q))
        .map((m) => ({ mediaId: m.id, name: m.name, prompt: m.prompt ?? null, duration: m.duration ?? null, generatedBy: m.generatedBy ?? null, onTimeline: ctx.getState().timelineClips.some((c) => c.mediaId === m.id) }));
      const library = scope === 'project' ? [] : (await listLibraryAudio(ctx))
        .filter((a) => a.url && soundMatches(a, q))
        .map((a) => ({ assetId: a.id, name: a.name, duration: a.duration ?? null, project: a.projectName, origin: a.origin }));
      return { project, library };
    },
  },
  {
    name: 'sound_library_add_to_timeline',
    description: 'Places project audio (mediaId) or Library audio (assetId, copied into the Media Bin) on the timeline at a specified or available audio track and start time or playhead, optionally with a stem role.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        mediaId: { type: 'string', description: 'Media item from the Media Bin' },
        assetId: { type: 'string', description: 'Audio from the library' },
        role: { type: 'string', enum: ['dialog', 'music', 'effects', 'ambience'], description: 'optional: stem role of the target track' },
        trackId: PLACE_PROPS.trackId,
        start: PLACE_PROPS.start,
      },
    },
    handler: async (args, ctx) => {
      let item: MediaItem | undefined;
      if (typeof args.mediaId === 'string') {
        item = ctx.getState().mediaItems.find((m) => m.id === args.mediaId);
        if (!item) throw new Error(`Media item "${args.mediaId}" does not exist.`);
      } else if (typeof args.assetId === 'string') {
        const asset = (await listLibraryAudio(ctx)).find((a) => a.id === args.assetId);
        if (!asset?.url) throw new Error(`Library asset "${args.assetId}" does not exist (sound_library_list).`);
        item = ctx.getState().mediaItems.find((m) => m.url === asset.url);
        if (!item) {
          item = { id: `media-lib-${Date.now().toString(36)}`, name: asset.name, type: 'audio', url: asset.url, source: 'upload', duration: asset.duration, generatedBy: asset.generatedBy, originProjectPath: null };
          ctx.actions.addMediaItem(item);
        }
      } else throw new Error('Provide mediaId or assetId.');
      if (item.type !== 'audio' && item.type !== 'video') throw new Error('This media item has no audio.');
      const role = typeof args.role === 'string' && ['dialog', 'music', 'effects', 'ambience'].includes(args.role) ? (args.role as StemRole) : null;
      return { mediaId: item.id, ...(await placeOnTimeline(ctx, item, { trackId: typeof args.trackId === 'string' ? args.trackId : undefined, start: typeof args.start === 'number' ? args.start : undefined, role })) };
    },
  },
];

export const SOUND_MEDIA_TOOLS = tools;

registerStudioToolModule({ id: 'sound-media', label: 'Sound: Generation, Stems, Mastering, Library', tools });
