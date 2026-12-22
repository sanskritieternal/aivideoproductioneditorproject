/**
 * Shared model capability vocabulary.
 *
 * A record describes what the Studio has actually wired, not everything a
 * provider may advertise. Entry-point aliases preserve the IDs already stored
 * by older projects and workspace preferences.
 */
export type ModelMediaKind = 'text' | 'image' | 'video' | 'voice' | 'music' | 'sound' | 'transcription' | 'world' | '3d';

export type ModelTask =
  | 'text-generation'
  | 'text-to-image'
  | 'image-edit'
  | 'text-to-video'
  | 'image-to-video'
  | 'video-to-video'
  | 'audio-to-video'
  | 'voice-synthesis'
  | 'music-generation'
  | 'video-to-music'
  | 'video-to-sfx'
  | 'speech-to-text'
  | 'world-generation'
  | 'object-generation';

export type ModelEntryPoint =
  | 'settings'
  | 'image-workspace'
  | 'video-workspace'
  | 'avatar-workspace'
  | 'world-workspace'
  | 'sound-workspace'
  | 'project-hub'
  | 'auto-routing'
  | 'nodes'
  | 'assistant'
  | 'edit-workspace';

export type ModelIntegrationStatus = 'integrated' | 'listed-unverified' | 'unavailable' | 'deprecated';
export type ModelVerificationStatus = 'verified' | 'live-output-verified' | 'fixture-verified' | 'not-verified';
export type ModelAvailabilityKind = 'built-in-routing' | 'provider-configuration' | 'local-setup' | 'custom-configuration';

export type ModelInputCapabilities = {
  prompt: boolean;
  image?: 'optional' | 'required';
  references?: boolean;
  mask?: boolean;
  endFrame?: boolean;
  audio?: 'optional' | 'required';
  video?: 'optional' | 'required';
};

export type ModelRoute = {
  providerId: string;
  /** The id this provider uses for the model (fal path, Replicate slug, API model name). */
  modelId: string;
  /** Plain-words note, for example "through fal". */
  note?: string;
};

export type ModelCapabilityRecord = {
  /** Stable Studio identity. Never reuse this for another provider model. */
  key: string;
  label: string;
  provider: string;
  media: ModelMediaKind;
  tasks: readonly ModelTask[];
  inputs: ModelInputCapabilities;
  status: ModelIntegrationStatus;
  verification: ModelVerificationStatus;
  availability: { kind: ModelAvailabilityKind; providerSetting?: string };
  /** Where dispatch and UI handling are intentionally wired. */
  entryPoints: readonly ModelEntryPoint[];
  /** Existing IDs used by each surface. They remain valid compatibility IDs. */
  aliases: Partial<Record<ModelEntryPoint, readonly string[]>>;
  notes?: string;
  evidence?: ModelVerificationEvidence;
  /** Other providers that serve the same model. Without it the record has one route: its own provider. */
  routes?: readonly ModelRoute[];
};

export type ModelVerificationEvidence = {
  checkedAt: string;
  entryPoint: ModelEntryPoint;
  source: string;
  artifactChecks: readonly string[];
  notes?: string;
};

export type DefaultModelOption = {
  id: string;
  label: string;
  provider: 'auto' | 'gemini' | 'fal' | 'replicate' | 'xai' | 'local' | 'custom';
};

const defaultRecord = (
  option: DefaultModelOption,
  media: 'image' | 'video',
  tasks: readonly ModelTask[],
  inputs: ModelInputCapabilities,
): ModelCapabilityRecord => ({
  key: `${option.provider}:${media}:${option.id}`,
  label: option.label,
  provider: option.provider,
  media,
  tasks,
  inputs,
  status: 'integrated',
  verification: 'not-verified',
  availability: {
    kind: option.provider === 'auto'
      ? 'built-in-routing'
      : option.provider === 'local'
        ? 'local-setup'
        : option.provider === 'custom'
          ? 'custom-configuration'
          : 'provider-configuration',
    providerSetting: option.provider === 'auto' ? undefined : option.provider,
  },
  entryPoints: ['settings', media === 'image' ? 'image-workspace' : 'video-workspace', 'project-hub'],
  aliases: {
    settings: [option.id],
    [media === 'image' ? 'image-workspace' : 'video-workspace']: [option.id],
    'project-hub': [option.id],
  },
});

