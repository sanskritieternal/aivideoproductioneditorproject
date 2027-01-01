import { TakeViewer } from '../components/TakeViewer';
import { notify } from '../services/appDialogs';
import { takeHandSpend } from '../services/spendGuard';
import { formatAspectRatio } from './imageGen/imageGenModelUtils';
import { forgetApproval, gatePrompt } from '../services/wordRulesGate';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NearViewport } from '../components/NearViewport';
import { useModelPrefs } from '../components/ModelPicker';
import { apiReadiness, findEndpointChoice, isEndpointModelId, listEndpointChoices, type EndpointChoice } from '../services/customEndpoints';
import { endpointPictureSupport, endpointTakesImage, endpointVideoShape } from '../services/endpointRunner';
import { generateWithEndpoint } from '../services/endpointGenerate';
import { isModelOptionVisible } from '../services/modelPrefs';
import { isTalkingPictureModel } from '../data/talkingPictures';
import { GEMINI_MODEL } from '../data/modelLifecycle';
import { OMNI_DURATIONS } from '../services/geminiInteractions';
import { ModelStopNote } from '../components/ModelStopNote';
import { CostRate, MediaItem, RecentProject, ReferenceItem, ShotPrompt } from '../types';
import { ProjectFilmLookSwitch } from '../components/ProjectFilmLookSwitch';
import type { FilmLookSettings } from '../services/filmLook';
import { loadUseProjectFilmLook, saveUseProjectFilmLook, standaloneFilmLookText } from '../services/standaloneFilmLook';
import { CameraChoiceSelects } from '../components/CameraChoiceSelects';
import { compileCameraPrompt, isCameraChoiceEmpty, loadStandaloneCameraChoice, saveStandaloneCameraChoice, type CameraChoice } from '../services/cameraPromptCompiler';
import { UploadIcon, SparklesIcon, DownloadIcon } from '../components/icons';
import { ActionBar, CreditsMark } from '../components/calm/CalmParts';
import { appendVideoHistory, clearVideoHistory, loadVideoHistory, videoHistoryStorageKey, type VideoHistoryEntry } from '../services/videoHistoryStore';
import './generatorsCalm.css';
import { generateVideoWithVeo } from '../services/geminiService';
import { getDefaultVideoModel, subscribeAiProviderDefaults } from '../services/aiProviderDefaults';
import { getFalVideoCatalogEntry, pickCatalogAspect } from '../services/falVideoCatalog';
import { describeDurationOptions, describeShotLimitNote } from '../services/shotLimitNote';
import { generateCatalogVideo } from '../services/videoCatalogRouter';
import { defineModelCatalog, describeModelStatus, findModelCapability, isModelTaskSupported } from '../services/modelCapabilityRegistry';
import { ModelEvidenceDetails } from '../components/ModelEvidenceDetails';
import { recordModelEvidence } from '../services/modelEvidence';
import { generateWithCustomVideoAdapter, getCustomVideoAdapterConfig, getCustomVideoDurationConfig } from '../services/customVideoAdapter';
import { generateVideoWithGrok } from '../services/xaiService';
import {
  generateVideoWithSeedance,
  generateVideoWithWanI2V,
  generateVideoWithKling26,
  generateVideoWithKling,
  generateVideoWithKlingMotionControl,
  generateVideoWithLtx,
  generateVideoWithLtx23Fast,
  generateVideoWithLtx23Pro,
  generateVideoWithLtxAudioToVideo,
  generateVideoWithPVideo,
} from '../services/replicateService';
import {
  generateVideoWithFalCreatifyAurora,
  generateVideoWithFalH3LipSync,
  generateVideoWithFalGrokImagineI2V,
  generateVideoWithFalHappyHorseImage,
  generateVideoWithFalHappyHorseText,
  generateVideoWithFalKlingO3,
  generateVideoWithFalKlingV3Image,
  generateVideoWithFalPixverseC1Reference,
  generateVideoWithFalSeedanceImage,
  generateVideoWithFalSeedanceReference,
  generateVideoWithFalSeedance25Text,
  generateVideoWithFalSeedance25Image,
  generateVideoWithFalSeedance25Reference,
  generateVideoWithFalMinimaxH3Reference,
  generateVideoWithFalKlingV3Text,
  generateVideoWithFalWanV27Image,
  generateVideoWithFalWanV27Text,
  generateVideoWithFalFlux3Text,
  generateVideoWithFalFlux3Image,
} from '../services/falAiService';
import { fileToBase64, getBase64FromUrl } from '../utils/helpers';
import { LibraryAsset, useLibraryAssets } from '../hooks/useLibraryAssets';
import { estimateGenerationCost, formatUnitSummary, formatUsd } from '../utils/generationPricing';
import { structurePromptForModel } from '../utils/modelPromptGuides';
import { pickVideoModel } from '../utils/modelAutoSelect';
import { pickWithKeys } from '../services/autoModelKeys';
import { runLocalModel } from '../services/localModelService';
import { MACHGEN_VIDEO_MODELS, generateVideoWithMachgen, getMachgenApiKey, type MachgenVideoModelId } from '../services/machgenService';
import { videoSizeForAspect } from '../services/localWorkflowFill';
import { VIDEO_RESOLUTION_LABELS, fitResolution, type VideoResolution } from '../config/videoResolutions';
import { FACT_COVERED_DURATION_OPTIONS } from '../data/videoDurationOptions';
import { videoResolutionSpecForEngine } from '../services/videoResolutionForEngine';
import { upscaleOfferFor } from '../config/upscaleHandoff';
import type { FalFlux3VideoResolution, FalMinimaxH3Resolution } from '../services/falAiService';

/** Auto never picks a local model: it may not be downloaded. */
const option_isCloud = (id: string) => !id.endsWith('-local');

/** Video workspace ids for the models served by MachGen. */
const MACHGEN_VIDEO_IDS: Partial<Record<VideoModelId, MachgenVideoModelId>> = {
  'machgen-minimax-h3-turbo': 'MiniMax-H3-Turbo',
  'machgen-minimax-h3': 'MiniMax-H3',
  'machgen-ltx-23-pro': 'LTX-2.3-Pro',
  'machgen-vidu-q3-turbo': 'Vidu-Q3-Turbo',
  'machgen-wan22-a14b': 'Wan2.2-A14B',
};
import { getProductionFormat, type ProductionFormatId } from '../data/productionFormats';
import { adaptPromptForModel } from '../services/promptStyle';
import PromptPreview from '../components/PromptPreview';
import BurstFramePanel from '../components/BurstFramePanel';
import { useLivePage } from '../mcp/livePage';
import { analyzeImage } from '../services/geminiService';
import { BURST_ANALYSIS_INSTRUCTION, buildBurstFramePrompt, checkBurstFramePrompt, parseBurstAnalysis, type BurstLighting, type BurstSubjectKind } from '../services/burstFrame';
import { buildBurstPromptForModel, getBurstModel, nearestBurstDuration } from '../services/burstModels';

interface VideoGenerationWorkspaceProps {
  /** Opens the Upscale page with this clip, the 8K size and the video model that reaches it. */
  onSendToUpscale?: (item: MediaItem) => void;
  onAddGeneratedMedia: (item: MediaItem) => void;
  apiKeyReady?: boolean;
  mediaItems?: MediaItem[];
  references?: ReferenceItem[];
  shotPrompts?: ShotPrompt[];
  recentProjects?: RecentProject[];
  currentProjectName?: string | null;
  currentProjectPath?: string | null;
  costRates?: CostRate[];
  billingMode?: 'hosted' | 'byok';
  onValidateHostedGeneration?: (opts: {
    provider: CostRate['provider'];
    kind: CostRate['kind'];
    model?: string;
    units?: number;
    credits?: number;
  }) => Promise<{ ok: boolean; message?: string }>;
  seedImage?: MediaItem | null;
  onConsumeSeed?: () => void;
  productionFormatId?: ProductionFormatId | null;
  /** The open project's film look; used only when the switch on this page is on (APP-206). */
  projectFilmLook?: FilmLookSettings;
}

type VideoModelId =
  | `ep-${string}`
  | 'auto'
  | 'custom-video'
  | 'gemini-omni'
  | 'veo-fast'
  | 'veo'
  | 'grok-video'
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
  | 'wan-3.0-fal'
  | 'flux-3-t2v-fal'
  | 'flux-3-i2v-fal'
  | 'machgen-minimax-h3-turbo'
  | 'machgen-minimax-h3'
  | 'minimax-h3-fal'
  | 'hailuo-2.3-fal'
  | 'machgen-ltx-23-pro'
  | 'machgen-vidu-q3-turbo'
  | 'machgen-wan22-a14b'
  | 'wan-22-5b-local'
  | 'ltx-23-local'
  | 'ltx-25-local'
  | 'happy-horse-t2v-fal'
  | 'happy-horse-i2v-fal'
  | 'kling-26'
  | 'kling-25'
  | 'kling-o3-pro-fal'
  | 'kling-v3-pro-i2v-fal'
  | 'kling-v3-pro-t2v-fal'
  | 'pixverse-c1-ref-fal'
  | 'grok-imagine-i2v-fal'
  | 'aurora-fal'
  | 'h3-lipsync-fal'
  | 'kling-motion'
  | 'ltx'
  | 'ltx-23-fast'
  | 'ltx-23-pro'
  | 'ltx-audio'
  | 'kling-v3-std-fal'
  | 'kling-v3-4k-fal'
  | 'pixverse-v6-fal'
  | 'ltx-2.5-pro-fal'
  | 'wan-3.0-prime-fal'
  | 'magi-2-fal'
  | 'happy-wan-fal'
  | 'p-video';

type ModelOption = {
  id: VideoModelId;
  label: string;
  provider: string;
  supportsImage?: boolean;
  requiresImage?: boolean;
  supportsAudio?: boolean;
  requiresAudio?: boolean;
  supportsEndFrame?: boolean;
};

type GenerationReadinessItem = {
  label: string;
  detail: string;
  state: 'ready' | 'needed' | 'optional';
};

const REQUIRED_GUIDE_READINESS_LABELS = new Set(['Start frame', 'Reference', 'Motion ref', 'Ref video', 'Audio']);

const MODEL_OPTIONS: ModelOption[] = defineModelCatalog(['video-workspace', 'auto-routing'], 'video', [
  { id: 'auto', label: 'Auto (best for the shot)', provider: 'Studio', supportsImage: true, supportsAudio: true, supportsEndFrame: true },
  { id: 'custom-video', label: 'Custom self-hosted video', provider: 'Local', supportsImage: true },
  { id: 'gemini-omni', label: 'Gemini Omni Flash', provider: 'Google', supportsImage: true },
  { id: 'veo-fast', label: 'Veo 3.1 Fast (Replicate)', provider: 'Replicate', supportsImage: true },
  { id: 'veo', label: 'Veo 3.1 (Replicate)', provider: 'Replicate', supportsImage: true },
  { id: 'grok-video', label: 'Grok Imagine Video', provider: 'xAI', supportsImage: false },
  { id: 'seedance', label: 'Seedance 1.5 Pro', provider: 'Replicate', supportsImage: true },
  { id: 'seedance-2-fal', label: 'Seedance 2.0 I2V', provider: 'FAL', supportsImage: true, requiresImage: true, supportsEndFrame: true },
  { id: 'seedance-2-omni-fal', label: 'Seedance 2.0 Omni', provider: 'FAL', supportsImage: true, supportsAudio: true },
  { id: 'seedance-25-t2v-fal', label: 'Seedance 2.5 T2V', provider: 'FAL', supportsImage: false, supportsAudio: false },
  { id: 'seedance-25-i2v-fal', label: 'Seedance 2.5 I2V', provider: 'FAL', supportsImage: true, requiresImage: true, supportsEndFrame: true },
  { id: 'seedance-25-ref-fal', label: 'Seedance 2.5 Omni', provider: 'FAL', supportsImage: true, supportsAudio: true },
  { id: 'minimax-h3-reference-fal', label: 'MiniMax H3 Reference (FAL)', provider: 'FAL', supportsImage: true, requiresImage: true },
  { id: 'wan-i2v', label: 'Wan 2.2 I2V Fast', provider: 'Replicate', supportsImage: true, requiresImage: true },
  { id: 'wan-v27-t2v-fal', label: 'WAN 2.7 (Text-to-Video)', provider: 'FAL', supportsImage: false, supportsAudio: true },
  { id: 'wan-v27-i2v-fal', label: 'WAN 2.7 (Image-to-Video)', provider: 'FAL', supportsImage: true, requiresImage: true, supportsAudio: true, supportsEndFrame: true },
  { id: 'wan-3.0-fal', label: 'Wan 3.0 (FAL)', provider: 'FAL', supportsImage: true, supportsEndFrame: true },
  { id: 'flux-3-t2v-fal', label: 'FLUX.3 Video (Text-to-Video)', provider: 'FAL', supportsImage: false },
  { id: 'flux-3-i2v-fal', label: 'FLUX.3 Video (Image-to-Video)', provider: 'FAL', supportsImage: true, requiresImage: true },
  { id: 'machgen-minimax-h3-turbo', label: 'MiniMax H3 Turbo (MachGen, fast, audio)', provider: 'MachGen', supportsImage: true, supportsEndFrame: true },
  { id: 'machgen-minimax-h3', label: 'MiniMax H3 (MachGen, audio)', provider: 'MachGen', supportsImage: true, supportsEndFrame: true },
  { id: 'minimax-h3-fal', label: 'MiniMax H3 (FAL)', provider: 'FAL', supportsImage: true, supportsEndFrame: true },
  { id: 'hailuo-2.3-fal', label: 'MiniMax Hailuo 2.3 (FAL)', provider: 'FAL', supportsImage: true },
  { id: 'machgen-ltx-23-pro', label: 'LTX-2.3 Pro 1080p (MachGen, audio)', provider: 'MachGen', supportsImage: true, supportsEndFrame: true },
  { id: 'machgen-vidu-q3-turbo', label: 'Vidu Q3 Turbo (MachGen, audio)', provider: 'MachGen', supportsImage: true, supportsEndFrame: true },
  { id: 'machgen-wan22-a14b', label: 'Wan 2.2 A14B (MachGen)', provider: 'MachGen', supportsImage: true },
  { id: 'wan-22-5b-local', label: 'Wan 2.2 5B (Local)', provider: 'Local', supportsImage: true },
  { id: 'ltx-23-local', label: 'LTX-2.3 with audio (Local)', provider: 'Local', supportsImage: true },
  { id: 'ltx-25-local', label: 'LTX-2.5 with audio (Local)', provider: 'Local', supportsImage: true },
  { id: 'happy-horse-t2v-fal', label: 'Happy Horse 1.0 (Text-to-Video)', provider: 'FAL', supportsImage: false },
  { id: 'happy-horse-i2v-fal', label: 'Happy Horse 1.0 (Image-to-Video)', provider: 'FAL', supportsImage: true, requiresImage: true },
  { id: 'kling-26', label: 'Kling 2.6', provider: 'Replicate', supportsImage: true },
  { id: 'kling-25', label: 'Kling 2.5 Turbo', provider: 'Replicate', supportsImage: true, requiresImage: true },
  { id: 'kling-o3-pro-fal', label: 'Kling O3 Pro', provider: 'FAL', supportsImage: true, requiresImage: true },
  { id: 'kling-v3-pro-i2v-fal', label: 'Kling v3 Pro (Image-to-Video)', provider: 'FAL', supportsImage: true, requiresImage: true },
  { id: 'kling-v3-pro-t2v-fal', label: 'Kling v3 Pro (Text-to-Video)', provider: 'FAL', supportsImage: false },
  { id: 'pixverse-c1-ref-fal', label: 'PixVerse C1 Reference', provider: 'FAL', supportsImage: true },
  { id: 'grok-imagine-i2v-fal', label: 'Grok Imagine (Image-to-Video)', provider: 'FAL', supportsImage: true, requiresImage: true },
  { id: 'aurora-fal', label: 'Creatify Aurora (Avatar)', provider: 'FAL', supportsImage: true, requiresImage: true },
  { id: 'h3-lipsync-fal', label: 'MiniMax H3 Max Lip Sync', provider: 'FAL', supportsImage: true, requiresImage: true },
  { id: 'kling-motion', label: 'Kling 2.6 Motion Control', provider: 'Replicate', supportsImage: true, requiresImage: true },
  { id: 'ltx', label: 'LTX 2 Fast', provider: 'Replicate', supportsImage: true },
  { id: 'ltx-23-fast', label: 'LTX 2.3 Fast', provider: 'Replicate', supportsImage: true, supportsEndFrame: true },
  { id: 'ltx-23-pro', label: 'LTX 2.3 Pro', provider: 'Replicate', supportsImage: true, supportsAudio: true, supportsEndFrame: true },
  { id: 'ltx-audio', label: 'LTX Audio-to-Video', provider: 'Replicate', supportsImage: true, supportsAudio: true, requiresAudio: true },
  { id: 'p-video', label: 'P-Video', provider: 'Replicate', supportsImage: true, supportsAudio: true },
  { id: 'kling-v3-std-fal', label: 'Kling 3.0 Standard (FAL)', provider: 'FAL', supportsImage: true, supportsEndFrame: true },
  { id: 'kling-v3-4k-fal', label: 'Kling 3.0 4K (FAL)', provider: 'FAL', supportsImage: true, supportsEndFrame: true },
  { id: 'pixverse-v6-fal', label: 'PixVerse 6 (FAL)', provider: 'FAL', supportsImage: true },
  { id: 'ltx-2.5-pro-fal', label: 'LTX 2.5 Pro (FAL)', provider: 'FAL', supportsImage: true, supportsEndFrame: true },
  { id: 'wan-3.0-prime-fal', label: 'Wan 3.0 Prime (FAL)', provider: 'FAL', supportsImage: true, supportsEndFrame: true },
  { id: 'magi-2-fal', label: 'MAGI-2 (FAL)', provider: 'FAL', supportsImage: true, supportsEndFrame: true },
  { id: 'happy-wan-fal', label: 'HappyWan (FAL)', provider: 'FAL', supportsImage: true, supportsEndFrame: true },
], (option) => ({
  tasks: option.requiresAudio
    ? ['audio-to-video']
    : option.requiresImage
      ? ['image-to-video']
      : option.supportsImage
        ? ['text-to-video', 'image-to-video']
        : ['text-to-video'],
  inputs: {
    prompt: true,
    ...(option.supportsImage ? { image: option.requiresImage ? 'required' as const : 'optional' as const } : {}),
    ...(option.supportsAudio ? { audio: option.requiresAudio ? 'required' as const : 'optional' as const } : {}),
    endFrame: option.supportsEndFrame,
  },
  availability: option.id === 'auto'
    ? { kind: 'built-in-routing' as const }
    : option.id === 'custom-video'
      ? { kind: 'custom-configuration' as const, providerSetting: option.provider }
      : option.provider === 'Local'
        ? { kind: 'local-setup' as const, providerSetting: option.provider }
        : { kind: 'provider-configuration' as const, providerSetting: option.provider },
}));

const MODEL_OPTION_GROUPS = Array.from(
  MODEL_OPTIONS.filter((option) => option.id !== 'auto').reduce((groups, option) => {
    const list = groups.get(option.provider) || [];
    list.push(option);
    groups.set(option.provider, list);
    return groups;
  }, new Map<string, ModelOption[]>()),
);

const isSeedanceI2V = (modelId: VideoModelId) => modelId === 'seedance-2-fal' || modelId === 'seedance-25-i2v-fal';
const isSeedanceOmni = (modelId: VideoModelId) => modelId === 'seedance-2-omni-fal' || modelId === 'seedance-25-ref-fal';
const isSeedance25 = (modelId: VideoModelId) => modelId === 'seedance-25-t2v-fal' || modelId === 'seedance-25-i2v-fal' || modelId === 'seedance-25-ref-fal';
const SEEDANCE_25_DURATIONS = Array.from({ length: 27 }, (_, index) => index + 4);

