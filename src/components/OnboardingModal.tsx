import React, { useEffect, useMemo, useState } from 'react';
import { StudioAgentApprovalMode, StudioAgentControlMode, Theme, Workspace } from '../types';
import { CheckCircleIcon, LockIcon, MagicWandIcon } from './icons';
import { UIMode } from '../config/uiModes';
import { detectLocalServices, getPreferredImageModel, LOCAL_SERVICE_GUIDE, setPreferredImageModel } from '../services/localSetupService';
import type { LocalServiceStatus } from '../services/localSetupService';
import { describeKeyNeed, listReadyItems, listSetupHints, planSetupFromDetection, type DetectedSetup, type DetectedTextServer, type SetupPlan } from '../services/onboardingDetection';
import { getLocalLlmConfig, listLocalModels, localHttp, LOCAL_LLM_DEFAULT_URLS, setLocalLlmConfig } from '../services/localLlmService';
import { setPipelineTextSelection } from '../services/pipelineTextService';
import { getAiProviderDefaults, setAiProviderDefaults } from '../services/aiProviderDefaults';
import { isCustomVideoAdapterReady } from '../services/customVideoAdapter';
import { detectVeoStudioBaseUrl } from '../services/veoStudioVideo';
import { isLocalAgentConnected, listLocalAgents } from '../services/localAgentsService';

type StartupPreferences = {
  startupWorkspace: Workspace;
  autoOpenAssistant: boolean;
  studioAgentMode: StudioAgentControlMode;
  studioAgentApprovalMode: StudioAgentApprovalMode;
};

interface OnboardingModalProps {
  isOpen: boolean;
  theme: Theme;
  onSelectTheme: (theme: Theme) => void;
  startupPreferences: StartupPreferences;
  onUpdateStartupPreferences: (next: StartupPreferences) => void;
  hasAnyApiKey: boolean;
  onApiKeysChanged?: () => void;
  onOpenApiSettings: () => void;
  onOpenAssistant: () => void;
  onNavigateWorkspace: (workspace: Workspace) => void;
  /** `connected` is true when a key or something on this computer can already generate. */
  onComplete: (markCompleted: boolean, options?: { connected?: boolean }) => void;
  uiMode?: UIMode;
  onSelectUIMode?: (mode: UIMode) => void;
}

type QuickKey = { id: string; storageKey: string; label: string; placeholder: string; usedFor: string; href: string; primary?: boolean };

/** The four keys that unlock most of the app; the full list lives in Settings → Providers. */
const QUICK_KEYS: QuickKey[] = [
  { id: 'google', storageKey: 'gemini_api_key', label: 'Google Gemini', placeholder: 'AIzaSy…', usedFor: 'Script, assistant, Nano Banana, Veo and subtitle transcription. Free tier available.', href: 'https://aistudio.google.com/app/apikey', primary: true },
  { id: 'fal', storageKey: 'fal_api_key', label: 'fal.ai', placeholder: 'fal_…', usedFor: 'Most video models: Kling, Seedance, Wan, LTX, MiniMax.', href: 'https://fal.ai/dashboard/api-keys' },
  { id: 'replicate', storageKey: 'replicate_api_key', label: 'Replicate', placeholder: 'r8_…', usedFor: 'Flux, upscaling, Lyria music, stems.', href: 'https://replicate.com/account/api-tokens' },
  { id: 'elevenlabs', storageKey: 'elevenlabs_api_key', label: 'ElevenLabs', placeholder: 'sk-…', usedFor: 'Voiceovers and Scribe subtitle transcription.', href: 'https://elevenlabs.io/app/settings/api-keys' },
];

const hasStoredValue = (key: string) => {
  try { return Boolean(localStorage.getItem(key)?.trim()); } catch { return false; }
};

const isMac = () => typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent || '');

/** Any HTTP answer from VEO Studio's current port (38108) or the older one (51008) means its API engine is running. */
const probeVeoStudioRunning = async (): Promise<boolean> => (await detectVeoStudioBaseUrl()) !== null;