export const IMAGE_DEFAULT_MODELS = [
  { id: 'gemini-pro', label: 'Gemini 3 Pro', provider: 'gemini' },
  { id: 'imagen', label: 'Nano Banana 3', provider: 'gemini' },
  { id: 'seedream-v5-pro-fal', label: 'Seedream 5 Pro', provider: 'fal' },
  { id: 'krea-2-large-fal', label: 'Krea 2 Large', provider: 'fal' },
  { id: 'ideogram-v4-fal', label: 'Ideogram 4', provider: 'fal' },
  { id: 'flux-pro', label: 'Flux 1.1 Pro', provider: 'replicate' },
  { id: 'z-image', label: 'Z-Image', provider: 'replicate' },
  { id: 'grok-image', label: 'Grok Image', provider: 'xai' },
  { id: 'flux-3-klein-local', label: 'FLUX.3 Klein (ComfyUI)', provider: 'local' },
  { id: 'qwen-image-21-local', label: 'Qwen Image 2.1 (ComfyUI)', provider: 'local' },
] as const satisfies readonly DefaultModelOption[];

export const VIDEO_DEFAULT_MODELS = [
  { id: 'custom-video', label: 'Custom self-hosted video', provider: 'custom' },
  { id: 'gemini-omni', label: 'Gemini Omni Flash', provider: 'gemini' },
  { id: 'seedance-25-t2v-fal', label: 'Seedance 2.5 Text-to-Video', provider: 'fal' },
  { id: 'seedance-25-i2v-fal', label: 'Seedance 2.5 Image-to-Video', provider: 'fal' },
  { id: 'kling-v3-pro-t2v-fal', label: 'Kling v3 Pro Text-to-Video', provider: 'fal' },
  { id: 'veo-fast', label: 'Veo 3.1 Fast (Replicate)', provider: 'replicate' },
  { id: 'ltx-23-fast', label: 'LTX 2.3 Fast (Replicate)', provider: 'replicate' },
  { id: 'grok-video', label: 'Grok Imagine Video', provider: 'xai' },
  { id: 'ltx-23-local', label: 'LTX-2.3 (ComfyUI)', provider: 'local' },
] as const satisfies readonly DefaultModelOption[];

const imageRecords = IMAGE_DEFAULT_MODELS.map((option) => defaultRecord(
  option,
  'image',
  ['text-to-image', 'image-edit'],
  { prompt: true, image: 'optional', references: true },
));

const videoRecords = VIDEO_DEFAULT_MODELS.map((option) => {
  const imageRequired = option.id === 'seedance-25-i2v-fal';
  const textOnly = option.id === 'seedance-25-t2v-fal' || option.id === 'kling-v3-pro-t2v-fal' || option.id === 'grok-video';
  const record = defaultRecord(
    option,
    'video',
    imageRequired ? ['image-to-video'] : textOnly ? ['text-to-video'] : ['text-to-video', 'image-to-video'],
    { prompt: true, ...(textOnly ? {} : { image: imageRequired ? 'required' as const : 'optional' as const }) },
  );
  return option.id === 'custom-video'
    ? { ...record, verification: 'fixture-verified' as const, notes: 'Custom JSON and VEO request, polling, download, validation and loopback behavior are fixture-tested; a configured endpoint still requires its own live-output evidence.' }
    : record;
});

export const MODEL_CAPABILITY_RECORDS: readonly ModelCapabilityRecord[] = [
  ...imageRecords,
  ...videoRecords,
];

export type ModelCatalogDeclaration = Pick<ModelCapabilityRecord, 'tasks' | 'inputs'> &
  Partial<Pick<ModelCapabilityRecord, 'status' | 'verification' | 'availability' | 'notes' | 'evidence'>>;

/**
 * Declares a live UI catalog in the shared record while returning the exact
 * options unchanged. This preserves presentation fields and saved IDs.
 */
