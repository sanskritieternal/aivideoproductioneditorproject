import { formatDay } from '../utils/formatDay';
import { PriceLine } from '../components/PriceLine';
import type { PriceAsk } from '../services/priceLine';
import { voiceoverKey } from '../services/keepYours';
import LipSyncTab from './avatar/LipSyncTab';
import SwapTab, { type SwapSeed } from './avatar/SwapTab';
import LikenessConsentCard from '../components/LikenessConsentCard';
import { checkLikeness, type LikenessAnswer } from '../services/aiChange';
import React, { useEffect, useMemo, useState, useSyncExternalStore , useRef } from 'react';
import { useModelPrefs } from '../components/ModelPicker';
import { isModelOptionVisible } from '../services/modelPrefs';
import { isTalkingPictureModel } from '../data/talkingPictures';
import { ModelStopNote } from '../components/ModelStopNote';
import { AvatarProfile, MediaItem, type ReferenceItem } from '../types';
import { generateAvatarVideo, type AvatarModelMode } from '../services/avatarGeneration';
import { ElevenLabsVoice, fetchElevenLabsVoices, generateSpeechWithElevenLabs } from '../services/elevenLabsService';
import { fileToBase64, getBase64FromUrl } from '../utils/helpers';
import { AddIcon, UploadIcon, UserCircleIcon } from '../components/icons';
import { ActionBar } from '../components/calm/CalmParts';
import './generatorsCalm.css';
import { defineModelCatalog, describeModelStatus, findModelCapability } from '../services/modelCapabilityRegistry';
import { confirmAction, notify } from '../services/appDialogs';
import { isEndpointModelId, subscribeCustomEndpoints } from '../services/customEndpoints';
import { avatarEndpointOptions, endpointOptions, endpointPickerSignature } from '../services/endpointPages';
import type { EndpointModelId } from '../services/aiProviderDefaults';
import { generateWithEndpoint } from '../services/endpointGenerate';

interface AvatarWorkspaceProps {
  mediaItems?: MediaItem[];
  /** The project's characters, for Swap character. */
  references?: ReferenceItem[];
  avatars: AvatarProfile[];
  onUpdateAvatars: React.Dispatch<React.SetStateAction<AvatarProfile[]>>;
  onAddGeneratedMedia?: (item: MediaItem) => void;
  /** Opens on Swap character with this clip. */
  swapSeed?: SwapSeed | null;
}

/** A built-in avatar mode, or the id of one of the user's own video endpoints that takes a voice track. */
type ModelMode = AvatarModelMode | EndpointModelId;

const VOICE_MODEL_OPTIONS = defineModelCatalog(['avatar-workspace', 'assistant'], 'voice', [
  { id: 'eleven_multilingual_v2', label: 'Multilingual v2', provider: 'ElevenLabs' },
  { id: 'eleven_turbo_v2_5', label: 'Turbo v2.5', provider: 'ElevenLabs' },
  { id: 'eleven_monolingual_v1', label: 'Monolingual v1', provider: 'ElevenLabs' },
  { id: 'eleven_v4', label: 'v4', provider: 'ElevenLabs' },
  { id: 'eleven_v4_turbo', label: 'v4 Turbo', provider: 'ElevenLabs' },
], () => ({
  tasks: ['voice-synthesis'],
  inputs: { prompt: true },
  availability: { kind: 'provider-configuration', providerSetting: 'elevenlabs' },
}));

const AVATAR_MODEL_OPTIONS: Array<{ id: ModelMode; label: string; provider: string; task: 'image-to-video' | 'video-to-video'; audio?: 'required' }> = defineModelCatalog(['avatar-workspace', 'assistant'], 'video', [
  { id: 'omni-human', label: 'OmniHuman (avatar + audio)', provider: 'Replicate', task: 'image-to-video', audio: 'required' },
  { id: 'aurora-fal', label: 'Creatify Aurora (avatar + audio)', provider: 'FAL', task: 'image-to-video', audio: 'required' },
  { id: 'h3-lipsync-fal', label: 'MiniMax H3 Max Lip Sync (avatar + audio)', provider: 'FAL', task: 'image-to-video', audio: 'required' },
  { id: 'wan-replace', label: 'Wan Animate Replace (video + avatar)', provider: 'Replicate', task: 'video-to-video' },
  { id: 'wan-i2v', label: 'Wan 2.2 Animate (image to video)', provider: 'Replicate', task: 'image-to-video' },
  { id: 'kling-26', label: 'Kling 2.6 (text or image)', provider: 'Replicate', task: 'image-to-video' },
  { id: 'kling-motion', label: 'Kling Motion Control', provider: 'Replicate', task: 'video-to-video' },
], (option) => ({
  tasks: [option.task],
  inputs: { prompt: true, image: 'required', ...(option.task === 'video-to-video' ? { video: 'required' as const } : {}), ...(option.audio ? { audio: option.audio } : {}) },
  availability: { kind: 'provider-configuration', providerSetting: option.provider.toLowerCase() },
}));

