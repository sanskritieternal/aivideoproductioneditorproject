import { SOUND_EFFECT_MODEL, clampEffectSeconds, generateSoundEffect, hasSoundEffectKey } from '../../services/elevenLabsSoundEffects';
import { takeHandSpend } from '../../services/spendGuard';
import { PriceLine } from '../../components/PriceLine';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem, RecentProject, ReferenceItem, ShotPrompt, TimelineClip } from '../../types';
import AudioMasteringPanel, { type AudioMasteringSourceOption } from '../../components/AudioMasteringPanel';
import { AudioIcon, MusicNoteIcon, SparklesIcon, AddIcon, SearchIcon, PlayIcon } from '../../components/icons';
import { generateSpeechWithElevenLabs } from '../../services/elevenLabsService';
import { isEndpointModelId, listEndpointChoices } from '../../services/customEndpoints';
import { generateWithEndpoint } from '../../services/endpointGenerate';
import {
  generateMusicWithLyria2,
  generateSpeechWithMinimax,
  separateAudioWithDemucs,
} from '../../services/replicateService';
import { ELEVEN_MUSIC_MODEL, ELEVEN_MUSIC_SECONDS, generateMusicWithElevenLabs, hasElevenMusicKey } from '../../services/elevenMusicService';
import { generateMusicWithSonauto, hasSonautoApiKey } from '../../services/sonautoService';
import { fileToBase64, getBase64FromUrl } from '../../utils/helpers';
import type { LibraryAsset } from '../../hooks/useLibraryAssets';
import { formatTimecode } from '../../utils/timecode';
import { resolveSoundProviders, saveSoundProviderPref, soundProviderScope } from '../../services/soundProviderPrefs';
import { subscribeAiProviderDefaults } from '../../services/aiProviderDefaults';
import { SAM_AUDIO_PRESETS, resolveSamAudioPrompt } from '../../services/falAudioHelpers';
import { confirmAction } from '../../services/appDialogs';
import { checkSpend, recordSpend } from '../../services/spendGuard';
import type { MusicProviderDefault } from '../../services/aiProviderDefaults';
import type { SequenceMarker } from '../edit-pro/markers';
import { BeatMarkers } from './BeatMarkers';
import { ElevenMusicParts, newPart, type PartDraft } from './ElevenMusicParts';
import { MusicInfoCard } from './MusicInfoCard';
import { soundMatches } from './soundSearch';
import { getSoundAudioServices, type SamAudioServiceOptions } from './audioServices';
import {
  MIRELO_MAX_SECONDS,
  clampMireloSeconds,
  clampMireloVariants,
  mireloQuestion,
  mireloRangeForClip,
  pickedFileMimeType,
  runPaidFalSound,
  samAudioQuestion,
  toFalSource,
  type PaidFalDeps,
} from './falSoundRuns';

/**
 * Sound browser: AI generation (voice, music, SFX, stems), project and library
 * audio, and mastering. Moved unchanged in behaviour from the former Sound page;
 * shared by all three sound views.
 */

export interface SoundBrowserProps {
  mediaItems: MediaItem[];
  selectedClip: TimelineClip | null;
  onAddGeneratedMedia: (item: MediaItem) => void;
  onAddToTimeline?: (item: MediaItem) => void;
  apiKeyReady?: boolean;
  references?: ReferenceItem[];
  shotPrompts?: ShotPrompt[];
  recentProjects?: RecentProject[];
  currentProjectName?: string | null;
  currentProjectPath?: string | null;
  library: { assets: LibraryAsset[]; isLoading: boolean; error: string | null };
  markers?: SequenceMarker[];
  onMarkersChange?: (markers: SequenceMarker[]) => void;
}

type VoiceProvider = 'elevenlabs' | 'minimax' | 'custom';
type MusicProvider = MusicProviderDefault;
type BrowserTab = 'generate' | 'library' | 'master';
type GenerateTool = 'voice' | 'music' | 'sfx' | 'stems';
type SfxModel = 'elevenlabs' | 'mirelo';
type StemModel = 'demucs' | 'sam-audio';
type SamQuality = NonNullable<SamAudioServiceOptions['acceleration']>;

const paidFalDeps: PaidFalDeps = {
  hasAccess: () => getSoundAudioServices().falAvailable(),
  checkSpend: () => checkSpend({ provider: 'fal' }),
  confirm: (question) => confirmAction(question.message, { title: question.title, confirmLabel: 'Run on fal', cancelLabel: 'Cancel' }),
  recordSpend: () => recordSpend({ provider: 'fal' }),
};

const PICKING_UP = 'This request is already running at fal: fetching its result. Nothing new is spent.';
const PICKED_UP = ' Picked up the job already running at fal; nothing new was counted.';
/** Reads once, however often it is asked. */
const once = <T,>(read: () => Promise<T>) => { let value: Promise<T> | null = null; return () => (value ??= read()); };

const MUSIC_LABELS: Record<MusicProvider, string> = { lyria2: 'Lyria 2 Music', 'sonauto-v3': 'Sonauto v3 Music', 'eleven-music': 'Eleven Music' };
const commaList = (text: string) => text.split(',').map((word) => word.trim()).filter(Boolean);

