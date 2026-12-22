/**
 * The key cards of Settings > AI providers, grouped by what the providers do (APP-400).
 *
 * Every provider of the registry has either a card here or a line saying why it
 * has none; `providerKeyCards.test.ts` fails when a new provider has neither.
 * Pure data (no browser), so the test can read it.
 */
import { BUILTIN_PROVIDERS, type ModelProviderRecord } from './modelProviderRegistry.ts';

export type KeyGroupId = 'general' | 'media' | 'audio' | 'world' | 'text' | 'research';

export const KEY_GROUPS: ReadonlyArray<{ id: KeyGroupId; label: string }> = [
  { id: 'general', label: 'All-round: text, images, video and voice' },
  { id: 'media', label: 'Images and video' },
  { id: 'audio', label: 'Voice, music, sound and subtitles' },
  { id: 'world', label: '3D worlds' },
  { id: 'text', label: 'Text and planning' },
  { id: 'research', label: 'Research and stock media' },
];

export type KeyCard = {
  /** Row id, also used in automation ids and by the Test key check. */
  id: string;
  /** Registry provider, for the cards that serve models. */
  providerId?: string;
  /** localStorage key the value is saved under. */
  storageKey: string;
  label: string;
  group: KeyGroupId;
  placeholder: string;
  usedFor: string;
  /** Where the provider hands out keys. */
  href: string;
  essential?: boolean;
};