export const defineModelCatalog = <T extends { id: string; label: string; provider?: string; providerId?: string }>(
  entryPoint: ModelEntryPoint | readonly ModelEntryPoint[],
  media: ModelMediaKind,
  options: readonly T[],
  describe: (option: T) => ModelCatalogDeclaration,
): T[] => {
  const entryPoints = Array.isArray(entryPoint) ? entryPoint : [entryPoint];
  for (const option of options) {
    const declaration = describe(option);
    const provider = option.provider || option.providerId || 'unknown';
    const existingIndex = MODEL_CAPABILITY_RECORDS.findIndex((record) =>
      Object.values(record.aliases).some((aliases) => aliases?.includes(option.id)) && record.media === media);
    if (existingIndex >= 0) {
      const existing = MODEL_CAPABILITY_RECORDS[existingIndex];
      const aliases = { ...existing.aliases };
      for (const point of entryPoints) aliases[point] = [...new Set([...(aliases[point] || []), option.id])];
      (MODEL_CAPABILITY_RECORDS as ModelCapabilityRecord[])[existingIndex] = {
        ...existing,
        entryPoints: [...new Set([...existing.entryPoints, ...entryPoints])],
        aliases,
        tasks: [...new Set([...existing.tasks, ...declaration.tasks])],
        inputs: { ...existing.inputs, ...declaration.inputs },
        status: declaration.status || existing.status,
        verification: declaration.verification || existing.verification,
        availability: declaration.availability || existing.availability,
        notes: declaration.notes || existing.notes,
        evidence: declaration.evidence || existing.evidence,
      };
      continue;
    }
    (MODEL_CAPABILITY_RECORDS as ModelCapabilityRecord[]).push({
      key: `${provider.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${media}:${option.id}`,
      label: option.label,
      provider,
      media,
      tasks: declaration.tasks,
      inputs: declaration.inputs,
      status: declaration.status || 'integrated',
      verification: declaration.verification || 'not-verified',
      availability: declaration.availability || {
        kind: provider.toLowerCase().includes('local') ? 'local-setup' : 'provider-configuration',
        providerSetting: provider,
      },
      entryPoints,
      aliases: Object.fromEntries(entryPoints.map((point) => [point, [option.id]])),
      notes: declaration.notes,
      evidence: declaration.evidence,
    });
  }
  return [...options];
};

export const describeModelStatus = (record: ModelCapabilityRecord): string => {
  if (record.status === 'unavailable') return 'Unavailable';
  if (record.status === 'deprecated') return 'Deprecated';
  if (record.verification === 'verified' || record.verification === 'live-output-verified') return 'Live output verified';
  if (record.verification === 'fixture-verified') return 'Fixture verified';
  return 'Output not yet verified';
};

export const describeModelAvailabilityRequirement = (record: ModelCapabilityRecord): string => {
  if (record.status === 'unavailable') return 'Unavailable';
  if (record.status === 'deprecated') return 'Deprecated';
  if (record.availability.kind === 'built-in-routing') return 'Built-in routing';
  if (record.availability.kind === 'local-setup') return 'Requires local setup';
  if (record.availability.kind === 'custom-configuration') return 'Requires custom API setup';
  return `Requires ${record.availability.providerSetting || record.provider} configuration`;
};

export type ModelRuntimeAvailability = 'ready' | 'needs-provider-configuration' | 'needs-local-setup' | 'unavailable';

export const describeModelRuntimeAvailability = (status: ModelRuntimeAvailability): string => ({
  ready: 'Configured / ready',
  'needs-provider-configuration': 'Provider configuration required',
  'needs-local-setup': 'Local setup required',
  unavailable: 'Unavailable',
}[status]);

export type ModelOutputGateStatus =
  | 'live-output-verified'
  | 'fixture-tested'
  | 'integrated-unverified'
  | 'blocked-provider-configuration'
  | 'blocked-local-setup'
  | 'unsupported';

export const resolveModelAvailability = (
  record: ModelCapabilityRecord,
  configuredProviders: ReadonlySet<string> = new Set(),
): ModelRuntimeAvailability => {
  if (record.status === 'unavailable' || record.status === 'deprecated') return 'unavailable';
  if (record.availability.kind === 'built-in-routing') return 'ready';
  const rawProvider = (record.availability.providerSetting || record.provider).toLowerCase();
  const provider = ({ google: 'gemini', 'google ai': 'gemini', xai: 'xai', 'x.ai': 'xai' } as Record<string, string>)[rawProvider] || rawProvider;
  if (configuredProviders.has(provider)) return 'ready';
  return record.availability.kind === 'local-setup' ? 'needs-local-setup' : 'needs-provider-configuration';
};

/** Configuration proves only that a route can be attempted; it never upgrades
 * fixture or unknown output to a live provider verification. */
export const resolveModelOutputGate = (
  record: ModelCapabilityRecord,
  configuredProviders: ReadonlySet<string> = new Set(),
): ModelOutputGateStatus => {
  if (record.status === 'unavailable' || record.status === 'deprecated') return 'unsupported';
  if (record.verification === 'verified' || record.verification === 'live-output-verified') return 'live-output-verified';
  if (record.verification === 'fixture-verified') return 'fixture-tested';
  const availability = resolveModelAvailability(record, configuredProviders);
  if (availability === 'needs-local-setup') return 'blocked-local-setup';
  if (availability === 'needs-provider-configuration') return 'blocked-provider-configuration';
  return 'integrated-unverified';
};