const GENERATE_TOOLS: Array<{ id: GenerateTool; label: string }> = [
  { id: 'voice', label: 'Voice' },
  { id: 'music', label: 'Music' },
  { id: 'sfx', label: 'SFX' },
  { id: 'stems', label: 'Stems' },
];


const SoundBrowser: React.FC<SoundBrowserProps> = (props) => {
  const {
    onAddGeneratedMedia,
    onAddToTimeline,
    apiKeyReady,
    mediaItems,
    selectedClip,
    currentProjectPath,
    currentProjectName,
    library,
  } = props;

  const providerScope = soundProviderScope(currentProjectPath, currentProjectName);

  const [browserTab, setBrowserTab] = useState<BrowserTab>('generate');
  const [generateTool, setGenerateTool] = useState<GenerateTool>('voice');

  const [voiceProvider, setVoiceProvider] = useState<VoiceProvider>(() => resolveSoundProviders(providerScope).voice);
  const [voiceText, setVoiceText] = useState('');
  const [voiceId, setVoiceId] = useState('JBFqnCBsd6RMkjVDRZzb');
  const [voiceModelId, setVoiceModelId] = useState(() => resolveSoundProviders(providerScope).voiceModelId);
  const [voiceOutputFormat, setVoiceOutputFormat] = useState('mp3_44100_128');
  const [minimaxVoice, setMinimaxVoice] = useState('');
  const [minimaxSpeed, setMinimaxSpeed] = useState(1);

  const [musicPrompt, setMusicPrompt] = useState('');
  const [musicDuration, setMusicDuration] = useState(60);
  const [musicProvider, setMusicProvider] = useState<MusicProvider>(() => resolveSoundProviders(providerScope).music);
  const [sonautoInstrumental, setSonautoInstrumental] = useState(true);
  const [musicParts, setMusicParts] = useState<PartDraft[] | null>(null);
  const [sfxPrompt, setSfxPrompt] = useState('');
  const [sfxDuration, setSfxDuration] = useState(6);
  const [sfxLoop, setSfxLoop] = useState(false);

  const [demucsFile, setDemucsFile] = useState<File | null>(null);
  const [demucsUrl, setDemucsUrl] = useState('');
  const [stemModel, setStemModel] = useState<StemModel>('demucs');
  const [samPrompt, setSamPrompt] = useState(SAM_AUDIO_PRESETS[0].prompt);
  const [samIncludeRest, setSamIncludeRest] = useState(true);
  const [samQuality, setSamQuality] = useState<SamQuality>('balanced');
  const [sfxModel, setSfxModel] = useState<SfxModel>('elevenlabs');
  const [mireloPrompt, setMireloPrompt] = useState('');
  const [mireloSeconds, setMireloSeconds] = useState<number | null>(null);
  const [mireloVariants, setMireloVariants] = useState(2);
  const [librarySearch, setLibrarySearch] = useState('');
  const [placeOnTimeline, setPlaceOnTimeline] = useState(true);

  const [isRunning, setIsRunning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [generated, setGenerated] = useState<MediaItem[]>([]);

  useEffect(() => {
    const syncProviders = () => {
      const providers = resolveSoundProviders(providerScope);
      setVoiceProvider(providers.voice);
      setMusicProvider(providers.music);
      setVoiceModelId(providers.voiceModelId);
    };
    syncProviders();
    return subscribeAiProviderDefaults(syncProviders);
  }, [providerScope]);

  // loaded once by the Sound page (also serves the MCP tool sound_library_list)
  const { assets: libraryAssets, isLoading: libraryLoading, error: libraryError } = library;

  /* Library + mastering sources */
  const filteredLibraryAudio = useMemo(() => {
    return libraryAssets.filter((asset) => asset.kind === 'audio' && asset.url && soundMatches(asset, librarySearch));
  }, [libraryAssets, librarySearch]);

  const projectAudio = useMemo(() => {
    const seen = new Set<string>();
    return [...generated, ...mediaItems.filter((item) => item.type === 'audio')].filter((item) => {
      if (!item.url || seen.has(item.url)) return false;
      seen.add(item.url);
      return true;
    });
  }, [generated, mediaItems]);
  const filteredProjectAudio = useMemo(() => projectAudio.filter((item) => soundMatches(item, librarySearch)), [projectAudio, librarySearch]);

  const masteringAudioSources = useMemo<AudioMasteringSourceOption[]>(() => {
    const seen = new Set<string>();
    const sources: AudioMasteringSourceOption[] = [];
    projectAudio.forEach((item, index) => {
      if (seen.has(item.url)) return;
      seen.add(item.url);
      const detail = item.generatedBy || (item.source === 'generated' ? 'Generated audio' : 'Project audio');
      sources.push({ id: `project:${item.id || index}`, name: item.name || `Project audio ${index + 1}`, url: item.url, duration: item.duration, label: `${item.name || `Project audio ${index + 1}`} • ${detail}` });
    });
    libraryAssets.filter((asset) => asset.kind === 'audio' && asset.url).forEach((asset) => {
      if (!asset.url || seen.has(asset.url)) return;
      seen.add(asset.url);
      sources.push({ id: `library:${asset.id}`, name: asset.name, url: asset.url, duration: asset.duration, label: `${asset.name} • Library / ${asset.projectName}` });
    });
    return sources;
  }, [projectAudio, libraryAssets]);

  /* Generation handlers (unchanged behaviour, plus optional placement on the timeline) */
  // a run takes minutes: its result must meet the timeline and playhead of then, not of the click
  const latestProps = useRef(props);
  latestProps.current = props;
  const handleAddGenerated = (item: MediaItem, label?: string, place: boolean = placeOnTimeline) => {
    const itemWithMeta = { ...item, generatedBy: label || item.generatedBy };
    const { onAddToTimeline: addToTimeline, onAddGeneratedMedia: addToProject } = latestProps.current;
    if (place && addToTimeline) addToTimeline(itemWithMeta);
    else addToProject(itemWithMeta);
    setGenerated((prev) => [itemWithMeta, ...prev].slice(0, 12));
  };

  const handleGenerateVoice = async () => {
    if (!voiceText.trim()) { setStatus('Add voiceover text first.'); return; }
    if (voiceProvider === 'minimax' && apiKeyReady === false) { setStatus('Connect your API keys to generate with Replicate.'); return; }
    setIsRunning(true);
    setStatus('Generating voice…');
    try {
      await takeHandSpend(voiceProvider === 'custom' ? 'custom' : 'voice');
      if (voiceProvider === 'custom') {
        // The voice endpoint chosen in Settings, Defaults, or else the first one saved (APP-463).
        const endpointId = isEndpointModelId(voiceModelId, 'audio') ? voiceModelId : listEndpointChoices('audio')[0]?.id;
        if (!endpointId) throw new Error('Save a voice endpoint in Settings, AI providers first.');
        const item = await generateWithEndpoint(endpointId, 'audio', { prompt: voiceText.trim() });
        handleAddGenerated(item, 'Voice endpoint');
      } else if (voiceProvider === 'minimax') {
        const item = await generateSpeechWithMinimax(voiceText, { voice: minimaxVoice || undefined, speed: minimaxSpeed });
        handleAddGenerated(item, 'Minimax Speech 02 HD');
      } else {
        const item = await generateSpeechWithElevenLabs(voiceText, { voiceId, modelId: voiceModelId, outputFormat: voiceOutputFormat });
        handleAddGenerated(item, 'ElevenLabs Voiceover');
      }
      setStatus(placeOnTimeline ? 'Voice placed at the playhead.' : 'Voice added to the project.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Voice generation failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleGenerateMusic = async (kind: 'music' | 'sfx') => {
    const prompt = kind === 'music' ? musicPrompt : sfxPrompt;
    const parts = kind === 'music' && musicProvider === 'eleven-music' && musicParts
      ? musicParts.map((part) => ({ text: part.text, seconds: part.seconds, styles: commaList(part.styles), avoid: commaList(part.avoid) }))
      : undefined;
    if (!prompt.trim() && !parts) { setStatus(`Add a ${kind} prompt first.`); return; }
    if (kind === 'music' && musicProvider === 'eleven-music' && !hasElevenMusicKey()) { setStatus('Eleven Music needs your ElevenLabs key. Add it in Settings first.'); return; }
    if (kind === 'music' && musicProvider === 'sonauto-v3' && !hasSonautoApiKey()) { setStatus('Add a Sonauto API key in Settings to generate with Sonauto.'); return; }
    if (kind === 'sfx' && !hasSoundEffectKey()) { setStatus('Sound effects are made with ElevenLabs. Add your ElevenLabs key in Settings first.'); return; }
    if (kind === 'music' && musicProvider === 'lyria2' && apiKeyReady === false) { setStatus('Connect your API keys to generate audio.'); return; }
    setIsRunning(true);
    setStatus(kind === 'music' && musicProvider === 'sonauto-v3' ? 'Generating music with Sonauto…' : `Generating ${kind}…`);
    try {
      await takeHandSpend(kind === 'sfx' ? 'elevenlabs' : musicProvider);
      const item = kind === 'music' && musicProvider === 'sonauto-v3'
        ? await generateMusicWithSonauto(prompt, { instrumental: sonautoInstrumental, seconds: musicDuration, onStatus: (message) => setStatus(message) })
        : kind === 'music' && musicProvider === 'eleven-music'
          ? await generateMusicWithElevenLabs(prompt, { seconds: musicDuration, instrumental: sonautoInstrumental, parts })
          : kind === 'music' ? await generateMusicWithLyria2(prompt) : await generateSoundEffect(prompt, { duration: sfxDuration, loop: sfxLoop });
      handleAddGenerated(item, kind === 'music' ? MUSIC_LABELS[musicProvider] : 'ElevenLabs SFX');
      setStatus(`${kind === 'music' ? 'Music' : 'SFX'} ${placeOnTimeline ? 'placed at the playhead.' : 'added to the project.'}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : `${kind} generation failed.`);
    } finally {
      setIsRunning(false);
    }
  };

  const resolveDemucsPayload = async () => {
    if (demucsFile) {
      const base64 = await fileToBase64(demucsFile);
      return { base64, mimeType: demucsFile.type || 'audio/wav' };
    }
    const url = demucsUrl.trim();
    if (!url) return null;
    return getBase64FromUrl(url);
  };

  const handleDemucs = async () => {
    if (apiKeyReady === false) { setStatus('Connect your API keys to separate stems.'); return; }
    const payload = await resolveDemucsPayload();
    if (!payload) { setStatus('Choose an audio file, a library clip or the selected clip first.'); return; }
    setIsRunning(true);
    setStatus('Separating stems…');
    try {
      await takeHandSpend('replicate');
      const stems = await separateAudioWithDemucs(payload);
      stems.forEach((item) => handleAddGenerated(item, 'Demucs Stem'));
      setStatus(`${stems.length} stems ${placeOnTimeline ? 'placed at the playhead.' : 'added to the project.'}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Stem separation failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const selectedClipMedia = selectedClip ? mediaItems.find((item) => item.id === selectedClip.mediaId) : null;
  const mireloClip = selectedClip && selectedClipMedia?.type === 'video' ? selectedClip : null;
  const mireloRange = mireloClip ? mireloRangeForClip(mireloClip) : null;
  const mireloDuration = mireloSeconds ?? mireloRange?.duration ?? MIRELO_MAX_SECONDS;
  useEffect(() => { setMireloSeconds(null); }, [selectedClip?.id]);

  /** Where the first result went, for the status line. */
  const placedWhere = () => (placeOnTimeline && onAddToTimeline ? 'placed at the playhead' : 'added to the project');

  const handleMirelo = async () => {
    if (!mireloClip || !mireloRange || !selectedClipMedia) { setStatus('Select a video clip on the timeline first.'); return; }
    const duration = clampMireloSeconds(mireloDuration);
    const variants = clampMireloVariants(mireloVariants);
    setIsRunning(true);
    try {
      const services = getSoundAudioServices();
      const readSource = once(() => toFalSource(selectedClipMedia.url, services.urlToPayload, 'video'));
      const options = {
        textPrompt: mireloPrompt.trim() || undefined,
        startOffset: mireloRange.startOffset,
        duration,
        numSamples: variants,
        sourceName: selectedClipMedia.name,
        onStatus: setStatus,
      };
      let pickedUp = false;
      const outcome = await runPaidFalSound(paidFalDeps, mireloQuestion({ clipName: selectedClipMedia.name, startOffset: mireloRange.startOffset, duration, variants }), async () => {
        setStatus(pickedUp ? PICKING_UP : 'Reading the video…');
        return services.mireloSfx(await readSource(), options);
      }, { isRunning: async () => services.mireloSfxRunning(await readSource(), options), announce: () => { pickedUp = true; setStatus(PICKING_UP); } });
      if (outcome.stopped) { setStatus(outcome.stopped); return; }
      const items = outcome.value ?? [];
      if (!items.length) throw new Error('Mirelo SFX returned no audio.');
      // the first variant may go to the timeline; the others are alternatives and stay in the project
      items.slice(1).forEach((item) => handleAddGenerated(item, undefined, false));
      handleAddGenerated(items[0]);
      setStatus(`Variant 1 ${placedWhere()}${items.length > 1 ? `; ${items.length - 1} more in the project` : ''}.${pickedUp ? PICKED_UP : ''}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Mirelo SFX failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const handleSamAudio = async () => {
    if (!samPrompt.trim()) { setStatus('Say which sound to isolate: pick a preset or describe it.'); return; }
    const url = demucsUrl.trim();
    const file = demucsFile;
    if (!file && !url) { setStatus('Choose an audio or video file, a library clip or the selected clip first.'); return; }
    const sourceName = file?.name
      || [...mediaItems, ...projectAudio].find((item) => item.url === url)?.name
      || libraryAssets.find((asset) => asset.url === url)?.name
      || url.split(/[?#]/)[0].split('/').pop()
      || 'audio';
    const prompt = resolveSamAudioPrompt(samPrompt);
    setIsRunning(true);
    try {
      const services = getSoundAudioServices();
      const readSource = once(async () => (file
        ? { base64: await fileToBase64(file), mimeType: pickedFileMimeType(file) }
        : toFalSource(url, services.urlToPayload, 'audio-or-video')));
      const options = { includeResidual: samIncludeRest, acceleration: samQuality, sourceName, onStatus: setStatus };
      let pickedUp = false;
      const outcome = await runPaidFalSound(paidFalDeps, samAudioQuestion({ sourceName, prompt, includeResidual: samIncludeRest }), async () => {
        setStatus(pickedUp ? PICKING_UP : 'Reading the source…');
        return services.samAudio(await readSource(), samPrompt, options);
      }, { isRunning: async () => services.samAudioRunning(await readSource(), samPrompt, options), announce: () => { pickedUp = true; setStatus(PICKING_UP); } });
      if (outcome.stopped) { setStatus(outcome.stopped); return; }
      const items = outcome.value ?? [];
      if (!items.length) throw new Error('SAM Audio returned no track.');
      items.slice(1).forEach((item) => handleAddGenerated(item, undefined, false));
      handleAddGenerated(items[0]);
      setStatus(`“${prompt}” ${placedWhere()}${items.length > 1 ? '; the rest is in the project' : ''}.${pickedUp ? PICKED_UP : ''}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'SAM Audio separation failed.');
    } finally {
      setIsRunning(false);
    }
  };

  const useSelectedClipForStems = () => {
    if (!selectedClipMedia) return;
    setDemucsUrl(selectedClipMedia.url);
    setDemucsFile(null);
    setStatus(`Using “${selectedClipMedia.name}” as the stem source.`);
  };

  /* ─── Browser (left) ─── */

  const addLibrarySound = (asset: LibraryAsset) => {
    if (!asset.url) return;
    onAddToTimeline?.(mediaItems.find((item) => item.url === asset.url)
      ?? { id: `media-lib-${Date.now().toString(36)}`, name: asset.name, type: 'audio', url: asset.url, source: 'upload', duration: asset.duration, prompt: asset.prompt, generatedBy: asset.generatedBy });
    setStatus(`“${asset.name}” placed at the playhead.`);
  };

  const latestSong = generated.find((item) => item.musicInfo);

  const generatePanel = (
    <div className="fl-gen">
      <div className="fl-gen__tools" role="tablist" aria-label="Generate">
        {GENERATE_TOOLS.map((tool) => (
          <button key={tool.id} type="button" data-automation-id={`sound-generate-tool-${tool.id}`} role="tab" aria-selected={generateTool === tool.id} className={`fl-gen__tool ${generateTool === tool.id ? 'fl-gen__tool--active' : ''}`} onClick={() => setGenerateTool(tool.id)}>{tool.label}</button>
        ))}
      </div>

      {generateTool === 'voice' && (
        <div className="fl-form">
          <select aria-label="Voice provider" value={voiceProvider} onChange={(event) => {
            const provider = event.target.value as VoiceProvider;
            setVoiceProvider(provider);
            saveSoundProviderPref(providerScope, { voice: provider });
          }} className="app-select">
            <option value="elevenlabs">ElevenLabs</option>
            <option value="minimax">Minimax Speech 02 HD</option>
            {(voiceProvider === 'custom' || listEndpointChoices('audio').length > 0) && <option value="custom">Your voice endpoint</option>}
          </select>
          <textarea value={voiceText} onChange={(event) => setVoiceText(event.target.value)} placeholder="What should the voice say?" rows={5} className="app-textarea" />
          {voiceProvider === 'elevenlabs' ? (
            <details className="fl-form__advanced">
              <summary>Voice settings</summary>
              <label>Voice ID<input value={voiceId} onChange={(event) => setVoiceId(event.target.value)} className="app-input" /></label>
              <label>Model<input value={voiceModelId} maxLength={100} onChange={(event) => { setVoiceModelId(event.target.value); saveSoundProviderPref(providerScope, { voiceModelId: event.target.value }); }} onBlur={() => { if (!voiceModelId.trim()) setVoiceModelId(resolveSoundProviders(providerScope).voiceModelId); }} className="app-input" /></label>
              <label>Output<input value={voiceOutputFormat} onChange={(event) => setVoiceOutputFormat(event.target.value)} className="app-input" /></label>
            </details>
          ) : voiceProvider === 'custom' ? (
            <p className="fl-form__hint">Speaks with the voice endpoint you saved in Settings, AI providers (its own voice and length limit apply).</p>
          ) : (
            <details className="fl-form__advanced">
              <summary>Voice settings</summary>
              <label>Voice (optional)<input value={minimaxVoice} onChange={(event) => setMinimaxVoice(event.target.value)} className="app-input" /></label>
              <label>Speed · {minimaxSpeed.toFixed(2)}×<input type="range" min={0.5} max={1.5} step={0.05} value={minimaxSpeed} onChange={(event) => setMinimaxSpeed(Number(event.target.value))} /></label>
            </details>
          )}
          <button className="app-button app-primary w-full" data-automation-id="sound-generate-voice" onClick={handleGenerateVoice} disabled={isRunning}>{isRunning ? 'Generating…' : 'Generate voice'}</button>
          <PriceLine ask={voiceProvider === 'custom' ? { free: 'Your own endpoint: the app does not know its price' } : voiceProvider === 'minimax' ? { provider: 'replicate', kind: 'audio', model: 'minimax/speech-02-hd', units: 1 } : { provider: 'elevenlabs', kind: 'audio', units: voiceText.trim().length / 1000 }} />
        </div>
      )}

      {generateTool === 'music' && (
        <div className="fl-form">
          <select aria-label="Music provider" value={musicProvider} onChange={(event) => {
            const provider = event.target.value as MusicProvider;
            setMusicProvider(provider);
            saveSoundProviderPref(providerScope, { music: provider });
          }} className="app-select">
            <option value="lyria2">Google Lyria 2 · 30 s cue</option>
            <option value="sonauto-v3">Sonauto v3 · full song</option>
            <option value="eleven-music">Eleven Music · 3 s to 10 min, with parts</option>
          </select>
          <textarea value={musicPrompt} onChange={(event) => setMusicPrompt(event.target.value)} placeholder={musicProvider === 'eleven-music' && musicParts ? 'Style of the whole song (optional)' : 'Style, tempo, mood, instruments…'} rows={4} className="app-textarea" />
          {musicProvider === 'lyria2' ? (
            <p className="fl-form__hint">Lyria 2 always makes about 30 seconds. Trim or repeat it on the timeline.</p>
          ) : musicProvider === 'eleven-music' ? (<>
            <label className="fl-form__check"><input type="checkbox" data-automation-id="sound-music-parts" checked={musicParts !== null} onChange={(event) => setMusicParts(event.target.checked ? [newPart()] : null)} />Write the song in parts, with lyrics</label>
            {musicParts ? <ElevenMusicParts parts={musicParts} onChange={setMusicParts} /> : (<>
              <label className="fl-form__inline">Length<input type="number" min={ELEVEN_MUSIC_SECONDS.min} max={ELEVEN_MUSIC_SECONDS.max} value={musicDuration} onChange={(event) => setMusicDuration(Number(event.target.value) || 60)} className="app-input" /><span>s</span></label>
              <label className="fl-form__check"><input type="checkbox" checked={sonautoInstrumental} onChange={(event) => setSonautoInstrumental(event.target.checked)} />Instrumental</label>
            </>)}
          </>) : (
            <><label className="fl-form__inline">Length, about<select value={Math.min(270, Math.max(30, Math.round(musicDuration / 30) * 30))} onChange={(event) => setMusicDuration(Number(event.target.value))} className="app-select">{[30, 60, 90, 120, 150, 180, 210, 240, 270].map((seconds) => <option key={seconds} value={seconds}>{seconds} s</option>)}</select></label>
            <label className="fl-form__check"><input type="checkbox" checked={sonautoInstrumental} onChange={(event) => setSonautoInstrumental(event.target.checked)} />Instrumental</label></>
          )}
          <button className="app-button app-primary w-full" data-automation-id="sound-generate-music" onClick={() => handleGenerateMusic('music')} disabled={isRunning}>{isRunning ? 'Generating…' : 'Generate music'}</button>
          <PriceLine ask={musicProvider === 'lyria2' ? { provider: 'replicate', kind: 'audio', model: 'google/lyria-2', units: 1 } : musicProvider === 'eleven-music' ? { provider: 'elevenlabs', kind: 'audio', model: ELEVEN_MUSIC_MODEL } : { provider: 'sonauto', kind: 'audio', model: 'v3-preview', units: 1 }} />
          {latestSong && <><p className="fl-form__hint">Last song: {latestSong.name}</p><MusicInfoCard key={latestSong.id} item={latestSong} open /></>}
        </div>
      )}

      {generateTool === 'sfx' && (
        <div className="fl-form">
          <select value={sfxModel} onChange={(event) => setSfxModel(event.target.value as SfxModel)} className="app-select" aria-label="Sound effects model" data-automation-id="sound-sfx-model">
            <option value="elevenlabs">ElevenLabs · from a description</option>
            <option value="mirelo">Mirelo SFX 2.0 · follows the selected video clip</option>
          </select>
          {sfxModel === 'elevenlabs' ? (<>
          <textarea value={sfxPrompt} onChange={(event) => setSfxPrompt(event.target.value)} placeholder="Whoosh, impact, rain on a tin roof…" rows={4} className="app-textarea" />
          <label className="fl-form__inline">Duration<input type="number" min={0.5} max={30} step={0.5} value={sfxDuration} onChange={(event) => setSfxDuration(Number(event.target.value) || 6)} onBlur={() => setSfxDuration(clampEffectSeconds(sfxDuration))} className="app-input" /><span>s</span></label>
          <label className="fl-form__check"><input type="checkbox" data-automation-id="sound-sfx-loop" checked={sfxLoop} onChange={(event) => setSfxLoop(event.target.checked)} />Loop: the end runs into the start, for ambience</label>
          <button className="app-button app-primary w-full" data-automation-id="sound-generate-sfx" onClick={() => handleGenerateMusic('sfx')} disabled={isRunning}>{isRunning ? 'Generating…' : 'Generate SFX'}</button>
          <PriceLine ask={{ provider: 'elevenlabs', kind: 'audio', model: SOUND_EFFECT_MODEL, units: sfxDuration / 60 }} />
          </>) : (<>
          <p className="fl-form__hint">
            {mireloClip && mireloRange
              ? `“${selectedClipMedia?.name}”: from ${mireloRange.startOffset.toFixed(1)} s of the video, clip length ${mireloRange.clipSeconds.toFixed(1)} s. Mirelo covers at most ${MIRELO_MAX_SECONDS} s. To line the sound up, put the playhead at the clip start (${formatTimecode(mireloClip.start)}).`
              : 'Select a video clip on the timeline: Mirelo makes sound effects that follow its picture.'}
            {mireloClip && (mireloClip.speed ?? 1) !== 1 ? ' This clip has a changed speed, so the effects will not stay in step with it.' : ''}
          </p>
          <textarea value={mireloPrompt} onChange={(event) => setMireloPrompt(event.target.value)} placeholder="Optional: steer the effects (footsteps on gravel, distant thunder…)" rows={3} className="app-textarea" />
          <label className="fl-form__inline">Duration<input type="number" min={1} max={MIRELO_MAX_SECONDS} step={0.5} value={mireloDuration} onChange={(event) => setMireloSeconds(Number(event.target.value) || null)} onBlur={() => { if (mireloSeconds !== null) setMireloSeconds(clampMireloSeconds(mireloSeconds)); }} className="app-input" /><span>s</span></label>
          <label className="fl-form__inline">Variants<input type="number" min={1} max={4} value={mireloVariants} onChange={(event) => setMireloVariants(clampMireloVariants(Number(event.target.value)))} className="app-input" /></label>
          <button className="app-button app-primary w-full" data-automation-id="sound-generate-mirelo" onClick={handleMirelo} disabled={isRunning || !mireloClip}>{isRunning ? 'Generating…' : 'Generate from video…'}</button>
          <PriceLine ask={{ provider: 'fal', kind: 'audio', model: 'mirelo-ai/sfx2.0/video-to-audio', units: mireloDuration * mireloVariants }} />
          </>)}
        </div>
      )}

      {generateTool === 'stems' && (
        <div className="fl-form">
          <select value={stemModel} onChange={(event) => setStemModel(event.target.value as StemModel)} className="app-select" aria-label="Separation model" data-automation-id="sound-stems-model">
            <option value="demucs">Demucs · vocals, drums, bass, other</option>
            <option value="sam-audio">SAM Audio · one sound you name</option>
          </select>
          {stemModel === 'demucs' ? (
            <p className="fl-form__hint">Split a mix into vocals, drums, bass and other with Demucs.</p>
          ) : (<>
            <p className="fl-form__hint">Isolate one sound from an audio or video file with SAM Audio (runs on fal). The whole file is processed, not only the trimmed part of a clip.</p>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Sound presets">
              {SAM_AUDIO_PRESETS.map((preset) => (
                <button key={preset.id} type="button" data-automation-id={`sound-sam-preset-${preset.id}`} aria-pressed={samPrompt === preset.prompt} className={`edit-text-btn ${samPrompt === preset.prompt ? 'edit-text-btn--primary' : 'edit-text-btn--outline'}`} onClick={() => setSamPrompt(preset.prompt)}>{preset.label}</button>
              ))}
            </div>
            <input value={samPrompt} onChange={(event) => setSamPrompt(event.target.value)} placeholder="Which sound? (dog barking, footsteps…)" aria-label="Sound to isolate" className="app-input" data-automation-id="sound-sam-prompt" />
            <label className="fl-form__inline">Quality<select value={samQuality} onChange={(event) => setSamQuality(event.target.value as SamQuality)} className="app-select"><option value="fast">Fast</option><option value="balanced">Balanced</option><option value="quality">Quality</option></select></label>
            <label className="fl-form__check"><input type="checkbox" checked={samIncludeRest} onChange={(event) => setSamIncludeRest(event.target.checked)} />Also return everything else</label>
          </>)}
          {selectedClipMedia && (selectedClipMedia.type === 'audio' || selectedClipMedia.type === 'video') && (
            <button type="button" className="edit-text-btn edit-text-btn--outline w-full justify-center" onClick={useSelectedClipForStems}>Use selected clip · {selectedClipMedia.name}</button>
          )}
          <label className="fl-form__file">
            <span>{demucsFile ? demucsFile.name : stemModel === 'sam-audio' ? 'Choose an audio or video file' : 'Choose an audio file'}</span>
            <input type="file" accept={stemModel === 'sam-audio' ? 'audio/*,video/*' : 'audio/*'} onChange={(event) => { setDemucsFile(event.target.files?.[0] || null); if (event.target.files?.[0]) setDemucsUrl(''); }} />
          </label>
          <input value={demucsUrl} onChange={(event) => { setDemucsUrl(event.target.value); if (event.target.value) setDemucsFile(null); }} placeholder="…or paste an audio URL" className="app-input" />
          {stemModel === 'demucs' ? (
            <button className="app-button app-primary w-full" data-automation-id="sound-generate-stems" onClick={handleDemucs} disabled={isRunning}>{isRunning ? 'Separating…' : 'Separate stems'}</button>
          ) : (
            <button className="app-button app-primary w-full" data-automation-id="sound-generate-sam-audio" onClick={handleSamAudio} disabled={isRunning}>{isRunning ? 'Separating…' : 'Separate with SAM Audio…'}</button>
          )}
          <PriceLine ask={stemModel === 'demucs' ? { provider: 'replicate', kind: 'audio', model: 'facebookresearch/demucs', units: 4 } : { provider: 'fal', kind: 'audio', model: 'fal-ai/sam-audio/separate' }} />
        </div>
      )}

      <label className="fl-form__check fl-gen__place">
        <input type="checkbox" checked={placeOnTimeline} onChange={(event) => setPlaceOnTimeline(event.target.checked)} disabled={!onAddToTimeline} />
        Place result at the playhead in the timeline
      </label>
    </div>
  );

  const libraryPanel = (
    <div className="fl-library">
      <label className="fx-search">
        <SearchIcon className="fx-search__icon" />
        <input type="search" value={librarySearch} onChange={(event) => setLibrarySearch(event.target.value)} placeholder="Search by name or description" aria-label="Search audio by name or description" />
      </label>
      {libraryError && <div className="fl-form__hint" style={{ color: 'var(--app-warm)' }}>{libraryError}</div>}
      <div className="fl-library__section">Project</div>
      <div className="fl-library__list">
        {filteredProjectAudio.map((item) => (
          <div key={item.id} className="fl-library__item">
            <div className="fl-library__item-head">
              <AudioIcon className="w-3.5 h-3.5" />
              <span title={item.name}>{item.name}</span>
              {item.duration ? <small>{formatTimecode(item.duration).slice(3)}</small> : null}
            </div>
            {item.prompt && <p className="text-[11px] text-fg-muted truncate" title={item.prompt}>{item.prompt}</p>}
            <audio controls preload="none" src={item.url} />
            <MusicInfoCard item={item} />
            <div className="fl-library__item-actions">
              {onAddToTimeline && <button type="button" className="edit-text-btn edit-text-btn--primary" onClick={() => onAddToTimeline(item)}><AddIcon className="w-3 h-3" />Timeline</button>}
              <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={() => { setDemucsUrl(item.url); setDemucsFile(null); setBrowserTab('generate'); setGenerateTool('stems'); }}>Stems</button>
            </div>
          </div>
        ))}
        {projectAudio.length > 0 && filteredProjectAudio.length === 0 && <div className="fl-form__hint">No sound in this project matches your search.</div>}
        {projectAudio.length === 0 && <div className="fl-form__hint">No audio in this project yet — generate some or import it on the Media page.</div>}
      </div>
      <div className="fl-library__section">Library</div>
      <div className="fl-library__list">
        {filteredLibraryAudio.map((asset) => (
          <div key={asset.id} className="flex items-center gap-1">
          <button type="button" className="fl-library__asset flex-1 min-w-0" onClick={() => { if (asset.url) { setDemucsUrl(asset.url); setDemucsFile(null); } }} title="Use as stem source">
            <PlayIcon className="w-3 h-3" />
            <span>
              <strong>{asset.name}</strong>
              <small>{asset.projectName}{asset.prompt ? ` · ${asset.prompt.slice(0, 80)}` : ''}</small>
            </span>
          </button>
          {onAddToTimeline && <button type="button" className="edit-text-btn edit-text-btn--outline" aria-label={`Put ${asset.name} on the timeline`} onClick={() => addLibrarySound(asset)}><AddIcon className="w-3 h-3" />Timeline</button>}
          </div>
        ))}
        {filteredLibraryAudio.length === 0 && !libraryLoading && <div className="fl-form__hint">No library audio found.</div>}
        {libraryLoading && <div className="fl-form__hint">Loading library…</div>}
      </div>
    </div>
  );

  const left = (
    <div className="fl-browser">
      <div className="fl-browser__tabs edit-seg" role="tablist" aria-label="Sound browser">
        {([
          { id: 'generate', label: 'Generate', icon: SparklesIcon },
          { id: 'library', label: 'Library', icon: AudioIcon },
          { id: 'master', label: 'Mastering', icon: MusicNoteIcon },
        ] as Array<{ id: BrowserTab; label: string; icon: React.FC<{ className?: string }> }>).map((tab) => (
          <button key={tab.id} type="button" data-automation-id={`sound-browser-tab-${tab.id}`} role="tab" aria-selected={browserTab === tab.id} className={`edit-seg__item ${browserTab === tab.id ? 'edit-seg__item--active' : ''}`} onClick={() => setBrowserTab(tab.id)}>
            <tab.icon className="w-3 h-3" />
            {tab.label}
          </button>
        ))}
      </div>
      <div className="fl-browser__body">
        {browserTab === 'generate' && generatePanel}
        {browserTab === 'library' && libraryPanel}
        {browserTab === 'master' && (
          <div className="fl-master">
            <AudioMasteringPanel audioSources={masteringAudioSources} currentProjectPath={currentProjectPath} onAddGeneratedMedia={handleAddGenerated} />
          </div>
        )}
      </div>
      {selectedClip && selectedClipMedia?.type === 'audio' && props.onMarkersChange && (
        <BeatMarkers clip={selectedClip} media={selectedClipMedia} markers={props.markers ?? []} onChange={props.onMarkersChange} onStatus={setStatus} />
      )}
      {status && <div className="fl-browser__status" role="status">{status}</div>}
    </div>
  );

  return left;
};

export default SoundBrowser;