const VOICE_OUTPUT_FORMATS = [
  { id: 'mp3_44100_128', label: 'MP3 44.1k 128kbps' },
  { id: 'mp3_22050_32', label: 'MP3 22k 32kbps' },
  { id: 'pcm_16000', label: 'PCM 16k' },
  { id: 'ulaw_8000', label: 'uLaw 8k' },
];

const fileToPayload = async (file: File) => {
  const base64 = await fileToBase64(file);
  return { base64, mimeType: file.type || 'application/octet-stream' };
};

const urlToImagePayload = async (url: string) => {
  const { base64, mimeType } = await getBase64FromUrl(url);
  return { base64, mimeType: mimeType || 'image/png' };
};

const urlToAudioPayload = async (url: string) => {
  const { base64, mimeType } = await getBase64FromUrl(url);
  return { base64, mimeType: mimeType || 'audio/mpeg' };
};

type AvatarTab = 'avatar' | 'lip-sync' | 'swap';
const AVATAR_TABS: Array<{ id: AvatarTab; label: string; hint: string }> = [
  { id: 'avatar', label: 'Talking avatar', hint: 'A picture speaks, or takes part in a scene.' },
  { id: 'lip-sync', label: 'Lip sync', hint: 'A person in a video says your recording.' },
  { id: 'swap', label: 'Swap character', hint: 'Your character takes the place of a person in a video.' },
];

