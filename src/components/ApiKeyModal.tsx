
import { recordShortcut, shortcutText } from '../utils/platformKeys';
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff } from 'lucide-react';
import { recordKeyCheckEvidence } from '../services/keyCheckEvidence';
import { checkApiKey, createKeyCheckTickets, keyCheckProviderForRow, type KeyCheckResult } from '../services/apiKeyCheck';
import { LockIcon, CheckCircleIcon, KeyboardIcon, SettingsIcon, FolderIcon, SparklesIcon, InfoIcon, BrainCircuitIcon } from './icons';
import { PublishingAccountsSection } from './PublishingAccountsSection';
import { TrendSourcesSection } from './TrendSourcesSection';
import { ShortcutAction, ShortcutMap, StudioAgentApprovalMode, StudioAgentControlMode, Workspace } from '../types';
import { DEFAULT_SHORTCUTS, SHORTCUT_DEFINITIONS } from '../utils/shortcuts';
import { clearCloudAuth, getCloudAuth, getCloudClientId, setCloudClientId, startCloudOAuth } from '../services/cloudAuthService';
import { getGoogleModelProvider, setGoogleModelProvider, GoogleModelProvider } from '../services/googleModelProvider';
import { MUSIC_KEY_PROVIDER, getAiProviderDefaults, getAiModelDefaults, setAiProviderDefaults, setAiModelDefaults, type AiProviderDefaults, type AiModelDefaults } from '../services/aiProviderDefaults';
import { getAppWideProviderPreference, PREFERRED_WORKFLOWS, resolveAppWideProvider, setAppWideProviderPreference, type AppWideProviderPreference, type PreferredWorkflow } from '../services/appWidePreferredProvider';
import { ModelsPanel } from './ModelsPanel';
import { ModelPicker } from './ModelPicker';
import { buildModelVerificationInventory, describeModelStatus, findModelCapability, summarizeModelVerificationInventory } from '../services/modelCapabilityRegistry';
import { getLocalLlmConfig, setLocalLlmConfig } from '../services/localLlmService';
import { getCustomVideoAdapterConfig, setCustomVideoAdapterConfig, validateCustomVideoAdapterConfig } from '../services/customVideoAdapter';
import { CUSTOM_ENDPOINT_PREFIX, endpointMedia, listEndpointChoices, readEndpoints } from '../services/customEndpoints';
import { attentionLines, buildAiReadiness, type SettingsTab } from '../services/aiReadiness';
import { VOICE_DEFAULT_CHOICES } from '../services/voiceDefaults';
import { AiProvidersOverview } from './AiProvidersOverview';
import { getModelProvider, getProvidersWithSavedKey } from '../services/modelProviderRegistry';
import { CustomEndpointsSection } from './CustomEndpointsSection';
import { ProviderModelFetch } from './ProviderModelFetch';
import { KEY_CARDS, KEY_GROUPS, providersWithoutCard, type KeyCard } from '../services/providerKeyCards';
import { MainVideoConnection } from './MainVideoConnection';
import { connectMidjourney, disconnectMidjourney, getMidjourneyConcurrency, getMidjourneyStatus, isMidjourneyAgentAvailable, onMidjourneyEvent, setMidjourneyConcurrency, toggleMidjourneyWindow, type MidjourneyStatus } from '../services/midjourneyAgentService';
import { AgentSafetyPanel } from './AgentSafetyPanel';
import { isLocalAgentConnected, isLocalAgentsAvailable, listLocalAgents, openLocalAgentLogin, stopLocalAgent, type LocalAgentInfo } from '../services/localAgentsService';
import {
    PIPELINE_TEXT_PROVIDERS,
    describePipelineTextSelection,
    getPipelineTextAvailability,
    getPipelineTextSelection,
    setPipelineTextSelection,
    type PipelineTextSelection,
} from '../services/pipelineTextService';
import { getPictureCheckProvider, PICTURE_CHECK_PROVIDERS, setPictureCheckProvider, type PictureCheckProvider } from '../services/pictureCheckProvider';
import StudioConnectPanel from './StudioConnectPanel';
import { LocalAiSections } from './LocalAiSections';
import SplashSettingsSection from '../splash/SplashSettingsSection';
import Library3dSettingsSection from '../setdesign/libraries/Library3dSettingsSection';
import { getVideoProviderPreference, setVideoProviderPreference, type VideoProviderPreference } from '../services/higgsfieldService';
import { getTranscriptionProvider, setTranscriptionProvider, type TranscriptionProvider } from '../services/transcriptionService';

type AiProvidersTab = SettingsTab;

export type SettingsSection = 'providers' | 'libraries3d' | 'local' | 'agents' | 'cloud' | 'publishing' | 'trends' | 'shortcuts' | 'startup' | 'autosave';

type AutosaveSettings = {
    enabled: boolean;
    debounceMs: number;
    minIntervalMs: number;
    recoverOnCrash: boolean;
};

type StartupPreferences = {
    startupWorkspace: Workspace;
    autoOpenAssistant: boolean;
    studioAgentMode: StudioAgentControlMode;
    studioAgentApprovalMode: StudioAgentApprovalMode;
};

interface ApiKeyModalProps {
    /** Open on this section instead of AI providers (the Local AI entry of the sidebar opens On this computer). */
    initialSection?: SettingsSection;
    onKeySelected: () => void;
    onClose?: () => void;
    /** Show Settings as a page in the main area instead of a popup. */
    page?: boolean;
    shortcuts?: ShortcutMap;
    onUpdateShortcuts?: (shortcuts: ShortcutMap) => void;
    autosaveSettings?: AutosaveSettings;
    onUpdateAutosaveSettings?: (settings: AutosaveSettings) => void;
    startupPreferences?: StartupPreferences;
    onUpdateStartupPreferences?: (settings: StartupPreferences) => void;
    onRestartOnboarding?: () => void;
}

const GEMINI_KEY = 'gemini_api_key';

const readStoredKeys = (): Record<string, string> => Object.fromEntries(KEY_CARDS.map((card) => [card.storageKey, window.localStorage.getItem(card.storageKey) || '']));

/** Opt-in: keep provider keys out of the page. The page gets a placeholder and the desktop app adds the key to requests (needs a restart). */
const ManagedKeysToggle: React.FC = () => {
    const secrets = typeof window !== 'undefined' ? window.electron?.secrets : undefined;
    const [info, setInfo] = useState<{ enabled: boolean; requested: boolean } | null>(null);
    const [saved, setSaved] = useState(false);
    useEffect(() => { void secrets?.managedInfo?.().then(setInfo).catch(() => setInfo(null)); }, [secrets]);
    if (!secrets?.managedInfo || !secrets.setManaged || !info) return null;
    return (
        <label data-automation-id="settings.managedKeys" style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', textAlign: 'left', cursor: 'pointer' }}>
            <input
                type="checkbox"
                checked={info.requested}
                onChange={(event) => { const enabled = event.target.checked; void secrets.setManaged!(enabled).then((result) => { if (!result.ok) return; setInfo({ ...info, requested: enabled }); setSaved(true); }); }}
            />
            <span>
                Keep provider keys out of the page (experimental)
                <span className="pk-hint" style={{ display: 'block' }}>
                    The page only sees a placeholder; the desktop app adds the real key to requests for that provider's own addresses, so a script in the page cannot read it or send it elsewhere.
                    {info.requested !== info.enabled || saved ? ' Restart the editor to apply.' : info.enabled ? ' On.' : ''} If a provider stops working with this on, turn it off.
                </span>
            </span>
        </label>
    );
};