const VIDEO_WORKSPACE_UI_PREFS_KEY = 'video_workspace_ui_prefs_v1';

type VideoWorkspaceUiPrefs = {
  modelId?: VideoModelId;
};

const isVideoModelId = (value: string): value is VideoModelId =>
  MODEL_OPTIONS.some((option) => option.id === value) || isEndpointModelId(value, 'video');

/** A video model of one of the user's own endpoints, shaped like a built-in option (APP-398). Auto never picks one by itself. */
const endpointModelOption = (choice: EndpointChoice): ModelOption => ({
  id: choice.id as VideoModelId, label: choice.modelLabel, provider: choice.endpoint.label, supportsImage: endpointTakesImage(choice.endpoint, choice.modelId),
  supportsEndFrame: endpointPictureSupport(choice.endpoint, choice.modelId).endFrame,
});
const endpointDurationConfig = (choice: EndpointChoice, withReferences: boolean) => {
  const shape = endpointVideoShape(choice.endpoint, choice.modelId, withReferences);
  return { supported: true, options: shape.durations, fallback: shape.fallbackDuration };
};

const buildWorkspaceUiPrefsScope = (projectPath?: string | null, projectName?: string | null) =>
  (projectPath || projectName || 'default').trim().toLowerCase();

const readVideoWorkspaceUiPrefs = (scope: string): VideoWorkspaceUiPrefs => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(VIDEO_WORKSPACE_UI_PREFS_KEY);
    if (!raw) return {};
    const all = JSON.parse(raw) as Record<string, VideoWorkspaceUiPrefs>;
    const scoped = all?.[scope];
    if (!scoped || typeof scoped !== 'object') return {};
    if (typeof scoped.modelId === 'string' && isVideoModelId(scoped.modelId)) {
      return { modelId: scoped.modelId };
    }
    return {};
  } catch {
    return {};
  }
};

const writeVideoWorkspaceUiPrefs = (scope: string, patch: VideoWorkspaceUiPrefs) => {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(VIDEO_WORKSPACE_UI_PREFS_KEY);
    const all = raw ? JSON.parse(raw) as Record<string, VideoWorkspaceUiPrefs> : {};
    all[scope] = { ...(all[scope] || {}), ...patch };
    window.localStorage.setItem(VIDEO_WORKSPACE_UI_PREFS_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
};

const ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '3:2', '2:3', '21:9', '2.39:1'] as const;
type AspectRatioOption = (typeof ASPECT_RATIOS)[number];
const MODEL_ASPECT_RATIOS: Record<VideoModelId, AspectRatioOption[]> = {
  auto: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
  'custom-video': [...ASPECT_RATIOS],
  'gemini-omni': ['16:9', '9:16'],
  'veo-fast': ['16:9', '9:16'],
  veo: ['16:9', '9:16'],
  'grok-video': ['16:9', '9:16', '1:1'],
  seedance: ['16:9', '9:16', '1:1'],
  'seedance-2-fal': ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'],
  'seedance-2-omni-fal': ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'],
  'seedance-25-t2v-fal': ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'],
  'seedance-25-i2v-fal': ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'],
  'seedance-25-ref-fal': ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'],
  'minimax-h3-reference-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'wan-i2v': ['16:9', '9:16'],
  'wan-v27-t2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'wan-v27-i2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'wan-3.0-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'kling-v3-std-fal': ['16:9', '9:16', '1:1'],
  'kling-v3-4k-fal': ['16:9', '9:16', '1:1'],
  'minimax-h3-fal': ['16:9', '9:16', '1:1'],
  'hailuo-2.3-fal': ['16:9'],
  'pixverse-v6-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'ltx-2.5-pro-fal': ['16:9', '9:16'],
  'wan-3.0-prime-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'magi-2-fal': ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
  'happy-wan-fal': ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
  'flux-3-t2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'flux-3-i2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'machgen-minimax-h3-turbo': ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
  'machgen-minimax-h3': ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
  'machgen-ltx-23-pro': ['16:9'],
  'machgen-vidu-q3-turbo': ['16:9', '9:16', '1:1', '4:3'],
  'machgen-wan22-a14b': ['16:9'],
  'wan-22-5b-local': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'ltx-23-local': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'ltx-25-local': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'happy-horse-t2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'happy-horse-i2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'kling-26': ['16:9', '9:16', '1:1'],
  'kling-25': ['16:9', '9:16', '1:1'],
  'kling-o3-pro-fal': ['16:9', '9:16', '1:1'],
  'kling-v3-pro-i2v-fal': ['16:9', '9:16', '1:1'],
  'kling-v3-pro-t2v-fal': ['16:9', '9:16', '1:1'],
  'pixverse-c1-ref-fal': ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16', '3:2', '2:3'],
  'grok-imagine-i2v-fal': ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'aurora-fal': ['16:9', '9:16', '1:1'],
  'h3-lipsync-fal': ['16:9', '9:16', '1:1'],
  'kling-motion': ['16:9', '9:16', '1:1'],
  ltx: ['16:9', '9:16', '1:1', '4:3', '3:4'],
  'ltx-23-fast': ['16:9', '9:16'],
  'ltx-23-pro': ['16:9', '9:16'],
  'ltx-audio': ['16:9'],
  'p-video': ['16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '1:1'],
};

// Only models whose provider request actually accepts an aspect-ratio field belong here.
// Source-driven models must not show a selector whose value would be silently ignored.
const MODELS_WITH_ASPECT_RATIO_CONTROL = new Set<VideoModelId>([
  'auto', 'custom-video', 'gemini-omni', 'veo-fast', 'veo', 'grok-video',
  'seedance-2-fal', 'seedance-2-omni-fal', 'seedance-25-t2v-fal', 'seedance-25-ref-fal', 'minimax-h3-reference-fal',
  'wan-v27-t2v-fal', 'wan-v27-i2v-fal', 'wan-3.0-fal',
  'flux-3-t2v-fal', 'flux-3-i2v-fal', 'machgen-minimax-h3-turbo',
  'machgen-minimax-h3', 'machgen-ltx-23-pro', 'machgen-vidu-q3-turbo',
  'machgen-wan22-a14b', 'wan-22-5b-local', 'ltx-23-local', 'ltx-25-local',
  'happy-horse-t2v-fal', 'kling-26', 'kling-o3-pro-fal',
  'kling-v3-std-fal', 'kling-v3-4k-fal', 'minimax-h3-fal', 'hailuo-2.3-fal', 'pixverse-v6-fal', 'ltx-2.5-pro-fal', 'wan-3.0-prime-fal', 'magi-2-fal', 'happy-wan-fal',
  'kling-v3-pro-i2v-fal', 'kling-v3-pro-t2v-fal', 'pixverse-c1-ref-fal',
  'grok-imagine-i2v-fal', 'ltx-23-fast', 'ltx-23-pro', 'p-video',
]);

const VIDEO_RESOLUTION_OPTIONS = ['480p', '720p', '1080p', '1440p', '2160p'] as const;

/** The spellings the old per-engine settings used ("2k", "4k") and the rung names, as one wanted size. */
const legacyResolution = (value: string): VideoResolution | null => {
  const text = String(value || '').trim().toLowerCase();
  if (text === '2k') return '1440p';
  if (text === '4k') return '2160p';
  return (VIDEO_RESOLUTION_OPTIONS as readonly string[]).includes(text) ? (text as VideoResolution) : null;
};

const getFixedVideoOutputLabel = (modelId: VideoModelId) => {
  if (modelId === 'seedance' || modelId === 'kling-25' || modelId === 'kling-motion') return 'Provider default';
  if (isTalkingPictureModel(modelId) || modelId === 'pixverse-c1-ref-fal' || modelId === 'grok-imagine-i2v-fal') return '720p';
  if (modelId === 'seedance-2-fal' || modelId === 'seedance-2-omni-fal') return '720p';
  if (modelId === 'wan-i2v') return 'Source-driven';
  if (modelId === 'ltx-audio') return 'Set by the model';
  if (modelId === 'ltx' || modelId.startsWith('wan-v27-') || modelId.startsWith('wan-3.0-') || modelId.startsWith('flux-3-') || modelId.startsWith('happy-horse-')) return '1080p';
  if (modelId.endsWith('-local')) return 'Derived from format';
  return 'Provider default';
};

type VideoModelPricing = {
  provider: CostRate['provider'];
  kind: CostRate['kind'];
  model?: string;
};

/** A model of the shared FAL video catalog is priced by its catalog entry (the price list is made from the same entries). */
const catalogPricing = (id: string): VideoModelPricing => {
  const entry = getFalVideoCatalogEntry(id);
  return { provider: 'fal', kind: 'video', model: entry?.paths.image || entry?.paths.text };
};

const VIDEO_MODEL_PRICING: Partial<Record<VideoModelId, VideoModelPricing>> = {
  auto: { provider: 'fal', kind: 'video', model: 'bytedance/seedance-2.5/image-to-video' },
  'gemini-omni': { provider: 'gemini', kind: 'video', model: GEMINI_MODEL.video },
  'veo-fast': { provider: 'replicate', kind: 'video', model: 'google/veo-3.1-fast' },
  veo: { provider: 'replicate', kind: 'video', model: 'google/veo-3.1' },
  'grok-video': { provider: 'xai', kind: 'video', model: 'grok-imagine-video' },
  seedance: { provider: 'replicate', kind: 'video', model: 'bytedance/seedance-1.5-pro' },
  'seedance-2-fal': { provider: 'fal', kind: 'video', model: 'bytedance/seedance-2.0/image-to-video' },
  'seedance-2-omni-fal': { provider: 'fal', kind: 'video', model: 'bytedance/seedance-2.0/reference-to-video' },
  'seedance-25-t2v-fal': { provider: 'fal', kind: 'video', model: 'bytedance/seedance-2.5/text-to-video' },
  'seedance-25-i2v-fal': { provider: 'fal', kind: 'video', model: 'bytedance/seedance-2.5/image-to-video' },
  'seedance-25-ref-fal': { provider: 'fal', kind: 'video', model: 'bytedance/seedance-2.5/reference-to-video' },
  'wan-i2v': { provider: 'replicate', kind: 'video', model: 'wan-video/wan-2.2-i2v-fast' },
  'wan-v27-t2v-fal': { provider: 'fal', kind: 'video', model: 'fal-ai/wan/v2.7/text-to-video' },
  'wan-v27-i2v-fal': { provider: 'fal', kind: 'video', model: 'fal-ai/wan/v2.7/image-to-video' },
  'wan-3.0-fal': { provider: 'fal', kind: 'video', model: 'alibaba/wan-3.0/image-to-video' },
  'kling-v3-std-fal': catalogPricing('kling-v3-std-fal'),
  'kling-v3-4k-fal': catalogPricing('kling-v3-4k-fal'),
  'minimax-h3-fal': catalogPricing('minimax-h3-fal'),
  'hailuo-2.3-fal': catalogPricing('hailuo-2.3-fal'),
  'pixverse-v6-fal': catalogPricing('pixverse-v6-fal'),
  'ltx-2.5-pro-fal': catalogPricing('ltx-2.5-pro-fal'),
  'wan-3.0-prime-fal': catalogPricing('wan-3.0-prime-fal'),
  'magi-2-fal': catalogPricing('magi-2-fal'),
  'happy-wan-fal': catalogPricing('happy-wan-fal'),
  'flux-3-t2v-fal': { provider: 'fal', kind: 'video', model: 'blackforestlabs/flux-3/text-to-video' },
  'flux-3-i2v-fal': { provider: 'fal', kind: 'video', model: 'blackforestlabs/flux-3/image-to-video' },
  'machgen-minimax-h3-turbo': { provider: 'machgen', kind: 'video', model: 'MiniMax-H3-Turbo' },
  'machgen-minimax-h3': { provider: 'machgen', kind: 'video', model: 'MiniMax-H3' },
  'machgen-ltx-23-pro': { provider: 'machgen', kind: 'video', model: 'LTX-2.3-Pro' },
  'machgen-vidu-q3-turbo': { provider: 'machgen', kind: 'video', model: 'Vidu-Q3-Turbo' },
  'machgen-wan22-a14b': { provider: 'machgen', kind: 'video', model: 'Wan2.2-A14B' },
  'happy-horse-t2v-fal': { provider: 'fal', kind: 'video', model: 'alibaba/happy-horse/text-to-video' },
  'happy-horse-i2v-fal': { provider: 'fal', kind: 'video', model: 'alibaba/happy-horse/image-to-video' },
  'kling-26': { provider: 'replicate', kind: 'video', model: 'kwaivgi/kling-v2.6' },
  'kling-25': { provider: 'replicate', kind: 'video', model: 'kwaivgi/kling-v2.5-turbo-pro' },
  'kling-o3-pro-fal': { provider: 'fal', kind: 'video', model: 'fal-ai/kling-video/o3/pro/image-to-video' },
  'kling-v3-pro-i2v-fal': { provider: 'fal', kind: 'video', model: 'fal-ai/kling-video/v3/pro/image-to-video' },
  'kling-v3-pro-t2v-fal': { provider: 'fal', kind: 'video', model: 'fal-ai/kling-video/v3/pro/text-to-video' },
  'pixverse-c1-ref-fal': { provider: 'fal', kind: 'video', model: 'fal-ai/pixverse/c1/reference-to-video' },
  'grok-imagine-i2v-fal': { provider: 'fal', kind: 'video', model: 'xai/grok-imagine-video/image-to-video' },
  'aurora-fal': { provider: 'fal', kind: 'video', model: 'fal-ai/creatify/aurora' },
  'h3-lipsync-fal': { provider: 'fal', kind: 'video', model: 'minimax/h3-max/lip-sync/image-to-video' },
  'kling-motion': { provider: 'replicate', kind: 'video', model: 'kwaivgi/kling-v2.6-motion-control' },
  ltx: { provider: 'replicate', kind: 'video', model: 'lightricks/ltx-2-fast' },
  'ltx-23-fast': { provider: 'replicate', kind: 'video', model: 'lightricks/ltx-2.3-fast' },
  'ltx-23-pro': { provider: 'replicate', kind: 'video', model: 'lightricks/ltx-2.3-pro' },
  'ltx-audio': { provider: 'replicate', kind: 'video', model: 'lightricks/audio-to-video' },
  'p-video': { provider: 'replicate', kind: 'video', model: 'prunaai/p-video' },
};

const VIDEO_DURATION_OPTIONS: Record<VideoModelId, { supported: boolean; options: number[]; fallback: number }> = {
  // The models videoModelFacts.ts covers: their lengths come from one pure file so a test can compare them with the provider docs.
  ...FACT_COVERED_DURATION_OPTIONS,
  auto: { supported: true, options: [4, 5, 6, 8, 10, 12, 15], fallback: 5 },
  'custom-video': { supported: true, options: [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30], fallback: 5 },
  'gemini-omni': { supported: true, options: [...OMNI_DURATIONS], fallback: 5 },
  'grok-video': { supported: true, options: [3, 5, 8, 10, 12, 15], fallback: 5 },
  seedance: { supported: false, options: [5], fallback: 5 },
  'seedance-2-fal': { supported: true, options: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 10 },
  'seedance-2-omni-fal': { supported: true, options: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 10 },
  'seedance-25-t2v-fal': { supported: true, options: SEEDANCE_25_DURATIONS, fallback: 10 },
  'seedance-25-i2v-fal': { supported: true, options: SEEDANCE_25_DURATIONS, fallback: 10 },
  'seedance-25-ref-fal': { supported: true, options: SEEDANCE_25_DURATIONS, fallback: 10 },
  'minimax-h3-reference-fal': { supported: true, options: [5, 6, 8, 10], fallback: 5 },
  'wan-v27-t2v-fal': { supported: true, options: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 },
  'wan-v27-i2v-fal': { supported: true, options: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 },
  'wan-3.0-fal': { supported: true, options: [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30], fallback: 5 },
  'kling-v3-std-fal': { supported: true, options: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 },
  'kling-v3-4k-fal': { supported: true, options: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 },
  'minimax-h3-fal': { supported: true, options: [4, 5, 6, 8, 10], fallback: 5 },
  'hailuo-2.3-fal': { supported: true, options: [6, 10], fallback: 6 },
  'pixverse-v6-fal': { supported: true, options: [3, 4, 5, 6, 8, 10, 12, 15], fallback: 5 },
  'ltx-2.5-pro-fal': { supported: true, options: [6, 8, 10], fallback: 8 },
  'wan-3.0-prime-fal': { supported: true, options: [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30], fallback: 5 },
  'magi-2-fal': { supported: true, options: [4, 5, 6, 8, 10, 12, 15, 20, 25, 30], fallback: 5 },
  'happy-wan-fal': { supported: true, options: [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45], fallback: 5 },
  'flux-3-t2v-fal': { supported: true, options: [5, 6, 8, 10, 12, 15, 20], fallback: 8 },
  'flux-3-i2v-fal': { supported: true, options: [5, 6, 8, 10, 12, 15, 20], fallback: 8 },
  'machgen-minimax-h3-turbo': { supported: true, options: MACHGEN_VIDEO_MODELS['MiniMax-H3-Turbo'].durations, fallback: MACHGEN_VIDEO_MODELS['MiniMax-H3-Turbo'].durations[0] },
  'machgen-minimax-h3': { supported: true, options: MACHGEN_VIDEO_MODELS['MiniMax-H3'].durations, fallback: MACHGEN_VIDEO_MODELS['MiniMax-H3'].durations[0] },
  'machgen-ltx-23-pro': { supported: true, options: MACHGEN_VIDEO_MODELS['LTX-2.3-Pro'].durations, fallback: MACHGEN_VIDEO_MODELS['LTX-2.3-Pro'].durations[0] },
  'machgen-vidu-q3-turbo': { supported: true, options: MACHGEN_VIDEO_MODELS['Vidu-Q3-Turbo'].durations, fallback: MACHGEN_VIDEO_MODELS['Vidu-Q3-Turbo'].durations[0] },
  'machgen-wan22-a14b': { supported: false, options: MACHGEN_VIDEO_MODELS['Wan2.2-A14B'].durations, fallback: MACHGEN_VIDEO_MODELS['Wan2.2-A14B'].durations[0] },
  'wan-22-5b-local': { supported: true, options: [2, 3, 4, 5], fallback: 5 },
  'ltx-23-local': { supported: true, options: [4, 5, 6, 8, 10, 12, 15, 20], fallback: 6 },
  'ltx-25-local': { supported: true, options: [4, 5, 6, 8, 10, 12, 15, 20], fallback: 6 },
  'happy-horse-t2v-fal': { supported: true, options: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 },
  'happy-horse-i2v-fal': { supported: true, options: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 },
  'kling-o3-pro-fal': { supported: true, options: [3, 5, 8, 10, 12, 15], fallback: 5 },
  'kling-v3-pro-i2v-fal': { supported: true, options: [3, 5, 8, 10, 12, 15], fallback: 5 },
  'kling-v3-pro-t2v-fal': { supported: true, options: [3, 5, 8, 10, 12, 15], fallback: 5 },
  'pixverse-c1-ref-fal': { supported: true, options: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], fallback: 5 },
  'grok-imagine-i2v-fal': { supported: true, options: [3, 5, 6, 8, 10, 12, 15], fallback: 6 },
  'aurora-fal': { supported: false, options: [8], fallback: 8 },
  'h3-lipsync-fal': { supported: false, options: [8], fallback: 8 },
};

const closestDurationOption = (options: number[], requested: number, fallback: number) => {
  if (!Array.isArray(options) || options.length === 0) return fallback;
  return options.reduce((closest, value) =>
    Math.abs(value - requested) < Math.abs(closest - requested) ? value : closest,
  options[0]);
};

const parseAspectRatioNumber = (ratio: AspectRatioOption | 'auto') => {
  if (ratio === 'auto') return 16 / 9;
  if (ratio.includes(':')) {
    const [left, right] = ratio.split(':').map((value) => Number(value));
    if (Number.isFinite(left) && Number.isFinite(right) && left > 0 && right > 0) {
      return left / right;
    }
  }
  return 16 / 9;
};