const AvatarWorkspace: React.FC<AvatarWorkspaceProps> = ({ avatars, mediaItems = [], references = [], onUpdateAvatars, onAddGeneratedMedia, swapSeed }) => {
  useModelPrefs();
  const [tab, setTab] = useState<AvatarTab>(swapSeed ? 'swap' : 'avatar');
  const [likeness, setLikeness] = useState<LikenessAnswer | ''>('');
  const [likenessPerson, setLikenessPerson] = useState('');
  const [selectedAvatarId, setSelectedAvatarId] = useState<string | null>(avatars[0]?.id ?? null);
  const [newAvatarName, setNewAvatarName] = useState('');
  const [newAvatarFile, setNewAvatarFile] = useState<File | null>(null);
  const [newAvatarPreviewUrl, setNewAvatarPreviewUrl] = useState<string | null>(null);

  const [modelMode, setModelMode] = useState<ModelMode>('omni-human');
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [voiceText, setVoiceText] = useState('');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  /** What the voiceover in audioUrl was made from (audit F-0016). */
  const audioFrom = useRef('');
  const [voiceOptions, setVoiceOptions] = useState<ElevenLabsVoice[]>([]);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
  const [voiceModelId, setVoiceModelId] = useState(VOICE_MODEL_OPTIONS[0]?.id || 'eleven_multilingual_v2');
  // The user's own voice endpoints (Settings, AI providers) join the voice models (APP-463). The avatar video models need an audio track
  // and an endpoint takes no audio as input, so only the voiceover step can use one.
  useSyncExternalStore(subscribeCustomEndpoints, endpointPickerSignature, endpointPickerSignature);
  const voiceEndpointOptions = endpointOptions('audio');
  // Video endpoints of the user's own that take a voice track join the avatar models.
  const avatarEndpoints = avatarEndpointOptions();
  const endpointMode = isEndpointModelId(modelMode, 'video');
  const [voiceOutputFormat, setVoiceOutputFormat] = useState(VOICE_OUTPUT_FORMATS[0]?.id || 'mp3_44100_128');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [startImageFile, setStartImageFile] = useState<File | null>(null);

  const [wanResolution, setWanResolution] = useState<'720' | '480'>('720');
  const [wanFps, setWanFps] = useState(24);
  const [wanRefertNum, setWanRefertNum] = useState<1 | 5>(1);
  const [wanMergeAudio, setWanMergeAudio] = useState(true);
  const [wanGoFast, setWanGoFast] = useState(true);
  const [wanFrames, setWanFrames] = useState(81);
  const [wanInterpolate, setWanInterpolate] = useState(false);

  const [klingAspect, setKlingAspect] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [klingDuration, setKlingDuration] = useState<5 | 10>(5);
  const [klingAudio, setKlingAudio] = useState(true);
  const [klingMode, setKlingMode] = useState<'std' | 'pro'>('std');
  const [klingKeepSound, setKlingKeepSound] = useState(true);
  const [klingOrientation, setKlingOrientation] = useState<'image' | 'video'>('image');
  const [auroraResolution, setAuroraResolution] = useState<'720p' | '480p'>('720p');
  const [h3Resolution, setH3Resolution] = useState<'480p' | '720p' | '1080p' | '1440p'>('720p');

  const [status, setStatus] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);

  const audioPreviewUrl = useMemo(() => {
    if (audioFile) return URL.createObjectURL(audioFile);
    return audioUrl;
  }, [audioFile, audioUrl]);

  useEffect(() => {
    if (!selectedAvatarId && avatars.length > 0) {
      setSelectedAvatarId(avatars[0].id);
    }
    if (selectedAvatarId && !avatars.find(a => a.id === selectedAvatarId)) {
      setSelectedAvatarId(avatars[0]?.id ?? null);
    }
  }, [avatars, selectedAvatarId]);

  useEffect(() => {
    return () => {
      if (newAvatarPreviewUrl) {
        URL.revokeObjectURL(newAvatarPreviewUrl);
      }
    };
  }, [newAvatarPreviewUrl]);

  useEffect(() => {
    return () => {
      if (audioFile && audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl);
      }
    };
  }, [audioFile, audioPreviewUrl]);

  useEffect(() => {
    return () => {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }
    };
  }, [audioUrl]);

  useEffect(() => {
    const needsVoice = modelMode === 'omni-human' || isTalkingPictureModel(modelMode) || isEndpointModelId(modelMode, 'video');
    if (!needsVoice || voiceStatus !== 'idle') return;
    setVoiceStatus('loading');
    fetchElevenLabsVoices()
      .then((voices) => {
        setVoiceOptions(voices);
        setVoiceStatus('ready');
        if (!selectedVoiceId && voices.length > 0) {
          setSelectedVoiceId(voices[0].voice_id);
        }
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        setVoiceError(message);
        setVoiceStatus('error');
      });
  }, [modelMode, voiceStatus, selectedVoiceId]);

  const selectedAvatar = useMemo(() => {
    return avatars.find(a => a.id === selectedAvatarId) || null;
  }, [avatars, selectedAvatarId]);

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (newAvatarPreviewUrl) {
      URL.revokeObjectURL(newAvatarPreviewUrl);
    }
    setNewAvatarFile(file);
    setNewAvatarPreviewUrl(file ? URL.createObjectURL(file) : null);
  };

  const handleCreateAvatar = async () => {
    if (!newAvatarName.trim()) {
      notify('Please name your avatar.');
      return;
    }
    if (!newAvatarFile) {
      notify('Please upload an avatar image.');
      return;
    }
    const base64 = await fileToBase64(newAvatarFile);
    const imageUrl = `data:${newAvatarFile.type || 'image/png'};base64,${base64}`;
    const newAvatar: AvatarProfile = {
      id: `avatar-${Date.now()}`,
      name: newAvatarName.trim(),
      imageUrl,
      createdAt: new Date().toISOString(),
    };
    onUpdateAvatars([...avatars, newAvatar]);
    setSelectedAvatarId(newAvatar.id);
    setNewAvatarName('');
    setNewAvatarFile(null);
    if (newAvatarPreviewUrl) {
      URL.revokeObjectURL(newAvatarPreviewUrl);
    }
    setNewAvatarPreviewUrl(null);
  };

  const handleDeleteAvatar = async (avatar: AvatarProfile) => {
    if (!(await confirmAction(`Delete avatar "${avatar.name}"?`, { confirmLabel: 'Delete avatar', danger: true }))) return;
    // The list may have changed while the question was open, so filter the current one.
    // If the deleted avatar was selected, the effect above moves the selection to the first one left.
    onUpdateAvatars((current) => current.filter(a => a.id !== avatar.id));
  };

  const speakVoiceText = (text: string): Promise<MediaItem> => (isEndpointModelId(voiceModelId, 'audio')
    ? generateWithEndpoint(voiceModelId, 'audio', { prompt: text })
    : generateSpeechWithElevenLabs(text, {
      voiceId: selectedVoiceId || undefined,
      modelId: voiceModelId || undefined,
      outputFormat: voiceOutputFormat || undefined,
    }));

  const voiceKeyNow = () => voiceoverKey(voiceText, voiceModelId, selectedVoiceId || '', voiceOutputFormat);

  const handleGenerateVoiceover = async () => {
    if (!voiceText.trim()) {
      notify('Please enter voiceover text.');
      return;
    }
    setIsGeneratingAudio(true);
    setStatus('Generating voiceover audio...');
    try {
      const made = voiceKeyNow();
      const audioItem = await speakVoiceText(voiceText.trim());
      audioFrom.current = made;
      setAudioUrl(audioItem.url);
      setAudioFile(null);
      setStatus('Voiceover ready.');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus(`Voiceover generation failed: ${message}`);
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handleGenerate = async () => {
    if (!selectedAvatar?.imageUrl) {
      notify('Select an avatar with an image.');
      return;
    }
    if (!onAddGeneratedMedia) return;

    if (modelMode === 'omni-human' || isTalkingPictureModel(modelMode) || endpointMode) {
      if (!audioFile && !audioUrl && !voiceText.trim()) {
        notify('Please upload an audio file or enter voiceover text.');
        return;
      }
    }
    if (modelMode === 'wan-replace' || modelMode === 'kling-motion') {
      if (!videoFile) {
        notify(modelMode === 'wan-replace' ? 'Please upload a video to replace.' : 'Please upload a motion video.');
        return;
      }
    }
    const consent = modelMode === 'wan-replace' ? checkLikeness(likeness, likenessPerson) : null;
    if (consent && !consent.ok) {
      notify(consent.message ?? 'Say who is in the video first.');
      return;
    }
    if ((modelMode === 'wan-i2v' || modelMode === 'kling-26' || modelMode === 'kling-motion' || endpointMode) && !prompt.trim()) {
      notify('Please add a prompt.');
      return;
    }

    setIsGenerating(true);
    setStatus('Preparing request...');

    try {
      const avatarPayload = await urlToImagePayload(selectedAvatar.imageUrl);
      const resolveAudioPayload = async () => {
        if (audioFile) return fileToPayload(audioFile);
        // The recording is reused only while the words and the voice are the ones it was made from.
        if (audioUrl && (!voiceText.trim() || audioFrom.current === voiceKeyNow())) return urlToAudioPayload(audioUrl);
        if (voiceText.trim()) {
          setStatus('Generating voiceover audio...');
          const made = voiceKeyNow();
          const audioItem = await speakVoiceText(voiceText.trim());
          audioFrom.current = made;
          setAudioUrl(audioItem.url);
          return urlToAudioPayload(audioItem.url);
        }
        return null;
      };
      const needsAudio = modelMode === 'omni-human' || isTalkingPictureModel(modelMode) || endpointMode;
      const audioPayload = needsAudio ? await resolveAudioPayload() : null;
      if (needsAudio && !audioPayload) {
        notify('Please provide audio or voiceover text.');
        return;
      }
      if (endpointMode) {
        // The picture and the voice track go into the request of the user's own endpoint (it has {{imageBase64}} and {{audioBase64}} in its request).
        setStatus('Sending to your endpoint...');
        const endpointItem = await generateWithEndpoint(modelMode, 'video', {
          prompt: prompt.trim(),
          imageBase64: avatarPayload.base64, imageMimeType: avatarPayload.mimeType,
          audioBase64: audioPayload!.base64, audioMimeType: audioPayload!.mimeType,
        }, { onProgress: setStatus });
        onAddGeneratedMedia(endpointItem);
        setStatus('Video added to Media Bin.');
        return;
      }
      const needsVideo = modelMode === 'wan-replace' || modelMode === 'kling-motion';
      const item: MediaItem | null = await generateAvatarVideo({
        mode: modelMode as AvatarModelMode,
        avatarImage: avatarPayload,
        prompt,
        negativePrompt,
        audio: audioPayload,
        video: needsVideo && videoFile ? await fileToPayload(videoFile) : null,
        startImage: modelMode === 'kling-26' && startImageFile ? await fileToPayload(startImageFile) : null,
        settings: {
          wanResolution, wanFps, wanRefertNum, wanMergeAudio, wanGoFast, wanFrames, wanInterpolate,
          klingAspect, klingDuration, klingAudio, klingMode, klingKeepSound, klingOrientation,
          auroraResolution, h3Resolution,
        },
        ...(consent?.consent ? { consent: consent.consent } : {}),
        onStatus: setStatus,
      });

      if (item) {
        onAddGeneratedMedia(item);
        setStatus('Video added to Media Bin.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      notify(`Avatar generation failed: ${message}`, { tone: 'error' });
    } finally {
      setIsGenerating(false);
    }
  };

  // Priced per second of the result: the length is known beforehand only where the user picks it.
  const avatarPrice: PriceAsk = endpointMode ? { free: 'Your own endpoint: the app does not know its price' }
    : modelMode === 'omni-human' ? { provider: 'replicate', kind: 'video', model: 'bytedance/omni-human' }
    : modelMode === 'aurora-fal' ? { provider: 'fal', kind: 'video', model: 'fal-ai/creatify/aurora' }
    : modelMode === 'h3-lipsync-fal' ? { provider: 'fal', kind: 'video', model: 'minimax/h3-max/lip-sync/image-to-video' }
    : modelMode === 'wan-replace' ? { provider: 'replicate', kind: 'video', model: 'wan-video/wan-2.2-animate-replace' }
    : modelMode === 'wan-i2v' ? { provider: 'replicate', kind: 'video', model: 'wan-video/wan-2.2-i2v-fast', units: wanFrames / Math.max(1, wanFps) }
    : modelMode === 'kling-motion' ? { provider: 'replicate', kind: 'video', model: 'kwaivgi/kling-v2.6-motion-control' }
    : { provider: 'replicate', kind: 'video', model: 'kwaivgi/kling-v2.6', units: klingDuration };

  return (
    <div className="studio-workspace avatar-workspace wb-shell bg-panel text-fg">
      <header className="wb-topbar">
        <ActionBar title="AI Avatar Studio" hint={AVATAR_TABS.find((entry) => entry.id === tab)!.hint}>
          <div role="tablist" aria-label="Avatar tools" className="flex gap-1">
            {AVATAR_TABS.map((entry) => (
              <button key={entry.id} type="button" role="tab" aria-selected={tab === entry.id} className={`app-button ${tab === entry.id ? 'app-primary' : 'app-secondary'}`} onClick={() => setTab(entry.id)}>{entry.label}</button>
            ))}
          </div>
          {tab === 'avatar' && <>
          {status && <span className="text-xs text-accent" role="status">{status}</span>}
          <PriceLine ask={avatarPrice} />
          <button
            onClick={handleGenerate}
            disabled={isGenerating || !selectedAvatar}
            className="app-button app-primary disabled:opacity-50"
          >
            {isGenerating ? 'Generating...' : 'Generate'}
          </button>
          </>}
        </ActionBar>
      </header>
      <div className="flex-1 min-h-0 overflow-auto p-6 pb-24">
      {tab === 'lip-sync' && <LipSyncTab mediaItems={mediaItems} onAddGeneratedMedia={onAddGeneratedMedia} />}
      {tab === 'swap' && <SwapTab seed={swapSeed} mediaItems={mediaItems} references={references} avatars={avatars} onAddGeneratedMedia={onAddGeneratedMedia} />}
      <div className={tab === 'avatar' ? 'flex flex-col lg:flex-row gap-6' : 'hidden'}>
        <div className="lg:w-80 w-full flex-shrink-0 space-y-6">
          <div className="bg-card/70 border border-line rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-4">
              <UserCircleIcon className="w-5 h-5 text-accent" />
              <h2 className="text-lg font-semibold">Avatar Library</h2>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                value={newAvatarName}
                onChange={(e) => setNewAvatarName(e.target.value)}
                placeholder="Avatar name"
                className="w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
              />
              <label className="flex items-center gap-2 text-sm text-fg-muted cursor-pointer">
                <UploadIcon className="w-4 h-4" />
                <span>Upload reference image</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarFileChange} />
              </label>
              {newAvatarPreviewUrl && (
                <img src={newAvatarPreviewUrl} alt="Avatar preview" className="rounded-lg max-h-40 w-full object-cover" />
              )}
              <button
                onClick={handleCreateAvatar}
                className="app-button app-secondary w-full justify-center gap-2"
              >
                <AddIcon className="w-4 h-4" /> Create Avatar
              </button>
            </div>
          </div>

          <div className="bg-card/70 border border-line rounded-2xl p-4">
            <h3 className="text-sm uppercase tracking-wide text-fg-muted mb-3">Saved Avatars</h3>
            {avatars.length === 0 && (
              <p className="text-sm text-fg-subtle">No avatars yet. Add one above.</p>
            )}
            <div className="space-y-3">
              {avatars.map((avatar) => (
                <div
                  key={avatar.id}
                  className={`w-full flex items-center gap-1 p-2 rounded-xl border ${
                    selectedAvatarId === avatar.id ? 'border-accent bg-panel/60' : 'border-line bg-panel/30'
                  }`}
                >
                  <button type="button" aria-pressed={selectedAvatarId === avatar.id} onClick={() => setSelectedAvatarId(avatar.id)} className="flex min-w-0 flex-1 items-center gap-3">
                  {avatar.imageUrl ? (
                    <img src={avatar.imageUrl} alt={avatar.name} className="w-12 h-12 rounded-lg object-cover" />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-raised flex items-center justify-center">
                      <UserCircleIcon className="w-6 h-6 text-fg-muted" />
                    </div>
                  )}
                  <div className="flex-1 text-left">
                    <div className="text-sm font-semibold">{avatar.name}</div>
                    <div className="text-xs text-fg-subtle">{formatDay(avatar.createdAt)}</div>
                  </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${avatar.name}`}
                    onClick={() => void handleDeleteAvatar(avatar)}
                    className="text-xs text-danger hover:text-danger px-2"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-6">
          <div className="bg-card/70 border border-line rounded-2xl p-6">
            <div className="gn-preview mb-5" data-testid="avatar-preview" aria-label="Avatar preview">
              {selectedAvatar?.imageUrl ? (
                <img src={selectedAvatar.imageUrl} alt={selectedAvatar.name} className="gn-preview__img" />
              ) : (
                <div className="gn-preview__empty">
                  <UserCircleIcon className="w-10 h-10 text-fg-muted" />
                  <span>{selectedAvatar ? selectedAvatar.name : 'Create or pick an avatar to see it here.'}</span>
                </div>
              )}
              <div className="gn-preview__caption">Output will appear in the Media Bin for editing.</div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-fg-muted uppercase tracking-wide">Avatar</label>
                <select aria-label="Avatar"
                  value={selectedAvatarId || ''}
                  onChange={(e) => setSelectedAvatarId(e.target.value)}
                  className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                >
                  {avatars.map(avatar => (
                    <option key={avatar.id} value={avatar.id}>{avatar.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-fg-muted uppercase tracking-wide">Model</label>
                <select aria-label="Model"
                  value={modelMode}
                  onChange={(e) => setModelMode(e.target.value as ModelMode)}
                  className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                >
                  {AVATAR_MODEL_OPTIONS.filter((option) => isModelOptionVisible(option.id, 'avatar-workspace', modelMode)).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                  {avatarEndpoints.map((option) => <option key={option.id} value={option.id}>{option.label} (your endpoint)</option>)}
                </select>
                {findModelCapability(modelMode, 'avatar-workspace') && <span className="model-capability-status mt-1">{describeModelStatus(findModelCapability(modelMode, 'avatar-workspace')!)}</span>}
                <ModelStopNote id={modelMode} />
              </div>
            </div>

            <div className="mt-5 grid md:grid-cols-2 gap-4">
              {(modelMode === 'omni-human' || isTalkingPictureModel(modelMode) || endpointMode) && (
                <div className="md:col-span-2 space-y-3">
                  <label className="text-sm text-fg-muted flex items-center gap-2">
                    <UploadIcon className="w-4 h-4" />
                    <span>Upload audio (mp3/wav)</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setAudioFile(file);
                        if (file) {
                          setAudioUrl(null);
                        }
                      }}
                    />
                  </label>
                  {audioPreviewUrl && (
                    <audio controls src={audioPreviewUrl} className="w-full" />
                  )}
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">Voiceover Text (optional)</label>
                    <textarea
                      value={voiceText}
                      onChange={(e) => setVoiceText(e.target.value)}
                      rows={3}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                      placeholder="Type voiceover text to auto-generate audio..."
                    />
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleGenerateVoiceover}
                        disabled={isGeneratingAudio || !voiceText.trim()}
                        className="bg-card hover:brightness-110 text-fg text-xs px-3 py-2 rounded-lg disabled:opacity-50"
                      >
                        {isGeneratingAudio ? 'Generating Voice...' : 'Generate Voiceover'}
                      </button>
                      <span className="text-[10px] text-fg-subtle">Uses ElevenLabs voice.</span>
                      <PriceLine ask={{ provider: 'elevenlabs', kind: 'audio', units: voiceText.trim().length / 1000 }} />
                    </div>
                    <div className="mt-2">
                      <label className="text-[10px] uppercase tracking-wider text-fg-subtle">Voice</label>
                      {voiceStatus === 'loading' && (
                        <div className="text-[10px] text-fg-subtle mt-1">Loading voices...</div>
                      )}
                      {voiceStatus === 'error' && (
                        <div className="text-[10px] text-danger mt-1">{voiceError || 'Failed to load voices.'} <button type="button" className="app-button app-secondary text-xs" onClick={() => window.dispatchEvent(new CustomEvent('avpe:open-settings', { detail: 'providers' }))}>Open Settings</button></div>
                      )}
                      {voiceStatus === 'ready' && (
                        <select aria-label="Voice"
                          value={selectedVoiceId}
                          onChange={(e) => setSelectedVoiceId(e.target.value)}
                          className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent"
                        >
                          {voiceOptions.map((voice) => (
                            <option key={voice.voice_id} value={voice.voice_id}>
                              {voice.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <div className="mt-2 grid md:grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] uppercase tracking-wider text-fg-subtle">Voice Model</label>
                          <select aria-label="Voice Model"
                            value={voiceModelId}
                            onChange={(e) => setVoiceModelId(e.target.value)}
                            className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent"
                          >
                            {VOICE_MODEL_OPTIONS.filter((option) => isModelOptionVisible(option.id, 'avatar-workspace', voiceModelId)).map((option) => (
                              <option key={option.id} value={option.id}>{option.label}</option>
                            ))}
                            {voiceEndpointOptions.map((option) => (
                              <option key={option.id} value={option.id}>{option.label} (your endpoint)</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] uppercase tracking-wider text-fg-subtle">Output Format</label>
                          <select aria-label="Output Format"
                            value={voiceOutputFormat}
                            onChange={(e) => setVoiceOutputFormat(e.target.value)}
                            className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-xs focus:ring-2 focus:ring-accent"
                          >
                            {VOICE_OUTPUT_FORMATS.map((option) => (
                              <option key={option.id} value={option.id}>{option.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {(modelMode === 'wan-replace' || modelMode === 'kling-motion') && (
                <label className="text-sm text-fg-muted flex items-center gap-2">
                  <UploadIcon className="w-4 h-4" />
                  <span>{modelMode === 'wan-replace' ? 'Upload source video' : 'Upload motion video'}</span>
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => { setVideoFile(e.target.files?.[0] || null); setLikeness(''); setLikenessPerson(''); }}
                  />
                </label>
              )}
              {modelMode === 'wan-replace' && (
                <div className="md:col-span-2"><LikenessConsentCard answer={likeness} person={likenessPerson} onAnswer={setLikeness} onPerson={setLikenessPerson} /></div>
              )}

              {(modelMode === 'wan-i2v' || modelMode === 'kling-26' || modelMode === 'kling-motion' || modelMode === 'aurora-fal' || endpointMode) && (
                <div className="md:col-span-2">
                  <label className="text-xs text-fg-muted uppercase tracking-wide">Prompt</label>
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    rows={3}
                    className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    placeholder={modelMode === 'aurora-fal' ? 'Optional: add direction for the avatar performance...' : 'Describe the scene, movement, or style...'}
                  />
                </div>
              )}

              {modelMode === 'aurora-fal' && (
                <div>
                  <label className="text-xs text-fg-muted uppercase tracking-wide">Resolution</label>
                  <select aria-label="Resolution"
                    value={auroraResolution}
                    onChange={(e) => setAuroraResolution(e.target.value as '720p' | '480p')}
                    className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                  >
                    <option value="720p">720p</option>
                    <option value="480p">480p</option>
                  </select>
                </div>
              )}

              {modelMode === 'h3-lipsync-fal' && (
                <div>
                  <label className="text-xs text-fg-muted uppercase tracking-wide">Resolution</label>
                  <select aria-label="Resolution"
                    value={h3Resolution}
                    onChange={(e) => setH3Resolution(e.target.value as typeof h3Resolution)}
                    className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                  >
                    <option value="480p">480p</option>
                    <option value="720p">768p</option>
                    <option value="1080p">1080p</option>
                    <option value="1440p">2K</option>
                  </select>
                  <p className="mt-1 text-xs text-fg-subtle">The recording must be 5 seconds to 15 minutes long. This model takes no prompt.</p>
                </div>
              )}

              {modelMode === 'kling-26' && (
                <>
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">Negative Prompt</label>
                    <input aria-label="Negative Prompt"
                      type="text"
                      value={negativePrompt}
                      onChange={(e) => setNegativePrompt(e.target.value)}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-sm text-fg-muted flex items-center gap-2">
                      <UploadIcon className="w-4 h-4" />
                      <span>Optional start image</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => setStartImageFile(e.target.files?.[0] || null)} />
                    </label>
                  </div>
                </>
              )}

              {(modelMode === 'wan-replace' || modelMode === 'wan-i2v') && (
                <>
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">Resolution</label>
                    <select aria-label="Resolution"
                      value={wanResolution}
                      onChange={(e) => setWanResolution(e.target.value as '720' | '480')}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    >
                      <option value="720">720p</option>
                      <option value="480">480p</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">FPS</label>
                    <input aria-label="FPS"
                      type="number"
                      min={5}
                      max={60}
                      value={wanFps}
                      onChange={(e) => setWanFps(Number(e.target.value) || 24)}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    />
                  </div>
                </>
              )}

              {modelMode === 'wan-replace' && (
                <>
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">Reference Frames</label>
                    <select aria-label="Reference Frames"
                      value={wanRefertNum}
                      onChange={(e) => setWanRefertNum(e.target.value === '5' ? 5 : 1)}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    >
                      <option value="1">1</option>
                      <option value="5">5</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-4 mt-6 text-sm text-fg-muted">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={wanMergeAudio} onChange={(e) => setWanMergeAudio(e.target.checked)} />
                      Merge audio
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={wanGoFast} onChange={(e) => setWanGoFast(e.target.checked)} />
                      Go fast
                    </label>
                  </div>
                </>
              )}

              {modelMode === 'wan-i2v' && (
                <>
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">Frames</label>
                    <input aria-label="Frames"
                      type="number"
                      min={16}
                      value={wanFrames}
                      onChange={(e) => setWanFrames(Number(e.target.value) || 81)}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    />
                  </div>
                  <div className="flex items-center gap-2 mt-6 text-sm text-fg-muted">
                    <input aria-label="Interpolate frames" type="checkbox" checked={wanInterpolate} onChange={(e) => setWanInterpolate(e.target.checked)} />
                    <span>Interpolate output</span>
                  </div>
                </>
              )}

              {modelMode === 'kling-26' && (
                <>
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">Aspect Ratio</label>
                    <select aria-label="Aspect Ratio"
                      value={klingAspect}
                      onChange={(e) => setKlingAspect(e.target.value as '16:9' | '9:16' | '1:1')}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    >
                      <option value="16:9">16:9</option>
                      <option value="9:16">9:16</option>
                      <option value="1:1">1:1</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">Duration</label>
                    <select aria-label="Duration"
                      value={klingDuration}
                      onChange={(e) => setKlingDuration(e.target.value === '10' ? 10 : 5)}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    >
                      <option value="5">5s</option>
                      <option value="10">10s</option>
                    </select>
                  </div>
                </>
              )}

              {modelMode === 'kling-26' && (
                <label className="flex items-center gap-2 text-sm text-fg-muted">
                  <input type="checkbox" checked={klingAudio} onChange={(e) => setKlingAudio(e.target.checked)} />
                  Generate audio
                </label>
              )}

              {modelMode === 'kling-motion' && (
                <>
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">Mode</label>
                    <select aria-label="Mode"
                      value={klingMode}
                      onChange={(e) => setKlingMode(e.target.value as 'std' | 'pro')}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    >
                      <option value="std">Standard</option>
                      <option value="pro">Pro</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-4 mt-6 text-sm text-fg-muted">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={klingKeepSound} onChange={(e) => setKlingKeepSound(e.target.checked)} />
                      Keep original sound
                    </label>
                  </div>
                  <div>
                    <label className="text-xs text-fg-muted uppercase tracking-wide">Orientation</label>
                    <select aria-label="Orientation"
                      value={klingOrientation}
                      onChange={(e) => setKlingOrientation(e.target.value as 'image' | 'video')}
                      className="mt-1 w-full bg-panel border border-line rounded-lg p-2 text-sm focus:ring-2 focus:ring-accent"
                    >
                      <option value="image">Image</option>
                      <option value="video">Video</option>
                    </select>
                  </div>
                </>
              )}
            </div>

          </div>
        </div>
      </div>
      </div>
    </div>
  );
};

export default AvatarWorkspace;