export const describeModelOutputGate = (status: ModelOutputGateStatus): string => ({
  'live-output-verified': 'Live output verified',
  'fixture-tested': 'Fixture tested; live output unverified',
  'integrated-unverified': 'Integrated; live output unverified',
  'blocked-provider-configuration': 'Blocked: provider configuration required',
  'blocked-local-setup': 'Blocked: local setup required',
  unsupported: 'Unsupported or deprecated',
}[status]);

export type ModelVerificationInventoryItem = Pick<ModelCapabilityRecord, 'key' | 'label' | 'provider' | 'media' | 'tasks' | 'entryPoints' | 'evidence'> & {
  runtimeAvailability: ModelRuntimeAvailability;
  runtimeAvailabilityLabel: string;
  outputGate: ModelOutputGateStatus;
  outputGateLabel: string;
};

export const buildModelVerificationInventory = (
  configuredProviders: ReadonlySet<string> = new Set(),
): ModelVerificationInventoryItem[] => MODEL_CAPABILITY_RECORDS
  .map((record) => {
    const runtimeAvailability = resolveModelAvailability(record, configuredProviders);
    const outputGate = resolveModelOutputGate(record, configuredProviders);
    return {
      key: record.key,
      label: record.label,
      provider: record.provider,
      media: record.media,
      tasks: record.tasks,
      entryPoints: record.entryPoints,
      evidence: record.evidence,
      runtimeAvailability,
      runtimeAvailabilityLabel: describeModelRuntimeAvailability(runtimeAvailability),
      outputGate,
      outputGateLabel: describeModelOutputGate(outputGate),
    };
  })
  .sort((left, right) => left.media.localeCompare(right.media) || left.provider.localeCompare(right.provider) || left.label.localeCompare(right.label));

export const summarizeModelVerificationInventory = (items: readonly ModelVerificationInventoryItem[]) => {
  const byGate = Object.fromEntries([
    'live-output-verified', 'fixture-tested', 'integrated-unverified', 'blocked-provider-configuration', 'blocked-local-setup', 'unsupported',
  ].map((gate) => [gate, items.filter((item) => item.outputGate === gate).length])) as Record<ModelOutputGateStatus, number>;
  return { total: items.length, byGate };
};