/** Everything first-run setup looks at, gathered in one pass. Probes are short and never throw. */
const detectSetup = async (local: LocalServiceStatus[]): Promise<DetectedSetup> => {
  const online = (id: string) => local.some((item) => item.id === id && item.online);
  const textServers = (await Promise.all((['ollama', 'lmstudio'] as const).filter(online).map(async (provider): Promise<DetectedTextServer> => {
    const baseUrl = LOCAL_LLM_DEFAULT_URLS[provider];
    const models = await listLocalModels(provider, baseUrl).catch(() => []);
    return { provider, baseUrl, models: models.map((model) => ({ id: model.id, vision: model.vision })) };
  })));
  const configured = isCustomVideoAdapterReady();
  const [veoRunning, agents] = await Promise.all([configured ? Promise.resolve(true) : probeVeoStudioRunning(), listLocalAgents()]);
  return {
    cloudKeys: { gemini: hasStoredValue('gemini_api_key'), fal: hasStoredValue('fal_api_key'), replicate: hasStoredValue('replicate_api_key'), xai: hasStoredValue('xai_api_key') },
    online: { comfyui: online('comfyui'), drawThings: online('draw-things') },
    textServers,
    veoStudio: { configured, running: veoRunning },
    agents: agents.map((agent) => ({ id: agent.id, label: agent.label, connected: isLocalAgentConnected(agent) })),
    current: {
      localTextModel: getLocalLlmConfig().model,
      providerDefaultsSaved: hasStoredValue('ai_provider_defaults_v1'),
      preferredImageModel: getPreferredImageModel(),
    },
  };
};

/** Save the plan. Only called when the user finishes setup without a key for those areas. */
const applySetupPlan = (plan: SetupPlan) => {
  if (plan.text) {
    setLocalLlmConfig({ provider: plan.text.provider, baseUrl: plan.text.baseUrl, model: plan.text.model });
    setPipelineTextSelection({ providerId: 'local-server', modelId: plan.text.model });
  }
  if (plan.imageVideoDefault || plan.text) {
    const defaults = getAiProviderDefaults();
    setAiProviderDefaults({
      ...defaults,
      ...(plan.text ? { text: 'local' as const } : {}),
      ...(plan.imageVideoDefault ? { image: plan.imageVideoDefault, video: plan.imageVideoDefault } : {}),
    });
  }
  if (plan.useDrawThings) setPreferredImageModel('draw-things');
};

const readQuickKeys = (): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const key of QUICK_KEYS) {
    try { out[key.id] = localStorage.getItem(key.storageKey) || ''; } catch { out[key.id] = ''; }
  }
  return out;
};

const THEME_OPTIONS: Array<{ id: Theme; label: string }> = [
  { id: 'dark', label: '🌑 Dark' },
  { id: 'light', label: '☀️ Light' },
];

const MODE_CARDS: Array<{
  id: UIMode;
  emoji: string;
  title: string;
  subtitle: string;
  bullets: string[];
}> = [
  {
    id: 'beginner',
    emoji: '🎬',
    title: 'Just getting started',
    subtitle: 'Simple & guided',
    bullets: [
      'Create images & videos with AI',
      'Simple timeline editor',
      'AI assistant guides you',
    ],
  },
  {
    id: 'pro',
    emoji: '⚡',
    title: "I'm a filmmaker / editor",
    subtitle: 'Full studio suite',
    bullets: [
      'All generation tools',
      'Advanced node workflows',
      'Full production pipeline',
    ],
  },
];

const BEGINNER_TOOLS: Array<{ emoji: string; label: string; description: string }> = [
  { emoji: '🖼️', label: 'Create Images', description: 'Turn text descriptions into cinematic images.' },
  { emoji: '🎥', label: 'Create Videos', description: 'Animate your images into short video clips.' },
  { emoji: '✂️', label: 'Edit Timeline', description: 'Arrange your clips and add music.' },
  { emoji: '🎵', label: 'Add Sound', description: 'Generate or upload background audio.' },
  { emoji: '📤', label: 'Export', description: 'Download your finished video.' },
];