export const KEY_CARDS: readonly KeyCard[] = [
  { id: 'google', providerId: 'gemini', storageKey: 'gemini_api_key', group: 'general', label: 'Google Gemini', placeholder: 'AIzaSy…', usedFor: 'Script, TTS, subtitle transcription and the AI Writer.', href: 'https://aistudio.google.com/app/apikey', essential: true },
  { id: 'fal', providerId: 'fal', storageKey: 'fal_api_key', group: 'general', label: 'fal.ai', placeholder: 'fal_…', usedFor: 'GPT Image, Seedream, Wan, Kling, Seedance and most video models.', href: 'https://fal.ai/dashboard/api-keys', essential: true },
  { id: 'replicate', providerId: 'replicate', storageKey: 'replicate_api_key', group: 'general', label: 'Replicate', placeholder: 'r8_…', usedFor: 'Flux, upscaling, Lyria music, Demucs stems and MiniMax voice.', href: 'https://replicate.com/account/api-tokens', essential: true },
  { id: 'xai', providerId: 'xai', storageKey: 'xai_api_key', group: 'general', label: 'xAI Grok', placeholder: 'xai_…', usedFor: 'Grok text, image and video.', href: 'https://console.x.ai/' },

  { id: 'runway', providerId: 'runway', storageKey: 'runway_api_key', group: 'media', label: 'Runway', placeholder: 'Runway API key', usedFor: 'Ruby: SDR video to true HDR.', href: 'https://dev.runwayml.com' },
  { id: 'ltx', providerId: 'ltx', storageKey: 'ltx_api_key', group: 'media', label: 'LTX', placeholder: 'LTX API key', usedFor: 'Color Science upscale to ACES HDR EXR.', href: 'https://console.ltx.video' },
  { id: 'higgsfield', providerId: 'higgsfield', storageKey: 'higgsfield_api_key', group: 'media', label: 'Higgsfield', placeholder: 'KEY_ID:KEY_SECRET', usedFor: 'Soul / Soul Cinema / DoP, and a second host for Kling 3, MiniMax, Wan 3, LTX 2.5, PixVerse.', href: 'https://console.higgsfield.ai' },
  { id: 'machgen', providerId: 'machgen', storageKey: 'machgen_api_key', group: 'media', label: 'MachGen', placeholder: 'MGA_<key_id>:<secret>', usedFor: 'MiniMax H3 Turbo (fast, cheap video with audio), MiniMax H3, LTX-2.3 Pro, Vidu Q3 Turbo, Wan 2.2, FLUX.2 dev, HiDream O1.', href: 'https://www.machgen.ai/profile/api-keys' },
  { id: 'byteplus', providerId: 'byteplus', storageKey: 'byteplus_api_key', group: 'media', label: 'BytePlus ModelArk', placeholder: 'BytePlus ModelArk API key', usedFor: 'Seedance 2.5 video. Saved for later: no page runs it yet, and it was never run with a real key.', href: 'https://console.byteplus.com/ark' },

  { id: 'elevenlabs', providerId: 'elevenlabs', storageKey: 'elevenlabs_api_key', group: 'audio', label: 'ElevenLabs', placeholder: 'sk-…', usedFor: 'Voiceovers and Scribe subtitle transcription.', href: 'https://elevenlabs.io/app/settings/api-keys', essential: true },
  { id: 'sarvam', providerId: 'sarvam', storageKey: 'sarvam_api_key', group: 'audio', label: 'Sarvam', placeholder: 'Sarvam API key', usedFor: 'Voices for Hindi, Gujarati, Marathi, Bengali, Tamil and other Indian languages. Not run with a real key yet.', href: 'https://dashboard.sarvam.ai/' },
  { id: 'sonauto', providerId: 'sonauto', storageKey: 'sonauto_api_key', group: 'audio', label: 'Sonauto', placeholder: 'sa_…', usedFor: 'Full-song music generation.', href: 'https://sonauto.ai/developers' },
  { id: 'sonilo', providerId: 'sonilo', storageKey: 'sonilo_api_key', group: 'audio', label: 'Sonilo', placeholder: 'sk-…', usedFor: 'Licensed music and SFX nodes in Node Space.', href: 'https://platform.sonilo.com/dashboard/api-keys' },
  { id: 'deepgram', providerId: 'deepgram', storageKey: 'deepgram_api_key', group: 'audio', label: 'Deepgram', placeholder: 'Deepgram API key', usedFor: 'Speech-to-text (Nova-3) with word times and speakers. Choose it under Subtitle transcription. Not run with a real key yet.', href: 'https://console.deepgram.com/' },

  { id: 'worldlabs', providerId: 'worldlabs', storageKey: 'worldlabs_api_key', group: 'world', label: 'World Labs', placeholder: 'WLT-…', usedFor: '3D world generation (Marble).', href: 'https://platform.worldlabs.ai/' },

  { id: 'openai-api', providerId: 'openai-api', storageKey: 'openai_api_key', group: 'text', label: 'OpenAI (API)', placeholder: 'sk-…', usedFor: 'GPT text models. Not run with a real key yet.', href: 'https://platform.openai.com/api-keys' },
  { id: 'anthropic', providerId: 'anthropic', storageKey: 'anthropic_api_key', group: 'text', label: 'Anthropic Claude', placeholder: 'sk-ant-…', usedFor: 'Claude text models through Anthropic’s OpenAI-compatible layer, so tool calling may be limited; the Claude Code agent under Agents is the full route.', href: 'https://platform.claude.com/keys/api-keys' },
  { id: 'openrouter', providerId: 'openrouter', storageKey: 'openrouter_api_key', group: 'text', label: 'OpenRouter', placeholder: 'sk-or-…', usedFor: 'One key for many text models (Llama, Gemini, Claude, GPT, DeepSeek, Qwen and more).', href: 'https://openrouter.ai/keys' },
  { id: 'deepseek', providerId: 'deepseek', storageKey: 'deepseek_api_key', group: 'text', label: 'DeepSeek', placeholder: 'sk-…', usedFor: 'DeepSeek text models.', href: 'https://platform.deepseek.com/api_keys' },
  { id: 'moonshot', providerId: 'moonshot', storageKey: 'moonshot_api_key', group: 'text', label: 'Kimi (Moonshot)', placeholder: 'sk-…', usedFor: 'Kimi text models.', href: 'https://platform.moonshot.ai/console/api-keys' },
  { id: 'zai', providerId: 'zai', storageKey: 'zai_api_key', group: 'text', label: 'GLM (Z.ai)', placeholder: 'Z.ai API key', usedFor: 'GLM text models.', href: 'https://z.ai/manage-apikey/apikey-list' },
  { id: 'dashscope', providerId: 'dashscope', storageKey: 'dashscope_api_key', group: 'text', label: 'Qwen (Alibaba DashScope)', placeholder: 'sk-…', usedFor: 'Qwen text models (international endpoint).', href: 'https://modelstudio.console.alibabacloud.com/' },
  { id: 'mistral', providerId: 'mistral', storageKey: 'mistral_api_key', group: 'text', label: 'Mistral', placeholder: 'Mistral API key', usedFor: 'Mistral text models.', href: 'https://console.mistral.ai/api-keys' },
  { id: 'minimax-api', providerId: 'minimax-api', storageKey: 'minimax_api_key', group: 'text', label: 'MiniMax (text API)', placeholder: 'MiniMax API key', usedFor: 'MiniMax text models. MiniMax voice uses the Replicate key instead.', href: 'https://platform.minimax.io/console/keys' },

  { id: 'brave', storageKey: 'brave_search_api_key', group: 'research', label: 'Brave Search', placeholder: 'BSA_…', usedFor: 'Web, news and image research for the Studio Agent.', href: 'https://api-dashboard.search.brave.com/' },
  { id: 'unsplash', storageKey: 'unsplash_access_key', group: 'research', label: 'Unsplash', placeholder: 'Unsplash Access Key', usedFor: 'Stock library search. Access Key only, never the Secret Key.', href: 'https://unsplash.com/developers' },
  { id: 'pexels', storageKey: 'pexels_api_key', group: 'research', label: 'Pexels', placeholder: 'Pexels API key', usedFor: 'Free stock video on the B-roll page. The key is free.', href: 'https://www.pexels.com/api/' },
  { id: 'pixabay', storageKey: 'pixabay_api_key', group: 'research', label: 'Pixabay', placeholder: 'Pixabay API key', usedFor: 'Free stock video on the B-roll page. The key is free: sign in at Pixabay and open the API page.', href: 'https://pixabay.com/api/docs/' },
];