const loadImageForStoryboardPanel = async (url: string): Promise<HTMLImageElement> => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not load storyboard source image (${response.status}).`);
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode storyboard source image.'));
    };
    image.src = objectUrl;
  });
};

const drawCoverImage = (
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
) => {
  const imageRatio = image.width / Math.max(1, image.height);
  const targetRatio = width / Math.max(1, height);
  let drawWidth = width;
  let drawHeight = height;
  let offsetX = x;
  let offsetY = y;

  if (imageRatio > targetRatio) {
    drawHeight = height;
    drawWidth = height * imageRatio;
    offsetX = x - ((drawWidth - width) / 2);
  } else {
    drawWidth = width;
    drawHeight = width / Math.max(imageRatio, 0.001);
    offsetY = y - ((drawHeight - height) / 2);
  }

  ctx.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);
};

const buildStoryboardCollage = async (
  items: Array<{ url: string; name: string }>,
  aspectRatio: AspectRatioOption | 'auto',
): Promise<{ dataUrl: string; base64: string; mimeType: string }> => {
  const sources = items.filter((item) => !!item.url).slice(0, 9);
  if (sources.length === 0) {
    throw new Error('No storyboard frames available for the collage.');
  }

  const images = await Promise.all(sources.map((item) => loadImageForStoryboardPanel(item.url)));
  const ratio = parseAspectRatioNumber(aspectRatio);
  const isLandscape = ratio >= 1;
  const width = isLandscape ? 2048 : Math.max(1152, Math.round(1792 * ratio));
  const height = isLandscape ? Math.max(1152, Math.round(width / ratio)) : 1792;
  const columns = sources.length <= 2 ? sources.length : sources.length <= 4 ? 2 : 3;
  const rows = Math.ceil(sources.length / columns);
  const padding = Math.round(Math.min(width, height) * 0.035);
  const gap = Math.round(Math.min(width, height) * 0.018);
  const cellWidth = Math.floor((width - (padding * 2) - (gap * (columns - 1))) / columns);
  const cellHeight = Math.floor((height - (padding * 2) - (gap * (rows - 1))) / rows);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available for the storyboard collage.');
  }

  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, width, height);

  images.forEach((image, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const x = padding + (col * (cellWidth + gap));
    const y = padding + (row * (cellHeight + gap));

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cellWidth, cellHeight);
    ctx.clip();
    drawCoverImage(ctx, image, x, y, cellWidth, cellHeight);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = Math.max(2, Math.round(Math.min(width, height) * 0.003));
    ctx.strokeRect(x, y, cellWidth, cellHeight);

    const label = sources[index]?.name || `Frame ${index + 1}`;
    const fontSize = Math.max(18, Math.round(Math.min(width, height) * 0.02));
    ctx.font = `700 ${fontSize}px Arial`;
    const textWidth = Math.ceil(ctx.measureText(label).width);
    const badgeWidth = Math.min(cellWidth - 24, textWidth + 28);
    const badgeHeight = Math.max(30, Math.round(fontSize * 1.8));
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(x + 12, y + 12, badgeWidth, badgeHeight);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(label, x + 20, y + 12 + Math.round(badgeHeight * 0.68));
  });

  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const [, base64 = ''] = dataUrl.split(',');
  return {
    dataUrl,
    base64,
    mimeType: 'image/jpeg',
  };
};

const dedupeStoryboardSourceItems = (items: Array<{ url: string; name: string }>) => {
  const seen = new Set<string>();
  return items.filter((item) => {
    const url = item.url?.trim();
    if (!url || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
};

const VideoGenerationWorkspace: React.FC<VideoGenerationWorkspaceProps> = ({
  onSendToUpscale,
  onAddGeneratedMedia,
  apiKeyReady,
  mediaItems = [],
  references = [],
  shotPrompts = [],
  recentProjects = [],
  currentProjectName,
  currentProjectPath,
  costRates = [],
  billingMode = 'hosted',
  onValidateHostedGeneration,
  seedImage,
  onConsumeSeed,
  productionFormatId,
  projectFilmLook,
}) => {
  useModelPrefs();
  const uiPrefsScope = useMemo(
    () => buildWorkspaceUiPrefsScope(currentProjectPath, currentProjectName),
    [currentProjectName, currentProjectPath],
  );
  const storedUiPrefs = useMemo(() => readVideoWorkspaceUiPrefs(uiPrefsScope), [uiPrefsScope]);
  const lastSavedPrefsScope = useRef(uiPrefsScope);
  const [modelId, setModelId] = useState<VideoModelId>(() => storedUiPrefs.modelId || getDefaultVideoModel());
  const [prompt, setPrompt] = useState('');
  const [veoResumeJobId, setVeoResumeJobId] = useState('');
  // Burst Frame (Phil Langer): prompt is sent verbatim, 5 s, audio off.
  const [burstMode, setBurstMode] = useState(false);
  const [smartPromptStructure, setSmartPromptStructure] = useState(true);
  const [useProjectFilmLook, setUseProjectFilmLook] = useState(() => loadUseProjectFilmLook());
  // Camera movement, lens and shot type, compiled into the prompt by the same code the Node Space Camera node uses (audit B-036).
  const [cameraChoice, setCameraChoice] = useState<CameraChoice>(() => loadStandaloneCameraChoice());
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('16:9');
  useEffect(() => {
    if (!productionFormatId) return;
    const target = getProductionFormat(productionFormatId).videoAspectRatio as AspectRatioOption;
    if ((ASPECT_RATIOS as readonly string[]).includes(target)) setAspectRatio(target);
  }, [productionFormatId]);
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referenceUrl, setReferenceUrl] = useState<string | null>(null);
  const [endFrameFile, setEndFrameFile] = useState<File | null>(null);
  const [endFrameUrl, setEndFrameUrl] = useState<string | null>(null);
  const [motionReferenceFile, setMotionReferenceFile] = useState<File | null>(null);
  const [motionReferenceUrl, setMotionReferenceUrl] = useState<string | null>(null);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [elementsInput, setElementsInput] = useState('');
  const [elements, setElements] = useState<string[]>([]);
  const [elementReferenceAssets, setElementReferenceAssets] = useState<Array<{ id: string; name: string; url: string }>>([]);
  const [storyboardReferenceAssets, setStoryboardReferenceAssets] = useState<Array<{ id: string; name: string; url: string }>>([]);
  const [videoDurationSeconds, setVideoDurationSeconds] = useState<number>(() => modelId === 'custom-video' && getCustomVideoAdapterConfig().protocol === 'veo-studio' ? 8 : 5);
  // The length the person had before a model change moved it to one the model offers (APP-877); cleared when they pick a length themselves.
  const [durationSnap, setDurationSnap] = useState<{ from: number; to: number; modelId: string } | null>(null);
  useEffect(() => {
    if (modelId === 'custom-video' && getCustomVideoAdapterConfig().protocol === 'veo-studio') setVideoDurationSeconds(8);
  }, [modelId]);
  /** The size the user wants; null means each engine's own default (nothing gets dearer until you pick one). */
  const [wantedResolution, setWantedResolution] = useState<VideoResolution | null>(null);
  const [ltxFps, setLtxFps] = useState<24 | 25 | 48 | 50>(24);
  const [ltxCameraMotion, setLtxCameraMotion] = useState<'none' | 'low' | 'medium' | 'high'>('medium');
  const [ltxGenerateAudio, setLtxGenerateAudio] = useState<boolean>(true);
  const [pVideoFps, setPVideoFps] = useState<24 | 48>(24);
  const [pVideoDraftMode, setPVideoDraftMode] = useState<boolean>(false);
  const [pVideoPromptUpsampling, setPVideoPromptUpsampling] = useState<boolean>(true);
  const [seedanceGenerateAudio, setSeedanceGenerateAudio] = useState<boolean>(true);
  const [seedanceOmniGenerateAudio, setSeedanceOmniGenerateAudio] = useState<boolean>(true);
  const [pixverseGenerateAudio, setPixverseGenerateAudio] = useState<boolean>(false);
  const [klingGenerateAudio, setKlingGenerateAudio] = useState<boolean>(true);
  const [klingShotType, setKlingShotType] = useState<'static' | 'dynamic' | 'customize' | 'intelligent'>('dynamic');
  const [klingNegativePrompt, setKlingNegativePrompt] = useState<string>('');
  const [klingCfgScale, setKlingCfgScale] = useState<number>(0.5);
  const [klingVoiceIdsText, setKlingVoiceIdsText] = useState<string>('');
  const [klingMultiPromptText, setKlingMultiPromptText] = useState<string>('');
  const [klingUseReferenceVideoForO3, setKlingUseReferenceVideoForO3] = useState<boolean>(false);
  const [status, setStatus] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const generationOperationRef = useRef(0);
  const [generated, setGenerated] = useState<MediaItem[]>([]);
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryFrameTarget, setLibraryFrameTarget] = useState<'start' | 'end'>('start');
  const [assetPreview, setAssetPreview] = useState<{ url: string; kind: 'image' | 'video'; title?: string } | null>(null);
  const [guidesOpen, setGuidesOpen] = useState(false);

  const { assets: libraryAssets, isLoading: libraryLoading, error: libraryError } = useLibraryAssets({
    currentProjectName,
    currentProjectPath,
    mediaItems,
    references,
    shotPrompts,
    recentProjects,
  });

  const endpointChoices = listEndpointChoices('video');
  const endpointChoice = findEndpointChoice(modelId, 'video');
  const allModelOptions = [...MODEL_OPTIONS, ...endpointChoices.map(endpointModelOption)];
  const modelOption = allModelOptions.find((option) => option.id === modelId);
  const readyForGeneration = apiKeyReady !== false;
  const { ready: apiReady, detail: apiDetail } = apiReadiness(modelId, 'video', readyForGeneration);
  const availableAspectRatios = endpointChoice ? endpointVideoShape(endpointChoice.endpoint, endpointChoice.modelId).aspectRatios as AspectRatioOption[]
    : modelId === 'custom-video' && getCustomVideoAdapterConfig().protocol === 'veo-studio'
    ? MODEL_ASPECT_RATIOS['veo-fast'] : MODEL_ASPECT_RATIOS[modelId] || ASPECT_RATIOS;
  const supportsAspectRatioControl = Boolean(endpointChoice) || MODELS_WITH_ASPECT_RATIO_CONTROL.has(modelId);
  const supportsVeoElements = modelId === 'veo-fast' || modelId === 'veo';
  const supportsKlingAdvanced = modelId === 'kling-o3-pro-fal' || modelId === 'kling-v3-pro-i2v-fal' || modelId === 'kling-v3-pro-t2v-fal';
  const supportsStoryboardRefs = modelId === 'seedance' || isSeedanceI2V(modelId) || isSeedanceOmni(modelId) || modelId === 'pixverse-c1-ref-fal' || modelId === 'minimax-h3-reference-fal';
  const usesStoryboardCollageFallback = modelId === 'seedance' || isSeedanceI2V(modelId);
  /** How many element reference pictures the model takes: the built-in Veo routes, or a model of an added endpoint. */
  const elementImageLimit = supportsVeoElements ? 3 : endpointChoice ? endpointPictureSupport(endpointChoice.endpoint, endpointChoice.modelId).references : 0;
  const supportsElementImages = elementImageLimit > 0;
  const supportsElements = supportsElementImages || supportsKlingAdvanced;
  const needsMotionRef = modelId === 'kling-motion' || (modelId === 'kling-o3-pro-fal' && klingUseReferenceVideoForO3);
  const supportsMotionReference = needsMotionRef || modelId === 'kling-o3-pro-fal' || isSeedanceOmni(modelId);
  const needsAudio = modelOption?.requiresAudio === true || isTalkingPictureModel(modelId);
  const supportsAudioInput = modelOption?.supportsAudio === true || isTalkingPictureModel(modelId);
  const supportsEndFrame = modelOption?.supportsEndFrame === true
    || modelId === 'kling-o3-pro-fal'
    || modelId === 'kling-v3-pro-i2v-fal';
  const durationConfig = endpointChoice ? endpointDurationConfig(endpointChoice, supportsElementImages && elementReferenceAssets.length > 0) : modelId === 'custom-video' ? getCustomVideoDurationConfig() : VIDEO_DURATION_OPTIONS[modelId];
  const hasPrompt = prompt.trim().length > 0;
  const hasStartFrame = Boolean(referenceFile || referenceUrl);
  const hasEndFrame = Boolean(endFrameFile || endFrameUrl);
  const hasMotionReference = Boolean(motionReferenceFile || motionReferenceUrl);
  const hasAudioTrack = Boolean(audioFile);
  const hasStoryboardReferences = storyboardReferenceAssets.length > 0;
  const hasRequiredImageReference = hasStartFrame || (supportsStoryboardRefs && hasStoryboardReferences);
  const hasSeedanceOmniReference = hasStartFrame || hasMotionReference || hasStoryboardReferences;
  const followsAudioLength = modelId === 'ltx-audio';
  const normalizedDurationSeconds = durationConfig.supported
    ? closestDurationOption(durationConfig.options, Number(videoDurationSeconds) || durationConfig.fallback, durationConfig.fallback)
    : durationConfig.fallback;
  const resolutionSpec = videoResolutionSpecForEngine(modelId);
  const fittedResolution = resolutionSpec ? fitResolution(resolutionSpec, wantedResolution) : null;
  const submittedResolution = fittedResolution ? fittedResolution.resolution : getFixedVideoOutputLabel(modelId);
  const submittedFps = modelId === 'ltx-23-fast' || modelId === 'ltx-23-pro'
    ? `${ltxFps} fps`
    : modelId === 'p-video'
      ? `${pVideoFps} fps`
      : modelId === 'wan-i2v'
        ? '16 fps'
        : modelId.endsWith('-local')
          ? '24 fps'
          : 'Provider default';
  const submittedAudio = audioFile
    ? `${needsAudio ? 'required' : 'optional'} input: ${audioFile.name}`
    : modelId === 'seedance-25-t2v-fal' || isSeedanceI2V(modelId)
      ? (seedanceGenerateAudio ? 'generate synced audio' : 'off')
      : isSeedanceOmni(modelId)
        ? (seedanceOmniGenerateAudio ? 'generate synced audio' : 'off')
        : supportsKlingAdvanced
          ? (klingGenerateAudio ? 'generate audio' : 'off')
          : modelId === 'pixverse-c1-ref-fal'
            ? (pixverseGenerateAudio ? 'generate audio' : 'off')
            : modelId === 'ltx-23-pro'
              ? (ltxGenerateAudio ? 'generate audio' : 'off')
              : modelId === 'kling-26' || modelId === 'ltx' || modelId.startsWith('wan-3.0-') || modelId.startsWith('flux-3-') || modelId.startsWith('happy-horse-')
                ? 'native audio'
                : 'provider default';
  const submittedReferences = [
    hasStartFrame ? 'start' : null,
    supportsEndFrame && hasEndFrame ? 'end' : null,
    supportsMotionReference && hasMotionReference ? 'video' : null,
    hasStoryboardReferences ? `${storyboardReferenceAssets.length} storyboard` : null,
    supportsElementImages && elementReferenceAssets.length ? `${Math.min(elementReferenceAssets.length, elementImageLimit)} element` : null,
  ].filter(Boolean).join(', ') || 'none';
  const estimatedDurationSeconds = useMemo(() => {
    return normalizedDurationSeconds;
  }, [normalizedDurationSeconds]);
  // Said before anything is sent: the model moved the length, so the clip (and the price below) is for the new length.
  const durationSnapNote = durationSnap && durationSnap.modelId === modelId && durationSnap.to === normalizedDurationSeconds && durationConfig.supported
    ? describeShotLimitNote(modelId, { durationSec: durationSnap.from })?.lines.find((line) => line.includes(' s;'))
      ?? `This model makes ${describeDurationOptions(durationConfig.options)} s; your ${durationSnap.from} s was changed to ${durationSnap.to} s.`
    : null;
  // What Auto would use: among models with a key, so the name and the price are known before the click (audit F-0211).
  const pickAutoVideo = (text: string, hasStartFrame: boolean, referenceCount: number) => pickWithKeys(
    MODEL_OPTIONS.filter((option) => option.id !== 'auto' && option_isCloud(option.id)),
    (available) => pickVideoModel({ prompt: text, hasStartFrame, referenceCount, durationSeconds: normalizedDurationSeconds }, available, 'seedance-25-i2v-fal', (id, task) => isModelTaskSupported(id, task, 'auto-routing')),
    'video',
    { everyKeyIsThere: billingMode === 'hosted' },
  );
  let autoVideoPreview: VideoModelId | null = null;
  if (modelId === 'auto') {
    try { autoVideoPreview = pickAutoVideo(prompt, Boolean(referenceFile || referenceUrl || storyboardReferenceAssets.length), storyboardReferenceAssets.length).model; } catch { autoVideoPreview = null; }
  }
  const pricedModelId: VideoModelId = autoVideoPreview ?? modelId;
  const generationCostEstimate = useMemo(() => {
    const pricing = VIDEO_MODEL_PRICING[pricedModelId];
    if (!pricing) return null;
    return estimateGenerationCost({
      rates: costRates,
      provider: pricing.provider,
      kind: pricing.kind,
      model: pricing.model,
      units: estimatedDurationSeconds,
    });
  }, [costRates, estimatedDurationSeconds, pricedModelId]);
  const generationCostDetail = useMemo(() => {
    if (modelId.endsWith('-local')) return 'Runs on your computer; not billed. Download the model in Local AI first.';
    if (modelId === 'auto' && !autoVideoPreview) return 'Auto needs a key for one of its models. Add one in Settings → AI providers.';
    if (modelId === 'auto') return `Auto would use ${MODEL_OPTIONS.find((option) => option.id === autoVideoPreview)?.label || autoVideoPreview} for this prompt.`;
    if (!generationCostEstimate) return 'No price mapping found for the selected model.';
    const base = `Based on ${formatUnitSummary(generationCostEstimate.units, generationCostEstimate.unitLabel)}.`;
    if (needsAudio) return `${base} Final cost can vary with uploaded audio length.`;
    if (modelId === 'pixverse-c1-ref-fal' && pixverseGenerateAudio) {
      return `${base} PixVerse audio generation can increase the final provider cost above the base 720p estimate.`;
    }
    return base;
  }, [autoVideoPreview, generationCostEstimate, modelId, needsAudio, pixverseGenerateAudio]);
  const selectedModelBadges = useMemo(() => {
    const durationLabel = modelId === 'ltx-audio' ? 'length follows audio' : durationConfig.supported
      ? `${durationConfig.options[0]}-${durationConfig.options[durationConfig.options.length - 1]}s`
      : `${durationConfig.fallback}s fixed`;
    const badges = [modelOption?.provider || 'Provider', durationLabel];
    if (modelOption?.requiresImage) {
      badges.push('Start frame required');
    } else if (modelOption?.supportsImage === false) {
      badges.push('Prompt only');
    } else {
      badges.push('Start frame optional');
    }
    if (supportsEndFrame) badges.push('End frame');
    if (needsAudio) {
      badges.push('Audio required');
    } else if (supportsAudioInput) {
      badges.push('Audio optional');
    }
    const machgenModel = MACHGEN_VIDEO_IDS[modelId];
    if (modelId === 'happy-horse-t2v-fal' || modelId === 'happy-horse-i2v-fal' || modelId === 'flux-3-t2v-fal' || modelId === 'flux-3-i2v-fal' || (machgenModel && MACHGEN_VIDEO_MODELS[machgenModel].audio)) {
      badges.push('Native audio');
    }
    return badges;
  }, [durationConfig, modelId, modelOption, needsAudio, supportsAudioInput, supportsEndFrame]);
  const selectedModelGuidance = useMemo(() => {
    if (!modelOption) return 'Select a model to see required inputs before you generate.';
    if (modelId.startsWith('ep-')) return `Sent to your endpoint ${modelOption.provider}. ${!modelOption.supportsImage ? 'It takes a prompt only.' : elementImageLimit > 0 ? `It takes a start frame${modelOption.supportsEndFrame ? ' (and an end frame)' : ''}, or up to ${elementImageLimit} element reference pictures, not both.` : 'It takes one start frame.'} The editor does not know its price.`;
    if (modelId === 'custom-video') return 'Uses your self-hosted API mapping in Settings → AI providers. Supported durations, ratios and reference images depend on your API.';
    if (modelId === 'wan-3.0-fal') {
      return 'Wan 3.0 renders 2–30 s in one pass with native audio. With no start frame it is text-to-video; with one it animates the frame (optional end frame), so keep the frame clean and well composed. Describe the shot beat by beat for long takes.';
    }
    if (modelId === 'wan-22-5b-local' || modelId === 'ltx-23-local' || modelId === 'ltx-25-local') {
      return 'Runs on your GPU through ComfyUI (download it in Local AI first). Add a start frame for image-to-video, leave it empty for text-to-video. The first run loads the model and takes a while.';
    }
    if (modelId === 'minimax-h3-fal' || modelId === 'hailuo-2.3-fal') {
      return modelId === 'hailuo-2.3-fal'
        ? 'MiniMax Hailuo 2.3 on fal.ai: 6 or 10 s at 768p from a start frame. Prompts up to 2000 characters; camera commands go in square brackets, e.g. [Static shot].'
        : 'MiniMax H3 (Hailuo 3) on fal.ai: 4–10 s up to 4K, start + optional end frame. Prompts up to 2000 characters; camera commands go in square brackets, e.g. [Static shot].';
    }
    if (MACHGEN_VIDEO_IDS[modelId]) {
      const keyHint = getMachgenApiKey() ? '' : ' Add your MachGen key in Settings → AI providers first.';
      if (modelId === 'machgen-minimax-h3-turbo') {
        return `MiniMax H3 Turbo on MachGen: fast and cheap (about $0.02/s), 5–15 s with native stereo audio. Prompt only for text-to-video, add a start frame (and optional end frame) for image-to-video.${keyHint}`;
      }
      return `Runs on MachGen. Prompt only for text-to-video; add a start frame for image-to-video.${keyHint}`;
    }
    if (modelId === 'flux-3-t2v-fal') {
      return 'FLUX.3 renders 5–20 s with native audio in one continuous shot; describe the motion and the sound you want to hear.';
    }
    if (modelId === 'flux-3-i2v-fal') {
      return 'FLUX.3 starts the clip on your frame and unfolds the prompt from there, with native audio, for 5–20 s.';
    }
    if (modelId === 'happy-horse-t2v-fal') {
      return 'Generates 1080p video with native audio from text; use clear shot timing when you want a controlled sequence.';
    }
    if (modelId === 'happy-horse-i2v-fal') {
      return 'Uses your start frame as the first frame, so choose a clean image that already has the composition you want.';
    }
    if (modelOption.requiresImage && supportsEndFrame) {
      return 'Add a start frame; add an end frame only when the final composition needs to land on a specific image.';
    }
    if (modelOption.requiresImage) return 'Add a start frame before generating.';
    if (modelOption.supportsImage === false) return 'Prompt-only model: frame guides are ignored for this engine.';
    if (supportsAudioInput) return 'A prompt is enough; add a frame or audio track only when you need tighter control.';
    return 'A prompt is enough for the first pass. Add a frame when composition or character continuity matters.';
  }, [elementImageLimit, modelId, modelOption, supportsAudioInput, supportsEndFrame]);
  const generationReadinessItems = useMemo<GenerationReadinessItem[]>(() => {
    const items: GenerationReadinessItem[] = [
      {
        label: 'Prompt',
        detail: hasPrompt ? `${Math.min(prompt.trim().length, 2500)} chars ready` : 'Add the scene description',
        state: hasPrompt ? 'ready' : 'needed',
      },
      {
        label: 'Engine',
        detail: modelOption?.label || 'Choose model',
        state: modelOption ? 'ready' : 'needed',
      },
    ];

    if (isSeedanceOmni(modelId)) {
      items.push({
        label: 'Reference',
        detail: hasSeedanceOmniReference ? 'Reference attached' : 'Add image, video, or storyboard ref',
        state: hasSeedanceOmniReference ? 'ready' : 'needed',
      });
    } else if (isSeedanceI2V(modelId) || modelId === 'pixverse-c1-ref-fal' || modelOption?.requiresImage) {
      items.push({
        label: 'Start frame',
        detail: hasRequiredImageReference ? 'Image guide ready' : 'Required for this engine',
        state: hasRequiredImageReference ? 'ready' : 'needed',
      });
    } else if (modelOption?.supportsImage === false) {
      items.push({
        label: 'Frame guide',
        detail: 'Not used by this engine',
        state: 'optional',
      });
    } else {
      items.push({
        label: 'Frame guide',
        detail: hasStartFrame ? 'Start frame attached' : 'Optional',
        state: hasStartFrame ? 'ready' : 'optional',
      });
    }

    if (supportsEndFrame) {
      items.push({
        label: 'End frame',
        detail: hasEndFrame ? 'End frame attached' : 'Optional landing frame',
        state: hasEndFrame ? 'ready' : 'optional',
      });
    }

    if (supportsMotionReference) {
      const requiredMotion = needsMotionRef;
      items.push({
        label: isSeedanceOmni(modelId) ? 'Ref video' : 'Motion ref',
        detail: hasMotionReference ? 'Video reference attached' : requiredMotion ? 'Required for this mode' : 'Optional',
        state: hasMotionReference ? 'ready' : requiredMotion ? 'needed' : 'optional',
      });
    }

    if (supportsAudioInput) {
      items.push({
        label: 'Audio',
        detail: hasAudioTrack ? 'Audio attached' : needsAudio ? 'Required for this engine' : 'Optional',
        state: hasAudioTrack ? 'ready' : needsAudio ? 'needed' : 'optional',
      });
    }

    items.push({
      label: 'API',
      detail: apiDetail,
      state: apiReady ? 'ready' : 'needed',
    });

    if (generationCostEstimate) {
      items.push({
        label: 'Cost',
        detail: billingMode === 'byok'
          ? `${formatUsd(generationCostEstimate.providerUsd)} provider`
          : `${generationCostEstimate.credits} credits`,
        state: 'ready',
      });
    } else {
      items.push({
        label: 'Cost',
        detail: 'Estimate unavailable',
        state: 'optional',
      });
    }

    return items;
  }, [
    apiDetail,
    apiReady,
    billingMode,
    generationCostEstimate,
    hasAudioTrack,
    hasEndFrame,
    hasMotionReference,
    hasPrompt,
    hasRequiredImageReference,
    hasSeedanceOmniReference,
    hasStartFrame,
    modelId,
    modelOption,
    needsAudio,
    needsMotionRef,
    prompt,
    supportsAudioInput,
    supportsEndFrame,
    supportsMotionReference,
  ]);
  const generationBlockers = useMemo(
    () => generationReadinessItems.filter((item) => item.state === 'needed'),
    [generationReadinessItems],
  );
  const generationGuideBlockers = useMemo(
    () => generationBlockers.filter((item) => REQUIRED_GUIDE_READINESS_LABELS.has(item.label)),
    [generationBlockers],
  );
  const guideDisclosureStatus = generationGuideBlockers.length > 0
    ? `${generationGuideBlockers.length} required`
    : supportsElements || supportsEndFrame || supportsMotionReference || supportsAudioInput || supportsStoryboardRefs
      ? 'Controls ready'
      : 'Optional';
  const canStartGeneration = generationBlockers.length === 0 && !isGenerating;

  const referencePreviewUrl = useMemo(() => {
    if (referenceFile) return URL.createObjectURL(referenceFile);
    return referenceUrl;
  }, [referenceFile, referenceUrl]);

  const endFramePreviewUrl = useMemo(() => {
    if (endFrameFile) return URL.createObjectURL(endFrameFile);
    return endFrameUrl;
  }, [endFrameFile, endFrameUrl]);

  const motionReferencePreviewUrl = useMemo(() => {
    if (motionReferenceFile) return URL.createObjectURL(motionReferenceFile);
    return motionReferenceUrl;
  }, [motionReferenceFile, motionReferenceUrl]);

  const audioPreviewUrl = useMemo(() => {
    if (audioFile) return URL.createObjectURL(audioFile);
    return null;
  }, [audioFile]);

  useEffect(() => {
    return () => {
      if (referenceFile && referencePreviewUrl) {
        URL.revokeObjectURL(referencePreviewUrl);
      }
    };
  }, [referenceFile, referencePreviewUrl]);

  useEffect(() => {
    return () => {
      if (endFrameFile && endFramePreviewUrl) {
        URL.revokeObjectURL(endFramePreviewUrl);
      }
    };
  }, [endFrameFile, endFramePreviewUrl]);

  useEffect(() => {
    return () => {
      if (motionReferenceFile && motionReferencePreviewUrl) {
        URL.revokeObjectURL(motionReferencePreviewUrl);
      }
    };
  }, [motionReferenceFile, motionReferencePreviewUrl]);

  useEffect(() => {
    return () => {
      if (audioFile && audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl);
      }
    };
  }, [audioFile, audioPreviewUrl]);

  useEffect(() => {
    if (generationGuideBlockers.length > 0) {
      setGuidesOpen(true);
    }
  }, [generationGuideBlockers.length, modelId]);

  useEffect(() => {
    const syncModel = () => {
      const prefs = readVideoWorkspaceUiPrefs(uiPrefsScope);
      setModelId(prefs.modelId || getDefaultVideoModel());
    };
    syncModel();
    return subscribeAiProviderDefaults(syncModel);
  }, [uiPrefsScope]);

  useEffect(() => {
    if (lastSavedPrefsScope.current !== uiPrefsScope) {
      lastSavedPrefsScope.current = uiPrefsScope;
      return;
    }
    if (!readVideoWorkspaceUiPrefs(uiPrefsScope).modelId && modelId === getDefaultVideoModel()) return;
    writeVideoWorkspaceUiPrefs(uiPrefsScope, { modelId });
  }, [modelId, uiPrefsScope]);

  useEffect(() => {
    if (!availableAspectRatios.includes(aspectRatio)) {
      setAspectRatio(availableAspectRatios[0]);
    }
  }, [availableAspectRatios, aspectRatio]);

  useEffect(() => {
    const added = findEndpointChoice(modelId, 'video');
    const config = added ? endpointDurationConfig(added, supportsElementImages && elementReferenceAssets.length > 0) : modelId === 'custom-video' ? getCustomVideoDurationConfig() : VIDEO_DURATION_OPTIONS[modelId];
    if (!config) return;
    const nextValue = config.supported
      ? modelId === 'custom-video' && getCustomVideoAdapterConfig().protocol === 'veo-studio' && !config.options.includes(videoDurationSeconds)
        ? config.fallback
        : closestDurationOption(config.options, Number(videoDurationSeconds) || config.fallback, config.fallback)
      : config.fallback;
    if (nextValue !== videoDurationSeconds) {
      if (config.supported) setDurationSnap({ from: videoDurationSeconds, to: nextValue, modelId });
      setVideoDurationSeconds(nextValue);
    }
  }, [elementReferenceAssets.length, modelId, supportsElementImages, videoDurationSeconds]);

  useEffect(() => {
    if (!seedImage?.url) return;
    setReferenceUrl(seedImage.url);
    setReferenceFile(null);
    onConsumeSeed?.();
  }, [seedImage, onConsumeSeed]);

  const handleGenerate = async (fromAgent?: unknown) => {
    const operationId = ++generationOperationRef.current;
    const parseKlingMultiPrompt = (value: string): Array<{ prompt: string; duration?: number }> => {
      const lines = (value || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      return lines
        .map((line) => {
          const durationMatch = line.match(/^(\d+(?:\.\d+)?)\s*[\|:]\s*(.+)$/);
          if (durationMatch) {
            const duration = Number(durationMatch[1]);
            const prompt = durationMatch[2].trim();
            return {
              prompt,
              duration: Number.isFinite(duration) && duration > 0 ? duration : undefined,
            };
          }
          return { prompt: line };
        })
        .filter((entry) => !!entry.prompt);
    };
    const parseCsvIds = (value: string) =>
      (value || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

    if (!prompt.trim()) {
      setStatus('Please enter a prompt.');
      return;
    }
    // MachGen runs on the user's own key, so hosted credits do not apply.
    if (billingMode === 'hosted' && !MACHGEN_VIDEO_IDS[modelId] && !modelId.startsWith('ep-') && onValidateHostedGeneration) {
      const pricing = VIDEO_MODEL_PRICING[modelId];
      if (pricing) {
        const validation = await onValidateHostedGeneration({
          provider: pricing.provider,
          kind: pricing.kind,
          model: pricing.model,
          units: generationCostEstimate?.units || estimatedDurationSeconds,
          credits: generationCostEstimate?.credits,
        });
        if (!validation.ok) {
          setStatus(validation.message || 'Hosted generation blocked by billing guardrail.');
          return;
        }
      }
    }
    if (!readyForGeneration && !modelId.startsWith('ep-')) {
      setStatus('Connect your API keys to generate video.');
      return;
    }
    if (modelOption?.requiresImage && !referenceFile && !referenceUrl && !(supportsStoryboardRefs && storyboardReferenceAssets.length > 0)) {
      setStatus(`${modelOption.label} requires a reference image.`);
      return;
    }
    if (isSeedanceI2V(modelId) && !referenceFile && !referenceUrl && storyboardReferenceAssets.length === 0) {
      setStatus('Seedance 2.0 I2V requires a start frame or storyboard references.');
      return;
    }
    if (isSeedanceOmni(modelId) && !referenceFile && !referenceUrl && !motionReferenceFile && !motionReferenceUrl && storyboardReferenceAssets.length === 0) {
      setStatus('Seedance 2.0 Omni requires at least one image or video reference.');
      return;
    }
    if (modelId === 'pixverse-c1-ref-fal' && !referenceFile && !referenceUrl && storyboardReferenceAssets.length === 0) {
      setStatus('PixVerse C1 Reference requires at least one image reference.');
      return;
    }
    if (needsAudio && !audioFile) {
      setStatus(`${modelOption?.label || 'This model'} requires an audio track.`);
      return;
    }
    if (needsMotionRef && !motionReferenceFile && !motionReferenceUrl) {
      setStatus('Kling Motion Control requires a reference video.');
      return;
    }

    const burstLimit = burstMode ? getBurstModel(modelId)?.promptLimit : undefined;
    if (burstLimit && prompt.trim().length > burstLimit) {
      setStatus(`Burst Frame prompt has ${prompt.trim().length} characters; ${modelOption?.label || modelId} allows ${burstLimit}. Apply the Burst prompt again to fit it.`);
      return;
    }

    setGenerationError(null);
    setIsGenerating(true);
    setStatus('Starting video generation...');    await takeHandSpend(modelId);
    try {
      const allowFrameGuides = modelOption?.supportsImage !== false;
      const reference = allowFrameGuides && referenceFile
        ? {
          base64: await fileToBase64(referenceFile),
          mimeType: referenceFile.type || 'image/png',
        }
        : allowFrameGuides && referenceUrl
          ? await getBase64FromUrl(referenceUrl)
          : undefined;
      const endFrameReference = allowFrameGuides && endFrameFile
        ? {
          base64: await fileToBase64(endFrameFile),
          mimeType: endFrameFile.type || 'image/png',
        }
        : allowFrameGuides && endFrameUrl
          ? await getBase64FromUrl(endFrameUrl)
          : undefined;
      const motionReference = motionReferenceFile
        ? {
          base64: await fileToBase64(motionReferenceFile),
          mimeType: motionReferenceFile.type || 'video/mp4',
        }
        : motionReferenceUrl
          ? await getBase64FromUrl(motionReferenceUrl)
          : undefined;
      const audioReference = needsAudio && audioFile
        ? {
          base64: await fileToBase64(audioFile),
          mimeType: audioFile.type || 'audio/mpeg',
        }
        : undefined;
      const optionalAudioReference = !needsAudio && supportsAudioInput && audioFile
        ? {
          base64: await fileToBase64(audioFile),
          mimeType: audioFile.type || 'audio/mpeg',
        }
        : undefined;
      const primaryReferenceSourceUrl = allowFrameGuides ? (referencePreviewUrl || referenceUrl || '') : '';
      const storyboardSourceItems = supportsStoryboardRefs
        ? dedupeStoryboardSourceItems([
          ...(primaryReferenceSourceUrl ? [{ url: primaryReferenceSourceUrl, name: 'Start frame' }] : []),
          ...storyboardReferenceAssets.map((item, index) => ({
            url: item.url,
            name: item.name || `Storyboard ${index + 1}`,
          })),
        ])
        : [];
      const storyboardReferencePayloads = storyboardSourceItems.length > 0
        ? await Promise.all(storyboardSourceItems.map((item) => (
          reference && item.url === primaryReferenceSourceUrl
            ? Promise.resolve(reference)
            : getBase64FromUrl(item.url)
        )))
        : [];
      const storyboardCollageReference = usesStoryboardCollageFallback && storyboardSourceItems.length > 1
        ? await buildStoryboardCollage(
          storyboardSourceItems,
          availableAspectRatios.includes(aspectRatio) ? aspectRatio : 'auto',
        )
        : undefined;
      const seedanceStoryboardReference = usesStoryboardCollageFallback
        ? (storyboardCollageReference
          ? { base64: storyboardCollageReference.base64, mimeType: storyboardCollageReference.mimeType }
          : reference || storyboardReferencePayloads[0])
        : reference;
      const pixverseImageReferences = dedupeStoryboardSourceItems([
        ...(primaryReferenceSourceUrl ? [{ url: primaryReferenceSourceUrl, name: 'subject' }] : []),
        ...storyboardReferenceAssets.map((item, index) => ({
          url: item.url,
          name: item.name || `Reference ${index + 1}`,
        })),
      ]).slice(0, 4);
      const veoElementReferences = supportsElementImages && elementReferenceAssets.length > 0
        ? await Promise.all(
          elementReferenceAssets.slice(0, elementImageLimit).map((item) => getBase64FromUrl(item.url))
        )
        : [];
      const elementHint = supportsElementImages && elements.length > 0
        ? `Include elements: ${elements.join(', ')}.`
        : '';
      const elementReferenceHint = supportsElementImages && elementReferenceAssets.length > 0
        ? `Element reference anchors: ${elementReferenceAssets.slice(0, elementImageLimit).map((item, index) => `${index + 1}) ${item.name}`).join('; ')}.`
        : '';
      const klingMultiPrompt = parseKlingMultiPrompt(klingMultiPromptText);
      const klingVoiceIds = parseCsvIds(klingVoiceIdsText);
      const klingElements = supportsKlingAdvanced && elements.length > 0
        ? elements.map((entry) => ({ type: 'text' as const, prompt: entry }))
        : undefined;
      const endFrameHint = endFrameReference
        ? 'End frame reference provided; match the ending composition and lighting.'
        : '';
      const activeFormat = productionFormatId ? getProductionFormat(productionFormatId) : null;
      const promptWithCamera = burstMode ? prompt.trim() : compileCameraPrompt(prompt, cameraChoice);
      const structured = !burstMode && smartPromptStructure && prompt.trim()
        ? structurePromptForModel(`${modelId} ${modelOption?.label || ''}`, promptWithCamera, 'video', { formatSuffix: activeFormat?.lookSuffix, appendDefaultStyle: !activeFormat, keepOrder: true })
        : null;
      // Burst Frame prompts carry their own numbered shot list: never append or reshape.
      const filmLookText = burstMode ? '' : standaloneFilmLookText(useProjectFilmLook, projectFilmLook);
      const finalPrompt = burstMode
        ? prompt.trim()
        : [structured ? structured.prompt : [promptWithCamera, activeFormat?.lookSuffix].filter(Boolean).join('. '), filmLookText, elementHint, elementReferenceHint, endFrameHint].filter(Boolean).join(' ');
      if (structured && structured.notes.length > 0) setStatus(structured.notes.join(' '));
      // The built-in Veo routes have no place for element pictures, and one is never made the opening frame in silence (audit F-0105).
      if (supportsVeoElements && veoElementReferences.length > 0) {
        throw new Error(`${modelId === 'veo' ? 'Veo 3.1' : 'Veo 3.1 Fast'} cannot take element reference pictures, so nothing was sent. Remove them, or choose a model that takes references.`);
      }
      const veoStartReference = reference;

      let item: MediaItem;
      const autoPick = modelId === 'auto' ? pickAutoVideo(finalPrompt, Boolean(reference || seedanceStoryboardReference), storyboardReferencePayloads.length) : null;
      const resolvedModelId: VideoModelId = autoPick ? autoPick.model : modelId;
      // The size for the engine that will really run (Auto picks it just above): the table says which sizes it takes.
      const resolvedResolutionSpec = videoResolutionSpecForEngine(resolvedModelId);
      const resolvedFit = resolvedResolutionSpec ? fitResolution(resolvedResolutionSpec, wantedResolution) : null;
      const resolutionApi = resolvedFit?.api;
      if (resolvedFit?.changed && resolvedFit.note) setStatus(resolvedFit.note);
      // Per-model shaping happens last, once the model is known (see PromptPreview under the prompt box).
      forgetApproval('video-page');
      // Listed words are changed here, after the person says yes (plan 105).
      const shapedPrompt = await gatePrompt(burstMode ? finalPrompt : adaptPromptForModel(resolvedModelId, finalPrompt, { kind: 'video', aspectRatio, hasReferences: Boolean(reference || seedanceStoryboardReference), durationSeconds: normalizedDurationSeconds }), { modelId: resolvedModelId, key: 'video-page', label: 'This clip', unattended: fromAgent === true });
      if (autoPick) setStatus(`Auto picked ${MODEL_OPTIONS.find((option) => option.id === resolvedModelId)?.label || resolvedModelId}: ${autoPick.reason}`);
      if (resolvedModelId.startsWith('ep-')) {
        item = await generateWithEndpoint(resolvedModelId, 'video', {
          prompt: shapedPrompt,
          durationSeconds: normalizedDurationSeconds,
          aspectRatio,
          imageBase64: reference?.base64,
          imageMimeType: reference?.mimeType,
          endImage: supportsEndFrame ? endFrameReference : undefined,
          references: veoElementReferences.map((picture, index) => ({ ...picture, name: elementReferenceAssets[index]?.name })),
          // Sent only for VEO Studio online, which takes a quality; any other endpoint has no spec and no value here.
          ...(resolvedFit && resolutionApi ? { quality: resolutionApi as '720p' | '1080p' } : {}),
        }, { onProgress: setStatus });
      } else switch (resolvedModelId) {
        case 'custom-video':
          item = await generateWithCustomVideoAdapter(getCustomVideoAdapterConfig(), {
            prompt: shapedPrompt,
            resumeJobId: veoResumeJobId.trim() || undefined,
            durationSeconds: normalizedDurationSeconds,
            aspectRatio,
            imageBase64: reference?.base64,
            imageMimeType: reference?.mimeType,
            ...(resolvedFit && resolutionApi ? { quality: resolutionApi === '720p' ? '720' as const : '1080' as const } : {}),
          }, { onProgress: setStatus });
          break;
        case 'gemini-omni':
          item = await generateVideoWithVeo(shapedPrompt, (message) => setStatus(message), aspectRatio === '9:16' ? '9:16' : '16:9', veoStartReference, GEMINI_MODEL.video, resolutionApi as '720p' | '1080p', undefined, undefined, normalizedDurationSeconds);
          break;
        case 'veo-fast':
          item = await generateVideoWithVeo(
            shapedPrompt,
            (message) => setStatus(message),
            availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16') : '16:9',
            veoStartReference,
            'veo-3.1-fast-generate-preview',
            resolutionApi as '720p' | '1080p' | undefined,
            undefined,
            undefined,
            normalizedDurationSeconds
          );
          break;
        case 'veo':
          item = await generateVideoWithVeo(
            shapedPrompt,
            (message) => setStatus(message),
            availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16') : '16:9',
            veoStartReference,
            'veo-3.1-generate-preview',
            resolutionApi as '720p' | '1080p' | undefined,
            undefined,
            undefined,
            normalizedDurationSeconds
          );
          break;
        case 'grok-video': {
          const publicReferenceUrl = referenceUrl && /^https?:\/\//.test(referenceUrl) ? referenceUrl : undefined;
          item = await generateVideoWithGrok({
            prompt: shapedPrompt,
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1') : '16:9',
            resolution: resolutionApi as '480p' | '720p',
            imageUrl: publicReferenceUrl,
            onProgress: (message) => setStatus(message),
          });
          break;
        }
        case 'seedance':
          item = await generateVideoWithSeedance(shapedPrompt, seedanceStoryboardReference);
          break;
        case 'seedance-2-fal':
          if (!seedanceStoryboardReference) throw new Error('Seedance 2.0 requires a start frame or storyboard reference.');
          item = await generateVideoWithFalSeedanceImage(shapedPrompt, seedanceStoryboardReference, {
            endImage: endFrameReference,
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as 'auto' | '21:9' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16') : 'auto',
            resolution: resolutionApi as '480p' | '720p',
            generateAudio: seedanceGenerateAudio,
          });
          break;
        case 'seedance-2-omni-fal':
          item = await generateVideoWithFalSeedanceReference(shapedPrompt, {
            images: storyboardReferencePayloads.length > 0 ? storyboardReferencePayloads.slice(0, 9) : undefined,
            videos: motionReference ? [motionReference] : undefined,
            audios: optionalAudioReference ? [optionalAudioReference] : undefined,
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as 'auto' | '21:9' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16') : 'auto',
            resolution: resolutionApi as '480p' | '720p',
            generateAudio: seedanceOmniGenerateAudio,
          });
          break;
        case 'seedance-25-t2v-fal':
          item = await generateVideoWithFalSeedance25Text(shapedPrompt, {
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as 'auto' | '21:9' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16') : 'auto',
            resolution: resolutionApi as '480p' | '720p' | '1080p',
            generateAudio: seedanceGenerateAudio,
          });
          break;
        case 'seedance-25-i2v-fal':
          if (!seedanceStoryboardReference) throw new Error('Seedance 2.5 I2V requires a start frame or storyboard reference.');
          item = await generateVideoWithFalSeedance25Image(shapedPrompt, seedanceStoryboardReference, {
            endImage: endFrameReference,
            duration: normalizedDurationSeconds,
            resolution: resolutionApi as '480p' | '720p' | '1080p',
            generateAudio: seedanceGenerateAudio,
          });
          break;
        case 'seedance-25-ref-fal':
          item = await generateVideoWithFalSeedance25Reference(shapedPrompt, {
            images: storyboardReferencePayloads.length > 0 ? storyboardReferencePayloads.slice(0, 30) : undefined,
            videos: motionReference ? [motionReference] : undefined,
            audios: optionalAudioReference ? [optionalAudioReference] : undefined,
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as 'auto' | '21:9' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16') : 'auto',
            resolution: resolutionApi as '480p' | '720p' | '1080p',
            generateAudio: seedanceOmniGenerateAudio,
          });
          break;
        case 'minimax-h3-reference-fal':
          {
            // H3 names references "Image 1", "Image 2" ... in the order they are sent; the start frame, when there is one, goes first.
            const h3Images = storyboardReferencePayloads.length > 0 ? storyboardReferencePayloads.slice(0, 9) : reference ? [reference] : [];
            if (h3Images.length === 0) throw new Error('MiniMax H3 Reference requires a start frame or storyboard references.');
            const h3Names = h3Images.map((_, index) => `Image ${index + 1} = ${index === 0 && reference ? 'start frame (pose, framing, moment)' : `Reference ${index + 1}`}`).join('; ');
            item = await generateVideoWithFalMinimaxH3Reference(`${shapedPrompt}\n\nREFERENCE IMAGES: ${h3Names}.`, {
              images: h3Images,
              duration: normalizedDurationSeconds,
              aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1' | '4:3' | '3:4') : 'adaptive',
              resolution: resolutionApi as FalMinimaxH3Resolution,
              promptExpansion: 'balanced',
            });
          }
          break;
        case 'wan-i2v':
          if (!reference) throw new Error('Wan I2V requires a reference image.');
          item = await generateVideoWithWanI2V(shapedPrompt, reference, {
            fps: 16,
            numFrames: Math.max(33, Math.round(normalizedDurationSeconds * 16) + 1),
          });
          break;
        case 'wan-v27-t2v-fal':
          item = await generateVideoWithFalWanV27Text(shapedPrompt, {
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1' | '4:3' | '3:4') : '16:9',
            resolution: resolutionApi as '720p' | '1080p',
            audio: optionalAudioReference,
          });
          break;
        case 'wan-v27-i2v-fal':
          if (!reference) throw new Error('WAN 2.7 I2V requires a reference image.');
          item = await generateVideoWithFalWanV27Image(shapedPrompt, reference, {
            endImage: endFrameReference,
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1' | '4:3' | '3:4') : '16:9',
            resolution: resolutionApi as '720p' | '1080p',
            audio: optionalAudioReference,
          });
          break;
        case 'kling-v3-std-fal':
        case 'kling-v3-4k-fal':
        case 'minimax-h3-fal':
        case 'hailuo-2.3-fal':
        case 'pixverse-v6-fal':
        case 'ltx-2.5-pro-fal':
        case 'wan-3.0-prime-fal':
        case 'magi-2-fal':
        case 'happy-wan-fal':
        case 'wan-3.0-fal':
          {
            // These models are described in the shared FAL video catalog (the Project hub reads the same entries), so one call serves them all.
            const catalogEntry = getFalVideoCatalogEntry(resolvedModelId);
            if (!catalogEntry) throw new Error(`${resolvedModelId} is not in the FAL video catalog.`);
            item = await generateCatalogVideo(resolvedModelId, shapedPrompt, {
              image: reference,
              endImage: endFrameReference,
              duration: normalizedDurationSeconds,
              aspectRatio: pickCatalogAspect(catalogEntry, availableAspectRatios.includes(aspectRatio) ? aspectRatio : '16:9'),
              resolution: resolutionApi,
              audio: true,
            });
          }
          break;
        case 'wan-22-5b-local':
        case 'ltx-23-local':
        case 'ltx-25-local': {
          const [width, height] = videoSizeForAspect(availableAspectRatios.includes(aspectRatio) ? aspectRatio : '16:9');
          item = await runLocalModel(resolvedModelId, reference ? 'i2v' : 't2v', {
            prompt: shapedPrompt,
            width,
            height,
            durationSeconds: normalizedDurationSeconds,
            fps: 24,
            images: reference ? [reference] : undefined,
          }, (message) => setStatus(message));
          break;
        }
        case 'machgen-minimax-h3-turbo':
        case 'machgen-minimax-h3':
        case 'machgen-ltx-23-pro':
        case 'machgen-vidu-q3-turbo':
        case 'machgen-wan22-a14b': {
          const machgenModel = MACHGEN_VIDEO_IDS[resolvedModelId];
          if (!machgenModel) throw new Error(`Unknown MachGen model: ${resolvedModelId}`);
          item = await generateVideoWithMachgen(machgenModel, shapedPrompt, {
            duration: normalizedDurationSeconds,
            aspectRatio,
            startImage: reference || undefined,
            endImage: reference && supportsEndFrame ? endFrameReference || undefined : undefined,
            // Burst Frame: silent, and the 20-shot list must reach the model unchanged.
            ...(burstMode ? { audio: false, enhancePrompt: false } : {}),
          });
          break;
        }
        case 'flux-3-t2v-fal':
          item = await generateVideoWithFalFlux3Text(shapedPrompt, {
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1' | '4:3' | '3:4') : '16:9',
            resolution: resolutionApi as FalFlux3VideoResolution,
            audio: true,
          });
          break;
        case 'flux-3-i2v-fal':
          if (!reference) throw new Error('FLUX.3 I2V requires a start frame.');
          item = await generateVideoWithFalFlux3Image(shapedPrompt, reference, {
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1' | '4:3' | '3:4') : '16:9',
            resolution: resolutionApi as FalFlux3VideoResolution,
            audio: true,
          });
          break;
        case 'happy-horse-t2v-fal':
          item = await generateVideoWithFalHappyHorseText(shapedPrompt, {
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1' | '4:3' | '3:4') : '16:9',
            resolution: resolutionApi as '720p' | '1080p',
          });
          break;
        case 'happy-horse-i2v-fal':
          if (!reference) throw new Error('Happy Horse I2V requires a reference image.');
          item = await generateVideoWithFalHappyHorseImage(shapedPrompt, reference, {
            duration: normalizedDurationSeconds,
            resolution: resolutionApi as '720p' | '1080p',
          });
          break;
        case 'kling-26':
          item = await generateVideoWithKling26(shapedPrompt, {
            startImage: reference,
            aspectRatio: aspectRatio as any,
            duration: normalizedDurationSeconds >= 8 ? 10 : 5,
            generateAudio: true,
          });
          break;
        case 'kling-25':
          if (!reference) throw new Error('Kling 2.5 requires a reference image.');
          item = await generateVideoWithKling(shapedPrompt, reference, { durationSeconds: normalizedDurationSeconds });
          break;
        case 'kling-o3-pro-fal':
          if (!reference) throw new Error('Kling O3 Pro requires a reference image.');
          if (klingUseReferenceVideoForO3 && !motionReference) {
            throw new Error('Kling O3 reference mode requires a reference video.');
          }
          item = await generateVideoWithFalKlingO3(shapedPrompt, reference, {
            endImage: endFrameReference,
            duration: normalizedDurationSeconds,
            generateAudio: klingGenerateAudio,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1') : '16:9',
            multiPrompt: klingMultiPrompt.length > 0 ? klingMultiPrompt : undefined,
            shotType: klingShotType === 'static' ? 'static' : 'dynamic',
            elements: klingElements,
            referenceVideo: klingUseReferenceVideoForO3 ? motionReference : undefined,
          });
          break;
        case 'kling-v3-pro-i2v-fal':
          if (!reference) throw new Error('Kling v3 Pro (Image-to-Video) requires a reference image.');
          item = await generateVideoWithFalKlingV3Image(shapedPrompt, reference, {
            endImage: endFrameReference,
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1') : '16:9',
            generateAudio: klingGenerateAudio,
            negativePrompt: klingNegativePrompt.trim() || undefined,
            cfgScale: Number.isFinite(klingCfgScale) ? klingCfgScale : 0.5,
            voiceIds: klingVoiceIds.length > 0 ? klingVoiceIds : undefined,
            multiPrompt: klingMultiPrompt.length > 0 ? klingMultiPrompt : undefined,
            shotType: klingShotType,
            elements: klingElements,
          });
          break;
        case 'kling-v3-pro-t2v-fal':
          item = await generateVideoWithFalKlingV3Text(shapedPrompt, {
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1') : '16:9',
            generateAudio: klingGenerateAudio,
            negativePrompt: klingNegativePrompt.trim() || undefined,
            cfgScale: Number.isFinite(klingCfgScale) ? klingCfgScale : 0.5,
            voiceIds: klingVoiceIds.length > 0 ? klingVoiceIds : undefined,
            multiPrompt: klingMultiPrompt.length > 0 ? klingMultiPrompt : undefined,
            shotType: klingShotType,
            elements: klingElements,
          });
          break;
        case 'pixverse-c1-ref-fal':
          if (pixverseImageReferences.length === 0) {
            throw new Error('PixVerse C1 Reference requires a start frame or storyboard references.');
          }
          item = await generateVideoWithFalPixverseC1Reference(
            shapedPrompt,
            await Promise.all(pixverseImageReferences.map(async (entry, index) => ({
              refName: index === 0 ? 'subject' : `background_${index}`,
              type: index === 0 ? 'subject' as const : 'background' as const,
              image: reference && entry.url === primaryReferenceSourceUrl
                ? reference
                : await getBase64FromUrl(entry.url),
            }))),
            {
              duration: normalizedDurationSeconds,
              aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1' | '4:3' | '3:4' | '3:2' | '2:3' | '21:9') : '16:9',
              resolution: resolutionApi as '720p' | '1080p',
              generateAudio: pixverseGenerateAudio,
            },
          );
          break;
        case 'grok-imagine-i2v-fal':
          if (!reference) throw new Error('Grok Imagine I2V requires a reference image.');
          item = await generateVideoWithFalGrokImagineI2V(shapedPrompt, reference, {
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '1:1' | '4:3' | '3:4') : '16:9',
            resolution: resolutionApi as '480p' | '720p',
          });
          break;
        case 'aurora-fal':
          if (!reference) throw new Error('Creatify Aurora requires a reference image.');
          if (!audioReference) throw new Error('Creatify Aurora requires an audio track.');
          item = await generateVideoWithFalCreatifyAurora(reference, audioReference, {
            prompt: shapedPrompt,
            resolution: resolutionApi as '480p' | '720p',
          });
          break;
        case 'h3-lipsync-fal':
          if (!reference) throw new Error('MiniMax H3 Max Lip Sync requires a reference image.');
          if (!audioReference) throw new Error('MiniMax H3 Max Lip Sync requires an audio track.');
          item = await generateVideoWithFalH3LipSync(reference, audioReference, { resolution: resolutionApi });
          break;
        case 'kling-motion':
          if (!reference || !motionReference) throw new Error('Kling Motion Control requires image + video.');
          item = await generateVideoWithKlingMotionControl(shapedPrompt, reference, motionReference, {
            mode: 'std',
            characterOrientation: 'image',
            keepOriginalSound: false,
          });
          break;
        case 'ltx':
          item = await generateVideoWithLtx(shapedPrompt, {
            image: reference,
            duration: normalizedDurationSeconds as 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20,
            resolution: resolutionApi as '1080p' | '2k' | '4k',
            generateAudio: true,
          });
          break;
        case 'ltx-23-fast':
          item = await generateVideoWithLtx23Fast(shapedPrompt, {
            image: reference,
            lastFrameImage: supportsEndFrame ? endFrameReference : undefined,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16') : '16:9',
            duration: normalizedDurationSeconds as 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20,
            resolution: resolutionApi as '1080p' | '2k' | '4k',
            fps: ltxFps,
          });
          break;
        case 'ltx-23-pro':
          item = await generateVideoWithLtx23Pro(shapedPrompt, {
            image: reference,
            lastFrameImage: supportsEndFrame ? endFrameReference : undefined,
            audio: optionalAudioReference,
            task: optionalAudioReference ? 'audio_to_video' : reference ? 'image_to_video' : 'text_to_video',
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16') : '16:9',
            duration: normalizedDurationSeconds as 6 | 8 | 10,
            resolution: resolutionApi as '1080p' | '2k' | '4k',
            fps: ltxFps,
            cameraMotion: ltxCameraMotion,
            generateAudio: ltxGenerateAudio,
          });
          break;
        case 'ltx-audio':
          if (!audioReference) throw new Error('LTX Audio-to-Video requires an audio file.');
          item = await generateVideoWithLtxAudioToVideo(audioReference, {
            prompt: shapedPrompt,
            image: reference,
          });
          break;
        case 'p-video':
          item = await generateVideoWithPVideo(shapedPrompt, {
            image: reference,
            audio: optionalAudioReference,
            duration: normalizedDurationSeconds,
            aspectRatio: availableAspectRatios.includes(aspectRatio) ? (aspectRatio as '16:9' | '9:16' | '4:3' | '3:4' | '3:2' | '2:3' | '1:1') : '16:9',
            resolution: resolutionApi as '720p' | '1080p',
            fps: pVideoFps,
            draftMode: pVideoDraftMode,
            promptUpsampling: pVideoPromptUpsampling,
          });
          break;
        default:
          throw new Error('Unsupported model selection.');
      }

      // The model that really made it, not "Auto" (audit F-0211).
      const itemWithMeta = { ...item, generatedBy: MODEL_OPTIONS.find((option) => option.id === resolvedModelId)?.label };
      // A clip that arrives after Stop waiting is already paid for: it goes to the media list all the same (audit F-0496).
      if (generationOperationRef.current !== operationId) {
        onAddGeneratedMedia(itemWithMeta);
        notify('The clip you stopped waiting for has arrived. It is in the Media Bin.', { tone: 'success' });
        return;
      }
      onAddGeneratedMedia(itemWithMeta);
      { const evidenceRecord = findModelCapability(resolvedModelId, 'video-workspace'); if (evidenceRecord) recordModelEvidence(evidenceRecord.key, { kind: 'sample-succeeded', provider: evidenceRecord.provider, operation: 'video', outputType: 'video', costUsd: generationCostEstimate && billingMode === 'byok' ? generationCostEstimate.providerUsd : null, note: 'Your own generation' }); }
      setGenerated((prev) => [itemWithMeta, ...prev].slice(0, 12));
      setVideoHistory((prev) => appendVideoHistory(prev, {
        id: itemWithMeta.id,
        name: itemWithMeta.name,
        url: itemWithMeta.url,
        prompt: prompt.trim(),
        modelId: resolvedModelId,
        modelLabel: itemWithMeta.generatedBy,
        aspectRatio,
        durationSeconds: normalizedDurationSeconds,
        createdAt: new Date().toISOString(),
      }, typeof window !== 'undefined' ? window.localStorage : null, videoHistoryKey));
      setStatus('Video generated and added to your project.');
    } catch (error) {
      if (generationOperationRef.current !== operationId) return;
      const message = error instanceof Error ? error.message : 'Video generation failed.';
      setGenerationError(message);
      setStatus(message);
    } finally {
      if (generationOperationRef.current === operationId) setIsGenerating(false);
    }
  };

  const stopWaitingForGeneration = () => {
    generationOperationRef.current += 1;
    setIsGenerating(false);
    setStatus('Stopped waiting in the editor. A provider job already submitted may continue in the provider account.');
  };

  const [comparingResults, setComparingResults] = useState(false);
  const [stageSelectedId, setStageSelectedId] = useState<string | null>(null);
  const videoHistoryKey = useMemo(
    () => videoHistoryStorageKey(currentProjectPath, currentProjectName),
    [currentProjectPath, currentProjectName],
  );
  const [videoHistory, setVideoHistory] = useState<VideoHistoryEntry[]>(() =>
    loadVideoHistory(typeof window !== 'undefined' ? window.localStorage : null, videoHistoryKey),
  );
  useEffect(() => {
    setVideoHistory(loadVideoHistory(typeof window !== 'undefined' ? window.localStorage : null, videoHistoryKey));
  }, [videoHistoryKey]);
  const latestResults = useMemo(() => {
    const projectVideos = mediaItems.filter((item) => item.type === 'video');
    const combined = [...generated, ...projectVideos];
    const seen = new Set<string>();
    const unique: MediaItem[] = [];
    for (const item of combined) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      unique.push(item);
    }
    return unique.slice(0, 12);
  }, [generated, mediaItems]);

  const stageItem = useMemo(
    () => latestResults.find((item) => item.id === stageSelectedId) ?? latestResults[0] ?? null,
    [latestResults, stageSelectedId],
  );

  const filteredLibraryAssets = useMemo(() => {
    const term = librarySearch.trim().toLowerCase();
    return libraryAssets.filter((asset) => {
      if (term && !asset.name.toLowerCase().includes(term) && !asset.projectName.toLowerCase().includes(term)) {
        return false;
      }
      return true;
    });
  }, [libraryAssets, librarySearch]);

  /** Burst Frame "Apply": prompt verbatim, 5 s (or the model's nearest length), audio off, matching aspect. */
  const applyBurstPrompt = ({ prompt: burstPrompt, aspectRatio: burstAspect, durationSeconds = 5 }: { prompt: string; aspectRatio?: string; durationSeconds?: number }) => {
    setPrompt(burstPrompt);
    setVideoDurationSeconds(durationSeconds);
    setSeedanceGenerateAudio(false);
    setSeedanceOmniGenerateAudio(false);
    setKlingGenerateAudio(false);
    setLtxGenerateAudio(false);
    setPixverseGenerateAudio(false);
    if (burstAspect && (availableAspectRatios as string[]).includes(burstAspect)) setAspectRatio(burstAspect as AspectRatioOption);
  };

  // MCP (video_gen_* tools): settings and buttons of this page as live commands.
  const fileFromUrl = async (url: string, name: string, fallbackType: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load ${url}.`);
    const blob = await response.blob();
    return new File([blob], name, { type: blob.type || fallbackType });
  };
  const libraryRef = (assetId: unknown) => {
    const asset = libraryAssets.find((item) => item.id === assetId) ?? mediaItems.find((item) => item.id === assetId);
    if (!asset?.url) throw new Error(`Library asset ${String(assetId)} not found.`);
    return { id: asset.id, name: asset.name, url: asset.url };
  };
  useLivePage('video_gen', {
    settings: {
      prompt: { value: prompt, set: setPrompt, type: 'string' },
      modelId: { value: modelId, set: setModelId, type: 'string', options: allModelOptions.map((option) => option.id) },
      aspectRatio: { value: aspectRatio, set: setAspectRatio, type: 'string', options: ASPECT_RATIOS },
      videoDurationSeconds: { value: videoDurationSeconds, set: setVideoDurationSeconds, type: 'number', min: 1, max: modelId === 'custom-video' ? Math.max(...durationConfig.options) : 60 },
      burstMode: { value: burstMode, set: setBurstMode, type: 'boolean' },
      referenceUrl: { value: referenceFile ? 'local file' : referenceUrl, set: ((value: string) => { setReferenceFile(null); setReferenceUrl(value || null); }) as never, type: 'string' },
      endFrameUrl: { value: endFrameFile ? 'local file' : endFrameUrl, set: ((value: string) => { setEndFrameFile(null); setEndFrameUrl(value || null); }) as never, type: 'string' },
      motionReferenceUrl: { value: motionReferenceFile ? 'local file' : motionReferenceUrl, set: ((value: string) => { setMotionReferenceFile(null); setMotionReferenceUrl(value || null); }) as never, type: 'string' },
      elements: { value: elements, set: setElements, type: 'json' },
      videoResolution: { value: wantedResolution ?? '', set: ((value: string) => setWantedResolution((value || null) as VideoResolution | null)) as never, type: 'string', options: ['', ...VIDEO_RESOLUTION_OPTIONS] },
      // Older names, kept so saved scripts and tools keep working: they set the same one size.
      ltxResolution: { value: wantedResolution === '1440p' ? '2k' : wantedResolution === '2160p' ? '4k' : (wantedResolution ?? '1080p'), set: ((value: string) => setWantedResolution(legacyResolution(value))) as never, type: 'string', options: ['1080p', '2k', '4k'] },
      ltxFps: { value: ltxFps, set: setLtxFps, type: 'number', options: [24, 25, 48, 50] },
      ltxCameraMotion: { value: ltxCameraMotion, set: setLtxCameraMotion, type: 'string', options: ['none', 'low', 'medium', 'high'] },
      ltxGenerateAudio: { value: ltxGenerateAudio, set: setLtxGenerateAudio, type: 'boolean' },
      pVideoResolution: { value: wantedResolution ?? '720p', set: ((value: string) => setWantedResolution(legacyResolution(value))) as never, type: 'string', options: ['720p', '1080p'] },
      pVideoFps: { value: pVideoFps, set: setPVideoFps, type: 'number', options: [24, 48] },
      pVideoDraftMode: { value: pVideoDraftMode, set: setPVideoDraftMode, type: 'boolean' },
      pVideoPromptUpsampling: { value: pVideoPromptUpsampling, set: setPVideoPromptUpsampling, type: 'boolean' },
      seedanceGenerateAudio: { value: seedanceGenerateAudio, set: setSeedanceGenerateAudio, type: 'boolean' },
      seedanceResolution: { value: wantedResolution ?? '720p', set: ((value: string) => setWantedResolution(legacyResolution(value))) as never, type: 'string', options: ['480p', '720p', '1080p'] },
      seedanceOmniGenerateAudio: { value: seedanceOmniGenerateAudio, set: setSeedanceOmniGenerateAudio, type: 'boolean' },
      pixverseGenerateAudio: { value: pixverseGenerateAudio, set: setPixverseGenerateAudio, type: 'boolean' },
      klingGenerateAudio: { value: klingGenerateAudio, set: setKlingGenerateAudio, type: 'boolean' },
      klingShotType: { value: klingShotType, set: setKlingShotType, type: 'string', options: ['static', 'dynamic', 'customize', 'intelligent'] },
      klingNegativePrompt: { value: klingNegativePrompt, set: setKlingNegativePrompt, type: 'string' },
      klingCfgScale: { value: klingCfgScale, set: setKlingCfgScale, type: 'number', min: 0, max: 1 },
      klingVoiceIdsText: { value: klingVoiceIdsText, set: setKlingVoiceIdsText, type: 'string' },
      klingMultiPromptText: { value: klingMultiPromptText, set: setKlingMultiPromptText, type: 'string' },
      klingUseReferenceVideoForO3: { value: klingUseReferenceVideoForO3, set: setKlingUseReferenceVideoForO3, type: 'boolean' },
      librarySearch: { value: librarySearch, set: setLibrarySearch, type: 'string' },
    },
    info: () => ({
      status,
      isGenerating,
      normalizedDurationSeconds,
      costEstimate: generationCostEstimate,
      readiness: generationReadinessItems,
      audioTrack: audioFile ? audioFile.name : null,
      elementReferences: elementReferenceAssets,
      storyboardReferences: storyboardReferenceAssets,
      latestResults: latestResults.map(({ id, name, url, generatedBy }) => ({ id, name, url, generatedBy })),
      library: filteredLibraryAssets.slice(0, 40).map(({ id, name, url, kind, projectName }) => ({ id, name, url, kind, projectName })),
      catalogs: {
        models: allModelOptions.map((option) => {
          const capability = findModelCapability(option.id, 'video-workspace');
          return { ...option, tasks: capability?.tasks || [], availability: capability?.availability || null, verification: capability ? describeModelStatus(capability) : 'Capability not recorded', aspectRatios: MODEL_ASPECT_RATIOS[option.id] ?? ASPECT_RATIOS, durations: VIDEO_DURATION_OPTIONS[option.id] ?? null, pricing: VIDEO_MODEL_PRICING[option.id] ?? null };
        }),
      },
    }),
    actions: {
      generate: () => handleGenerate(true),
      set_frame: async (args) => {
        const target = String(args.target ?? 'start');
        const source = String(args.url ?? args.imagePath ?? args.videoPath ?? '');
        const asset = args.mediaId ? libraryRef(args.mediaId) : null;
        const url = asset?.url ?? source;
        if (target === 'start') { setReferenceFile(null); setReferenceUrl(url || null); }
        else if (target === 'end') { setEndFrameFile(null); setEndFrameUrl(url || null); }
        else if (target === 'motion') { setMotionReferenceFile(null); setMotionReferenceUrl(url || null); }
        else throw new Error('target must be start, end or motion.');
        return { target, url: url || null };
      },
      set_audio: async (args) => {
        const url = String(args.url ?? args.audioPath ?? '') || (args.mediaId ? libraryRef(args.mediaId).url : '');
        if (!url) { setAudioFile(null); return { audio: null }; }
        const file = await fileFromUrl(url, String(args.name ?? 'audio-track'), 'audio/mpeg');
        setAudioFile(file);
        return { audio: file.name };
      },
      add_storyboard_reference: (args) => {
        const asset = libraryRef(args.mediaId);
        setStoryboardReferenceAssets((prev) => (prev.some((item) => item.id === asset.id) ? prev : [...prev, asset].slice(0, 9)));
      },
      remove_storyboard_reference: (args) => setStoryboardReferenceAssets((prev) => prev.filter((item) => item.id !== args.mediaId)),
      add_element_reference: (args) => {
        const asset = libraryRef(args.mediaId);
        setElementReferenceAssets((prev) => (prev.some((item) => item.id === asset.id) ? prev : [...prev, asset].slice(0, elementImageLimit || 3)));
      },
      remove_element_reference: (args) => setElementReferenceAssets((prev) => prev.filter((item) => item.id !== args.mediaId)),
      burst_analyze: async () => {
        const source = referenceFile
          ? { base64: await fileToBase64(referenceFile), mimeType: referenceFile.type || 'image/png' }
          : referenceUrl ? await getBase64FromUrl(referenceUrl) : null;
        if (!source) throw new Error('Set a start frame first (set_frame).');
        const parsed = parseBurstAnalysis(await analyzeImage(BURST_ANALYSIS_INSTRUCTION, { base64: source.base64, mimeType: source.mimeType || 'image/png' }));
        if (!parsed) throw new Error('The image analysis returned no usable result.');
        return parsed;
      },
      burst_apply: (args) => {
        const base = {
          continuity: String(args.continuity ?? ''),
          style: String(args.style ?? ''),
          shots: Array.isArray(args.shots) ? (args.shots as string[]) : undefined,
          subjectKind: (args.subjectKind as BurstSubjectKind) || 'person',
          lighting: (args.lighting as BurstLighting) || 'continuous',
          compact: args.compact === true,
        };
        const requestedAspect = typeof args.aspectRatio === 'string' ? args.aspectRatio : undefined;
        // MiniMax and other limited models: their clip length, numbering and prompt limit.
        const profile = getBurstModel(modelId);
        const fitted = profile ? buildBurstPromptForModel(profile.id, base, { aspectRatio: requestedAspect }) : null;
        const durationSeconds = fitted ? fitted.params.durationSeconds : durationConfig.supported ? nearestBurstDuration(durationConfig.options) : 5;
        const burstPrompt = fitted ? fitted.prompt : buildBurstFramePrompt({ ...base, durationSeconds });
        setBurstMode(true);
        applyBurstPrompt({ prompt: burstPrompt, aspectRatio: requestedAspect, durationSeconds });
        return { prompt: burstPrompt, durationSeconds, promptFormat: fitted?.format ?? (base.compact ? 'compact' : 'full'), promptLimit: profile?.promptLimit ?? null, check: checkBurstFramePrompt(burstPrompt, { maxChars: profile?.promptLimit }) };
      },
    },
  });

  return (
    <div className="studio-workspace wb-shell">
      <header className="wb-topbar">
        <ActionBar title="Create Videos" hint="Compose the scene, choose the engine, then add only the guides the model needs.">
          {isGenerating ? (
            <button type="button" onClick={stopWaitingForGeneration} className="app-button app-secondary" data-testid="video-stop-waiting">
              Stop waiting
            </button>
          ) : (
            <button
              onClick={handleGenerate}
              disabled={!canStartGeneration}
              className="app-button app-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <SparklesIcon className="w-4 h-4" />
              {generationBlockers.length > 0
                ? `Complete ${generationBlockers.length} item${generationBlockers.length === 1 ? '' : 's'}`
                : generationError ? 'Retry Generation' : 'Generate Video'}
              {generationBlockers.length === 0 && generationCostEstimate ? <CreditsMark /> : null}
            </button>
          )}
        </ActionBar>
        <div className="ck-setup__chips gn-chips" aria-label="Current setup">
          <span className="ck-setup__chip gn-chip"><span>Engine</span>{modelOption?.label || 'Model'}</span>
          <span className="ck-setup__chip gn-chip"><span>Duration</span>{followsAudioLength ? 'follows audio' : `${normalizedDurationSeconds}s`}</span>
          <span className="ck-setup__chip gn-chip"><span>Format</span>{formatAspectRatio(aspectRatio)}</span>
          <span className={`ck-setup__chip gn-chip${generationBlockers.length === 0 ? ' ck-setup__chip--on' : ''}`}><span>Readiness</span>{generationBlockers.length === 0 ? 'Ready' : `${generationBlockers.length} needed`}</span>
        </div>
      </header>

      <div className="wb-body">
        <section className="wb-inspector">
          <div className="wb-inspector__stack">
            <div className="space-y-4">
              <div className="app-card p-5 space-y-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.12em] text-fg-subtle">Main Idea</div>
                  <p className="mt-1 text-sm text-fg-muted">
                    Write what should happen in the clip. This should be enough for a first result.
                  </p>
                </div>
                <label className="flex items-center gap-2 text-xs text-fg-muted" data-automation-id="burst-frame.toggle">
                  <input type="checkbox" checked={burstMode} onChange={(event) => setBurstMode(event.target.checked)} />
                  Burst Frame (Phil Langer): 20 settings from one start image
                </label>
                {burstMode && (
                  <BurstFramePanel
                    startImage={{ file: referenceFile, url: referenceUrl }}
                    prompt={prompt}
                    aspectOptions={availableAspectRatios as string[]}
                    modelLabel={modelOption?.label}
                    modelId={modelId}
                    durationOptions={durationConfig.supported ? durationConfig.options : undefined}
                    modelSupportsImage={modelId === 'auto' || Boolean(modelOption?.supportsImage)}
                    analysisReady={readyForGeneration}
                    onPickImageModel={() => setModelId('seedance-25-i2v-fal')}
                    onApply={applyBurstPrompt}
                  />
                )}
                <div>
                  <label className="text-xs uppercase tracking-[0.12em] text-fg-subtle">What Should The Video Show?</label>
                  <textarea
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    placeholder="Describe the action, subject, mood, and camera feel..."
                    className="app-textarea mt-2 h-32"
                  />
                  {!burstMode && (
                    <details className="mt-3 rounded-lg border border-line p-3" data-automation-id="video.camera">
                      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[0.12em] text-fg-subtle">Camera: shot type, lens, movement{isCameraChoiceEmpty(cameraChoice) ? '' : ' (set)'}</summary>
                      <p className="mt-2 text-xs text-fg-muted">These add the same camera words the Filming page of a project writes. Leave them on Auto to write the camera yourself.</p>
                      <div className="mt-2">
                        <CameraChoiceSelects choice={cameraChoice} onChange={(next) => { setCameraChoice(next); saveStandaloneCameraChoice(next); }} />
                      </div>
                    </details>
                  )}
                  <div className="mt-2">
                    <ProjectFilmLookSwitch
                      enabled={useProjectFilmLook}
                      onChange={(value) => { setUseProjectFilmLook(value); saveUseProjectFilmLook(value); }}
                      filmLook={projectFilmLook}
                      hasProject={Boolean(currentProjectPath || currentProjectName)}
                    />
                  </div>
                  {!burstMode && <PromptPreview modelId={modelId} modelLabel={modelOption?.label} prompt={compileCameraPrompt(prompt, cameraChoice)} kind="video" aspectRatio={aspectRatio} hasReferences={Boolean(referenceFile)} durationSeconds={normalizedDurationSeconds} />}
                </div>
              </div>

              <div className="app-card p-5 space-y-4">
                <div>
                  <div className="text-xs uppercase tracking-[0.12em] text-fg-subtle">Quick Setup</div>
                  <p className="mt-1 text-sm text-fg-muted">
                    Choose the engine, clip format, and duration. Model-specific controls stay below.
                  </p>
                </div>
              <div>
                <ModelStopNote id={modelId} className="mb-2" />
                <label className="text-xs uppercase tracking-[0.12em] text-fg-subtle">Video Engine</label>
                <select aria-label="Video Engine"
                  value={modelId}
                  onChange={(event) => setModelId(event.target.value as VideoModelId)}
                  className="app-select mt-2"
                >
                  <option value="auto">✨ {MODEL_OPTIONS.find((option) => option.id === 'auto')?.label || 'Auto (best for the shot)'}</option>
                  {MODEL_OPTION_GROUPS.map(([provider, allOptions]) => [provider, allOptions.filter((option) => isModelOptionVisible(option.id, 'video-workspace', modelId))] as const).filter(([, options]) => options.length > 0).map(([provider, options]) => (
                    <optgroup key={provider} label={provider}>
                      {options.map((option) => (
                        <option key={option.id} value={option.id}>{option.label}</option>
                      ))}
                    </optgroup>
                  ))}
                  {[...new Map(endpointChoices.map((choice) => [choice.endpoint.id, choice.endpoint.label])).entries()].map(([endpointId, label]) => (
                    <optgroup key={endpointId} label={label}>
                      {endpointChoices.filter((choice) => choice.endpoint.id === endpointId && isModelOptionVisible(choice.id, 'video-workspace', modelId)).map((choice) => (
                        <option key={choice.id} value={choice.id}>{choice.modelLabel}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="video-model-summary">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.14em] text-fg-subtle">Selected model</div>
                    <div className="text-sm font-semibold text-fg">{modelOption?.label || 'Unknown model'}</div>
                    {findModelCapability(modelId, 'video-workspace') && (
                      <div className="model-capability-status mt-1">{describeModelStatus(findModelCapability(modelId, 'video-workspace')!)}</div>
                    )}
                    {findModelCapability(modelId, 'video-workspace') && (
                      <ModelEvidenceDetails record={findModelCapability(modelId, 'video-workspace')!} />
                    )}
                  </div>
                  {generationCostEstimate && (
                    <div className="text-right text-xs text-fg-muted">
                      {billingMode === 'byok'
                        ? `${formatUsd(generationCostEstimate.providerUsd)} est.`
                        : `${generationCostEstimate.credits} credits est.`}
                    </div>
                  )}
                </div>
                <p className="mt-2 text-sm text-fg-muted">{selectedModelGuidance}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedModelBadges.map((badge) => (
                    <span key={badge} className="video-model-tag">{badge}</span>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs uppercase tracking-[0.12em] text-fg-subtle">Format</label>
                {supportsAspectRatioControl ? (
                  <>
                    <div className="flex flex-wrap gap-2 mt-2" data-testid="video-aspect-ratio-controls">
                      {availableAspectRatios.map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setAspectRatio(ratio)}
                          className={`app-button ${aspectRatio === ratio ? 'app-primary' : 'app-secondary'} text-xs`}
                        >
                          {formatAspectRatio(ratio)}
                        </button>
                      ))}
                    </div>
                    {MODEL_ASPECT_RATIOS[modelId]?.length !== ASPECT_RATIOS.length && (
                      <p className="text-[11px] text-fg-subtle mt-2">Only ratios accepted by this model are shown.</p>
                    )}
                  </>
                ) : (
                  <div className="mt-2 rounded-lg border border-fg/8 bg-inset px-3 py-2 text-sm text-fg-muted" data-testid="video-aspect-ratio-controlled">
                    Source or provider controlled
                  </div>
                )}
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.12em] text-fg-subtle">Duration</label>
                {followsAudioLength ? (
                  <div className="mt-2 rounded-lg border border-fg/8 bg-inset px-3 py-2 text-sm text-fg-muted" data-testid="video-duration-follows-audio">
                    Follows your audio
                  </div>
                ) : (
                <select aria-label="Duration"
                  value={normalizedDurationSeconds}
                  onChange={(event) => { setDurationSnap(null); setVideoDurationSeconds(Number(event.target.value) || durationConfig.fallback); }}
                  disabled={!durationConfig.supported}
                  className="app-select mt-2 disabled:opacity-60"
                >
                  {durationConfig.options.map((seconds) => (
                    <option key={seconds} value={seconds}>
                      {seconds}s
                    </option>
                  ))}
                </select>
                )}
                <p className="text-[11px] text-fg-subtle mt-2">
                  {followsAudioLength
                    ? 'This model has no length setting: the clip is as long as the audio you add, and the size is set by the model.'
                    : durationConfig.supported
                      ? 'Adjustable for this model.'
                      : `Fixed by provider (uses ${durationConfig.fallback}s).`}
                </p>
                {durationSnapNote && (
                  <p className="text-[11px] text-warn mt-1" role="note" data-testid="video-duration-snap-note">{durationSnapNote}</p>
                )}
              </div>
              </div>
              <div data-testid="video-resolution-controls">
                <label className="text-xs uppercase tracking-[0.12em] text-fg-subtle">Resolution</label>
                {resolutionSpec && fittedResolution ? (
                  <>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {VIDEO_RESOLUTION_OPTIONS.map((rung) => {
                        const supported = resolutionSpec.options.includes(rung);
                        const selected = (wantedResolution ?? resolutionSpec.default) === rung;
                        return (
                          <button
                            key={rung}
                            type="button"
                            title={supported ? VIDEO_RESOLUTION_LABELS[rung] : `${VIDEO_RESOLUTION_LABELS[rung]}: this engine cannot make it, so it would use ${fitResolution(resolutionSpec, rung).resolution}`}
                            aria-pressed={selected}
                            onClick={() => setWantedResolution(rung)}
                            className={`app-button ${selected ? 'app-primary' : 'app-secondary'} text-xs ${supported ? '' : 'outline outline-1 outline-dashed outline-offset-[-2px] outline-fg-subtle'}`}
                          >
                            {rung}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-fg-subtle mt-2" data-testid="video-resolution-note">
                      {fittedResolution.changed
                        ? fittedResolution.note
                        : `This engine makes ${resolutionSpec.options.join(', ')}. It will use ${fittedResolution.resolution}.`}
                      {VIDEO_RESOLUTION_OPTIONS.indexOf(fittedResolution.resolution) > VIDEO_RESOLUTION_OPTIONS.indexOf(resolutionSpec.default) ? ' Larger sizes usually cost more; the estimate below is for the default size.' : ''}
                    </p>
                  </>
                ) : (
                  <div className="mt-2 rounded-lg border border-fg/8 bg-inset px-3 py-2 text-sm text-fg-muted" data-testid="video-resolution-fixed">
                    {modelId === 'auto' ? 'Set by the engine Auto picks' : followsAudioLength ? 'Set by the model (no size setting)' : `Fixed by this engine (${submittedResolution})`}
                  </div>
                )}
                <p className="text-[11px] text-fg-subtle mt-2">Need 8K? Make the clip at the highest size above, then use the Upscale page.</p>
              </div>
              <div className="rounded-xl border border-fg/8 bg-inset p-3" data-testid="video-request-summary">
                <div className="text-[10px] uppercase tracking-[0.14em] text-fg-subtle">Request that will be sent</div>
                <div className="mt-2 grid gap-2 text-xs text-fg-muted sm:grid-cols-2 xl:grid-cols-3">
                  <span><strong className="text-fg">Duration:</strong> {followsAudioLength ? 'follows your audio' : `${normalizedDurationSeconds}s`}</span>
                  <span><strong className="text-fg">Format:</strong> {supportsAspectRatioControl ? aspectRatio : 'source/provider controlled'}</span>
                  <span><strong className="text-fg">Resolution:</strong> {submittedResolution}</span>
                  <span><strong className="text-fg">Frame rate:</strong> {submittedFps}</span>
                  <span><strong className="text-fg">Audio:</strong> {submittedAudio}</span>
                  <span><strong className="text-fg">References:</strong> {submittedReferences}</span>
                </div>
              </div>
              {generationCostEstimate && (
                <div className="rounded-xl border border-fg/8 bg-inset px-3 py-2 text-sm text-fg-muted">
                  {billingMode === 'byok'
                    ? `Estimated provider cost: ${formatUsd(generationCostEstimate.providerUsd)}`
                    : `Estimated cost: ${generationCostEstimate.credits} credits`}
                </div>
              )}
            </div>
            </div>

            <details
              className="guides-disclosure group"
              open={guidesOpen}
              onToggle={(event) => setGuidesOpen(event.currentTarget.open)}
            >
              <summary className="guides-disclosure__summary">
                <div className="guides-disclosure__label">
                  <svg className="guides-disclosure__chevron transition-transform group-open:rotate-90" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" /></svg>
                  <span>Guides, References & Advanced Controls</span>
                  <span className="guides-disclosure__hint">frames, elements, motion, model-specific settings</span>
                </div>
                <span className={`guides-disclosure__status ${generationGuideBlockers.length > 0 ? 'guides-disclosure__status--needed' : 'guides-disclosure__status--ready'}`}>
                  {guideDisclosureStatus}
                </span>
              </summary>
              <div className="mt-3 space-y-5 animate-in fade-in slide-in-from-top-2 duration-300">

            {supportsElements && (
              <div className="app-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">Elements</div>
                  <span className="text-[10px] text-fg-subtle">{supportsElementImages ? 'Prompt hint + reference pictures' : 'Kling bindings'}</span>
                </div>
                <div className="flex gap-2">
                  <input
                    value={elementsInput}
                    onChange={(event) => setElementsInput(event.target.value)}
                    placeholder="Add element (e.g., neon signs, rain)"
                    className="app-input flex-1"
                  />
                  <button
                    className="app-button app-secondary text-xs"
                    type="button"
                    onClick={() => {
                      const next = elementsInput.trim();
                      if (!next) return;
                      setElements((prev) => [...prev, next]);
                      setElementsInput('');
                    }}
                  >
                    Add
                  </button>
                </div>
                {elements.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {elements.map((item, index) => (
                      <button
                        key={`${item}-${index}`}
                        className="text-xs bg-accent/30 text-accent px-3 py-1 rounded-full"
                        onClick={() => setElements((prev) => prev.filter((_, i) => i !== index))}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                )}
                {supportsElementImages && (
                  <div className="rounded-lg border border-line bg-panel/40 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] uppercase tracking-[0.2em] text-fg-subtle">Element References</div>
                      <span className="text-[10px] text-fg-subtle">{elementReferenceAssets.length}/{elementImageLimit}</span>
                    </div>
                    <div className="text-[11px] text-fg-subtle">
                      Add up to {elementImageLimit} image references from the library using “Add as Element Ref”.
                    </div>
                    {elementReferenceAssets.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {elementReferenceAssets.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="text-xs bg-accent/20 text-accent px-3 py-1 rounded-full"
                            onClick={() => setElementReferenceAssets((prev) => prev.filter((entry) => entry.id !== item.id))}
                          >
                            {item.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {supportsKlingAdvanced && (
              <div className="app-panel p-4 space-y-3">
                <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">Kling Advanced</div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="text-[10px] text-fg-muted">Shot Type</label>
                    <select aria-label="Shot Type"
                      value={klingShotType}
                      onChange={(event) => setKlingShotType(event.target.value as 'static' | 'dynamic' | 'customize' | 'intelligent')}
                      className="app-select mt-1"
                    >
                      <option value="dynamic">dynamic</option>
                      <option value="static">static</option>
                      <option value="customize">customize</option>
                      <option value="intelligent">intelligent</option>
                    </select>
                  </div>
                  <label className="text-xs text-fg-muted flex items-center gap-2 mt-5">
                    <input
                      type="checkbox"
                      checked={klingGenerateAudio}
                      onChange={(event) => setKlingGenerateAudio(event.target.checked)}
                    />
                    Generate audio
                  </label>
                </div>
                <textarea
                  value={klingMultiPromptText}
                  onChange={(event) => setKlingMultiPromptText(event.target.value)}
                  placeholder="Multi-shot (optional): one segment per line, e.g. 2|Push in to subject"
                  className="app-textarea h-20"
                />
                {modelId === 'kling-o3-pro-fal' && (
                  <label className="text-xs text-fg-muted flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={klingUseReferenceVideoForO3}
                      onChange={(event) => setKlingUseReferenceVideoForO3(event.target.checked)}
                    />
                    Use motion reference video in O3 reference mode
                  </label>
                )}
                {(modelId === 'kling-v3-pro-i2v-fal' || modelId === 'kling-v3-pro-t2v-fal') && (
                  <div className="grid gap-3 md:grid-cols-3">
                    <input
                      value={klingNegativePrompt}
                      onChange={(event) => setKlingNegativePrompt(event.target.value)}
                      placeholder="Negative prompt"
                      className="app-input"
                    />
                    <input
                      type="number"
                      min={0}
                      max={1}
                      step={0.05}
                      value={klingCfgScale}
                      onChange={(event) => setKlingCfgScale(Number(event.target.value))}
                      placeholder="CFG scale"
                      className="app-input"
                    />
                    <input
                      value={klingVoiceIdsText}
                      onChange={(event) => setKlingVoiceIdsText(event.target.value)}
                      placeholder="Voice IDs (comma-separated)"
                      className="app-input"
                    />
                  </div>
                )}
              </div>
            )}

            {supportsStoryboardRefs && (
              <div className="app-panel p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">Storyboard References</div>
                  <span className="text-[10px] text-fg-subtle">{storyboardReferenceAssets.length}/9</span>
                </div>
                <p className="text-[11px] text-fg-subtle">
                  {usesStoryboardCollageFallback
                    ? 'Add multiple library frames to auto-build a storyboard collage for Seedance multi-shot prompting.'
                    : isSeedanceOmni(modelId)
                      ? 'Start frame, storyboard frames, optional reference video, and optional audio are sent as native Seedance Omni references.'
                      : 'The first image becomes the PixVerse subject; additional frames are sent as background anchors.'}
                </p>
                {storyboardReferenceAssets.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {storyboardReferenceAssets.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="text-xs bg-success/20 text-success px-3 py-1 rounded-full"
                        onClick={() => setStoryboardReferenceAssets((prev) => prev.filter((entry) => entry.id !== item.id))}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-line p-3 text-[11px] text-fg-subtle">
                    Add image or reference assets from the library to build the storyboard stack.
                  </div>
                )}
              </div>
            )}

            {(modelId === 'ltx-23-fast' || modelId === 'ltx-23-pro') && (
              <div className="app-panel p-4 space-y-3">
                <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">LTX 2.3 Controls</div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <div>
                    <label className="text-[10px] text-fg-muted">FPS</label>
                    <select aria-label="FPS" value={ltxFps} onChange={(event) => setLtxFps(Number(event.target.value) as 24 | 25 | 48 | 50)} className="app-select mt-1">
                      <option value={24}>24</option>
                      <option value={25}>25</option>
                      <option value={48}>48</option>
                      <option value={50}>50</option>
                    </select>
                  </div>
                  {modelId === 'ltx-23-pro' && (
                    <div>
                      <label className="text-[10px] text-fg-muted">Camera Motion</label>
                      <select aria-label="Camera Motion" value={ltxCameraMotion} onChange={(event) => setLtxCameraMotion(event.target.value as 'none' | 'low' | 'medium' | 'high')} className="app-select mt-1">
                        <option value="none">None</option>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </div>
                  )}
                  {modelId === 'ltx-23-pro' && (
                    <label className="text-xs text-fg-muted flex items-center gap-2 mt-5">
                      <input type="checkbox" checked={ltxGenerateAudio} onChange={(event) => setLtxGenerateAudio(event.target.checked)} />
                      Generate audio
                    </label>
                  )}
                </div>
                <p className="text-[11px] text-fg-subtle">
                  {modelId === 'ltx-23-pro'
                    ? 'LTX 2.3 Pro can switch between text, image, and audio-driven generation based on the inputs you provide.'
                    : 'LTX 2.3 Fast supports start and end frame guidance with higher frame-rate control.'}
                </p>
              </div>
            )}

            {modelId === 'ltx-audio' && (
              <div className="app-panel p-4 space-y-3">
                <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">Audio-to-Video Controls</div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="text-[11px] text-fg-subtle flex items-end">
                    Add an audio track, optionally add a start frame, and the model will drive motion from the sound.
                  </div>
                </div>
              </div>
            )}

            {modelId === 'p-video' && (
              <div className="app-panel p-4 space-y-3">
                <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">P-Video Controls</div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <div>
                    <label className="text-[10px] text-fg-muted">FPS</label>
                    <select aria-label="FPS" value={pVideoFps} onChange={(event) => setPVideoFps(Number(event.target.value) as 24 | 48)} className="app-select mt-1">
                      <option value={24}>24</option>
                      <option value={48}>48</option>
                    </select>
                  </div>
                  <label className="text-xs text-fg-muted flex items-center gap-2 mt-5">
                    <input type="checkbox" checked={pVideoDraftMode} onChange={(event) => setPVideoDraftMode(event.target.checked)} />
                    Draft mode
                  </label>
                  <label className="text-xs text-fg-muted flex items-center gap-2 mt-5">
                    <input type="checkbox" checked={pVideoPromptUpsampling} onChange={(event) => setPVideoPromptUpsampling(event.target.checked)} />
                    Prompt upsampling
                  </label>
                </div>
                <p className="text-[11px] text-fg-subtle">P-Video can run text-only, image-conditioned, or audio-conditioned generations.</p>
              </div>
            )}

            {modelId === 'seedance-25-t2v-fal' && (
              <div className="app-panel p-4 space-y-3">
                <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">Seedance 2.5 Text-to-Video</div>
                <label className="text-xs text-fg-muted flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={seedanceGenerateAudio}
                    onChange={(event) => setSeedanceGenerateAudio(event.target.checked)}
                  />
                  Generate synced audio
                </label>
                <p className="text-[11px] text-fg-subtle">
                  Native 4-30s single-shot generation from text only. Pick an aspect ratio above; audio is generated in sync.
                </p>
              </div>
            )}

            {isSeedanceI2V(modelId) && (
              <div className="app-panel p-4 space-y-3">
                <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">{isSeedance25(modelId) ? 'Seedance 2.5 Controls' : 'Seedance 2.0 Controls'}</div>
                <label className="text-xs text-fg-muted flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={seedanceGenerateAudio}
                    onChange={(event) => setSeedanceGenerateAudio(event.target.checked)}
                  />
                  Generate synced audio
                </label>
                <p className="text-[11px] text-fg-subtle">
                  {isSeedance25(modelId)
                    ? 'FAL Seedance 2.5 image-to-video: start frame, optional end frame, 4-30s single shot with synced audio, up to 1080p.'
                    : 'Uses FAL Seedance 2.0 image-to-video with start frame, optional end frame, 4-15s duration, and fixed 720p output.'}
                </p>
              </div>
            )}

            {isSeedanceOmni(modelId) && (
              <div className="app-panel p-4 space-y-3">
                <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">{isSeedance25(modelId) ? 'Seedance 2.5 Omni' : 'Seedance 2.0 Omni'}</div>
                <label className="text-xs text-fg-muted flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={seedanceOmniGenerateAudio}
                    onChange={(event) => setSeedanceOmniGenerateAudio(event.target.checked)}
                  />
                  Generate synced audio
                </label>
                <p className="text-[11px] text-fg-subtle">
                  {isSeedance25(modelId)
                    ? 'Native reference-to-video flow. Seedance 2.5 accepts up to 30 image refs, reference videos, and audio cues for 4-30s shots.'
                    : 'Native reference-to-video flow. Uses up to 9 image refs plus an optional reference video and optional audio cue.'}
                </p>
              </div>
            )}

            {modelId === 'pixverse-c1-ref-fal' && (
              <div className="app-panel p-4 space-y-3">
                <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">PixVerse C1 Reference</div>
                <label className="text-xs text-fg-muted flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={pixverseGenerateAudio}
                    onChange={(event) => setPixverseGenerateAudio(event.target.checked)}
                  />
                  Generate model audio
                </label>
                <p className="text-[11px] text-fg-subtle">
                  Uses named image references. Start frame becomes the primary subject, and storyboard refs extend the scene/background guidance.
                </p>
              </div>
            )}

            {(modelOption?.supportsImage !== false || supportsEndFrame) && <div className="grid gap-4 md:grid-cols-2">
              {modelOption?.supportsImage !== false && (
              <div>
                <label className="text-xs uppercase tracking-[0.12em] text-fg-subtle">Start Frame</label>
                <div className="mt-2 app-panel p-4 border border-dashed border-line-strong space-y-3">
                  {referencePreviewUrl ? (
                    <>
                      <img
                        src={referencePreviewUrl}
                        alt="Start frame"
                        className="w-full rounded-lg object-cover cursor-zoom-in"
                        onDoubleClick={() => setAssetPreview({ url: referencePreviewUrl, kind: 'image', title: 'Start frame' })}
                      />
                      <button
                        type="button"
                        className="app-button app-secondary text-xs"
                        onClick={() => {
                          setReferenceFile(null);
                          setReferenceUrl(null);
                        }}
                      >
                        Clear start frame
                      </button>
                    </>
                  ) : (
                    <label className="app-button app-secondary text-xs cursor-pointer inline-flex items-center gap-2">
                      <UploadIcon className="w-4 h-4" />
                      Upload start frame
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0] || null;
                          setReferenceFile(file);
                          setReferenceUrl(null);
                          event.currentTarget.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
                <p className="text-xs text-fg-subtle mt-2">
                  {modelOption?.requiresImage
                    ? 'This model requires a start frame.'
                    : 'Optional: add a start frame for composition.'}
                </p>
              </div>
              )}
              {supportsEndFrame && (
              <div>
                <label className="text-xs uppercase tracking-[0.12em] text-fg-subtle">End Frame</label>
                <div className="mt-2 app-panel p-4 border border-dashed border-line-strong space-y-3">
                  {endFramePreviewUrl ? (
                    <>
                      <img
                        src={endFramePreviewUrl}
                        alt="End frame"
                        className="w-full rounded-lg object-cover cursor-zoom-in"
                        onDoubleClick={() => setAssetPreview({ url: endFramePreviewUrl, kind: 'image', title: 'End frame' })}
                      />
                      <button
                        type="button"
                        className="app-button app-secondary text-xs"
                        onClick={() => {
                          setEndFrameFile(null);
                          setEndFrameUrl(null);
                        }}
                      >
                        Clear end frame
                      </button>
                    </>
                  ) : (
                    <label className="app-button app-secondary text-xs cursor-pointer inline-flex items-center gap-2">
                      <UploadIcon className="w-4 h-4" />
                      Upload end frame
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0] || null;
                          setEndFrameFile(file);
                          setEndFrameUrl(null);
                          event.currentTarget.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
                <p className="text-xs text-fg-subtle mt-2">Optional ending composition for this model.</p>
              </div>
              )}
            </div>}

            {supportsMotionReference && (
              <div>
                <label className="text-xs uppercase tracking-[0.12em] text-fg-subtle">
                  {isSeedanceOmni(modelId) ? 'Reference Video' : 'Motion Reference Video'}
                </label>
                <div className="mt-2 app-panel p-4 border border-dashed border-line-strong space-y-3">
                  {motionReferencePreviewUrl ? (
                    <>
                      <video
                        src={motionReferencePreviewUrl}
                        controls
                        className="w-full rounded-lg object-cover cursor-zoom-in"
                        onDoubleClick={() => setAssetPreview({ url: motionReferencePreviewUrl, kind: 'video', title: 'Motion reference' })}
                      />
                      <button
                        type="button"
                        className="app-button app-secondary text-xs"
                        onClick={() => {
                          setMotionReferenceFile(null);
                          setMotionReferenceUrl(null);
                        }}
                      >
                        {isSeedanceOmni(modelId) ? 'Clear reference video' : 'Clear motion reference'}
                      </button>
                    </>
                  ) : (
                    <label className="app-button app-secondary text-xs cursor-pointer inline-flex items-center gap-2">
                      <UploadIcon className="w-4 h-4" />
                      {isSeedanceOmni(modelId) ? 'Upload reference video' : 'Upload motion reference'}
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0] || null;
                          setMotionReferenceFile(file);
                          setMotionReferenceUrl(null);
                          event.currentTarget.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
                {modelId === 'kling-o3-pro-fal' && !klingUseReferenceVideoForO3 && (
                  <p className="text-xs text-fg-subtle mt-2">Optional for Kling O3. Enable “Use motion reference video” above to require it.</p>
                )}
                {isSeedanceOmni(modelId) && (
                  <p className="text-xs text-fg-subtle mt-2">Optional: Seedance Omni can use one extra video reference alongside the storyboard images.</p>
                )}
              </div>
            )}

            {supportsAudioInput && (
              <div>
                <label className="text-xs uppercase tracking-[0.12em] text-fg-subtle">Audio Track</label>
                <div className="mt-2 app-panel p-4 border border-dashed border-line-strong space-y-3">
                  {audioPreviewUrl ? (
                    <>
                      <audio controls src={audioPreviewUrl} className="w-full" />
                      <button
                        type="button"
                        className="app-button app-secondary text-xs"
                        onClick={() => setAudioFile(null)}
                      >
                        Clear audio
                      </button>
                    </>
                  ) : (
                    <label className="app-button app-secondary text-xs cursor-pointer inline-flex items-center gap-2">
                      <UploadIcon className="w-4 h-4" />
                      Upload audio
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0] || null;
                          setAudioFile(file);
                          event.currentTarget.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
                <p className="text-xs text-fg-subtle mt-2">
                  {needsAudio
                    ? `${modelOption?.label || 'This model'} requires an audio track.`
                    : 'Optional: add audio to drive timing, sync, or motion when the model supports it.'}
                </p>
              </div>
            )}

              </div>
            </details>

            <div className="generation-action-bar -mx-6 px-6 py-4">
              <div className="flex flex-col gap-3">
                <div className="generation-readiness">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] uppercase tracking-[0.14em] text-fg-subtle">Generation readiness</div>
                      <div className="text-sm font-semibold text-fg">
                        {generationBlockers.length === 0 ? 'Ready to generate' : `${generationBlockers.length} item${generationBlockers.length === 1 ? '' : 's'} needed`}
                      </div>
                    </div>
                    <span className={`generation-readiness__pill ${generationBlockers.length === 0 ? 'generation-readiness__pill--ready' : 'generation-readiness__pill--needed'}`}>
                      {generationBlockers.length === 0 ? 'Ready' : 'Needs input'}
                    </span>
                  </div>
                  <div className="generation-readiness__grid">
                    {generationReadinessItems.map((item) => (
                      <div key={`${item.label}-${item.detail}`} className={`generation-readiness-item generation-readiness-item--${item.state}`}>
                        <span className="generation-readiness-dot" />
                        <div className="min-w-0">
                          <div className="generation-readiness-item__label">{item.label}</div>
                          <div className="generation-readiness-item__detail">{item.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-accent/30 bg-accent/10 p-3 text-xs text-accent">
                  <div className="flex items-center justify-between text-[10px] uppercase tracking-wide">
                    <span>Estimated Cost</span>
                    <span>{billingMode === 'byok' ? 'Your own key' : 'Hosted'}</span>
                  </div>
                  {generationCostEstimate ? (
                    <>
                      {billingMode === 'byok' ? (
                        <div className="mt-2 text-sm text-fg">
                          Provider price: {formatUsd(generationCostEstimate.providerUsd)}
                        </div>
                      ) : (
                        <div className="mt-2 text-sm text-fg">
                          This generation: {generationCostEstimate.credits} credits ({formatUsd(generationCostEstimate.hostedUsd)})
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="mt-2 text-sm text-fg">Price estimate unavailable for this model.</div>
                  )}
                  <div className="text-[11px] app-muted mt-1">{generationCostDetail}</div>
                </div>
                {modelId === 'custom-video' && getCustomVideoAdapterConfig().protocol === 'veo-studio' && <label className="block text-xs text-fg-subtle">Resume an existing VEO job (optional)
                  <input className="app-input mt-1" placeholder="job_… (leave empty for a new video)" value={veoResumeJobId} onChange={(event) => setVeoResumeJobId(event.target.value)} />
                  <span>Enter the job ID shown in the status to retry polling or downloading without generating again.</span>
                </label>}
                {status && (
                  <div className="rounded-xl border border-fg/8 bg-inset px-4 py-3 text-sm text-fg-muted">
                    {status}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <aside className="wb-stage">
          <section className="wb-hero" aria-label="Video viewer stage">
            <div className="wb-hero__head">
              <span className="uppercase tracking-[0.16em]">Viewer Stage</span>
              <span>{stageItem ? (stageItem.generatedBy || 'Selected clip') : 'No clip yet'}</span>
            </div>
            <div className="wb-hero__frame">
              {stageItem ? (
                <video
                  src={stageItem.url}
                  controls
                  className="wb-hero__media cursor-zoom-in"
                  onDoubleClick={() => setAssetPreview({ url: stageItem.url, kind: 'video', title: stageItem.name })}
                />
              ) : (
                <div className="wb-hero__empty">
                  <div className="wb-hero__empty-title">Your screening stage is ready</div>
                  <p className="text-xs">Write the action in the left rail, pick an engine and format, and press Generate Video. Clips appear here and in the take strip below.</p>
                </div>
              )}
            </div>
            {stageItem && (
              <div className="wb-hero__footer">
                <div className="wb-hero__meta">
                  <p className="text-xs font-medium text-fg truncate">{stageItem.name}</p>
                  {stageItem.generatedBy && <p className="text-[11px] text-accent truncate">{stageItem.generatedBy}</p>}
                </div>
                <div className="wb-hero__actions">
                  {latestResults.length > 1 && (
                    <button type="button" className="app-button app-secondary text-xs" onClick={() => setComparingResults(true)}>
                      Compare clips
                    </button>
                  )}
                  <button
                    type="button"
                    className="app-button app-secondary text-xs"
                    onClick={() => setAssetPreview({ url: stageItem.url, kind: 'video', title: stageItem.name })}
                  >
                    Fullscreen
                  </button>
                  <a href={stageItem.url} download className="app-button app-secondary text-xs">
                    <DownloadIcon className="w-4 h-4" />
                    Download
                  </a>
                  {onSendToUpscale && (
                    <button type="button" onClick={() => onSendToUpscale(stageItem)} className="app-button app-primary text-xs">
                      {upscaleOfferFor('video').label}
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {latestResults.length > 0 && (
            <section className="wb-filmstrip" aria-label="Clip strip">
              <div className="wb-filmstrip__head">
                <span className="uppercase tracking-[0.16em]">Takes ({latestResults.length})</span>
                <span>Click to preview</span>
              </div>
              <div className="wb-filmstrip__strip">
                {latestResults.map((item) => (
                  <button
                    key={`strip-${item.id}`}
                    type="button"
                    className={`wb-filmstrip__item${stageItem?.id === item.id ? ' wb-filmstrip__item--active' : ''}`}
                    onClick={() => setStageSelectedId(item.id)}
                  >
                    <video src={item.url} muted preload="metadata" className="wb-filmstrip__thumb" />
                    <span className="wb-filmstrip__label">{item.name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="app-panel p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">Latest results</div>
                {latestResults.length > 1 && <button type="button" className="app-button app-secondary text-xs" onClick={() => setComparingResults(true)}>Compare clips</button>}
              </div>
              {comparingResults && latestResults.length > 1 && <TakeViewer title="Latest results" kind="video" takes={latestResults.map((item) => item.url)} currentIndex={0} compare onClose={() => setComparingResults(false)} />}
              {latestResults.length === 0 ? (
                <div className="text-sm text-fg-subtle">Generate a video to see previews here.</div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {latestResults.map((item) => (
                    <div key={item.id} className="app-card p-2 space-y-2">
                      <div className="aspect-video bg-black/60 rounded-lg overflow-hidden">
                        <video
                          src={item.url}
                          controls
                          className="w-full h-full object-cover cursor-zoom-in"
                          onDoubleClick={() => setAssetPreview({ url: item.url, kind: 'video', title: item.name })}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs text-fg-muted truncate">{item.name}</p>
                          {item.generatedBy && (
                            <p className="text-[10px] text-accent">{item.generatedBy}</p>
                          )}
                        </div>
                        <a
                          href={item.url}
                          download
                          className="app-button app-secondary text-xs"
                        >
                          <DownloadIcon className="w-4 h-4" />
                          Download
                        </a>
                      </div>
                      {onSendToUpscale && (
                        <button type="button" onClick={() => onSendToUpscale(item)} className="app-button app-secondary text-xs w-full" title={upscaleOfferFor('video').note} data-testid="video-send-to-upscale">
                          {upscaleOfferFor('video').label}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

          <section className="app-panel p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">History ({videoHistory.length})</div>
              {videoHistory.length > 0 && (
                <button
                  type="button"
                  className="app-button app-tertiary text-xs"
                  onClick={() => setVideoHistory(clearVideoHistory(typeof window !== 'undefined' ? window.localStorage : null, videoHistoryKey))}
                >
                  Clear
                </button>
              )}
            </div>
            {videoHistory.length === 0 ? (
              <div className="text-sm text-fg-subtle">No saved clips yet. Generated videos are remembered here across reloads.</div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {videoHistory.slice(0, 6).map((entry) => (
                  <div key={entry.id} className="app-card p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-fg truncate">{entry.name}</span>
                      {entry.modelLabel && <span className="text-[10px] text-accent truncate">{entry.modelLabel}</span>}
                    </div>
                    {entry.prompt && <p className="text-[11px] text-fg-muted line-clamp-2">{entry.prompt}</p>}
                    <div className="flex items-center gap-2">
                      <button type="button" className="app-button app-primary text-[10px] flex-1" onClick={() => setPrompt(entry.prompt)}>
                        Reuse Prompt
                      </button>
                      <button type="button" className="app-button app-secondary text-[10px]" onClick={() => setAssetPreview({ url: entry.url, kind: 'video', title: entry.name })}>
                        Preview
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="app-panel p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-[0.2em] text-fg-muted">Library assets</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className={`app-button text-xs ${libraryFrameTarget === 'start' ? 'app-primary' : 'app-secondary'}`}
                    onClick={() => setLibraryFrameTarget('start')}
                  >
                    Use as Start
                  </button>
                  <button
                    type="button"
                    className={`app-button text-xs ${libraryFrameTarget === 'end' ? 'app-primary' : 'app-secondary'}`}
                    onClick={() => setLibraryFrameTarget('end')}
                  >
                    Use as End
                  </button>
                </div>
              </div>
              <input
                value={librarySearch}
                onChange={(event) => setLibrarySearch(event.target.value)}
                placeholder="Search library assets..."
                className="app-input"
              />
              {libraryLoading && <p className="text-xs text-fg-subtle">Loading library assets...</p>}
              {libraryError && <p className="text-xs text-warn">{libraryError}</p>}
              <div className="grid gap-3 max-h-[360px] overflow-auto pr-1">
                {filteredLibraryAssets.map((asset) => (
                  <div key={asset.id} className="app-card p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs text-fg truncate">{asset.name}</p>
                        <p className="text-[10px] text-fg-subtle truncate">{asset.projectName}</p>
                      </div>
                      {asset.generatedBy && (
                        <span className="text-[10px] text-accent">{asset.generatedBy}</span>
                      )}
                    </div>
                    {asset.url && (asset.kind === 'image' || asset.kind === 'reference') ? (
                      <div className="aspect-video bg-black/60 rounded-lg overflow-hidden">
                        <NearViewport>
                          <img
                            src={asset.url}
                            alt={asset.name}
                            decoding="async"
                            className="w-full h-full object-cover cursor-zoom-in"
                            onDoubleClick={() => setAssetPreview({ url: asset.url || '', kind: 'image', title: asset.name })}
                          />
                        </NearViewport>
                      </div>
                    ) : asset.url && asset.kind === 'video' ? (
                      <div className="aspect-video bg-black/60 rounded-lg overflow-hidden">
                        <NearViewport>
                          <video
                            src={asset.url}
                            preload="metadata"
                            className="w-full h-full object-cover cursor-zoom-in"
                            onDoubleClick={() => setAssetPreview({ url: asset.url || '', kind: 'video', title: asset.name })}
                          />
                        </NearViewport>
                      </div>
                    ) : (
                      <div className="aspect-video bg-panel/50 rounded-lg flex items-center justify-center text-[10px] text-fg-subtle">
                        {asset.kind} asset
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      {asset.url && (asset.kind === 'image' || asset.kind === 'reference') ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            className="app-button app-secondary text-xs"
                            onClick={() => {
                              if (libraryFrameTarget === 'start') {
                                setReferenceUrl(asset.url || null);
                                setReferenceFile(null);
                              } else {
                                setEndFrameUrl(asset.url || null);
                                setEndFrameFile(null);
                              }
                            }}
                          >
                            Use as {libraryFrameTarget === 'start' ? 'Start Frame' : 'End Frame'}
                          </button>
                          {supportsStoryboardRefs && (
                            <button
                              className="app-button app-secondary text-xs"
                              onClick={() => {
                                if (!asset.url) return;
                                setStoryboardReferenceAssets((prev) => {
                                  const alreadySelected = prev.some((entry) => entry.url === asset.url);
                                  if (alreadySelected) {
                                    return prev.filter((entry) => entry.url !== asset.url);
                                  }
                                  if (prev.length >= 9) return prev;
                                  return [...prev, {
                                    id: `${asset.id}-storyboard-${Date.now()}`,
                                    name: asset.name,
                                    url: asset.url,
                                  }];
                                });
                              }}
                              disabled={!storyboardReferenceAssets.some((entry) => entry.url === asset.url) && storyboardReferenceAssets.length >= 9}
                            >
                              {storyboardReferenceAssets.some((entry) => entry.url === asset.url)
                                ? 'Remove Storyboard'
                                : modelId === 'pixverse-c1-ref-fal'
                                  ? 'Add as Ref'
                                  : 'Add to Storyboard'}
                            </button>
                          )}
                          {supportsElementImages && (
                            <button
                              className="app-button app-secondary text-xs"
                              onClick={() => {
                                if (!asset.url) return;
                                setElementReferenceAssets((prev) => {
                                  if (prev.some((entry) => entry.url === asset.url)) return prev;
                                  if (prev.length >= elementImageLimit) return prev;
                                  return [...prev, {
                                    id: `${asset.id}-${Date.now()}`,
                                    name: asset.name,
                                    url: asset.url,
                                  }];
                                });
                              }}
                              disabled={elementReferenceAssets.length >= elementImageLimit}
                            >
                              Add as Element Ref
                            </button>
                          )}
                        </div>
                      ) : asset.url && asset.kind === 'video' ? (
                        <button
                          className="app-button app-secondary text-xs"
                          onClick={() => {
                            setMotionReferenceUrl(asset.url || null);
                            setMotionReferenceFile(null);
                          }}
                        >
                          {isSeedanceOmni(modelId) ? 'Use as Ref Video' : 'Use as Motion Ref'}
                        </button>
                      ) : (
                        <span className="text-[10px] text-fg-subtle">Not compatible</span>
                      )}
                      {asset.url && (
                        <a href={asset.url} download className="app-button app-tertiary text-xs">
                          <DownloadIcon className="w-4 h-4" />
                          Download
                        </a>
                      )}
                    </div>
                  </div>
                ))}
                {filteredLibraryAssets.length === 0 && !libraryLoading && (
                  <div className="text-xs text-fg-subtle text-center">No library assets found.</div>
                )}
              </div>
            </section>
          </aside>
        </div>
      {assetPreview && (
        <div
          className="fixed inset-0 z-[90] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAssetPreview(null)}
        >
          <div
            className="relative w-full max-w-6xl max-h-[90vh] rounded-xl border border-line bg-black/90 overflow-hidden"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="absolute top-3 right-3 z-10 app-button app-secondary text-xs"
              onClick={() => setAssetPreview(null)}
            >
              Close
            </button>
            <div className="w-full h-full flex items-center justify-center">
              {assetPreview.kind === 'video' ? (
                <video src={assetPreview.url} controls autoPlay className="max-h-[88vh] w-auto max-w-full" />
              ) : (
                <img src={assetPreview.url} alt={assetPreview.title || 'Preview'} className="max-h-[88vh] w-auto max-w-full object-contain" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoGenerationWorkspace;