const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
    onKeySelected,
    onClose,
    page = false,
    initialSection,
    shortcuts,
    onUpdateShortcuts,
    autosaveSettings,
    onUpdateAutosaveSettings,
    startupPreferences,
    onUpdateStartupPreferences,
    onRestartOnboarding,
}) => {
    const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
    const toggleRevealed = (id: string) => setRevealedKeys((current) => ({ ...current, [id]: !current[id] }));
    const [keyChecks, setKeyChecks] = useState<Record<string, { busy?: boolean; result?: KeyCheckResult }>>({});
    const keyCheckTickets = useRef(createKeyCheckTickets()).current;
    const clearKeyCheck = (id: string) => { keyCheckTickets.cancel(id); setKeyChecks((current) => (current[id] ? { ...current, [id]: {} } : current)); };
    const runKeyCheck = async (id: string, value: string) => {
        const provider = keyCheckProviderForRow(id);
        if (!provider) return;
        const stillWanted = keyCheckTickets.begin(id);
        setKeyChecks((current) => ({ ...current, [id]: { busy: true } }));
        const result = await checkApiKey(provider, value);
        void recordKeyCheckEvidence(provider, result); // free key tests only; the key itself is never recorded
        if (!stillWanted()) return;
        setKeyChecks((current) => ({ ...current, [id]: { result } }));
    };
    const [googleProvider, setGoogleProvider] = useState<GoogleModelProvider>('gemini');
    const [aiDefaults, setAiDefaults] = useState<AiProviderDefaults>(() => ({ ...getAiProviderDefaults(), text: getLocalLlmConfig().textProvider }));
    const [aiModels, setAiModels] = useState<AiModelDefaults>(() => getAiModelDefaults());
    const [preferredProvider, setPreferredProvider] = useState<AppWideProviderPreference>(() => getAppWideProviderPreference());
    const [transcriptionProvider, setTranscriptionProviderState] = useState<TranscriptionProvider>(() => getTranscriptionProvider());
    const [pipelineTextSelection, setPipelineTextSelectionState] = useState<PipelineTextSelection>(() => getPipelineTextSelection());
    const [pictureCheckProvider, setPictureCheckProviderState] = useState<PictureCheckProvider>(() => getPictureCheckProvider());
    const [customVideo, setCustomVideo] = useState(() => getCustomVideoAdapterConfig());
    const [customVideoDurationInput, setCustomVideoDurationInput] = useState(() => getCustomVideoAdapterConfig().durationOptions?.join(', ') || '');
    const [, setEndpointRevision] = useState(0);
    const [keys, setKeys] = useState<Record<string, string>>(() => readStoredKeys());
    /** Storage keys whose value on screen is the saved one. */
    const [savedKeys, setSavedKeys] = useState<ReadonlySet<string>>(() => new Set(Object.entries(readStoredKeys()).filter(([, value]) => value).map(([name]) => name)));
    const googleKey = keys[GEMINI_KEY] || '';
    const elevenLabsKey = keys.elevenlabs_api_key || '';
    const [videoProvider, setVideoProvider] = useState<VideoProviderPreference>(() => getVideoProviderPreference());
    const [dropboxClientId, setDropboxClientId] = useState('');
    const [googleDriveClientId, setGoogleDriveClientId] = useState('');
    const [error, setError] = useState('');
    const [cloudError, setCloudError] = useState('');
    const [dropboxSaved, setDropboxSaved] = useState(false);
    const [googleDriveSaved, setGoogleDriveSaved] = useState(false);
    const [dropboxConnected, setDropboxConnected] = useState(false);
    const [googleDriveConnected, setGoogleDriveConnected] = useState(false);

    useEffect(() => {
        const storedDropboxClient = getCloudClientId('dropbox');
        const storedGoogleDriveClient = getCloudClientId('google-drive');

        setGoogleProvider(getGoogleModelProvider());
        if (storedDropboxClient) {
            setDropboxClientId(storedDropboxClient);
            setDropboxSaved(true);
        }
        if (storedGoogleDriveClient) {
            setGoogleDriveClientId(storedGoogleDriveClient);
            setGoogleDriveSaved(true);
        }

        setDropboxConnected(!!getCloudAuth('dropbox'));
        setGoogleDriveConnected(!!getCloudAuth('google-drive'));
    }, []);

    const shortcutValues = shortcuts || DEFAULT_SHORTCUTS;
    const autosaveValues = autosaveSettings || {
        enabled: true,
        debounceMs: 20000,
        minIntervalMs: 60000,
        recoverOnCrash: true,
    };
    const startupValues = startupPreferences || {
        startupWorkspace: 'PROJECT' as Workspace,
        autoOpenAssistant: false,
        studioAgentMode: 'agent' as StudioAgentControlMode,
        studioAgentApprovalMode: 'important_only' as StudioAgentApprovalMode,
    };

    const handleShortcutChange = (action: ShortcutAction, value: string) => {
        if (!onUpdateShortcuts) return;
        onUpdateShortcuts({
            ...shortcutValues,
            [action]: value.trim(),
        });
    };

    const handleResetShortcuts = () => {
        if (!onUpdateShortcuts) return;
        onUpdateShortcuts({ ...DEFAULT_SHORTCUTS });
    };

    const updateAutosaveSettings = (patch: Partial<AutosaveSettings>) => {
        if (!onUpdateAutosaveSettings) return;
        onUpdateAutosaveSettings({
            ...autosaveValues,
            ...patch,
        });
    };

    const updateStartupPreferences = (patch: Partial<StartupPreferences>) => {
        if (!onUpdateStartupPreferences) return;
        onUpdateStartupPreferences({
            ...startupValues,
            ...patch,
        });
    };

    const handleConnect = async (provider: 'dropbox' | 'google-drive') => {
        try {
            setCloudError('');
            if (provider === 'dropbox' && dropboxClientId.trim()) {
                setCloudClientId('dropbox', dropboxClientId.trim());
            }
            if (provider === 'google-drive' && googleDriveClientId.trim()) {
                setCloudClientId('google-drive', googleDriveClientId.trim());
            }
            await startCloudOAuth(provider);
        } catch (e) {
            const msg = e instanceof Error ? e.message : 'OAuth failed.';
            setCloudError(msg);
        }
    };

    const handleDisconnect = (provider: 'dropbox' | 'google-drive') => {
        clearCloudAuth(provider);
        if (provider === 'dropbox') {
            setDropboxConnected(false);
        } else {
            setGoogleDriveConnected(false);
        }
    };

    /** Saves the main video connection. Returns why it could not, or null. */
    const saveMainVideo = (requireComplete: boolean): string | null => {
        try {
            const customVideoToSave = {
                ...customVideo,
                durationOptions: customVideoDurationInput.trim()
                    ? customVideoDurationInput.split(',').map((value) => Number(value.trim()))
                    : undefined,
            };
            validateCustomVideoAdapterConfig(customVideoToSave, requireComplete);
            setCustomVideoAdapterConfig(customVideoToSave);
            return null;
        } catch (cause) {
            return cause instanceof Error ? cause.message : 'Invalid custom video configuration.';
        }
    };

    const handleSaveKey = () => {
        setError('');
        setCloudError('');

        // The main video connection must be complete only when "custom" video would really use it, not an added endpoint.
        const usesMainVideo = aiDefaults.video === 'custom' && (aiModels.video === 'custom-video' || (!aiModels.video && listEndpointChoices('video').length === 0));
        const videoProblem = saveMainVideo(usesMainVideo);
        if (videoProblem) {
            setError(videoProblem);
            return;
        }

        for (const card of KEY_CARDS) {
            const value = (keys[card.storageKey] || '').trim();
            if (value) localStorage.setItem(card.storageKey, value); else localStorage.removeItem(card.storageKey);
        }
        setSavedKeys(new Set(KEY_CARDS.filter((card) => (keys[card.storageKey] || '').trim()).map((card) => card.storageKey)));

        setGoogleModelProvider(googleProvider);
        setAppWideProviderPreference(preferredProvider);
        setAiProviderDefaults(aiDefaults);
        setAiModelDefaults(aiModels);
        setTranscriptionProvider(transcriptionProvider);

        setVideoProviderPreference(videoProvider);

        if (dropboxClientId.trim()) {
            setCloudClientId('dropbox', dropboxClientId.trim());
            setDropboxSaved(true);
        } else {
            setCloudClientId('dropbox', '');
            setDropboxSaved(false);
        }

        if (googleDriveClientId.trim()) {
            setCloudClientId('google-drive', googleDriveClientId.trim());
            setGoogleDriveSaved(true);
        } else {
            setCloudClientId('google-drive', '');
            setGoogleDriveSaved(false);
        }

        onKeySelected();
    };

    const [section, setSection] = useState<SettingsSection>(initialSection || 'providers');
    // On the page, the sidebar of the app offers a slot for the list of sections; when it is there the list is drawn in it, so there is one sidebar and not two.
    const [navSlot, setNavSlot] = useState<HTMLElement | null>(() => (page && typeof document !== 'undefined' ? document.getElementById('settings-nav-slot') : null));
    useEffect(() => {
        if (!page) return undefined;
        const find = () => setNavSlot(document.getElementById('settings-nav-slot'));
        find();
        const timer = window.setInterval(find, 400);
        return () => window.clearInterval(timer);
    }, [page]);
    const [agentsTab, setAgentsTab] = useState<'inside' | 'outside'>('inside');
    const [aiTab, setAiTab] = useState<AiProvidersTab>('overview');
    const [showAllProviders, setShowAllProviders] = useState(false);
    const [mjStatus, setMjStatus] = useState<MidjourneyStatus>({ available: isMidjourneyAgentAvailable(), connected: false });
    const [mjConcurrency, setMjConcurrency] = useState<number>(() => getMidjourneyConcurrency());
    const [mjBusy, setMjBusy] = useState<'connect' | 'disconnect' | null>(null);
    const [mjWindowOpen, setMjWindowOpen] = useState(false);
    const [localAgents, setLocalAgents] = useState<LocalAgentInfo[]>([]);
    const refreshLocalAgents = () => { if (isLocalAgentsAvailable()) listLocalAgents().then(setLocalAgents); };
    useEffect(() => { refreshLocalAgents(); }, []);
    useEffect(() => {
        if (!isMidjourneyAgentAvailable()) return;
        let cancelled = false;
        getMidjourneyStatus().then((next) => { if (!cancelled) setMjStatus(next); });
        const off = onMidjourneyEvent((event) => {
            if (event.type === 'status') setMjStatus((prev) => ({ ...prev, available: true, connected: Boolean(event.connected) }));
            if (event.type === 'window') setMjWindowOpen(Boolean(event.visible));
        });
        return () => { cancelled = true; off(); };
    }, []);
    const handleMidjourneyConnect = async () => {
        setMjBusy('connect');
        try { setMjStatus(await connectMidjourney()); } finally { setMjBusy(null); }
    };
    const handleMidjourneyDisconnect = async () => {
        setMjBusy('disconnect');
        try { setMjStatus(await disconnectMidjourney()); } finally { setMjBusy(null); }
    };

    type ProviderRow = KeyCard & { value: string; saved: boolean };
    const providers: ProviderRow[] = KEY_CARDS.map((card) => ({ ...card, value: keys[card.storageKey] || '', saved: savedKeys.has(card.storageKey) }));
    const setKey = (storageKey: string, value: string) => {
        setKeys((current) => ({ ...current, [storageKey]: value }));
        setSavedKeys((current) => { const next = new Set(current); next.delete(storageKey); return next; });
    };
    // Keys saved, plus Claude Code / Codex when their sign-in is found: both are ways to reach a model.
    const connectedCount = providers.filter((row) => row.value.trim()).length + localAgents.filter(isLocalAgentConnected).length;
    const providerTotal = providers.length + localAgents.length;
    const essentialMissing = providers.filter((row) => row.essential && !row.value.trim()).length;
    const configuredCapabilityProviders = new Set([
        ...providers.filter((row) => row.saved && row.value.trim() && row.providerId).map((row) => row.providerId!),
        // Some records name this provider with a space.
        savedKeys.has('worldlabs_api_key') && 'world labs',
        customVideo.authValue?.trim() && customVideo.protocol === 'veo-studio' && 'veo studio',
        localAgents.some((agent) => agent.id === 'codex' && agent.installed) && 'codex',
        localAgents.some((agent) => agent.id === 'gemini-cli' && agent.installed) && 'gemini-cli',
        ...[...getProvidersWithSavedKey()].filter((id) => id.startsWith(CUSTOM_ENDPOINT_PREFIX)),
    ].filter(Boolean) as string[]);
    const capabilityInventorySummary = summarizeModelVerificationInventory(buildModelVerificationInventory(configuredCapabilityProviders));
    // The Overview tab (APP-429): what can be made now, from the saved keys, the endpoints and the chosen defaults.
    const overviewEndpoints = readEndpoints().map((endpoint) => ({ id: endpoint.id, label: endpoint.label, media: endpointMedia(endpoint) }));
    const pipelineTextState = getPipelineTextAvailability(pipelineTextSelection);
    const readiness = buildAiReadiness({
        configured: configuredCapabilityProviders,
        endpoints: overviewEndpoints,
        defaults: { image: aiDefaults.image, video: aiDefaults.video, voice: aiDefaults.voice, music: aiDefaults.music },
        transcription: transcriptionProvider,
        text: { available: pipelineTextState.available, label: describePipelineTextSelection(pipelineTextSelection), reason: pipelineTextState.reason },
        providerLabels: Object.fromEntries(KEY_CARDS.filter((card) => card.providerId).map((card) => [card.providerId!, card.label])),
    });
    const attentionCount = attentionLines(readiness).length;
    const workflowFallback = (workflow: PreferredWorkflow): { provider: string; modelId: string } => {
        if (workflow === 'text') return { provider: aiDefaults.text, modelId: aiDefaults.text };
        if (workflow === 'image' || workflow === 'imageEdit') return { provider: aiDefaults.image, modelId: aiModels.image || aiDefaults.image };
        if (workflow === 'video') return { provider: aiDefaults.video, modelId: aiModels.video || aiDefaults.video };
        if (workflow === 'voice') return { provider: aiDefaults.voice === 'minimax' ? 'replicate' : aiDefaults.voice === 'elevenlabs' || aiDefaults.voice === 'custom' || aiDefaults.voice === 'gemini' || aiDefaults.voice === 'sarvam' ? aiDefaults.voice : 'elevenlabs', modelId: aiModels.voice || aiDefaults.voice };
        if (workflow === 'music') return { provider: MUSIC_KEY_PROVIDER[aiDefaults.music], modelId: aiDefaults.music };
        return { provider: 'Not configured', modelId: 'No workflow default' };
    };
    const preferredProviderPreview = PREFERRED_WORKFLOWS.map((item) => {
        const fallback = workflowFallback(item.id);
        return resolveAppWideProvider({ workflow: item.id, fallbackProvider: fallback.provider, fallbackModelId: fallback.modelId, configuredProviders: configuredCapabilityProviders, preference: preferredProvider });
    });
    const visibleProviders = showAllProviders ? providers : providers.filter((row) => row.essential || row.value.trim());
    const hiddenCount = providers.length - visibleProviders.length;

    const renderProvider = (row: ProviderRow) => {
        const has = row.value.trim().length > 0;
        const fetchable = Boolean(row.providerId && getModelProvider(row.providerId)?.protocol);
        const check = keyCheckProviderForRow(row.id);
        return (
            <div key={row.id} className={`settings-provider ${has ? 'settings-provider--on' : ''}`}>
                <div className="settings-provider__head">
                    <div className="settings-provider__name">
                        <span className={`settings-provider__dot ${has ? 'settings-provider__dot--on' : ''}`} aria-hidden="true" />
                        <strong>{row.label}</strong>
                        
                        {has && row.saved && <span className="pk-chip pk-chip--ok"><CheckCircleIcon className="w-3 h-3" />saved</span>}
                        {has && !row.saved && <span className="pk-chip pk-chip--accent">unsaved</span>}
                        {!has && <span className="pk-chip">no key</span>}
                    </div>
                    <a className="settings-provider__link" href={row.href} target="_blank" rel="noreferrer">Get a key ↗</a>
                </div>
                <label className="settings-provider__field">
                    <LockIcon className="w-3.5 h-3.5" />
                    <input
                        type={revealedKeys[row.id] ? 'text' : 'password'}
                        value={row.value}
                        onChange={(e) => { setKey(row.storageKey, e.target.value); clearKeyCheck(row.id); }}
                        placeholder={row.placeholder}
                        aria-label={`${row.label} API key`}
                        autoComplete="off"
                        spellCheck={false}
                    />
                    <button
                        type="button"
                        className="settings-provider__eye"
                        onClick={(event) => { event.preventDefault(); toggleRevealed(row.id); }}
                        aria-label={revealedKeys[row.id] ? `Hide ${row.label} API key` : `Show ${row.label} API key`}
                        aria-pressed={Boolean(revealedKeys[row.id])}
                        title={revealedKeys[row.id] ? 'Hide key' : 'Show key'}
                        data-automation-id={`settings.key.${row.id}.reveal`}
                    >
                        {revealedKeys[row.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                </label>
                {(() => {
                    const test = check && (
                        <>
                            <button
                                type="button"
                                className="edit-text-btn edit-text-btn--outline"
                                disabled={!has || Boolean(keyChecks[row.id]?.busy)}
                                onClick={() => { void runKeyCheck(row.id, row.value); }}
                                data-automation-id={`settings.key.${row.id}.test`}
                            >
                                {keyChecks[row.id]?.busy ? 'Testing…' : 'Test key'}
                            </button>
                            {keyChecks[row.id]?.result && (
                                <span
                                    className={`settings-provider__test-result settings-provider__test-result--${keyChecks[row.id]!.result!.status}`}
                                    role="status"
                                    data-automation-id={`settings.key.${row.id}.test-result`}
                                >
                                    {keyChecks[row.id]!.result!.message}
                                </span>
                            )}
                        </>
                    );
                    if (fetchable) return <ProviderModelFetch providerId={row.providerId!} label={row.label} apiKey={row.value} onChanged={() => setEndpointRevision((value) => value + 1)}>{test}</ProviderModelFetch>;
                    return test ? <div className="settings-provider__test">{test}</div> : null;
                })()}
                <p className="pk-hint">{row.usedFor}</p>
                {row.id === 'higgsfield' && (
                    <div className="pk-field settings-provider__extra">
                        <span>Video host for shared models</span>
                        <div className="pk-seg settings-seg" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                            {(['auto', 'fal', 'higgsfield'] as VideoProviderPreference[]).map((option) => (
                                <button key={option} type="button" aria-pressed={videoProvider === option} onClick={() => setVideoProvider(option)}>{option === 'auto' ? 'Auto' : option === 'fal' ? 'fal.ai' : 'Higgsfield'}</button>
                            ))}
                        </div>
                        <span className="pk-hint" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>Auto uses fal when a fal key is set, otherwise Higgsfield. Applies to Kling 3, MiniMax, Wan 3, LTX 2.5 and PixVerse.</span>
                    </div>
                )}
                {row.id === 'google' && (
                    <label className="pk-field settings-provider__extra">
                        <span>Run Google models via</span>
                        <select value={googleProvider} onChange={(e) => setGoogleProvider(e.target.value as GoogleModelProvider)}>
                            <option value="gemini">Gemini (AI Studio)</option>
                            <option value="replicate">Replicate</option>
                        </select>
                        <span className="pk-hint" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>Replicate makes Gemini 3 Pro + Veo work without a Gemini key.</span>
                    </label>
                )}
            </div>
        );
    };

    const midjourneyCard = (
                        <div className={`settings-provider ${mjStatus.connected ? 'settings-provider--on' : ''}`}>
                            <div className="settings-provider__head">
                                <div className="settings-provider__name">
                                    <span className={`settings-provider__dot ${mjStatus.connected ? 'settings-provider__dot--on' : ''}`} aria-hidden="true" />
                                    <strong>Midjourney · Jeff</strong>
                                    <span className={`pk-chip ${mjStatus.connected ? 'pk-chip--ok' : ''}`}>{!mjStatus.available ? 'desktop app only' : mjStatus.connected ? 'signed in' : 'not signed in'}</span>
                                    {mjStatus.busy && <span className="pk-chip pk-chip--accent">{mjStatus.running ? `${mjStatus.running} rendering` : 'working'}{mjStatus.waiting ? ` · ${mjStatus.waiting} waiting` : ''}</span>}
                                </div>
                                <span className="pk-actions">
                                    {mjStatus.available && mjStatus.connected && (
                                        <button type="button" className="edit-text-btn" onClick={async () => setMjWindowOpen((await toggleMidjourneyWindow(!mjWindowOpen)).visible)}>{mjWindowOpen ? 'Hide window' : 'Show window'}</button>
                                    )}
                                    {mjStatus.available && (mjStatus.connected ? (
                                        <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={handleMidjourneyDisconnect} disabled={mjBusy !== null}>{mjBusy === 'disconnect' ? 'Signing out…' : 'Sign out'}</button>
                                    ) : (
                                        <button type="button" className="edit-text-btn edit-text-btn--primary" onClick={handleMidjourneyConnect} disabled={mjBusy !== null}>{mjBusy === 'connect' ? 'Waiting for sign-in…' : 'Sign in'}</button>
                                    ))}
                                </span>
                            </div>
                            <p className="pk-hint">
                                No API key — Jeff is a background browser that uses your own Midjourney account. Sign in once (Google or Discord) in the window that opens; after that Concept and Storyboard can pick “Midjourney · Jeff” as the image model and everything runs unattended. Automation is against Midjourney’s terms; use at your own risk.
                            </p>
                            {mjStatus.error && <p className="pk-hint" style={{ color: 'var(--app-danger)' }}>{mjStatus.error}</p>}
                            {mjStatus.available && (
                                <div className="pk-field settings-provider__extra">
                                    <span>Parallel jobs</span>
                                    <div className="pk-seg settings-seg" style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}>
                                        {[1, 2, 3, 4, 5, 6].map((count) => (
                                            <button key={count} type="button" aria-pressed={mjConcurrency === count} onClick={() => setMjConcurrency(setMidjourneyConcurrency(count))}>{count}</button>
                                        ))}
                                    </div>
                                    <span className="pk-hint" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>How many jobs Jeff keeps rendering at once. Basic and Standard plans allow 3 fast jobs, Pro 12; more than your plan allows just queues at Midjourney.</span>
                                </div>
                            )}
                        </div>
    );

    const renderCloud = (kind: 'dropbox' | 'google-drive', label: string, value: string, setValue: (v: string) => void, saved: boolean, setSaved: (v: boolean) => void, connected: boolean) => (
        <div className={`settings-provider ${connected ? 'settings-provider--on' : ''}`}>
            <div className="settings-provider__head">
                <div className="settings-provider__name">
                    <span className={`settings-provider__dot ${connected ? 'settings-provider__dot--on' : ''}`} aria-hidden="true" />
                    <strong>{label}</strong>
                    <span className={`pk-chip ${connected ? 'pk-chip--ok' : ''}`}>{connected ? 'connected' : 'not connected'}</span>
                    {saved && !connected && <span className="pk-chip"><CheckCircleIcon className="w-3 h-3" />client id saved</span>}
                </div>
                <span className="pk-actions">
                    {connected ? (
                        <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={() => handleDisconnect(kind)}>Disconnect</button>
                    ) : (
                        <button type="button" className="edit-text-btn edit-text-btn--primary" onClick={() => handleConnect(kind)} disabled={!value.trim()}>Connect</button>
                    )}
                </span>
            </div>
            <label className="settings-provider__field">
                <FolderIcon className="w-3.5 h-3.5" />
                <input type="text" value={value} onChange={(e) => { setValue(e.target.value); setSaved(false); }} placeholder={`${label} OAuth client ID`} aria-label={`${label} client ID`} spellCheck={false} />
            </label>
            <p className="pk-hint">Redirect URI: <code className="pk-mono">{typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : 'app://local'}</code></p>
        </div>
    );

    const nav: Array<{ id: SettingsSection; label: string; hint: string; icon: React.FC<{ className?: string }> }> = [
        { id: 'providers', label: 'AI providers', hint: `${connectedCount} of ${providerTotal} connected`, icon: SparklesIcon },
        { id: 'local', label: 'On this computer', hint: 'Ollama, LM Studio, ComfyUI', icon: BrainCircuitIcon },
        { id: 'libraries3d', label: '3D libraries', hint: 'Poly Haven, ambientCG, Sketchfab', icon: FolderIcon },
        { id: 'agents', label: 'Agents', hint: localAgents.some((a) => a.installed) ? localAgents.filter((a) => a.installed).map((a) => a.label).join(', ') : 'Claude Code, Codex', icon: KeyboardIcon },
        { id: 'cloud', label: 'Cloud', hint: dropboxConnected || googleDriveConnected ? 'connected' : 'Dropbox, Google Drive', icon: FolderIcon },
        { id: 'publishing', label: 'Publishing accounts', hint: 'YouTube', icon: SparklesIcon },
        { id: 'trends', label: 'Trend sources', hint: 'Brave, GDELT, YouTube, Reddit', icon: SparklesIcon },
        { id: 'shortcuts', label: 'Shortcuts', hint: 'keyboard', icon: KeyboardIcon },
        { id: 'startup', label: 'Startup', hint: 'workspace, assistant', icon: SettingsIcon },
        { id: 'autosave', label: 'Autosave', hint: autosaveValues.enabled ? 'on' : 'off', icon: InfoIcon },
    ];

    const NAV_ASIDE = (
        <aside className="settings__nav">
                    <div className="settings__brand">
                        <h2 id="settings-title">Settings</h2>
                        <p className="pk-hint">{onClose ? 'Keys stay on this machine.' : 'Add one key to start creating.'}</p>
                    </div>
                    <nav className="settings__list" aria-label="Settings sections">
                        {nav.map((item) => (
                            <button key={item.id} type="button" className={`settings__item ${section === item.id ? 'settings__item--active' : ''}`} onClick={() => setSection(item.id)} aria-current={section === item.id ? 'page' : undefined}>
                                <item.icon className="w-4 h-4" />
                                <span><strong>{item.label}</strong><small>{item.hint}</small></span>
                            </button>
                        ))}
                    </nav>
                    {onClose && <button type="button" className="edit-text-btn settings__close" onClick={onClose}>{page ? '← Back' : 'Close'}</button>}
                </aside>
    );

    return (
        <div className={page ? 'settings-page' : 'fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center z-50 p-4'} role={page ? 'region' : 'dialog'} aria-modal={page ? undefined : true} aria-labelledby="settings-title">
            <div className={page ? `settings settings--page${navSlot ? ' settings--navout' : ''}` : 'settings'}>
                {navSlot ? createPortal(NAV_ASIDE, navSlot) : NAV_ASIDE}

                <div className="settings__main">
                    <div className="settings__scroll">
                        {section === 'providers' && (
                            <div className="pk-stack">
                                <ManagedKeysToggle />
                                <div className="settings__head">
                                    <h3>AI providers</h3>
                                    <p className="pk-hint">
                                        {essentialMissing === 0
                                            ? 'Everything essential is connected. Add more providers as you need their models.'
                                            : 'Pictures, video, voice and text are made by outside AI services, so each one needs a key from a provider that offers it. Keys are stored on this computer and sent only to that provider.'}
                                    </p>
                                </div>
                                <div className="settings-tabs" role="tablist" aria-label="AI providers" data-testid="ai-providers-tabs">
                                    {([
                                        { id: 'overview', label: 'Overview', count: attentionCount ? `${attentionCount} to fix` : '' },
                                        { id: 'connect', label: 'Connect', count: `${connectedCount} of ${providerTotal}` },
                                        { id: 'endpoints', label: 'Custom endpoints', count: String(readEndpoints().length) },
                                        { id: 'defaults', label: 'Defaults', count: '' },
                                        { id: 'models', label: 'Models', count: String(capabilityInventorySummary.total) },
                                    ] as const).map((tab) => (
                                        <button key={tab.id} type="button" role="tab" id={`ai-tab-${tab.id}`} aria-selected={aiTab === tab.id} aria-controls={`ai-panel-${tab.id}`} className={`settings-tab ${aiTab === tab.id ? 'settings-tab--on' : ''}`} onClick={() => setAiTab(tab.id)} data-automation-id={`settings.ai.tab.${tab.id}`}>
                                            {tab.label}{tab.count && <small>{tab.count}</small>}
                                        </button>
                                    ))}
                                </div>
                                <div className="pk-stack settings__tabpanel" role="tabpanel" id="ai-panel-overview" aria-labelledby="ai-tab-overview" hidden={aiTab !== 'overview'}>
                                    <AiProvidersOverview tasks={readiness} cards={KEY_CARDS} endpoints={overviewEndpoints} configured={configuredCapabilityProviders} keysLabel={`${connectedCount} of ${providerTotal}`} modelCount={capabilityInventorySummary.total} onOpenTab={setAiTab} />
                                </div>
                                <div className="pk-stack settings__tabpanel" role="tabpanel" id="ai-panel-defaults" aria-labelledby="ai-tab-defaults" hidden={aiTab !== 'defaults'}>
                                <div className="settings-provider">
                                    <div className="settings-provider__head"><div className="settings-provider__name"><strong>Default AI providers</strong></div></div>
                                    <div className="settings-defaults">
                                        <section className="settings-group">
                                        <h4 className="settings-group__title">Preferred provider</h4>
                                        <div className="pk-field" data-testid="preferred-provider-settings">
                                            <span>App-wide preferred provider</span>
                                            <select value={preferredProvider.provider} onChange={(event) => setPreferredProvider((current) => ({ ...current, provider: event.target.value as AppWideProviderPreference['provider'] }))}>
                                                <option value="custom">Custom per workflow</option>
                                                <option value="gemini">Google Gemini</option>
                                                <option value="fal">fal.ai</option>
                                                <option value="replicate">Replicate</option>
                                                <option value="xai">xAI</option>
                                                <option value="local">Local models</option>
                                            </select>
                                            <small className="pk-hint">This preference is resolved when a new job starts. It never rewrites saved project choices or changes an active job.</small>
                                            <label className="settings-check"><input type="checkbox" checked={preferredProvider.applyToNewProjects} onChange={(event) => setPreferredProvider((current) => ({ ...current, applyToNewProjects: event.target.checked }))} /> Apply to new projects</label>
                                        </div>
                                        {preferredProvider.provider !== 'custom' && <details className="pk-field model-capability-panel" open>
                                            <summary>Preferred-provider task map <small>{preferredProviderPreview.filter((item) => item.source === 'preferred-provider').length} preferred routes</small></summary>
                                            <p className="model-capability-panel__intro">Every fallback is shown before saving. Unsupported, unavailable and unconfigured tasks keep the workflow choice; provider failures never trigger an unannounced switch.</p>
                                            <div className="model-capability-panel__list" data-testid="preferred-provider-map">
                                                {PREFERRED_WORKFLOWS.map((workflow, index) => {
                                                    const resolution = preferredProviderPreview[index];
                                                    return <div className="model-capability-row" key={workflow.id} data-preferred-status={resolution.preferredStatus}>
                                                        <div className="model-capability-row__title"><strong>{workflow.label}</strong><span>{resolution.preferredStatus}</span></div>
                                                        <div className="model-capability-row__meta"><span>{resolution.source === 'preferred-provider' ? `${resolution.provider} · ${resolution.modelId}` : `Fallback: ${resolution.provider} · ${resolution.modelId}`}</span><span>{resolution.explanation}</span></div>
                                                        <label className="settings-check"><input type="checkbox" checked={preferredProvider.workflowOverrides[workflow.id] === true} onChange={(event) => setPreferredProvider((current) => ({ ...current, workflowOverrides: { ...current.workflowOverrides, [workflow.id]: event.target.checked } }))} /> Keep workflow override</label>
                                                    </div>;
                                                })}
                                            </div>
                                        </details>}
                                        </section>
                                        <section className="settings-group">
                                        <h4 className="settings-group__title">Text</h4>
                                        <div className="pk-field"><span>Production pipeline text</span><strong className="settings-value">{describePipelineTextSelection(pipelineTextSelection)}</strong><small className="pk-hint">Change this under Local agents. It is independent from image and video defaults.</small></div>
                                        </section>
                                        <section className="settings-group">
                                        <h4 className="settings-group__title">Images and video</h4>
                                        <div className="settings-grid">
                                        <label className="pk-field"><span>Images</span><select value={aiDefaults.image} onChange={(event) => { setAiDefaults((current) => ({ ...current, image: event.target.value as AiProviderDefaults['image'] })); setAiModels((current) => ({ ...current, image: '' })); }}><option value="gemini">Gemini</option><option value="fal">FAL</option><option value="replicate">Replicate</option><option value="xai">xAI</option><option value="machgen">MachGen</option><option value="local">Local ComfyUI</option><option value="custom">Custom endpoint</option><option value="auto">Auto</option></select></label>
                                        {aiDefaults.image !== 'auto' && <label className="pk-field"><span>Image model</span><ModelPicker entryPoint="image-workspace" media="image" provider={aiDefaults.image} value={aiModels.image} emptyLabel="Provider preset" grouped={false} configuredProviders={configuredCapabilityProviders} onChange={(id) => setAiModels((current) => ({ ...current, image: id }))} />{aiModels.image && findModelCapability(aiModels.image) && <small className="model-capability-status">{describeModelStatus(findModelCapability(aiModels.image)!)}</small>}</label>}
                                        <label className="pk-field"><span>Video</span><select value={aiDefaults.video} onChange={(event) => { setAiDefaults((current) => ({ ...current, video: event.target.value as AiProviderDefaults['video'] })); setAiModels((current) => ({ ...current, video: '' })); }}><option value="gemini">Gemini Omni Flash</option><option value="fal">FAL</option><option value="replicate">Replicate</option><option value="xai">xAI</option><option value="machgen">MachGen</option><option value="local">Local ComfyUI</option><option value="custom">Custom self-hosted or added endpoint</option><option value="auto">Auto</option></select></label>
                                        {aiDefaults.video !== 'auto' && <label className="pk-field"><span>Video model</span><ModelPicker entryPoint="video-workspace" media="video" provider={aiDefaults.video} value={aiModels.video} emptyLabel="Provider preset" grouped={false} configuredProviders={configuredCapabilityProviders} onChange={(id) => setAiModels((current) => ({ ...current, video: id }))} />{aiModels.video && findModelCapability(aiModels.video) && <small className="model-capability-status">{describeModelStatus(findModelCapability(aiModels.video)!)}</small>}</label>}
                                        </div>
                                        </section>
                                        <section className="settings-group">
                                        <h4 className="settings-group__title">Voice, subtitles and music</h4>
                                        <div className="settings-grid">
                                        <label className="pk-field"><span>Voice</span><select value={aiDefaults.voice} onChange={(event) => { setAiDefaults((current) => ({ ...current, voice: event.target.value as AiProviderDefaults['voice'] })); setAiModels((current) => ({ ...current, voice: '' })); }}>{VOICE_DEFAULT_CHOICES.filter((choice) => choice.id !== 'custom' || listEndpointChoices('audio').length > 0 || aiDefaults.voice === 'custom').map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}</select></label>
                                        {VOICE_DEFAULT_CHOICES.find((choice) => choice.id === aiDefaults.voice)?.note && <p className="pk-hint">{VOICE_DEFAULT_CHOICES.find((choice) => choice.id === aiDefaults.voice)?.note}</p>}
                                        {aiDefaults.voice === 'custom' && <label className="pk-field"><span>Voice endpoint</span><select value={aiModels.voice} onChange={(event) => setAiModels((current) => ({ ...current, voice: event.target.value }))}><option value="">The first saved voice endpoint</option>{listEndpointChoices('audio').map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}</select></label>}
                                        {aiDefaults.voice === 'elevenlabs' && <label className="pk-field"><span>ElevenLabs voice model</span><input value={aiModels.voice} maxLength={100} placeholder="eleven_multilingual_v2 (provider preset)" onChange={(event) => setAiModels((current) => ({ ...current, voice: event.target.value }))} /></label>}
                                        <p className="pk-hint settings-grid__wide">The Voice default speaks any line whose character has no voice chosen and that has no narrator set, in Filming and on the Storyboard. A voice chosen on a Character Sheet, or a narrator chosen in Filming, always comes first.</p>
                                        <label className="pk-field settings-grid__wide" data-testid="transcription-provider-setting"><span>Subtitle transcription</span><select value={transcriptionProvider} onChange={(event) => setTranscriptionProviderState(event.target.value as TranscriptionProvider)}><option value="gemini">Gemini Flash (existing)</option><option value="elevenlabs-scribe-v3">ElevenLabs Scribe v3 (evaluation)</option><option value="deepgram">Deepgram Nova-3</option><option value="local-whisper">Whisper on this computer (offline, free)</option></select><small className="model-capability-status">{transcriptionProvider === 'local-whisper' ? 'Needs the desktop app and the model: install it on the Voice page (Offline transcription). English is read well; Hindi is poor with this small model; word times are placed on the speech, not measured.' : transcriptionProvider === 'elevenlabs-scribe-v3' ? (elevenLabsKey.trim() ? 'Configured for release-gate evaluation · output not yet live verified' : 'Requires an ElevenLabs key · output not yet live verified') : transcriptionProvider === 'deepgram' ? ((keys.deepgram_api_key || '').trim() ? 'Key entered · not run with a real key yet' : 'Requires a Deepgram key') : (googleKey.trim() ? 'Configured / ready' : 'Requires a Gemini key')}</small></label>
                                        <label className="pk-field"><span>Music</span><select value={aiDefaults.music} onChange={(event) => setAiDefaults((current) => ({ ...current, music: event.target.value as AiProviderDefaults['music'] }))}><option value="lyria2">Lyria 2 (Replicate)</option><option value="sonauto-v3">Sonauto v3</option><option value="eleven-music">Eleven Music (ElevenLabs)</option></select></label>
                                        </div>
                                        </section>
                                    </div>
                                </div>
                                </div>
                                <div className="pk-stack settings__tabpanel" role="tabpanel" id="ai-panel-models" aria-labelledby="ai-tab-models" hidden={aiTab !== 'models'}>
                                    <div className="settings-defaults">
                                        <section className="settings-group">
                                        <details className="pk-field model-capability-panel" data-testid="models-page" open>
                                            <summary>Models and providers <small>{capabilityInventorySummary.total} registered routes</small></summary>
                                            <p className="model-capability-panel__intro">Current session: {capabilityInventorySummary.byGate['live-output-verified']} live verified · {capabilityInventorySummary.byGate['fixture-tested']} fixture tested · {capabilityInventorySummary.byGate['integrated-unverified']} integrated, output unverified · {capabilityInventorySummary.byGate['blocked-provider-configuration']} need provider setup · {capabilityInventorySummary.byGate['blocked-local-setup']} need local setup.</p>
                                            <ModelsPanel configuredProviders={configuredCapabilityProviders} defaults={{ image: aiModels.image, video: aiModels.video }} canMakeDefault={(media, providerId) => providerId.startsWith(CUSTOM_ENDPOINT_PREFIX) || (media === 'image' ? ['gemini', 'fal', 'replicate', 'xai', 'local'].includes(providerId) : ['gemini', 'fal', 'replicate', 'xai', 'local', 'custom'].includes(providerId))} onMakeDefault={(media, settingsId, providerId) => { setAiDefaults((current) => ({ ...current, [media]: (providerId.startsWith(CUSTOM_ENDPOINT_PREFIX) ? 'custom' : providerId) as AiProviderDefaults['image'] })); setAiModels((current) => ({ ...current, [media]: settingsId })); }} />
                                        </details>
                                        <span className="pk-hint" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>Defaults apply where supported. Saved project choices and manual picks take priority. A provider must support the task; connecting a key alone does not add a model.</span>
                                        </section>
                                    </div>
                                </div>
                                <div className="pk-stack settings__tabpanel" role="tabpanel" id="ai-panel-connect" aria-labelledby="ai-tab-connect" hidden={aiTab !== 'connect'}>
                                <h4 className="settings-group__title settings-group__title--page">API keys and sign-ins <span className="pk-chip">{connectedCount} of {providerTotal} connected</span></h4>
                                {KEY_GROUPS.map((group) => {
                                    const rows = visibleProviders.filter((row) => row.group === group.id);
                                    if (!rows.length && group.id !== 'media') return null;
                                    return (
                                        <section key={group.id} className="settings-keygroup" data-testid={`key-group-${group.id}`}>
                                            <h5 className="settings-keygroup__title">{group.label}</h5>
                                            <div className="settings__providers">
                                                {group.id === 'media' && midjourneyCard}
                                                {rows.map(renderProvider)}
                                            </div>
                                        </section>
                                    );
                                })}
                                {hiddenCount > 0 && (
                                    <button type="button" className="edit-text-btn edit-text-btn--outline self-start" onClick={() => setShowAllProviders(true)}>Show {hiddenCount} more provider{hiddenCount === 1 ? '' : 's'}</button>
                                )}
                                {showAllProviders && hiddenCount === 0 && providers.some((row) => !row.essential && !row.value.trim()) && (
                                    <button type="button" className="edit-text-btn self-start" onClick={() => setShowAllProviders(false)}>Show fewer</button>
                                )}
                                <details className="settings-keynotes" data-testid="providers-without-card">
                                    <summary>Providers without a key card <small>{providersWithoutCard().length}</small></summary>
                                    <ul>
                                        {providersWithoutCard().map((provider) => <li key={provider.id}><strong>{provider.label}</strong><span>{provider.note}</span></li>)}
                                    </ul>
                                </details>
                                </div>
                                <div className="pk-stack settings__tabpanel" role="tabpanel" id="ai-panel-endpoints" aria-labelledby="ai-tab-endpoints" hidden={aiTab !== 'endpoints'}>
                                <CustomEndpointsSection
                                    onChanged={() => setEndpointRevision((value) => value + 1)}
                                    mainConnection={<MainVideoConnection config={customVideo} setConfig={setCustomVideo} durationInput={customVideoDurationInput} setDurationInput={setCustomVideoDurationInput} onSave={() => saveMainVideo(false)} />}
                                />
                                </div>
                            </div>
                        )}

                        {section === 'local' && (
                            <div className="pk-stack">
                                <div className="settings__head">
                                    <h3>On this computer</h3>
                                    <p className="pk-hint">Models that run on your own computer: free, private and offline. Choose one for text in Defaults or under Agents.</p>
                                </div>
                                <LocalAiSections />
                            </div>
                        )}

                        {section === 'agents' && (
                            <div className="pk-stack">
                                <div className="settings__head"><h3>Agents</h3></div>
                                <div className="settings-tabs" role="tablist" aria-label="Agents" data-testid="agents-tabs">
                                    {([{ id: 'inside', label: 'Run inside the editor' }, { id: 'outside', label: 'Control from outside' }] as const).map((tab) => (
                                        <button key={tab.id} type="button" role="tab" id={`agents-tab-${tab.id}`} aria-selected={agentsTab === tab.id} aria-controls={`agents-panel-${tab.id}`} className={`settings-tab ${agentsTab === tab.id ? 'settings-tab--on' : ''}`} onClick={() => setAgentsTab(tab.id)} data-automation-id={`settings.agents.tab.${tab.id}`}>{tab.label}</button>
                                    ))}
                                </div>
                                <div className="pk-stack settings__tabpanel" role="tabpanel" id="agents-panel-inside" aria-labelledby="agents-tab-inside" hidden={agentsTab !== 'inside'}>
                                <div className="settings__head settings__head--row">
                                    <div>
                                        <p className="pk-hint">Claude Code and Codex run as agents inside the editor, signed in with their own CLI login — no API key, no token copied. They get the editor's tools and can operate the timeline, the project hub and generation for you.</p>
                                    </div>
                                    <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={refreshLocalAgents}>Refresh</button>
                                </div>
                                {!isLocalAgentsAvailable() && <div className="pk-alert pk-alert--info">Local agents are available in the desktop app only.</div>}
                                <label className="pk-stack">Pipeline text provider
                                    <select
                                        aria-label="Pipeline text provider"
                                        className="app-select"
                                        value={pipelineTextSelection.providerId}
                                        onChange={event => {
                                            const next = setPipelineTextSelection({ providerId: event.target.value as PipelineTextSelection['providerId'] });
                                            setPipelineTextSelectionState(next);
                                        }}
                                    >
                                        {PIPELINE_TEXT_PROVIDERS.map(provider => (
                                            <option key={provider.id} value={provider.id} disabled={(provider.id === 'codex-agent' && !localAgents.some(agent => agent.id === 'codex' && agent.installed)) || (provider.id === 'gemini-cli-agent' && !localAgents.some(agent => agent.id === 'gemini-cli' && agent.installed)) || (provider.id === 'claude-code-agent' && !localAgents.some(agent => agent.id === 'claude-code' && agent.installed))}>
                                                {provider.label} · {provider.connectionType}
                                            </option>
                                        ))}
                                    </select>
                                    <span className="model-capability-status">{describePipelineTextSelection(pipelineTextSelection)}</span>
                                    <span className="pk-hint">{PIPELINE_TEXT_PROVIDERS.find(provider => provider.id === pipelineTextSelection.providerId)?.billingNote}</span>
                                    {!getPipelineTextAvailability(pipelineTextSelection).available && <span className="pk-alert pk-alert--info">{getPipelineTextAvailability(pipelineTextSelection).reason}</span>}
                                    {pipelineTextSelection.providerId === 'codex-agent' && localAgents.some(agent => agent.id === 'codex' && agent.installed && agent.login !== 'signed-in') && (
                                        <span className="pk-alert pk-alert--warn" role="alert">Codex is not signed in on this computer, so text steps that use it (shot lists, prompts, continuity checks) will fail. Press Sign in on the Codex row below, or choose another text provider.</span>
                                    )}
                                    {pipelineTextSelection.providerId === 'gemini-cli-agent' && localAgents.some(agent => agent.id === 'gemini-cli' && agent.installed && agent.login !== 'signed-in' && agent.login !== 'likely') && (
                                        <span className="pk-alert pk-alert--warn" role="alert">No Gemini API key or Vertex setting was found for Gemini CLI. Text steps that use it fail until you sign in in a terminal (run gemini once) or set GEMINI_API_KEY. Google One and free personal accounts moved to Antigravity CLI on 2026-06-18, so use an API key if you have no organisation login.</span>
                                    )}
                                    <span className="pk-hint">Applies immediately to eligible text-only pipeline actions. Images, audio, video, embeddings and tool-running Assistant sessions retain their own providers. The Studio never silently changes connection or billing mode.</span>
                                </label>
                                <label className="pk-stack">Picture checks
                                    <select
                                        aria-label="Picture checks provider"
                                        className="app-select"
                                        value={pictureCheckProvider}
                                        onChange={event => setPictureCheckProviderState(setPictureCheckProvider(event.target.value as PictureCheckProvider))}
                                    >
                                        {PICTURE_CHECK_PROVIDERS.map(provider => (
                                            <option key={provider.id} value={provider.id} disabled={provider.id === 'claude-code' && !localAgents.some(agent => agent.id === 'claude-code' && agent.installed)}>
                                                {provider.label}
                                            </option>
                                        ))}
                                    </select>
                                    <span className="pk-hint">{PICTURE_CHECK_PROVIDERS.find(provider => provider.id === pictureCheckProvider)?.note}</span>
                                    {pictureCheckProvider === 'claude-code' && localAgents.some(agent => agent.id === 'claude-code' && agent.installed && agent.login !== 'signed-in' && agent.login !== 'likely') && (
                                        <span className="pk-alert pk-alert--warn" role="alert">Claude Code is not signed in on this computer, so picture checks that use it will fail. Run claude in a terminal once and sign in, or choose Gemini.</span>
                                    )}
                                    <span className="pk-hint">Applies to Check frames, the continuity review, the photoreal check, burst analysis and the picture questions in QA and the Assistant. There is no automatic fallback: if the chosen one fails, the check says so. Gemini stays the default.</span>
                                </label>
                                <div className="settings__providers">
                                    {localAgents.map((agent) => (
                                        <div key={agent.id} className={`settings-provider ${agent.installed ? 'settings-provider--on' : ''}`}>
                                            <div className="settings-provider__head">
                                                <div className="settings-provider__name">
                                                    <span className={`settings-provider__dot ${agent.installed ? 'settings-provider__dot--on' : ''}`} aria-hidden="true" />
                                                    <strong>{agent.label}</strong>
                                                    <span className={`pk-chip ${agent.installed ? 'pk-chip--ok' : 'pk-chip--warn'}`}>{agent.installed ? (agent.version || 'installed') : 'not installed'}</span>
                                                    {agent.installed && <span className="pk-chip">{agent.login === 'signed-in' ? 'signed in' : agent.login === 'likely' ? (agent.id === 'gemini-cli' ? 'key found' : 'login found') : agent.id === 'codex' ? 'not signed in' : 'sign-in unknown'}</span>}
                                                    {agent.running && <span className="pk-chip pk-chip--accent">running</span>}
                                                    {agent.installed && !agent.adapterAvailable && <span className="pk-chip pk-chip--warn">adapter missing</span>}
                                                </div>
                                                <span className="pk-actions">
                                                    {agent.installed && <button type="button" className="edit-text-btn edit-text-btn--outline" title="Opens a terminal window where you sign in with your own account" onClick={() => { void openLocalAgentLogin(agent.id); }}>{agent.login === 'unknown' ? 'Sign in' : 'Sign in again'}</button>}
                                                    {agent.running && <button type="button" className="edit-text-btn" onClick={() => { void stopLocalAgent(agent.id)?.then(refreshLocalAgents); }}>Stop</button>}
                                                </span>
                                            </div>
                                            <p className="pk-hint">{agent.installed ? `${agent.binary}` : agent.loginHint}</p>
                                            {agent.installed && agent.login !== 'signed-in' && <p className="pk-hint">{agent.loginHint}</p>}
                                        </div>
                                    ))}
                                </div>
                                {isLocalAgentsAvailable() && <AgentSafetyPanel agents={localAgents} onChanged={refreshLocalAgents} />}
                                <p className="pk-hint">Pick the agent at the top of the Assistant panel. The editor's tools are offered to it as an MCP server; anything else the agent wants to do (edit files, run commands) asks you first.</p>
                                </div>
                                <div className="pk-stack settings__tabpanel" role="tabpanel" id="agents-panel-outside" aria-labelledby="agents-tab-outside" hidden={agentsTab !== 'outside'}>
                                    {agentsTab === 'outside' && <StudioConnectPanel />}
                                </div>
                            </div>
                        )}

                        {section === 'cloud' && (
                            <div className="pk-stack">
                                <div className="settings__head">
                                    <h3>Cloud storage</h3>
                                    <p className="pk-hint">Paste an OAuth client ID, save, then connect. Files stay in your own account.</p>
                                </div>
                                <div className="settings__providers">
                                    {renderCloud('dropbox', 'Dropbox', dropboxClientId, setDropboxClientId, dropboxSaved, setDropboxSaved, dropboxConnected)}
                                    {renderCloud('google-drive', 'Google Drive', googleDriveClientId, setGoogleDriveClientId, googleDriveSaved, setGoogleDriveSaved, googleDriveConnected)}
                                </div>
                                {cloudError && <div className="pk-alert pk-alert--danger">{cloudError}</div>}
                            </div>
                        )}
                        {section === 'publishing' && <PublishingAccountsSection />}
                        {section === 'trends' && <TrendSourcesSection />}

                        {section === 'shortcuts' && (
                            <div className="pk-stack">
                                <div className="settings__head settings__head--row">
                                    <div>
                                        <h3>Keyboard shortcuts</h3>
                                        <p className="pk-hint">Click a field and press the keys. Backspace clears it, which turns the shortcut off.</p>
                                    </div>
                                    <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={handleResetShortcuts}>Reset to defaults</button>
                                </div>
                                <div className="pk-list">
                                    {SHORTCUT_DEFINITIONS.map((shortcut) => (
                                        <label key={shortcut.id} className="pk-row settings__shortcut">
                                            <span className="pk-row__body">
                                                <span className="pk-row__title">{shortcut.label}</span>
                                                <span className="pk-row__meta">{shortcut.description}</span>
                                            </span>
                                            <input className="pk-mono" readOnly value={shortcutText(shortcutValues[shortcut.id] || '')} onKeyDown={(e) => {
                                                if (e.key === 'Tab' || e.key === 'Escape') return;
                                                e.preventDefault();
                                                if (e.key === 'Backspace' || e.key === 'Delete') { handleShortcutChange(shortcut.id, ''); return; }
                                                const combo = recordShortcut(e);
                                                if (combo) handleShortcutChange(shortcut.id, combo);
                                            }} placeholder="disabled" aria-label={`${shortcut.label} shortcut`} spellCheck={false} />
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}

                        {section === 'startup' && (
                            <div className="pk-stack">
                                <div className="settings__head">
                                    <h3>Startup &amp; assistant</h3>
                                    <p className="pk-hint">What you see first, and how much the assistant does on its own.</p>
                                </div>
                                <div className="pk-card">
                                    <label className="pk-field">
                                        <span>Open on launch</span>
                                        <select value={startupValues.startupWorkspace} onChange={(e) => updateStartupPreferences({ startupWorkspace: e.target.value as Workspace })}>
                                            <option value="PROJECT">Project Hub</option>
                                            <option value="IMAGE_GEN">Images</option>
                                            <option value="VIDEO_GEN">Video</option>
                                            <option value="MOODBOARD">Moodboard</option>
                                            <option value="EDIT">Edit timeline</option>
                                        </select>
                                    </label>
                                    <label className="pk-switch">
                                        <span><span className="pk-card__title" style={{ display: 'block' }}>Open the assistant automatically</span><span className="pk-hint">Shows the assistant panel when the app starts.</span></span>
                                        <input type="checkbox" checked={startupValues.autoOpenAssistant} onChange={(e) => updateStartupPreferences({ autoOpenAssistant: e.target.checked })} />
                                    </label>
                                </div>
                                <div className="pk-card">
                                    <div className="pk-field">
                                        <span>Studio agent</span>
                                        <div className="pk-seg" style={{ gridTemplateColumns: '1fr 1fr' }}>
                                            <button type="button" aria-pressed={startupValues.studioAgentMode === 'agent'} onClick={() => updateStartupPreferences({ studioAgentMode: 'agent' })}>Agent mode</button>
                                            <button type="button" aria-pressed={startupValues.studioAgentMode === 'manual'} onClick={() => updateStartupPreferences({ studioAgentMode: 'manual' })}>Manual only</button>
                                        </div>
                                    </div>
                                    <div className="pk-field">
                                        <span>Ask before acting</span>
                                        <div className="pk-seg" style={{ gridTemplateColumns: '1fr 1fr' }}>
                                            <button type="button" aria-pressed={startupValues.studioAgentApprovalMode === 'important_only'} onClick={() => updateStartupPreferences({ studioAgentApprovalMode: 'important_only' })}>Important decisions</button>
                                            <button type="button" aria-pressed={startupValues.studioAgentApprovalMode === 'every_action'} onClick={() => updateStartupPreferences({ studioAgentApprovalMode: 'every_action' })}>Every action</button>
                                        </div>
                                    </div>
                                </div>
                                <div className="pk-card pk-card--quiet">
                                    <div className="pk-card__head">
                                        <span><span className="pk-card__title" style={{ display: 'block' }}>Welcome walkthrough</span><span className="pk-hint">Replay the first-run tour any time.</span></span>
                                        <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={() => onRestartOnboarding?.()}>Start again</button>
                                    </div>
                                </div>
                                <SplashSettingsSection />
                            </div>
                        )}

                        {section === 'libraries3d' && <Library3dSettingsSection />}
                        {section === 'autosave' && (
                            <div className="pk-stack">
                                <div className="settings__head">
                                    <h3>Autosave</h3>
                                    <p className="pk-hint">Saves the project folder in the background after you stop editing.</p>
                                </div>
                                <div className="pk-card">
                                    <label className="pk-switch">
                                        <span><span className="pk-card__title" style={{ display: 'block' }}>Autosave</span><span className="pk-hint">Write changes to the project folder automatically.</span></span>
                                        <input type="checkbox" checked={autosaveValues.enabled} onChange={(e) => updateAutosaveSettings({ enabled: e.target.checked })} />
                                    </label>
                                    <label className="pk-switch">
                                        <span><span className="pk-card__title" style={{ display: 'block' }}>Offer recovery after a crash</span><span className="pk-hint">Restores the last autosave after an unclean shutdown.</span></span>
                                        <input type="checkbox" checked={autosaveValues.recoverOnCrash} onChange={(e) => updateAutosaveSettings({ recoverOnCrash: e.target.checked })} />
                                    </label>
                                </div>
                                <div className="pk-card">
                                    <label className="pk-inline">Wait after the last edit
                                        <input type="number" min={3} max={180} value={Math.round(autosaveValues.debounceMs / 1000)} onChange={(e) => { const seconds = Math.max(3, Math.min(180, Number(e.target.value) || 20)); updateAutosaveSettings({ debounceMs: seconds * 1000 }); }} disabled={!autosaveValues.enabled} />s
                                    </label>
                                    <label className="pk-inline">At most one save every
                                        <input type="number" min={15} max={900} value={Math.round(autosaveValues.minIntervalMs / 1000)} onChange={(e) => { const seconds = Math.max(15, Math.min(900, Number(e.target.value) || 60)); updateAutosaveSettings({ minIntervalMs: seconds * 1000 }); }} disabled={!autosaveValues.enabled} />s
                                    </label>
                                </div>
                            </div>
                        )}
                    </div>

                    <footer className="settings__footer">
                        {error ? <span className="settings__error">{error}</span> : <span className="pk-hint">{connectedCount} provider{connectedCount === 1 ? '' : 's'} connected</span>}
                        <button type="button" onClick={handleSaveKey} className="app-button app-primary">
                            {onClose ? 'Save' : 'Save & start'}
                        </button>
                    </footer>
                </div>
            </div>
        </div>
    );
};

export default ApiKeyModal;