/** Providers whose card is not a key field: Midjourney is a sign-in card in the "Images and video" group. */
export const SIGN_IN_CARD_PROVIDERS: readonly string[] = ['midjourney'];

const NOTES: Record<string, string> = {
  auto: 'No key: the Studio picks a model from the providers you connected.',
  minimax: 'Voice runs through Replicate, so it uses the Replicate key. (MiniMax text has its own card.)',
  mirelo: 'Sound effects that follow a video run through fal, so it uses the fal key.',
  'veo-studio': 'Set up under Custom endpoints below, in the main video connection.',
  custom: 'Set up under Custom endpoints below, in the main video connection.',
  local: 'No key: set up on the Local AI page.',
  codex: 'No key here: it uses its own sign-in, under Agents.',
  'gemini-cli': 'No key here: it uses its own sign-in, under Agents.',
};

const noteFor = (provider: ModelProviderRecord): string => {
  if (NOTES[provider.id]) return NOTES[provider.id];
  if (provider.status === 'planned') {
    const rest = (provider.notes || '').replace(/^Not wired(\.|, and)\s*/i, (_match, join: string) => (join === '.' ? '' : 'It is '));
    return `Not wired yet, so there is no key to add. ${rest}`.trim();
  }
  return '';
};

/** Every built-in provider without a card, with the reason. A provider with no reason gets an empty note, which the test refuses. */
export const providersWithoutCard = (providers: readonly ModelProviderRecord[] = BUILTIN_PROVIDERS): Array<{ id: string; label: string; note: string }> => {
  const carded = new Set([...KEY_CARDS.map((card) => card.providerId), ...SIGN_IN_CARD_PROVIDERS]);
  return providers.filter((provider) => !carded.has(provider.id)).map((provider) => ({ id: provider.id, label: provider.label, note: noteFor(provider) }));
};