const settingsServiceRecords: ModelCapabilityRecord[] = [
  {
    key: 'gemini:text-default', label: 'Gemini text and planning', provider: 'gemini', media: 'text',
    tasks: ['text-generation'], inputs: { prompt: true }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'gemini' }, entryPoints: ['settings', 'project-hub', 'assistant'],
    aliases: { settings: ['gemini', 'gemini-api'], 'project-hub': ['gemini-api'], assistant: ['gemini'] },
  },
  {
    key: 'local:text-default', label: 'Local / OpenAI-compatible text', provider: 'local', media: 'text',
    tasks: ['text-generation'], inputs: { prompt: true }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'local-setup', providerSetting: 'local' }, entryPoints: ['settings', 'project-hub', 'assistant'],
    aliases: { settings: ['local', 'local-server'], 'project-hub': ['local-server'], assistant: ['local'] },
  },
  {
    key: 'gemini-cli:text-agent', label: 'Gemini CLI text and planning', provider: 'gemini-cli', media: 'text',
    tasks: ['text-generation'], inputs: { prompt: true }, status: 'integrated', verification: 'fixture-verified',
    availability: { kind: 'local-setup', providerSetting: 'gemini-cli' }, entryPoints: ['settings', 'project-hub', 'assistant'],
    aliases: { settings: ['gemini-cli', 'gemini-cli-agent'], 'project-hub': ['gemini-cli-agent'], assistant: ['gemini-cli'] },
    notes: 'Runs the official Gemini CLI headless in an empty folder, read-only; the CLI uses its own sign-in or API key. Checked against Gemini CLI 0.70.0 with a placeholder key: the handshake, sign-in, model list and model switch work; a real answer needs your own key.',
    evidence: {
      checkedAt: '2026-11-20', entryPoint: 'settings', source: 'future-improve/gemini-cli-agent.md',
      artifactChecks: ['ACP handshake and session', 'model list and switch', 'sign-in failure message'],
    },
  },
  {
    key: 'codex:text-agent', label: 'Codex CLI text and planning', provider: 'codex', media: 'text',
    tasks: ['text-generation'], inputs: { prompt: true }, status: 'integrated', verification: 'live-output-verified',
    availability: { kind: 'local-setup', providerSetting: 'codex' }, entryPoints: ['settings', 'project-hub', 'assistant'],
    aliases: { settings: ['codex', 'codex-agent'], 'project-hub': ['codex-agent'], assistant: ['codex'] },
    notes: 'Uses the official Codex CLI login in a bounded text-only process; it does not expose credentials to the project.',
    evidence: {
      checkedAt: '2026-11-11', entryPoint: 'project-hub', source: 'future-improve/p1-10-shared-text-provider.md',
      artifactChecks: ['real signed-in response', 'structured shot-plan validation', 'confirmation preview'],
    },
  },
  {
    key: 'elevenlabs:eleven_multilingual_v2', label: 'Eleven Multilingual v2', provider: 'elevenlabs', media: 'voice',
    tasks: ['voice-synthesis'], inputs: { prompt: true }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'elevenlabs' }, entryPoints: ['settings'],
    aliases: { settings: ['eleven_multilingual_v2'] },
  },
  {
    key: 'elevenlabs:scribe_v3', label: 'Scribe v3', provider: 'elevenlabs', media: 'transcription',
    tasks: ['speech-to-text'], inputs: { prompt: false, audio: 'required' }, status: 'integrated', verification: 'fixture-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'elevenlabs' }, entryPoints: ['settings', 'edit-workspace'],
    aliases: { settings: ['scribe_v3'], 'edit-workspace': ['scribe_v3'] },
    notes: 'Optional word-timed, speaker-aware subtitle transcription. Gemini remains available; provider errors never silently switch routes.',
  },
  {
    key: 'deepgram:nova-3', label: 'Deepgram Nova-3', provider: 'deepgram', media: 'transcription',
    tasks: ['speech-to-text'], inputs: { prompt: false, audio: 'required' }, status: 'integrated', verification: 'fixture-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'deepgram' }, entryPoints: ['settings', 'edit-workspace'],
    aliases: { settings: ['deepgram'], 'edit-workspace': ['deepgram'] },
    notes: 'Word-timed transcription with speakers for subtitles and captions. The request and the answer are fixture-tested against the documented shapes; not run with a real key yet.',
  },
  {
    key: 'local:transcription:whisper', label: 'Whisper (on this computer)', provider: 'local', media: 'transcription',
    tasks: ['speech-to-text'], inputs: { prompt: false, audio: 'required' }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'local-setup', providerSetting: 'local' }, entryPoints: ['settings', 'edit-workspace'],
    aliases: { settings: ['local-whisper'], 'edit-workspace': ['local-whisper'] },
    notes: 'Offline, free, no key. Sizes base, small and turbo are installed from the Voice page in the desktop app.',
  },
  {
    key: 'local:voice:kokoro', label: 'Kokoro voice (on this computer)', provider: 'local', media: 'voice',
    tasks: ['voice-synthesis'], inputs: { prompt: true }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'local-setup', providerSetting: 'local' }, entryPoints: ['settings'],
    aliases: { settings: ['kokoro-local'] },
    notes: 'Offline voice from the local voice engine in the desktop app (installed on the Voice page).',
  },
  {
    key: 'sarvam:bulbul-v3', label: 'Sarvam Bulbul v3', provider: 'sarvam', media: 'voice',
    tasks: ['voice-synthesis'], inputs: { prompt: true }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'sarvam' }, entryPoints: ['settings'],
    aliases: { settings: ['sarvam'] },
    notes: 'Ten Indian languages and Indian English.',
  },
  {
    key: 'replicate:minimax-voice', label: 'MiniMax voice', provider: 'minimax', media: 'voice',
    tasks: ['voice-synthesis'], inputs: { prompt: true }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'replicate' }, entryPoints: ['settings'],
    aliases: { settings: ['minimax'] },
  },
  {
    key: 'replicate:lyria2', label: 'Lyria 2', provider: 'replicate', media: 'music',
    tasks: ['music-generation'], inputs: { prompt: true }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'replicate' }, entryPoints: ['settings'],
    aliases: { settings: ['lyria2'] },
  },
  {
    key: 'sonauto:sonauto-v3', label: 'Sonauto v3', provider: 'sonauto', media: 'music',
    tasks: ['music-generation'], inputs: { prompt: true }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'sonauto' }, entryPoints: ['settings'],
    aliases: { settings: ['sonauto-v3'] },
  },
  {
    key: 'elevenlabs:music_v2_5', label: 'Eleven Music', provider: 'elevenlabs', media: 'music',
    tasks: ['music-generation'], inputs: { prompt: true }, status: 'integrated', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'elevenlabs' }, entryPoints: ['settings'],
    aliases: { settings: ['eleven-music'] },
    notes: '3 seconds to 10 minutes, from a description or in parts with lyrics. Price unknown. Not run with a real key yet.',
  },
  {
    key: 'byteplus:seedance-2-5', label: 'Seedance 2.5 (BytePlus)', provider: 'byteplus', media: 'video',
    tasks: ['text-to-video', 'image-to-video'], inputs: { prompt: true, image: 'optional', endFrame: true }, status: 'listed-unverified', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'byteplus' }, entryPoints: ['settings'],
    aliases: { settings: ['dreamina-seedance-2-5-260628'] },
    notes: 'Request builder only (byteplusModels.ts), built from BytePlus public docs, never run with a key. Price unknown. Not on Make Video yet.',
  },
  {
    key: 'byteplus:seedance-2-5-flash', label: 'Seedance 2.5 Flash (BytePlus)', provider: 'byteplus', media: 'video',
    tasks: ['text-to-video', 'image-to-video'], inputs: { prompt: true, image: 'optional', endFrame: true }, status: 'listed-unverified', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'byteplus' }, entryPoints: ['settings'],
    aliases: { settings: ['dreamina-seedance-2-5-flash-261115'] },
    notes: 'Request builder only (byteplusModels.ts), built from BytePlus public docs, never run with a key. Price unknown. Not on Make Video yet.',
  },
  {
    key: 'fal:image:recraft-vectorize', label: 'Recraft Vectorize (Convert to SVG, Standard)', provider: 'fal', media: 'image',
    tasks: ['image-edit'], inputs: { prompt: false, image: 'required' }, status: 'listed-unverified', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'fal' }, entryPoints: ['settings'],
    aliases: { settings: ['fal-ai/recraft/vectorize'] },
    notes: 'Convert to SVG, Standard choice (plan 69, APP-580): turns a PNG, JPEG or WebP picture into an SVG, from the Make Image result cards. $0.01 a picture. Sanitizer, service and dialog are built and unit-tested (convertToSvg.ts, convertToSvgClient.ts); no fal key has been used and no real call has been made (Stage 0, owner row O-85).',
  },
  {
    key: 'fal:image:unlimited-svg', label: 'Unlimited-SVG (Convert to SVG, Detailed)', provider: 'fal', media: 'image',
    tasks: ['image-edit'], inputs: { prompt: false, image: 'required' }, status: 'listed-unverified', verification: 'not-verified',
    availability: { kind: 'provider-configuration', providerSetting: 'fal' }, entryPoints: ['settings'],
    aliases: { settings: ['baidu/unlimited-svg'] },
    notes: 'Convert to SVG, Detailed choice (plan 69, APP-580): a PNG, JPEG or WebP picture to a more detailed SVG, billed by length ($0.10 per 1,000 output tokens, up to the chosen max_tokens limit), from the Make Image result cards. Sanitizer, service and dialog are built and unit-tested; no fal key has been used and no real call has been made (Stage 0, owner row O-85).',
  },
];

(MODEL_CAPABILITY_RECORDS as ModelCapabilityRecord[]).push(...settingsServiceRecords);

export const findModelCapability = (
  id: string,
  entryPoint?: ModelEntryPoint,
): ModelCapabilityRecord | undefined => MODEL_CAPABILITY_RECORDS.find((record) => {
  if (record.key === id) return true;
  const points = entryPoint ? [entryPoint] : Object.keys(record.aliases) as ModelEntryPoint[];
  return points.some((point) => record.aliases[point]?.includes(id));
});

export const getModelCapabilitiesForEntryPoint = (
  entryPoint: ModelEntryPoint,
  media?: ModelMediaKind,
): readonly ModelCapabilityRecord[] => MODEL_CAPABILITY_RECORDS.filter((record) =>
  record.entryPoints.includes(entryPoint) && (!media || record.media === media));

export const getModelAlias = (
  record: ModelCapabilityRecord,
  entryPoint: ModelEntryPoint,
): string | undefined => record.aliases[entryPoint]?.[0];

export const isModelTaskSupported = (
  id: string,
  task: ModelTask,
  entryPoint?: ModelEntryPoint,
): boolean => Boolean(findModelCapability(id, entryPoint)?.tasks.includes(task));