const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  theme,
  onSelectTheme,
  startupPreferences,
  onUpdateStartupPreferences,
  hasAnyApiKey,
  onApiKeysChanged,
  onOpenApiSettings,
  onOpenAssistant,
  onNavigateWorkspace,
  onComplete,
  uiMode = 'beginner',
  onSelectUIMode,
}) => {
  const [step, setStep] = useState(0);
  const [quickKeys, setQuickKeys] = useState<Record<string, string>>(() => readQuickKeys());
  const [quickKeysSaved, setQuickKeysSaved] = useState<Record<string, boolean>>(() => {
    const initial = readQuickKeys();
    return Object.fromEntries(QUICK_KEYS.map((key) => [key.id, Boolean(initial[key.id])]));
  });
  const saveTimers = React.useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const updateQuickKey = (key: QuickKey, value: string) => {
    setQuickKeys((prev) => ({ ...prev, [key.id]: value }));
    setQuickKeysSaved((prev) => ({ ...prev, [key.id]: false }));
    clearTimeout(saveTimers.current[key.id]);
    saveTimers.current[key.id] = setTimeout(() => {
      const trimmed = value.trim();
      try {
        if (trimmed) localStorage.setItem(key.storageKey, trimmed);
        else localStorage.removeItem(key.storageKey);
      } catch { /* storage unavailable */ }
      setQuickKeysSaved((prev) => ({ ...prev, [key.id]: Boolean(trimmed) }));
      onApiKeysChanged?.();
    }, 500);
  };
  useEffect(() => () => { Object.values(saveTimers.current).forEach((timer) => clearTimeout(timer)); }, []);
  const quickKeyCount = QUICK_KEYS.filter((key) => quickKeys[key.id]?.trim()).length;
  const [localStatus, setLocalStatus] = useState<LocalServiceStatus[] | null>(null);
  const [isCheckingLocal, setIsCheckingLocal] = useState(false);
  const [preferredImageModel, setPreferredImageModelState] = useState<string | null>(() => getPreferredImageModel());
  const [detected, setDetected] = useState<DetectedSetup | null>(null);
  const [appliedLines, setAppliedLines] = useState<string[] | null>(null);
  const checkLocal = async () => {
    setIsCheckingLocal(true);
    try {
      const local = await detectLocalServices();
      setLocalStatus(local);
      setDetected(await detectSetup(local));
    } finally {
      setIsCheckingLocal(false);
    }
  };
  const localOnline = (localStatus || []).filter((item) => item.online);
  const localImagesReady = localOnline.some((item) => LOCAL_SERVICE_GUIDE.find((guide) => guide.id === item.id)?.makesImages);
  const drawThingsOnline = localOnline.some((item) => item.id === 'draw-things');
  const useDrawThingsForImages = () => {
    setPreferredImageModel('draw-things');
    setPreferredImageModelState('draw-things');
  };
  // Keys typed on this screen count at once, before the next detection pass.
  const detectedNow: DetectedSetup | null = detected && {
    ...detected,
    cloudKeys: {
      gemini: detected.cloudKeys.gemini || Boolean(quickKeys.google?.trim()),
      fal: detected.cloudKeys.fal || Boolean(quickKeys.fal?.trim()),
      replicate: detected.cloudKeys.replicate || Boolean(quickKeys.replicate?.trim()),
      xai: detected.cloudKeys.xai,
    },
  };
  const setupPlan = detectedNow ? planSetupFromDetection(detectedNow) : null;
  const readyItems = detectedNow ? listReadyItems(detectedNow) : [];
  const setupHints = detectedNow ? listSetupHints(detectedNow) : [];
  const keyNeed = detectedNow && setupPlan ? describeKeyNeed(setupPlan, detectedNow) : null;
  const connected = hasAnyApiKey || quickKeyCount > 0 || localImagesReady || readyItems.length > 0;
  const [markCompleted, setMarkCompleted] = useState(true);
  /** Save the local defaults once, when the user moves on without covering those areas by key. */
  const settleSetup = () => {
    if (!setupPlan || !setupPlan.hasChanges || appliedLines) return;
    applySetupPlan(setupPlan);
    setAppliedLines(setupPlan.lines);
    setPreferredImageModelState(getPreferredImageModel());
  };
  const finish = () => {
    settleSetup();
    onComplete(markCompleted, { connected });
  };
  const [selectedMode, setSelectedMode] = useState<UIMode>(uiMode);
  const totalSteps = 4;

  const canBack = step > 0;
  const isLast = step === totalSteps - 1;

  const stepTitle = useMemo(() => {
    switch (step) {
      case 0: return 'Your Experience';
      case 1: return 'Your Look';
      case 2: return 'Connect AI';
      case 3: return "You're Ready!";
      default: return 'Welcome';
    }
  }, [step]);

  const next = () => {
    if (step === 2) settleSetup();
    setStep((prev) => Math.min(totalSteps - 1, prev + 1));
  };
  const back = () => setStep((prev) => Math.max(0, prev - 1));

  const handleSelectMode = (mode: UIMode) => {
    setSelectedMode(mode);
    onSelectUIMode?.(mode);
  };

  // Look as soon as the welcome screen opens, so the result is there by the Connect step
  // and "Skip" can use it too.
  useEffect(() => {
    if (isOpen && localStatus === null && !isCheckingLocal) void checkLocal();
  }, [isOpen, step]);

  useEffect(() => {
    if (isOpen) {
      setStep(0);
      setAppliedLines(null);
      setSelectedMode(uiMode);
      const stored = readQuickKeys();
      setQuickKeys(stored);
      setQuickKeysSaved(Object.fromEntries(QUICK_KEYS.map((key) => [key.id, Boolean(stored[key.id])])));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="app-modal w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center gap-3 p-6 pb-0">
          <div className="p-3 rounded-xl bg-accent/10 border border-accent/30 flex-shrink-0">
            <MagicWandIcon className="w-7 h-7 text-accent" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold">Welcome to AI Video Production Editor</h2>
            <p className="text-xs app-muted mt-0.5">
              Step {step + 1} of {totalSteps} · {stepTitle}
            </p>
          </div>
          <button
            type="button"
            className="app-button app-secondary text-xs flex-shrink-0"
            onClick={finish}
          >
            Skip
          </button>
        </div>

        {/* Progress bar */}
        <div className="mx-6 mt-4 h-1 rounded-full bg-raised/60">
          <div
            className="h-full rounded-full bg-action transition-all duration-500"
            style={{ width: `${((step + 1) / totalSteps) * 100}%` }}
          />
        </div>

        <div className="p-6 pt-5">
          {/* Step 0: Mode Selection */}
          {step === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-fg-muted">
                How do you want to use this app? You can change this anytime in the header.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {MODE_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleSelectMode(card.id)}
                    className={`text-left p-5 rounded-xl border-2 transition-all duration-200 ${
                      selectedMode === card.id
                        ? 'border-accent bg-accent/15 shadow-lg shadow-indigo-500/10'
                        : 'border-line bg-card/40 hover:border-line-strong hover:bg-card/70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-3xl leading-none mt-0.5">{card.emoji}</span>
                      <div>
                        <div className="font-semibold text-fg text-sm">{card.title}</div>
                        <div className={`text-[11px] mt-0.5 ${selectedMode === card.id ? 'text-accent' : 'app-muted'}`}>
                          {card.subtitle}
                        </div>
                        <ul className="mt-2 space-y-1">
                          {card.bullets.map((bullet) => (
                            <li key={bullet} className="text-xs app-muted flex items-center gap-1.5">
                              <span className="text-accent">✓</span> {bullet}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                    {selectedMode === card.id && (
                      <div className="mt-3 text-[10px] text-accent font-semibold uppercase tracking-wider">
                        ✓ Selected
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 1: Theme */}
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-fg-muted">Pick a visual style for your studio. You can change it anytime.</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {THEME_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onSelectTheme(option.id)}
                    className={`p-3 rounded-xl border-2 text-sm font-medium transition-all ${
                      theme === option.id
                        ? 'border-accent bg-accent/15 text-fg'
                        : 'border-line bg-card/40 text-fg-muted hover:border-line-strong hover:text-fg'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: API Key */}
          {step === 2 && (
            <div className="space-y-4">
              <p className="text-sm">
                This app uses AI models to write, and to make images and video. They can run on this computer, or in the cloud with an API key.
              </p>

              <div className="app-card p-3 onboard-ready" aria-live="polite">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm">Already on this computer</strong>
                  <button type="button" className="text-xs app-muted hover:text-fg underline underline-offset-2" onClick={() => void checkLocal()} disabled={isCheckingLocal}>
                    {isCheckingLocal ? 'Looking…' : 'Look again'}
                  </button>
                </div>
                {!detectedNow && <p className="pk-hint mt-2">Looking for local models, VEO Studio and signed-in agents…</p>}
                {detectedNow && readyItems.length === 0 && setupHints.length === 0 && (
                  <p className="pk-hint mt-2">Nothing found yet. That is fine: add a key below, or start one of the local apps listed further down and look again.</p>
                )}
                {readyItems.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {readyItems.map((item) => (
                      <li key={item.id} className="flex items-start gap-2 text-xs">
                        <span className="pk-chip pk-chip--ok flex-shrink-0"><CheckCircleIcon className="w-3 h-3" />ready</span>
                        <span><strong>{item.label}</strong> <span className="app-muted">{item.detail}</span></span>
                      </li>
                    ))}
                  </ul>
                )}
                {setupHints.map((hint) => (
                  <p key={hint.id} className="pk-hint mt-2">
                    {hint.text}{' '}
                    {hint.opensSettings && (
                      <button type="button" className="underline underline-offset-2 hover:text-fg" onClick={onOpenApiSettings}>Open Settings</button>
                    )}
                  </p>
                ))}
                {setupPlan && readyItems.length > 0 && (
                  <div className="mt-3 pt-2 border-t border-line/60">
                    <p className="text-[11px] font-semibold app-muted uppercase tracking-wider">
                      {appliedLines ? 'Set up for you' : 'The editor will start with'}
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {(appliedLines || setupPlan.lines).map((line) => <li key={line} className="text-xs">{line}</li>)}
                    </ul>
                    <p className="pk-hint mt-1">You can change any of this later in Settings and Local AI.</p>
                  </div>
                )}
              </div>

              {keyNeed && <p className={`text-xs ${keyNeed.required ? 'text-warn' : 'app-muted'}`}>{keyNeed.text}</p>}

              <div className="onboard-keys">
                {QUICK_KEYS.map((key) => {
                  const value = quickKeys[key.id] || '';
                  const has = value.trim().length > 0;
                  return (
                    <div key={key.id} className={`settings-provider ${has ? 'settings-provider--on' : ''}`}>
                      <div className="settings-provider__head">
                        <div className="settings-provider__name">
                          <span className={`settings-provider__dot ${has ? 'settings-provider__dot--on' : ''}`} aria-hidden="true" />
                          <strong>{key.label}</strong>
                          {key.primary && !has && <span className="pk-chip pk-chip--accent">{keyNeed && !keyNeed.required ? 'optional · free tier' : 'start here · free'}</span>}
                          {has && quickKeysSaved[key.id] && <span className="pk-chip pk-chip--ok"><CheckCircleIcon className="w-3 h-3" />saved</span>}
                        </div>
                        <a className="settings-provider__link" href={key.href} target="_blank" rel="noreferrer">Get a key ↗</a>
                      </div>
                      <label className="settings-provider__field">
                        <LockIcon className="w-3.5 h-3.5" />
                        <input
                          type="password"
                          value={value}
                          onChange={(event) => updateQuickKey(key, event.target.value)}
                          placeholder={key.placeholder}
                          aria-label={`${key.label} API key`}
                          autoComplete="off"
                          spellCheck={false}
                        />
                      </label>
                      <p className="pk-hint">{key.usedFor}</p>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className={`text-xs font-medium ${connected ? 'text-success' : 'text-warn'}`}>
                  {connected
                    ? `✓ ${quickKeyCount > 0 ? `${quickKeyCount} of ${QUICK_KEYS.length} keys connected` : readyItems.length > 0 || localImagesReady ? 'Ready without a key' : 'Connected'}. Keys stay on this computer.`
                    : '○ No key yet. Paste one, or run models on this computer (see below). Keys stay on this computer.'}
                </span>
                <button type="button" className="text-xs app-muted hover:text-fg underline underline-offset-2" onClick={onOpenApiSettings}>
                  All providers →
                </button>
              </div>

              <details className="app-card p-3" open={localOnline.length > 0 || undefined}>
                <summary className="cursor-pointer text-sm font-semibold flex items-center justify-between gap-2">
                  <span>Free on this computer, no key needed</span>
                  <span className="text-[11px] font-normal app-muted">
                    {isCheckingLocal ? 'Looking…' : localStatus ? `${localOnline.length} running` : ''}
                  </span>
                </summary>
                <div className="mt-3 space-y-2">
                  {LOCAL_SERVICE_GUIDE.map((guide) => {
                    const status = localStatus?.find((item) => item.id === guide.id);
                    // Draw Things only exists for Apple silicon.
                    if (guide.id === 'draw-things' && !status?.online && !isMac()) return null;
                    return (
                      <div key={guide.id} className={`settings-provider ${status?.online ? 'settings-provider--on' : ''}`}>
                        <div className="settings-provider__head">
                          <div className="settings-provider__name">
                            <span className={`settings-provider__dot ${status?.online ? 'settings-provider__dot--on' : ''}`} aria-hidden="true" />
                            <strong>{guide.label}</strong>
                            {status?.online && <span className="pk-chip pk-chip--ok"><CheckCircleIcon className="w-3 h-3" />running{status.detail ? ` · ${status.detail}` : ''}</span>}
                          </div>
                          {!status?.online && <a className="settings-provider__link" href={guide.href} target="_blank" rel="noreferrer">Get it ↗</a>}
                        </div>
                        <p className="pk-hint">{guide.usedFor}</p>
                        {!status?.online && <p className="pk-hint">{guide.setup}</p>}
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                    <button type="button" className="text-xs app-muted hover:text-fg underline underline-offset-2" onClick={() => void checkLocal()} disabled={isCheckingLocal}>
                      {isCheckingLocal ? 'Checking…' : 'Check again'}
                    </button>
                    {drawThingsOnline && (
                      preferredImageModel === 'draw-things'
                        ? <span className="text-xs text-success">✓ New projects make images with Draw Things</span>
                        : (
                          <button type="button" className="app-button app-secondary text-xs" onClick={useDrawThingsForImages}>
                            Use Draw Things for images
                          </button>
                        )
                    )}
                  </div>
                  <p className="text-[11px] app-muted">Local models also appear in every model picker under “Local”. Settings live in Local AI.</p>
                </div>
              </details>

              {selectedMode === 'pro' && (
                <div className="app-card p-3">
                  <p className="text-xs app-muted">
                    <strong className="text-fg-muted">Pro tip:</strong> Higgsfield, Midjourney (your own account) and local Claude Code / Codex agents connect in Settings → Providers and Agents.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Step 3: Ready */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="text-center py-2">
                <div className="text-5xl mb-3">🚀</div>
                <h3 className="text-lg font-bold text-fg">You're all set!</h3>
                <p className="text-sm app-muted mt-1">
                  {selectedMode === 'beginner'
                    ? 'Here\'s what you can do in Simple Mode:'
                    : 'Here\'s a quick overview of the studio:'}
                </p>
              </div>

              {selectedMode === 'beginner' ? (
                <div className="grid grid-cols-1 gap-2">
                  {BEGINNER_TOOLS.map((tool) => (
                    <div key={tool.label} className="app-card p-3 flex items-center gap-3">
                      <span className="text-xl">{tool.emoji}</span>
                      <div>
                        <div className="text-sm font-semibold text-fg">{tool.label}</div>
                        <div className="text-xs app-muted">{tool.description}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="app-card p-4">
                  <ul className="text-xs text-fg-muted space-y-1.5">
                    <li>🖼️ <strong>Image Gen</strong> — Generate concept art and storyboard shots</li>
                    <li>🎥 <strong>Video Gen</strong> — Animate images into full clips</li>
                    <li>🗂️ <strong>Project Hub</strong> — Manage scripts, storyboards, concepts</li>
                    <li>✂️ <strong>Edit Timeline</strong> — Arrange clips and add music</li>
                    <li>🤖 <strong>Assistant</strong> — Ask for help or run full workflows</li>
                  </ul>
                </div>
              )}

              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  className="px-4 py-2 bg-action hover:brightness-110 text-white text-xs font-semibold rounded-lg transition-colors"
                  onClick={onOpenAssistant}
                >
                  Open Assistant
                </button>
                <button
                  type="button"
                  className="app-button app-secondary text-xs"
                  onClick={onOpenApiSettings}
                >
                  Open Settings
                </button>
              </div>

              <div className="app-card p-3">
                <p className="text-xs">
                  <strong>Optional: let Claude Code, Codex or another MCP client drive the editor.</strong>{' '}
                  <span className="app-muted">The setup details and a connection test are in Settings, under Claude &amp; Codex.</span>{' '}
                  <button type="button" className="underline underline-offset-2 hover:text-fg" onClick={onOpenApiSettings}>Open Settings</button>
                </p>
              </div>

              <label className="text-xs text-fg-muted flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markCompleted}
                  onChange={(event) => setMarkCompleted(event.target.checked)}
                  className="rounded"
                />
                Don&apos;t show this again
              </label>
            </div>
          )}

          {/* Navigation */}
          <div className="mt-6 flex items-center justify-between">
            <button
              type="button"
              className="app-button app-secondary text-xs"
              onClick={back}
              disabled={!canBack}
            >
              ← Back
            </button>
            {isLast ? (
              <button
                type="button"
                className="px-5 py-2 bg-action hover:brightness-110 text-white text-xs font-bold rounded-lg transition-colors"
                onClick={finish}
              >
                Start Creating →
              </button>
            ) : (
              <button
                type="button"
                className="px-5 py-2 bg-action hover:brightness-110 text-white text-xs font-bold rounded-lg transition-colors"
                onClick={next}
              >
                Next →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnboardingModal;
