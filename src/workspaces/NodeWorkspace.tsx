import { formatAspectRatio } from './imageGen/imageGenModelUtils';
import { formatDayTime } from '../utils/formatDay';
import { listedBatchCost } from '../services/batchEstimate';
import React, { useSyncExternalStore, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useModelPrefs } from '../components/ModelPicker';
import { NearViewport } from '../components/NearViewport';
import { isModelOptionVisible } from '../services/modelPrefs';
import ReactFlow, {
  addEdge,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from 'reactflow';
import type { Connection, Edge, Node, NodeProps } from 'reactflow';
import {
  Activity,
  Boxes,
  CheckCircle2,
  Clapperboard,
  Cloud,
  Copy,
  Database,
  GitBranch,
  HardDrive,
  LayoutTemplate,
  Play,
  Search,
  ShieldCheck,
  Square,
  Sparkles,
  Trash2,
  Wand2,
  Workflow,
  Zap,
} from 'lucide-react';
import { LayersIcon } from '../components/icons';
import 'reactflow/dist/style.css';
import { ClipFilters, LutId, MediaItem, NodeGraphState, NodeGraphViewport, NodeJobRecord, RecentProject, ReferenceItem, ShotPrompt } from '../types';
import { generateImageWithGemini3Pro, generateImageWithNanoBanana3, generateImageWithNano, generateImageWithReferences, generateVideoWithVeo, generateTextWithGemini3Pro } from '../services/geminiService';
import { generateVeoStudioImage, getVeoStudioJobSummary } from '../services/veoStudioImage';
import { generateWithCustomVideoAdapter, getCustomVideoAdapterConfig, isCustomVideoAdapterReady } from '../services/customVideoAdapter';
import { isCodexTextReady } from '../services/pipelineTextService';
import { UGC_DEMO_LINES, UGC_PRESENTER_PROMPT, ugcScenePrompt } from '../data/ugcAdDemo';
import { buildNodeCapabilityAudit, buildLocalUgcFinish } from '../data/nodeCapabilityAudit';
import { emptyImageInDecision, isEmptyImageIn, VIDEO_MODELS_NEEDING_PICTURE, nodeReviewGateAction, nodeRunBlockedReason, NODE_EXECUTION_MODE_COPY, NODE_PROVIDER_KINDS, NODE_SAFETY_MODE_COPY } from '../services/nodeRunPolicy';
import { PAID_NODE_TYPES, pictureProblem } from '../data/nodeRefs';
import { projectSerial } from '../services/lateResults';
import { createNodeJob, finishedSteps, normalizeNodeJobs, recoverInterruptedNodeJobs, updateNodeJob } from '../services/nodeJobQueue';
import { CUSTOM_ENDPOINT_PREFIX, subscribeCustomEndpoints } from '../services/customEndpoints';
import { generateWithEndpoint } from '../services/endpointGenerate';
import { endpointFrames, endpointPickerSignature, endpointVideoInput } from '../services/endpointPages';
import { defineModelCatalog, describeModelAvailabilityRequirement, describeModelStatus, findModelCapability } from '../services/modelCapabilityRegistry';
import {
  generateImageWithControlNet,
  generateImageWithControlNetNormal,
  generateImageWithControlNetScribble,
  generateImageWithFlux2Turbo,
  generateImageWithFluxKlein,
  generateImageWithRunwayGen4Turbo,
  generateImageWithZImage,
  generateImageWithZTurbo,
  generateDepthMapWithDpt,
  removeBackgroundWithRembg,
  restoreFaceWithGfpgan,
  restoreFaceWithRestoreFormer,
  interpolateVideoWithRife,
  generateImageWithFlux,
  generateImageWithGemini3ProReplicateOnly,
  generateImageWithGptImage15,
  generateImageWithNanoBananaPro,
  generateImageWithQwenImage,
  generateModelWithRodin,
  generateImageWithSeedream,
  generateImageWithSeedreamReferences,
  generateVideoWithKling26,
  generateVideoWithSeedance,
  generateVideoWithWanI2V,
  generateOpenPose,
  generateTextWithGemini3ProReplicate,
  generateTextWithGpt5NanoReplicate,
  upscaleImage,
  upscaleImageWithClarity,
  upscaleImageWithCrystal,
  upscaleImageWithTopaz,
  upscaleVideoWithCrystal,
  upscaleVideoWithTopaz,
} from '../services/replicateService';
import { generateImageWithFalGrokImagine, generateImageWithFalQwenImageMax } from '../services/falAiService';
import { generateCatalogVideo } from '../services/videoCatalogRouter';
import { generateVideoWithMachgen } from '../services/machgenService';
import { generateVideoWithByteplus } from '../services/byteplusService';
import { generateMusicFromVideoWithSonilo, generateSfxFromVideoWithSonilo, hasSoniloApiKey } from '../services/soniloService';
import { getBase64FromUrl, getVideoDuration } from '../utils/helpers';
import { FILM_LUTS, buildFilterString, getBloomStrength, getGrainStrength, getHalationStrength, getVignetteStrength, normalizeFilters } from '../utils/colorGrading';
import { applyCubeLutToImageData, parseCubeLut } from '../utils/lut';
import { LibraryAsset, useLibraryAssets } from '../hooks/useLibraryAssets';
import { useLivePage } from '../mcp/livePage';
import {
  paletteGroupLabels,
  paletteGroupOrder,
  paletteItems,
  quickTemplateOptions,
  NODE_PORTS,
  type NodeKind,
  type PaletteGroupId,
  type PaletteItem,
  type QuickTemplateOption,
} from '../data/nodeSpaceBlueprints';
import { confirmAction } from '../services/appDialogs';
import { checkConnection, findGraphPortIssues } from '../data/nodePortTypes';
import { CameraChoiceSelects } from '../components/CameraChoiceSelects';
import { compileCameraPrompt, type CameraChoice } from '../services/cameraPromptCompiler';
import { nodeRunFingerprint, parseNodeGraph, sameGraph, serializeNodeGraph } from '../data/nodeGraphFile';
import { placeRecipe } from '../data/nodeRecipe';
import { useNodeDrafts } from './nodes/useNodeDrafts';
import {
  findNodeModel,
  isUnknownNodeModel,
  endpointNodeModels,
  findEndpointNodeModel,
  migrateNodeModels,
  NODE_MODELS,
  nodeModelId,
  nodeModelLabel,
  nodeModelCatalog,
  nodeModelLabels,
  nodeModelsForType,
  nodeVideoRoute,
  resolveNodeModelInput,
  storedNodeSelection,
} from '../data/nodeModelIds';
import {
  canSendToShot,
  findNodeResult,
  findShotForLink,
  nodesWithMissingShot,
  NODE_SHOT_PARAM,
  resolveShotLink,
  sendResultToShot,
  shotName,
  shotOptionLabel,
  shotSourcesFor,
  shotSourceValue,
  temporaryUrlsForSend,
  withShotLink,
  type ShotSource,
} from '../utils/nodeShotLink';
import { downloadTextFile } from '../utils/fcpxmlExport';

type NodeData = {
  label: string;
  value?: string;
  options?: string[];
  /** For model, video, upscale, music and SFX nodes: a model id of data/nodeModelIds. */
  selected?: string;
  params?: Record<string, any>;
  /** The media item this node's last run put into the project. */
  resultMediaId?: string;
  onChange?: (updates: Partial<NodeData>) => void;
};

type ExecutionMode = 'local' | 'cloud' | 'hybrid';
type SafetyMode = 'draft' | 'review' | 'locked';

type RunTraceEntry = {
  id: string;
  nodeId: string;
  label: string;
  status: 'queued' | 'running' | 'done' | 'error';
  detail: string;
};

const isLikelyImageUrl = (url: string) => {
  if (!url) return false;
  if (url.startsWith('data:image')) return true;
  if (url.startsWith('blob:')) return true;
  return /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(url.split('?')[0]);
};

import { NODE_IMAGE_SIZES, nodeImageSizeSpec, resolveNodeImageSize } from '../config/nodeImageSizes';

const NODE_ASPECT_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '2:1', '21:9', '235:100', '239:100'] as const;
const LORA_SUPPORTED_NODE_MODELS = new Set<string>(['Flux', 'Flux 2 Klein', 'Flux 2 Turbo', 'Z-Image', 'Z-Turbo']);

const resolveAspectRatioParam = (params?: Record<string, any>, fallback = '16:9') => {
  const mode = params?.aspectRatioMode;
  const value = mode === 'custom' ? params?.customAspectRatio : params?.aspectRatio;
  if (typeof value === 'string' && value.trim()) return value.trim();
  return fallback;
};

const resolveLoraParams = (params: Record<string, any> | undefined, modelLabel: string) => {
  if (!LORA_SUPPORTED_NODE_MODELS.has(modelLabel)) return undefined;
  const loraUrl = typeof params?.loraUrl === 'string' ? params.loraUrl.trim() : '';
  if (!loraUrl) return undefined;
  const loraScale = typeof params?.loraScale === 'number' ? params.loraScale : 0.75;
  return { loraUrl, loraScale };
};

const PromptNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[220px] text-fg">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">Prompt</div>
      <textarea
        value={data.value || ''}
        placeholder="Enter prompt..."
        className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent"
        rows={4}
        onChange={(event) => data.onChange?.({ value: event.target.value })}
      />
      <Handle type="target" position={Position.Left} id="text" />
      <Handle type="source" position={Position.Right} id="prompt" />
    </div>
  );
};

/** Shot type, lens and movement written into the prompt that comes in (audit B-036): the same words the Filming page of a project writes. */
const cameraChoiceOf = (params: NodeData['params']): CameraChoice => ({
  movementId: typeof params?.movementId === 'string' ? params.movementId : '',
  movement2Id: typeof params?.movement2Id === 'string' ? params.movement2Id : '',
  lensId: typeof params?.lensId === 'string' ? params.lensId : '',
  shotTypeId: typeof params?.shotTypeId === 'string' ? params.shotTypeId : '',
});

const CameraNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const params = data.params || {};
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[260px] text-fg">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">Camera</div>
      <div className="mt-2">
        <CameraChoiceSelects
          choice={cameraChoiceOf(params)}
          onChange={(next) => data.onChange?.({ params: { ...params, ...next } })}
          selectClassName="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent mt-1"
          labelClassName="text-[10px] uppercase tracking-[0.12em] text-fg-subtle"
          insideNode
        />
      </div>
      <Handle type="target" position={Position.Left} id="prompt" />
      <Handle type="source" position={Position.Right} id="text" />
    </div>
  );
};

const ImageInputNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const hasImage = Boolean(data.value);
  const isVideo = typeof data.value === 'string'
    && (data.value.startsWith('data:video') || ['.mp4', '.mov', '.webm', '.mkv'].some((ext) => data.value?.toLowerCase().includes(ext)));
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[200px] text-fg">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">Image In</div>
      <div className="mt-3 space-y-2">
        {hasImage ? (
          isVideo ? (
            <video controls playsInline preload="metadata" src={data.value} className="nodrag nowheel w-full h-24 rounded object-cover border border-line" />
          ) : (
            <img src={data.value} alt="Input preview" className="w-full h-24 rounded object-cover border border-line" />
          )
        ) : (
          <div className="h-24 rounded border border-dashed border-line flex items-center justify-center text-[10px] text-fg-subtle">
            Upload or paste an image/video URL
          </div>
        )}
        <input
          value={data.value || ''}
          onChange={(event) => data.onChange?.({ value: event.target.value })}
          placeholder="Image or video URL..."
          className="w-full bg-card text-fg text-[10px] p-2 rounded border border-line focus:border-accent"
        />
        <div className="flex items-center gap-2">
          <label className="text-[10px] bg-accent/30 text-accent px-2 py-1 rounded cursor-pointer">
            Upload
            <input
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    data.onChange?.({ value: reader.result });
                  }
                };
                reader.readAsDataURL(file);
                event.currentTarget.value = '';
              }}
            />
          </label>
          {hasImage && (
            <button
              className="text-[10px] text-fg-muted hover:text-fg"
              onClick={() => data.onChange?.({ value: '' })}
            >
              Clear
            </button>
          )}
        </div>
      </div>
      <Handle type="source" position={Position.Right} id="image" />
    </div>
  );
};

const endpointModelList = () => ([['model', 'image'], ['video', 'video']] as const)
  .flatMap(([nodeType, kind]) => endpointNodeModels(nodeType).map((entry) => ({ ...entry, provider: 'Custom endpoint', kind })));

/** The model picker of a node: shows labels, stores ids. A model this editor does not know stays selected and is marked. */
const NodeModelSelect: React.FC<{ nodeType: string; data: NodeData; className: string; fallback?: string; hideSwitchedOff?: boolean }> = ({ nodeType, data, className, fallback = '', hideSwitchedOff }) => {
  const value = data.selected ? nodeModelId(data.selected) : fallback;
  const listed: Array<{ id: string; label: string }> = data.options
    ? data.options.map((option) => ({ id: nodeModelId(option), label: nodeModelLabel(option) }))
    : nodeModelsForType(nodeType).filter((entry) => !entry.hidden || entry.id === value);
  useSyncExternalStore(subscribeCustomEndpoints, endpointPickerSignature, endpointPickerSignature);
  const own = endpointNodeModels(nodeType).filter((entry) => !listed.some((option) => option.id === entry.id));
  const options = hideSwitchedOff
    ? [...listed.filter((option) => isModelOptionVisible(option.id, 'nodes', value)), ...own.filter((option) => isModelOptionVisible(option.id, 'nodes', value))]
    : [...listed, ...own];
  const unknown = isUnknownNodeModel(nodeType, value);
  const extra = value && !options.some((option) => option.id === value)
    ? [{ id: value, label: findNodeModel(value)?.label ?? `${value} (unknown model)` }]
    : [];
  return (
    <>
      <select aria-label="Model" title={[...options, ...extra].find((option) => option.id === value)?.label} value={value} onChange={(event) => data.onChange?.({ selected: event.target.value })} className={className}>
        {[...options, ...extra].map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {unknown && <div className="mt-1 max-w-[220px] text-[10px] text-warn">Unknown model, kept as saved. Choose another to run.</div>}
    </>
  );
};

const ModelNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  useModelPrefs();
  const params = data.params || {};
  const updateParam = (key: string, value: string | number) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  const mode = params.aspectRatioMode === 'custom' ? 'custom' : 'preset';
  const ratioValue = typeof params.aspectRatio === 'string' && params.aspectRatio.trim()
    ? params.aspectRatio.trim()
    : '16:9';
  const hasPreset = NODE_ASPECT_RATIOS.includes(ratioValue as any);
  const selectedRatio = mode === 'custom' ? 'custom' : (hasPreset ? ratioValue : 'custom');
  const supportsLora = LORA_SUPPORTED_NODE_MODELS.has(nodeModelLabel(data.selected));
  const loraScale = typeof params.loraScale === 'number' ? params.loraScale : 0.75;
  const sizeSpec = nodeImageSizeSpec(nodeModelLabel(data.selected));
  return (
    <div className="bg-panel border border-success/40 rounded-lg p-3 min-w-[200px] text-fg">
      <div className="text-xs uppercase tracking-[0.2em] text-success">Model</div>
      <NodeModelSelect nodeType="model" data={data} hideSwitchedOff className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-success" />
      <div className="mt-2">
        <div className="text-[10px] text-fg-muted mb-1">Aspect Ratio</div>
        <select aria-label="Aspect ratio"
          value={selectedRatio}
          onChange={(event) => {
            const value = event.target.value;
            if (value === 'custom') {
              updateParam('aspectRatioMode', 'custom');
            } else {
              updateParam('aspectRatioMode', 'preset');
              updateParam('aspectRatio', value);
            }
          }}
          className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-success"
        >
          {NODE_ASPECT_RATIOS.map((ratio) => (
            <option key={ratio} value={ratio}>{formatAspectRatio(ratio)}</option>
          ))}
          <option value="custom">Custom</option>
        </select>
        {selectedRatio === 'custom' && (
          <input
            value={params.customAspectRatio || ''}
            onChange={(event) => updateParam('customAspectRatio', event.target.value)}
            placeholder="e.g. 5:4"
            className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-success"
          />
        )}
      </div>
      {sizeSpec && (
        <div className="mt-2" data-testid="node-image-size">
          <div className="text-[10px] text-fg-muted mb-1">Picture size</div>
          <select aria-label="Picture size"
            value={params.imageSize || ''}
            onChange={(event) => updateParam('imageSize', event.target.value)}
            className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-success"
          >
            <option value="">Model default ({sizeSpec.default})</option>
            {NODE_IMAGE_SIZES.map((size) => (
              <option key={size} value={size}>{sizeSpec.options.includes(size) ? size : `${size} (uses ${resolveNodeImageSize(nodeModelLabel(data.selected), size)})`}</option>
            ))}
          </select>
        </div>
      )}
      {supportsLora && (
        <div className="mt-2">
          <div className="text-[10px] text-fg-muted mb-1">LoRA (supported models)</div>
          <input
            value={params.loraUrl || ''}
            onChange={(event) => updateParam('loraUrl', event.target.value)}
            placeholder="LoRA URL (public)"
            className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-success"
          />
          <div className="mt-2 flex items-center gap-2 text-[10px] text-fg-muted">
            Strength
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={loraScale}
              onChange={(event) => updateParam('loraScale', Number(event.target.value))}
              className="flex-1"
            />
            <span className="text-fg-muted">{loraScale.toFixed(2)}</span>
          </div>
        </div>
      )}
      <Handle type="target" position={Position.Left} id="prompt" />
      <Handle type="target" position={Position.Left} id="image" style={{ top: '70%' }} />
      <Handle type="source" position={Position.Right} id="model" />
    </div>
  );
};

const SamplerNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  return (
    <div className="bg-panel border border-warn/40 rounded-lg p-3 min-w-[200px] text-fg">
      <div className="text-xs uppercase tracking-[0.2em] text-warn">Sampler</div>
      <select aria-label="Sampler"
        value={data.selected || ''}
        disabled
        aria-describedby="node-sampler-truth"
        title="Compatibility value only. Sampling is controlled by the selected model/provider."
        onChange={(event) => data.onChange?.({ selected: event.target.value })}
        className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-warn"
      >
        {(data.options || ['Standard', 'Cinematic', 'Fast', 'High Detail']).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <div className="mt-2 flex items-center justify-between gap-2 rounded border border-warn/20 bg-warn/5 px-2 py-1.5 text-[10px] text-fg-muted">
        <span>Steps</span>
        <span className="font-medium text-warn">Model controlled</span>
      </div>
      <div id="node-sampler-truth" data-testid="sampler-truth" className="mt-2 max-w-[200px] text-[10px] leading-relaxed text-fg-muted">Pass-through connector. The saved preset is retained for compatibility but is not submitted to a provider.</div>
      <Handle type="target" position={Position.Left} id="model" />
      <Handle type="target" position={Position.Left} id="prompt" style={{ top: '70%' }} />
      <Handle type="source" position={Position.Right} id="sampled" />
    </div>
  );
};

const OutputNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const previewUrl = data.params?.previewUrl as string | undefined;
  const previewType = data.params?.previewType as string | undefined;
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[200px] text-fg">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">Output</div>
      <div className="mt-3 h-24 rounded border border-dashed border-line flex items-center justify-center text-[10px] text-fg-subtle">
        {previewUrl ? (
          previewType === 'video' ? (
            <video controls playsInline preload="metadata" src={previewUrl} className="nodrag nowheel w-full h-full object-cover rounded" />
          ) : isLikelyImageUrl(previewUrl) ? (
            <img src={previewUrl} alt="Output preview" className="w-full h-full object-cover rounded" />
          ) : (
            <span>Output ready</span>
          )
        ) : (
          <span>Rendered output</span>
        )}
      </div>
      <Handle type="target" position={Position.Left} id="image" />
    </div>
  );
};

const VideoNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  useModelPrefs();
  const previewUrl = data.params?.previewUrl as string | undefined;
  const params = data.params || {};
  const updateParam = (key: string, value: string) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  const mode = params.aspectRatioMode === 'custom' ? 'custom' : 'preset';
  const ratioValue = typeof params.aspectRatio === 'string' && params.aspectRatio.trim()
    ? params.aspectRatio.trim()
    : '16:9';
  const hasPreset = NODE_ASPECT_RATIOS.includes(ratioValue as any);
  const selectedRatio = mode === 'custom' ? 'custom' : (hasPreset ? ratioValue : 'custom');
  return (
    <div className="bg-panel border border-danger/40 rounded-lg p-3 min-w-[220px] text-fg">
      <div className="text-xs uppercase tracking-[0.2em] text-danger">Video</div>
      <NodeModelSelect nodeType="video" data={data} hideSwitchedOff className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-danger" />
      <div className="mt-2">
        <div className="text-[10px] text-fg-muted mb-1">Aspect Ratio</div>
        <select aria-label="Aspect ratio"
          value={selectedRatio}
          onChange={(event) => {
            const value = event.target.value;
            if (value === 'custom') {
              updateParam('aspectRatioMode', 'custom');
            } else {
              updateParam('aspectRatioMode', 'preset');
              updateParam('aspectRatio', value);
            }
          }}
          className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-danger"
        >
          {NODE_ASPECT_RATIOS.map((ratio) => (
            <option key={ratio} value={ratio}>{formatAspectRatio(ratio)}</option>
          ))}
          <option value="custom">Custom</option>
        </select>
        {selectedRatio === 'custom' && (
          <input
            value={params.customAspectRatio || ''}
            onChange={(event) => updateParam('customAspectRatio', event.target.value)}
            placeholder="e.g. 2.35:1"
            className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-danger"
          />
        )}
      </div>
      <div className="mt-2 h-24 rounded border border-dashed border-line flex items-center justify-center text-[10px] text-fg-subtle overflow-hidden">
        {previewUrl ? (
          <video controls playsInline preload="metadata" src={previewUrl} className="nodrag nowheel w-full h-full object-cover" />
        ) : (
          <span>Rendered video</span>
        )}
      </div>
      <Handle type="target" position={Position.Left} id="image" />
      <Handle type="target" position={Position.Left} id="prompt" style={{ top: '70%' }} />
      <Handle type="source" position={Position.Right} id="video" />
    </div>
  );
};

const UpscaleNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const params = data.params || {};
  const updateParam = (key: string, value: number | string) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  const scale = Number.isFinite(Number(params.scale)) ? Number(params.scale) : 4;
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[230px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">Upscale</div>
      <NodeModelSelect nodeType="upscale" data={data} fallback="crystal-upscaler" className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent" />
      <div className="text-[10px] text-fg-muted">Scale</div>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={1}
          max={8}
          step={0.5}
          value={scale}
          onChange={(event) => updateParam('scale', Number(event.target.value))}
          className="flex-1"
        />
        <input
          type="number"
          min={1}
          max={8}
          step={0.5}
          value={scale}
          onChange={(event) => updateParam('scale', Number(event.target.value) || 4)}
          className="w-16 bg-card text-fg text-[10px] p-1 rounded border border-line focus:border-accent"
        />
      </div>
      <div className="text-[10px] text-fg-muted">Resolution (optional)</div>
      <input
        value={params.resolution || ''}
        onChange={(event) => updateParam('resolution', event.target.value)}
        placeholder="e.g. 1080p or 1920x1080"
        className="w-full bg-card text-fg text-[10px] p-2 rounded border border-line focus:border-accent"
      />
      <Handle type="target" position={Position.Left} id="image" />
      <Handle type="source" position={Position.Right} id="upscaled" />
    </div>
  );
};

const FilterNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const params = data.params || {};
  const updateParam = (key: string, value: number | string) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  const lutOptions = ['none', 'custom', ...FILM_LUTS.map((lut) => lut.id)];

  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[240px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">Filter</div>
      <div className="grid gap-2 text-[10px]">
        <label className="flex items-center justify-between gap-2">
          <span>Brightness</span>
          <input
            type="range"
            min={0}
            max={200}
            value={params.brightness ?? 100}
            onChange={(event) => updateParam('brightness', Number(event.target.value))}
            className="flex-1"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Contrast</span>
          <input
            type="range"
            min={0}
            max={200}
            value={params.contrast ?? 100}
            onChange={(event) => updateParam('contrast', Number(event.target.value))}
            className="flex-1"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Saturate</span>
          <input
            type="range"
            min={0}
            max={200}
            value={params.saturate ?? 100}
            onChange={(event) => updateParam('saturate', Number(event.target.value))}
            className="flex-1"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Hue</span>
          <input
            type="range"
            min={-180}
            max={180}
            value={params.hueRotate ?? 0}
            onChange={(event) => updateParam('hueRotate', Number(event.target.value))}
            className="flex-1"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Blur</span>
          <input
            type="range"
            min={0}
            max={20}
            value={params.blur ?? 0}
            onChange={(event) => updateParam('blur', Number(event.target.value))}
            className="flex-1"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Grain</span>
          <input
            type="range"
            min={0}
            max={100}
            value={params.grain ?? 0}
            onChange={(event) => updateParam('grain', Number(event.target.value))}
            className="flex-1"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Halation</span>
          <input
            type="range"
            min={0}
            max={100}
            value={params.halation ?? 0}
            onChange={(event) => updateParam('halation', Number(event.target.value))}
            className="flex-1"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Bloom</span>
          <input
            type="range"
            min={0}
            max={100}
            value={params.bloom ?? 0}
            onChange={(event) => updateParam('bloom', Number(event.target.value))}
            className="flex-1"
          />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Vignette</span>
          <input
            type="range"
            min={0}
            max={100}
            value={params.vignette ?? 0}
            onChange={(event) => updateParam('vignette', Number(event.target.value))}
            className="flex-1"
          />
        </label>
        <div className="space-y-1">
          <div className="text-[10px] text-fg-muted">LUT</div>
          <select aria-label="LUT"
            value={params.lut ?? 'none'}
            onChange={(event) => updateParam('lut', event.target.value)}
            className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent"
          >
            {lutOptions.map((lut) => (
              <option key={lut} value={lut}>
                {lut}
              </option>
            ))}
          </select>
          {params.lut === 'custom' && (
            <div className="flex items-center justify-between gap-2 text-[10px] text-fg-muted">
              <label className="cursor-pointer text-accent">
                Upload .cube
                <input
                  type="file"
                  accept=".cube"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') {
                        data.onChange?.({
                          params: {
                            ...params,
                            lut: 'custom',
                            lutName: file.name,
                            lutText: reader.result,
                          },
                        });
                      }
                    };
                    reader.readAsText(file);
                    event.currentTarget.value = '';
                  }}
                />
              </label>
              {params.lutName && (
                <button
                  className="text-[10px] text-fg-subtle hover:text-fg"
                  onClick={() => data.onChange?.({ params: { ...params, lut: 'none', lutName: '', lutText: '' } })}
                >
                  Clear
                </button>
              )}
            </div>
          )}
          {params.lut === 'custom' && params.lutName && (
            <div className="text-[10px] text-fg-subtle truncate">Custom LUT: {params.lutName}</div>
          )}
          <label className="flex items-center justify-between gap-2">
            <span>LUT Intensity</span>
            <input
              type="range"
              min={0}
              max={100}
              value={params.lutIntensity ?? 100}
              onChange={(event) => updateParam('lutIntensity', Number(event.target.value))}
              className="flex-1"
            />
          </label>
        </div>
      </div>
      <Handle type="target" position={Position.Left} id="image" />
      <Handle type="source" position={Position.Right} id="filtered" />
    </div>
  );
};

const ChromaKeyNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const params = data.params || {};
  const updateParam = (key: string, value: number | string) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  return (
    <div className="bg-panel border border-success/40 rounded-lg p-3 min-w-[200px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-success">Chroma Key</div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={params.keyColor ?? '#00ff00'}
          onChange={(event) => updateParam('keyColor', event.target.value)}
          className="w-8 h-8 rounded border border-line bg-transparent"
        />
        <label className="flex-1 text-[10px]">
          Tolerance
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={params.tolerance ?? 0.25}
            onChange={(event) => updateParam('tolerance', Number(event.target.value))}
            className="w-full"
          />
        </label>
      </div>
      <Handle type="target" position={Position.Left} id="image" />
      <Handle type="source" position={Position.Right} id="keyed" />
    </div>
  );
};

const BlendNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const params = data.params || {};
  const updateParam = (key: string, value: number | string) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  return (
    <div className="bg-panel border border-warn/40 rounded-lg p-3 min-w-[220px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-warn">Composite</div>
      <select aria-label="Composite mode"
        value={params.mode ?? 'normal'}
        onChange={(event) => updateParam('mode', event.target.value)}
        className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-warn"
      >
        {['normal', 'screen', 'multiply', 'overlay', 'soft-light', 'lighten', 'darken'].map((mode) => (
          <option key={mode} value={mode}>
            {mode}
          </option>
        ))}
      </select>
      <label className="flex items-center justify-between gap-2 text-[10px]">
        <span>Opacity</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={params.opacity ?? 0.8}
          onChange={(event) => updateParam('opacity', Number(event.target.value))}
          className="flex-1"
        />
      </label>
      <Handle type="target" position={Position.Left} id="base" style={{ top: '35%' }} />
      <Handle type="target" position={Position.Left} id="overlay" style={{ top: '70%' }} />
      <Handle type="source" position={Position.Right} id="composited" />
    </div>
  );
};

const SketchNode: React.FC<NodeProps<NodeData>> = () => {
  return (
    <div className="bg-panel border border-line-strong/40 rounded-lg p-3 min-w-[200px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">Sketch</div>
      <div className="text-[10px] text-fg-subtle">Creates a pencil-style edge sketch.</div>
      <Handle type="target" position={Position.Left} id="image" />
      <Handle type="source" position={Position.Right} id="sketch" />
    </div>
  );
};

const OpenPoseNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const params = data.params || {};
  const updateParam = (key: string, value: boolean) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[200px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">OpenPose</div>
      <label className="flex items-center justify-between text-[10px]">
        Face
        <input
          type="checkbox"
          checked={params.includeFace ?? true}
          onChange={(event) => updateParam('includeFace', event.target.checked)}
        />
      </label>
      <label className="flex items-center justify-between text-[10px]">
        Hands
        <input
          type="checkbox"
          checked={params.includeHands ?? true}
          onChange={(event) => updateParam('includeHands', event.target.checked)}
        />
      </label>
      <Handle type="target" position={Position.Left} id="image" />
      <Handle type="source" position={Position.Right} id="pose" />
    </div>
  );
};

const DepthNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const params = data.params || {};
  const updateParam = (key: string, value: string) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[200px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">Depth Map</div>
      <select aria-label="Depth map model"
        value={params.model || 'dpt'}
        onChange={(event) => updateParam('model', event.target.value)}
        className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent"
      >
        <option value="dpt">DPT</option>
        <option value="midas">MiDaS</option>
      </select>
      <Handle type="target" position={Position.Left} id="image" />
      <Handle type="source" position={Position.Right} id="depth" />
    </div>
  );
};

const FaceRestoreNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const params = data.params || {};
  const updateParam = (key: string, value: string) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  return (
    <div className="bg-panel border border-success/40 rounded-lg p-3 min-w-[220px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-success">Face Restore</div>
      <select aria-label="Face restore model"
        value={params.model || 'gfpgan'}
        onChange={(event) => updateParam('model', event.target.value)}
        className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-success"
      >
        <option value="gfpgan">GFPGAN</option>
        <option value="restoreformer">RestoreFormer</option>
      </select>
      <Handle type="target" position={Position.Left} id="image" />
      <Handle type="source" position={Position.Right} id="restored" />
    </div>
  );
};

const BackgroundRemoveNode: React.FC<NodeProps<NodeData>> = () => {
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[200px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">Background Remove</div>
      <div className="text-[10px] text-fg-subtle">Removes background and outputs transparency.</div>
      <Handle type="target" position={Position.Left} id="image" />
      <Handle type="source" position={Position.Right} id="cutout" />
    </div>
  );
};

const RifeNode: React.FC<NodeProps<NodeData>> = () => {
  return (
    <div className="bg-panel border border-danger/40 rounded-lg p-3 min-w-[200px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-danger">RIFE Interpolate</div>
      <div className="text-[10px] text-fg-subtle">Smooths motion by generating in-between frames.</div>
      <Handle type="target" position={Position.Left} id="video" />
      <Handle type="source" position={Position.Right} id="video" />
    </div>
  );
};

const MusicNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const previewUrl = data.params?.previewUrl as string | undefined;
  const keyReady = hasSoniloApiKey();
  return (
    <div className="bg-panel border border-danger/40 rounded-lg p-3 min-w-[220px] text-fg">
      <div className="text-xs uppercase tracking-[0.2em] text-danger">Music</div>
      <NodeModelSelect nodeType="music" data={data} className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-danger" />
      <textarea
        value={data.value || ''}
        placeholder="Style hint (optional)..."
        className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-danger"
        rows={2}
        onChange={(event) => data.onChange?.({ value: event.target.value })}
      />
      <div className="mt-2 text-[10px] text-fg-subtle">
        Composes an original track matched to the input video (max 6 min).
      </div>
      {!keyReady && (
        <div className="mt-2 text-[10px] text-warn">
          Add a Sonilo API key in Settings to run this node.
        </div>
      )}
      <div className="mt-2 rounded border border-dashed border-line p-2">
        {previewUrl ? (
          <audio controls src={previewUrl} className="w-full" />
        ) : (
          <div className="h-10 flex items-center justify-center text-[10px] text-fg-subtle">
            Generated track
          </div>
        )}
      </div>
      <Handle type="target" position={Position.Left} id="video" />
      <Handle type="target" position={Position.Left} id="prompt" style={{ top: '70%' }} />
      <Handle type="source" position={Position.Right} id="audio" />
    </div>
  );
};

const SfxNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const previewUrl = data.params?.previewUrl as string | undefined;
  const keyReady = hasSoniloApiKey();
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[220px] text-fg">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">SFX</div>
      <NodeModelSelect nodeType="sfx" data={data} className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent" />
      <textarea
        value={data.value || ''}
        placeholder="Describe the sound effects (optional)..."
        className="mt-2 w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent"
        rows={2}
        onChange={(event) => data.onChange?.({ value: event.target.value })}
      />
      <div className="mt-2 text-[10px] text-fg-subtle">
        Sound effects generated from the input video, timed to the picture (max 3 min).
      </div>
      {!keyReady && (
        <div className="mt-2 text-[10px] text-warn">
          Add a Sonilo API key in Settings to run this node.
        </div>
      )}
      <div className="mt-2 rounded border border-dashed border-line p-2">
        {previewUrl ? (
          <audio controls src={previewUrl} className="w-full" />
        ) : (
          <div className="h-10 flex items-center justify-center text-[10px] text-fg-subtle">
            Generated sound effects
          </div>
        )}
      </div>
      <Handle type="target" position={Position.Left} id="video" />
      <Handle type="target" position={Position.Left} id="prompt" style={{ top: '70%' }} />
      <Handle type="source" position={Position.Right} id="audio" />
    </div>
  );
};

const LlmNode: React.FC<NodeProps<NodeData>> = ({ data }) => {
  const params = data.params || {};
  const updateParam = (key: string, value: string) => {
    data.onChange?.({ params: { ...params, [key]: value } });
  };
  return (
    <div className="bg-panel border border-accent/40 rounded-lg p-3 min-w-[240px] text-fg space-y-2">
      <div className="text-xs uppercase tracking-[0.2em] text-accent">LLM</div>
      <select aria-label="Language model"
        value={params.model || 'gemini-3-pro-replicate'}
        onChange={(event) => updateParam('model', event.target.value)}
        className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent"
      >
        <option value="gemini-3-pro-replicate">Gemini 3 Pro (Replicate)</option>
        <option value="codex">Codex CLI (signed in)</option>
        <option value="gpt-5-nano">GPT-5 Nano (Replicate)</option>
      </select>
      <textarea
        value={data.value || ''}
        placeholder="LLM prompt..."
        className="w-full bg-card text-fg text-xs p-2 rounded border border-line focus:border-accent"
        rows={4}
        onChange={(event) => data.onChange?.({ value: event.target.value })}
      />
      <input
        value={params.systemPrompt || ''}
        onChange={(event) => updateParam('systemPrompt', event.target.value)}
        placeholder="System prompt (optional)"
        className="w-full bg-card text-fg text-[10px] p-2 rounded border border-line focus:border-accent"
      />
      <Handle type="target" position={Position.Left} id="prompt" />
      <Handle type="source" position={Position.Right} id="text" />
    </div>
  );
};

const ShotLinkContext = React.createContext<ShotPrompt[]>([]);

/** Shows on the canvas which storyboard shot a node is linked to, or that the shot is gone. */
const withShotBadge = (Component: React.FC<NodeProps<NodeData>>): React.FC<NodeProps<NodeData>> => (props) => {
  const link = resolveShotLink(props.data.params, useContext(ShotLinkContext));
  return (
    <>
      <Component {...props} />
      {link.status !== 'none' && (
        <div className={`absolute -top-6 left-0 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] ${link.status === 'ok' ? 'border-accent/40 bg-panel text-accent' : 'border-warn/50 bg-panel text-warn'}`}>
          {link.status === 'ok' ? shotName(link.shot) : 'Linked shot is missing'}
        </div>
      )}
    </>
  );
};

const nodeTypes = Object.fromEntries(Object.entries({
  prompt: PromptNode,
  camera: CameraNode,
  imageInput: ImageInputNode,
  model: ModelNode,
  sampler: SamplerNode,
  output: OutputNode,
  video: VideoNode,
  upscale: UpscaleNode,
  filter: FilterNode,
  chroma: ChromaKeyNode,
  blend: BlendNode,
  sketch: SketchNode,
  openpose: OpenPoseNode,
  depth: DepthNode,
  faceRestore: FaceRestoreNode,
  bgRemove: BackgroundRemoveNode,
  rife: RifeNode,
  music: MusicNode,
  sfx: SfxNode,
  llm: LlmNode,
}).map(([type, component]) => [type, withShotBadge(component)]));

/** A lasting copy of a temporary (blob:) address, so a shot version survives saving and reopening. */
const lastingUrl = async (url: string): Promise<string> => {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
};

type NodeWorkspaceProps = {
  nodeGraph?: NodeGraphState | null;
  onNodeGraphChange?: (graph: NodeGraphState) => void;
  /** False once another project has been opened: a change still waiting to be saved belongs to the old one. */
  sameProjectStillOpen?: () => boolean;
  onAddGeneratedMedia?: (item: MediaItem) => void;
  /** True while a run is working, so the app keeps this page alive when another one is shown. */
  onRunningChange?: (running: boolean) => void;
  onUpdateMediaItem?: (item: MediaItem) => void;
  apiKeyReady?: boolean;
  mediaItems?: MediaItem[];
  references?: ReferenceItem[];
  shotPrompts?: ShotPrompt[];
  /** Writes to the storyboard; used only when the user or an agent sends a node result to a shot. */
  onUpdateShotPrompts?: (update: (shots: ShotPrompt[]) => ShotPrompt[]) => void;
  recentProjects?: RecentProject[];
  currentProjectName?: string | null;
  currentProjectPath?: string | null;
};

const initialNodes: Node<NodeData>[] = [
  {
    id: 'prompt-1',
    type: 'prompt',
    position: { x: 80, y: 120 },
    data: { label: 'Prompt', value: '' },
  },
  {
    id: 'model-1',
    type: 'model',
    position: { x: 500, y: 120 },
    data: { label: 'Model', selected: 'imagen' },
  },
  {
    id: 'output-1',
    type: 'output',
    position: { x: 920, y: 120 },
    data: { label: 'Output' },
  },
];

const initialEdges: Edge[] = [
  { id: 'e1', source: 'prompt-1', sourceHandle: 'prompt', target: 'model-1', targetHandle: 'prompt' },
  { id: 'e2', source: 'model-1', sourceHandle: 'model', target: 'output-1', targetHandle: 'image' },
];

// The model registry knows a node model by its id, the same id the pages use for the same model (APP-457). The sets below hold labels,
// because the run code dispatches on the label, so a lookup in the registry goes through nodeModelId.
const IMAGE_MODEL_SET = new Set<string>(defineModelCatalog(['nodes', 'assistant'], 'image', nodeModelCatalog('image'), (option) => ({
  tasks: option.label.startsWith('ControlNet') || option.label === 'Rodin 3D' ? ['image-edit'] : ['text-to-image'],
  inputs: { prompt: true, ...(option.label.startsWith('ControlNet') || option.label === 'Rodin 3D' ? { image: 'required' as const } : {}) },
  verification: option.label.startsWith('VEO Studio') ? 'live-output-verified' : 'not-verified',
  ...(option.label.startsWith('VEO Studio') ? { evidence: { checkedAt: '2026-11-07', entryPoint: 'project-hub' as const, source: 'future-improve/provider-output-retest.md', artifactChecks: ['real provider artifact', 'validated media payload', 'project persistence'] } } : {}),
  availability: { kind: 'provider-configuration' as const, providerSetting: option.provider },
})).map((option) => option.label));

const STOPPED_STEP = 'Stopped before this step: nothing was sent.';

const MODEL_REQUIRES_IMAGE = new Set<string>([
  'ControlNet',
  'ControlNet Scribble',
  'ControlNet Normal',
  'Rodin 3D',
]);

const VIDEO_MODEL_SET = new Set<string>(defineModelCatalog(['nodes', 'assistant'], 'video', nodeModelCatalog('video'), (option) => ({
  tasks: option.label === 'Wan I2V' ? ['image-to-video'] : ['text-to-video', 'image-to-video'],
  inputs: { prompt: true, image: option.label === 'Wan I2V' ? 'required' as const : 'optional' as const },
  verification: option.label.startsWith('VEO Studio') ? 'live-output-verified' : 'not-verified',
  ...(option.label.startsWith('VEO Studio') ? { evidence: { checkedAt: '2026-11-07', entryPoint: 'project-hub' as const, source: 'future-improve/pipeline-feature-audit.md', artifactChecks: ['decoded 1080p video', 'audio/video stream validation', 'save and reopen'] } } : {}),
  availability: { kind: 'provider-configuration' as const, providerSetting: option.provider },
})).map((option) => option.label));

const MUSIC_MODEL_SET = new Set<string>(defineModelCatalog(['nodes', 'sound-workspace', 'assistant'], 'music', nodeModelCatalog('music'), () => ({
  tasks: ['video-to-music'], inputs: { prompt: true, video: 'required' },
  availability: { kind: 'provider-configuration', providerSetting: 'sonilo' },
})).map((option) => option.label));

const SFX_MODEL_SET = new Set<string>(defineModelCatalog(['nodes', 'sound-workspace', 'assistant'], 'sound', nodeModelCatalog('sfx'), () => ({
  tasks: ['video-to-sfx'], inputs: { prompt: true, video: 'required' },
  availability: { kind: 'provider-configuration', providerSetting: 'sonilo' },
})).map((option) => option.label));

defineModelCatalog('nodes', 'text', [
  { id: 'gemini-3-pro-replicate', label: 'Gemini 3 Pro (Replicate)', provider: 'replicate' },
  { id: 'codex', label: 'Codex CLI (signed in)', provider: 'codex' },
  { id: 'gpt-5-nano', label: 'GPT-5 Nano (Replicate)', provider: 'replicate' },
], (option) => ({
  tasks: ['text-generation'],
  inputs: { prompt: true },
  verification: option.id === 'codex' ? 'live-output-verified' : 'not-verified',
  availability: option.id === 'codex'
    ? { kind: 'local-setup', providerSetting: 'codex' }
    : { kind: 'provider-configuration', providerSetting: 'replicate' },
  notes: option.id === 'codex' ? 'Uses the selected signed-in Codex text route.' : 'Provider route is checked immediately before submission.',
}));

const UPSCALE_IMAGE_SET = new Set<string>(nodeModelLabels('image-upscale'));

const UPSCALE_VIDEO_SET = new Set<string>(nodeModelLabels('video-upscale'));

const IMAGE_OUTPUT_TYPES = new Set<NodeKind>([
  'imageInput',
  'model',
  'sampler',
  'filter',
  'chroma',
  'blend',
  'sketch',
  'openpose',
  'upscale',
]);

type PipelineTarget = {
  nodeId: string;
  kind: 'image' | 'video' | 'audio' | 'text';
  prompt: string;
  model: string;
  imageInput?: string | null;
  secondaryInput?: string | null;
  params?: Record<string, any>;
  task?: 'generate' | 'upscale' | 'filter' | 'chroma' | 'blend' | 'sketch' | 'openpose' | 'llm' | 'depth' | 'faceRestore' | 'bgRemove' | 'rife' | 'music' | 'sfx';
};

type EvaluatedOutput = {
  kind: 'image' | 'video' | 'audio' | 'text';
  item?: MediaItem;
  text?: string;
  sourceType?: NodeKind;
};

const NodeWorkspaceContent: React.FC<NodeWorkspaceProps> = ({
  nodeGraph,
  onNodeGraphChange,
  sameProjectStillOpen,
  onAddGeneratedMedia,
  onRunningChange,
  onUpdateMediaItem,
  apiKeyReady,
  mediaItems = [],
  references = [],
  shotPrompts = [],
  onUpdateShotPrompts,
  recentProjects = [],
  currentProjectName,
  currentProjectPath,
}) => {
  const [nodes, setNodes, onNodesChange] = useNodesState(migrateNodeModels((nodeGraph?.nodes ?? initialNodes) as Node<NodeData>[]));
  // Pictures and clips each node made in this session, also nodes in the middle of a chain (their output is not in the media bin).
  const [sessionResults, setSessionResults] = useState<Record<string, MediaItem>>({});
  const [sendingNodeId, setSendingNodeId] = useState<string | null>(null);
  const shotPromptsRef = useRef(shotPrompts);
  shotPromptsRef.current = shotPrompts;
  // `apiKeyReady` is intentionally not treated as proof that every node route
  // is configured. Each provider adapter performs its own preflight before a
  // request, so mixed graphs can still complete local branches truthfully.
  const [edges, setEdges, onEdgesChange] = useEdgesState((nodeGraph?.edges ?? initialEdges) as Edge[]);
  const [viewport, setViewportState] = useState<NodeGraphViewport>({ x: -120, y: -40, zoom: 0.9 });
  const [runStatus, setRunStatus] = useState<string | null>(null);
  // What a run skipped on purpose (an empty Image In on a Video node), by the node that skipped it; shown in the node's run trace (APP-900).
  const emptyInputNotesRef = useRef<Map<string, string>>(new Map());
  const [isRunning, setIsRunning] = useState(false);
  useEffect(() => { onRunningChange?.(isRunning); }, [isRunning]);
  const [runResults, setRunResults] = useState<MediaItem[]>([]);
  const [runTextResults, setRunTextResults] = useState<Array<{ id: string; model: string; text: string }>>([]);
  const [librarySearch, setLibrarySearch] = useState('');
  const [paletteSearch, setPaletteSearch] = useState('');
  const [activePaletteGroup, setActivePaletteGroup] = useState<PaletteGroupId | 'all'>('all');
  const [executionMode, setExecutionMode] = useState<ExecutionMode>(nodeGraph?.executionMode || 'hybrid');
  const [safetyMode, setSafetyMode] = useState<SafetyMode>(nodeGraph?.safetyMode || 'review');
  const [reviewedGraphFingerprint, setReviewedGraphFingerprint] = useState<string | null>(null);
  const [runTrace, setRunTrace] = useState<RunTraceEntry[]>([]);
  const [jobs, setJobs] = useState<NodeJobRecord[]>(() => recoverInterruptedNodeJobs(normalizeNodeJobs(nodeGraph?.jobs)));
  const [finishFormat, setFinishFormat] = useState<'portrait' | 'landscape'>('portrait');
  const [finishSlotMode, setFinishSlotMode] = useState<'source' | '8s'>('source');
  const [selectedImageNodeId, setSelectedImageNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const flowWrapperRef = useRef<HTMLDivElement>(null);
  const nodeIdRef = useRef(2);
  const grainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const unsavedGraphRef = useRef<{ from: unknown; emit: () => void } | null>(null);
  const latestGraphRef = useRef<unknown>(nodeGraph);
  latestGraphRef.current = nodeGraph;
  const stillOpenRef = useRef(sameProjectStillOpen);
  stillOpenRef.current = sameProjectStillOpen;
  const lastEmittedGraphRef = useRef<string | null>(null);
  const cancelRequestedRef = useRef(false);
  const startedInRef = useRef(projectSerial());
  const runStopped = () => cancelRequestedRef.current || projectSerial() !== startedInRef.current;
  const keepResultRef = useRef<((nodeId: string, item: MediaItem) => void) | null>(null);
  const pendingRetryOfRef = useRef<string | null>(null);
  const { setViewport, getViewport, fitView } = useReactFlow();

  const { assets: libraryAssets, isLoading: libraryLoading, error: libraryError } = useLibraryAssets({
    currentProjectName,
    currentProjectPath,
    mediaItems,
    references,
    shotPrompts,
    recentProjects,
  });

  useEffect(() => {
    const bridge = window.electron?.nodes;
    if (!bridge) return;
    bridge.onFinishProgress((progress) => {
      setJobs((prev) => {
        const current = prev.find((job) => job.id === progress.jobId);
        if (!current) return prev;
        return updateNodeJob(prev, progress.jobId, {
          status: progress.stage === 'complete' ? 'completed' : 'running',
          steps: current.steps.map((step) => ({ ...step, status: progress.stage === 'complete' ? 'completed' : 'running', detail: `${progress.stage} · ${progress.percent}% · ${progress.completed}/${progress.total}` })),
        });
      });
    });
    return () => bridge.removeFinishProgressListener();
  }, []);

  const buildNodeData = useCallback((type: NodeKind | undefined, data?: NodeData): NodeData => {
    let defaults: NodeData = { label: 'Node' };
    switch (type) {
      case 'prompt':
        defaults = { label: 'Prompt', value: '' };
        break;
      case 'camera':
        defaults = { label: 'Camera', params: { movementId: '', movement2Id: '', lensId: '', shotTypeId: '' } };
        break;
      case 'imageInput':
        defaults = { label: 'Image In', value: '' };
        break;
      case 'model':
        defaults = {
          label: 'Model',
          selected: 'imagen',
          params: {
            aspectRatio: '16:9',
            aspectRatioMode: 'preset',
            customAspectRatio: '',
            loraUrl: '',
            loraScale: 0.75,
          },
        };
        break;
      case 'sampler':
        defaults = { label: 'Sampler', selected: 'Standard' };
        break;
      case 'output':
        defaults = { label: 'Output' };
        break;
      case 'video':
        defaults = { label: 'Video', selected: 'veo-3.1-fast', params: { aspectRatio: '16:9', aspectRatioMode: 'preset', customAspectRatio: '' } };
        break;
      case 'music':
        defaults = { label: 'Music', selected: 'sonilo-video-to-music', value: '' };
        break;
      case 'sfx':
        defaults = { label: 'SFX', selected: 'sonilo-video-to-sfx', value: '' };
        break;
      case 'upscale':
        defaults = { label: 'Upscale', selected: 'crystal-upscaler', params: { scale: 4, resolution: '' } };
        break;
      case 'filter':
        defaults = {
          label: 'Filter',
          params: {
            brightness: 100,
            contrast: 100,
            saturate: 100,
            hueRotate: 0,
            blur: 0,
            grain: 0,
            halation: 0,
            bloom: 0,
            vignette: 0,
            lut: 'none',
            lutIntensity: 100,
            lutName: '',
            lutText: '',
          },
        };
        break;
      case 'chroma':
        defaults = { label: 'Chroma Key', params: { keyColor: '#00ff00', tolerance: 0.25 } };
        break;
      case 'blend':
        defaults = { label: 'Composite', params: { mode: 'normal', opacity: 0.8 } };
        break;
      case 'sketch':
        defaults = { label: 'Sketch', params: { strength: 1 } };
        break;
      case 'openpose':
        defaults = { label: 'OpenPose', params: { includeFace: true, includeHands: true } };
        break;
      case 'depth':
        defaults = { label: 'Depth Map', params: { model: 'dpt' } };
        break;
      case 'faceRestore':
        defaults = { label: 'Face Restore', params: { model: 'gfpgan' } };
        break;
      case 'bgRemove':
        defaults = { label: 'Background Remove' };
        break;
      case 'rife':
        defaults = { label: 'RIFE Interpolate' };
        break;
      case 'llm':
        defaults = { label: 'LLM', value: '', params: { systemPrompt: '', model: 'gemini-3-pro-replicate' } };
        break;
      default:
        break;
    }
    const merged = { ...defaults, ...data };
    // Saved graphs, graph files and templates may still name a model by its label.
    if (typeof merged.selected === 'string') merged.selected = storedNodeSelection(type, merged.selected);
    return merged;
  }, []);

  const getNextNodeId = useCallback((type: NodeKind) => {
    const nextId = nodeIdRef.current + 1;
    nodeIdRef.current = nextId;
    return `${type}-${nextId}`;
  }, []);

  const createNodeInstance = useCallback((type: NodeKind, position: { x: number; y: number }, data?: NodeData): Node<NodeData> => {
    return {
      id: getNextNodeId(type),
      type,
      position,
      data: buildNodeData(type, data),
    };
  }, [buildNodeData, getNextNodeId]);

  const handleNodeDataChange = useCallback((nodeId: string, updates: Partial<NodeData>) => {
    setNodes((prev) =>
      prev.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, ...updates } } : node
      )
    );
  }, [setNodes]);

  const setNodePreview = useCallback((nodeId: string, item?: MediaItem | null) => {
    setNodes((prev) =>
      prev.map((node) => {
        if (node.id !== nodeId) return node;
        const params = node.data.params || {};
        return {
          ...node,
          data: {
            ...node.data,
            params: {
              ...params,
              previewUrl: item?.url || '',
              previewType: item?.type || '',
            },
          },
        };
      })
    );
  }, [setNodes]);

  const attachNodeHandlers = useCallback((nodeList: Node<NodeData>[]) => {
    return nodeList.map((node) => ({
      ...node,
      data: {
        ...buildNodeData(node.type as NodeKind | undefined, node.data),
        onChange: (updates: Partial<NodeData>) => handleNodeDataChange(node.id, updates),
      },
    }));
  }, [buildNodeData, handleNodeDataChange]);

  useEffect(() => {
    const graphNodes = nodeGraph?.nodes ?? initialNodes;
    const graphEdges = nodeGraph?.edges ?? initialEdges;
    const graphViewport = nodeGraph?.viewport;
    const nextExecutionMode = nodeGraph?.executionMode || 'hybrid';
    const nextSafetyMode = nodeGraph?.safetyMode || 'review';
    const serialized = JSON.stringify({ nodes: graphNodes, edges: graphEdges, viewport: graphViewport, executionMode: nextExecutionMode, safetyMode: nextSafetyMode, jobs: nodeGraph?.jobs || [] });
    if (serialized === lastEmittedGraphRef.current) return;

    setNodes(attachNodeHandlers(graphNodes as Node<NodeData>[]));
    setEdges(graphEdges as Edge[]);
    setExecutionMode(nextExecutionMode);
    setSafetyMode(nextSafetyMode);
    setReviewedGraphFingerprint(null);
    if (graphViewport) {
      setViewport(graphViewport);
      setViewportState(graphViewport);
    } else {
      setViewportState({ x: 0, y: 0, zoom: 1 });
    }
  }, [nodeGraph, attachNodeHandlers, setEdges, setNodes, setViewport]);

  useEffect(() => {
    const maxId = nodes.reduce((max, node) => {
      const match = node.id.match(/-(\d+)$/);
      if (!match) return max;
      return Math.max(max, Number(match[1]));
    }, 1);
    nodeIdRef.current = maxId;
  }, [nodes]);

  useEffect(() => {
    if (selectedNodeId && !nodes.some((node) => node.id === selectedNodeId)) {
      setSelectedNodeId(null);
    }
  }, [nodes, selectedNodeId]);

  // Restore node thumbnails from linked media items (e.g. background results completed while on another page; APP-1319).
  useEffect(() => {
    setNodes((prev) => {
      let changed = false;
      const next = prev.map((node) => {
        const linkedId = node.data.resultMediaId;
        if (!linkedId || node.data.params?.previewUrl) return node;
        const item = mediaItems.find((entry) => entry.id === linkedId);
        if (!item?.url) return node;
        changed = true;
        return {
          ...node,
          data: {
            ...node.data,
            params: { ...(node.data.params || {}), previewUrl: item.url, previewType: item.type },
          },
        };
      });
      return changed ? next : prev;
    });
  }, [mediaItems, nodes.length, setNodes]);

  // A deleted node's result must not pass to a later node that gets the same id.
  useEffect(() => {
    setSessionResults((prev) => {
      const gone = Object.keys(prev).filter((id) => !nodes.some((node) => node.id === id));
      if (gone.length === 0) return prev;
      return Object.fromEntries(Object.entries(prev).filter(([id]) => !gone.includes(id)));
    });
  }, [nodes]);

  const buildGraphState = useCallback((currentNodes: Node<NodeData>[], currentEdges: Edge[], nextViewport: NodeGraphViewport) => {
    return {
      nodes: currentNodes.map((node) => {
        const { previewUrl, previewType, ...params } = node.data.params || {};
        return {
          id: node.id,
          type: node.type,
          position: node.position,
          data: {
            label: node.data.label,
            value: node.data.value,
            selected: node.data.selected,
            options: node.data.options,
            params,
            ...(node.data.resultMediaId ? { resultMediaId: node.data.resultMediaId } : {}),
          },
        };
      }),
      edges: currentEdges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle,
        targetHandle: edge.targetHandle,
        animated: edge.animated,
        type: edge.type,
      })),
      viewport: nextViewport,
      executionMode,
      safetyMode,
      jobs,
    } as NodeGraphState;
  }, [executionMode, safetyMode, jobs]);

  useEffect(() => {
    if (!onNodeGraphChange) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    const emit = () => {
      unsavedGraphRef.current = null;
      const graph = buildGraphState(nodes, edges, viewport);
      lastEmittedGraphRef.current = JSON.stringify(graph);
      onNodeGraphChange(graph);
    };
    // Remembered with the graph it was made from: after another project's graph has arrived it must not be written.
    unsavedGraphRef.current = { from: latestGraphRef.current, emit };
    saveTimerRef.current = window.setTimeout(emit, 300);
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [nodes, edges, viewport, executionMode, safetyMode, jobs, onNodeGraphChange, buildGraphState]);

  // Leaving the page inside the short save delay must not lose the last change (APP-1314).
  useEffect(() => () => {
    const pending = unsavedGraphRef.current;
    // The page is keyed by project: a switch closes it before it ever sees the new project, so the app is asked.
    if (pending && pending.from === latestGraphRef.current && stillOpenRef.current?.() !== false) pending.emit();
  }, []);

  // A connection must fit the types of the two ports (a clip cannot go into a prompt input); a second connection into one input replaces nothing, it is refused.
  const connectionProblem = useCallback((params: { source: string | null; target: string | null; targetHandle?: string | null }): string | null => {
    const source = nodes.find((node) => node.id === params.source);
    const target = nodes.find((node) => node.id === params.target);
    if (!source || !target) return null;
    if (source.id === target.id) return 'A node cannot be connected to itself.';
    const check = checkConnection(source.type ?? '', target.type ?? '', params.targetHandle);
    if (!check.ok) return check.reason ?? 'These ports do not fit.';
    if (edges.some((edge) => edge.target === target.id && edge.targetHandle === params.targetHandle)) return 'This input already has a connection. Remove it first.';
    return null;
  }, [edges, nodes]);
  const isValidConnection = useCallback((connection: Connection | Edge) => connectionProblem(connection) === null, [connectionProblem]);

  const onConnect = useCallback((params: Connection) => {
    const problem = connectionProblem(params);
    if (problem) { setRunStatus(`Not connected: ${problem}`); return; }
    setEdges((eds) => addEdge({ ...params, animated: true }, eds));
  }, [connectionProblem, setEdges]);

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const handleNodeClick = useCallback((_event: React.MouseEvent, node: Node<NodeData>) => {
    setSelectedNodeId(node.id);
    if (node.type === 'imageInput') {
      setSelectedImageNodeId(node.id);
    }
  }, []);

  const handleAddNodeFromPalette = useCallback((nodeType: NodeKind) => {
    const currentViewport = getViewport();
    const position = {
      x: Math.round((220 - currentViewport.x) / currentViewport.zoom),
      y: Math.round((160 - currentViewport.y) / currentViewport.zoom),
    };
    const [nodeWithHandlers] = attachNodeHandlers([createNodeInstance(nodeType, position)]);
    setNodes((prev) => prev.concat(nodeWithHandlers));
    setSelectedNodeId(nodeWithHandlers.id);
    if (nodeType === 'imageInput') {
      setSelectedImageNodeId(nodeWithHandlers.id);
    }
  }, [attachNodeHandlers, createNodeInstance, getViewport, setNodes]);

  const onDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    const flowBounds = flowWrapperRef.current?.getBoundingClientRect();
    const nodeType = event.dataTransfer.getData('application/reactflow') as NodeKind;
    if (!nodeType || !flowBounds) return;

    const position = {
      x: event.clientX - flowBounds.left,
      y: event.clientY - flowBounds.top,
    };

    const [nodeWithHandlers] = attachNodeHandlers([createNodeInstance(nodeType, position)]);
    setNodes((nds) => nds.concat(nodeWithHandlers));
    setSelectedNodeId(nodeWithHandlers.id);
    if (nodeType === 'imageInput') {
      setSelectedImageNodeId(nodeWithHandlers.id);
    }
  }, [attachNodeHandlers, createNodeInstance, setNodes]);

  const handleLibrarySelect = useCallback((asset: LibraryAsset) => {
    if (!asset.url) return;
    if (!selectedImageNodeId) {
      setRunStatus('Select an Image In node to apply the library asset.');
      return;
    }
    handleNodeDataChange(selectedImageNodeId, { value: asset.url });
    setRunStatus(`Linked ${asset.name} to ${selectedImageNodeId}.`);
  }, [handleNodeDataChange, selectedImageNodeId]);

  const handleMoveEnd = useCallback(() => {
    setViewportState(getViewport());
  }, [getViewport]);

  const handleDeleteSelectedNode = useCallback(() => {
    if (!selectedNodeId) return;
    setEdges((prev) => prev.filter((edge) => edge.source !== selectedNodeId && edge.target !== selectedNodeId));
    setNodes((prev) => prev.filter((node) => node.id !== selectedNodeId));
    if (selectedImageNodeId === selectedNodeId) {
      setSelectedImageNodeId(null);
    }
    setSelectedNodeId(null);
  }, [selectedImageNodeId, selectedNodeId, setEdges, setNodes]);

  const handleDuplicateSelectedNode = useCallback(() => {
    if (!selectedNodeId) return;
    let nextSelectedId: string | null = null;
    let nextImageInputId: string | null = null;
    setNodes((prev) => {
      const original = prev.find((node) => node.id === selectedNodeId);
      if (!original) return prev;
      const clone = createNodeInstance(
        original.type as NodeKind,
        { x: original.position.x + 60, y: original.position.y + 60 },
        { ...original.data, resultMediaId: undefined }
      );
      const [nodeWithHandlers] = attachNodeHandlers([clone]);
      nextSelectedId = nodeWithHandlers.id;
      if (nodeWithHandlers.type === 'imageInput') {
        nextImageInputId = nodeWithHandlers.id;
      }
      return prev.concat(nodeWithHandlers);
    });
    if (nextSelectedId) {
      setSelectedNodeId(nextSelectedId);
    }
    if (nextImageInputId) {
      setSelectedImageNodeId(nextImageInputId);
    }
  }, [attachNodeHandlers, createNodeInstance, selectedNodeId, setNodes]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;
      if (isTyping) return;
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (!selectedNodeId) return;
        event.preventDefault();
        handleDeleteSelectedNode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDeleteSelectedNode, selectedNodeId]);

  const isVideoAsset = useCallback((value: string) => {
    const lower = value.toLowerCase();
    if (lower.startsWith('data:video')) return true;
    return ['.mp4', '.mov', '.webm', '.mkv'].some((ext) => lower.includes(ext));
  }, []);

  const filteredLibraryAssets = useMemo(() => {
    const term = librarySearch.trim().toLowerCase();
    return libraryAssets.filter((asset) => {
      if (!asset.url) return false;
      if (asset.kind === 'audio') return false;
      if (!term) return true;
      return (
        asset.name.toLowerCase().includes(term) ||
        asset.projectName.toLowerCase().includes(term) ||
        (asset.detail || '').toLowerCase().includes(term)
      );
    });
  }, [libraryAssets, librarySearch]);

  const filteredPalette = useMemo(() => {
    const term = paletteSearch.trim().toLowerCase();
    return paletteItems.filter((item) => {
      const matchesGroup = activePaletteGroup === 'all' || item.group === activePaletteGroup;
      const matchesTerm = !term
        || item.label.toLowerCase().includes(term)
        || item.description.toLowerCase().includes(term)
        || item.portLabel.toLowerCase().includes(term);
      return matchesGroup && matchesTerm;
    });
  }, [activePaletteGroup, paletteSearch]);

  const paletteCounts = useMemo(() => {
    return paletteItems.reduce((counts, item) => {
      counts[item.group] = (counts[item.group] || 0) + 1;
      return counts;
    }, {} as Record<PaletteGroupId, number>);
  }, []);

  const handleInsertQuickTemplate = useCallback((templateId: string) => {
    const currentViewport = getViewport();
    const startX = Math.round((220 - currentViewport.x) / currentViewport.zoom);
    const startY = Math.round((120 - currentViewport.y) / currentViewport.zoom);
    const created: Node<NodeData>[] = [];
    const nextEdges: Edge[] = [];
    const pristineStarter = nodes.length === initialNodes.length && nodes.every(node => {
      const initial = initialNodes.find(candidate => candidate.id === node.id && candidate.type === node.type);
      if (!initial) return false;
      const expected = buildNodeData(initial.type as NodeKind, initial.data);
      const comparable = (data: NodeData) => JSON.stringify([
        data.label, data.value, data.selected, data.options,
        Object.entries(data.params || {}).sort(([a], [b]) => a.localeCompare(b)),
      ]);
      return comparable(node.data) === comparable(expected);
    }) && edges.length === initialEdges.length && initialEdges.every(initial => edges.some(edge => edge.source === initial.source && edge.target === initial.target && edge.sourceHandle === initial.sourceHandle && edge.targetHandle === initial.targetHandle));

    if (templateId === 'capability-audit' || templateId === 'ugc-local-finish') {
      if (!pristineStarter) {
        setRunStatus('Open a separate test project with an empty starter graph before inserting the capability check. Existing work was preserved.');
        return;
      }
      const image = mediaItems.find(item => item.type === 'image' && item.prompt === UGC_PRESENTER_PROMPT);
      const video = mediaItems.find(item => item.type === 'video' && item.prompt?.startsWith('Scene 01 of a fictional Sanstan'));
      if (!image?.url || (templateId === 'capability-audit' && !video?.url)) { setRunStatus('Generate the UGC presenter and first video scene before inserting this check.'); return; }
      const audit = templateId === 'ugc-local-finish' ? buildLocalUgcFinish(image.url) : buildNodeCapabilityAudit(image.url, video!.url);
      setNodes(attachNodeHandlers(audit.nodes as Node<NodeData>[]));
      setEdges(audit.edges);
      setSelectedNodeId(audit.nodes[0].id);
      setSelectedImageNodeId(audit.nodes[0].id);
      setExecutionMode(templateId === 'ugc-local-finish' ? 'local' : 'hybrid');
      setRunStatus(templateId === 'ugc-local-finish' ? 'Local finishing graph ready. Uses existing images without provider calls.' : 'Capability graph inserted. Local outputs should render; unconfigured providers should report clear errors.');
      return;
    }

    const add = (type: NodeKind, dx: number, dy: number, data?: NodeData) => {
      const node = createNodeInstance(type, { x: startX + dx, y: startY + dy }, data);
      created.push(node);
      return node;
    };
    const link = (source: Node<NodeData>, sourceHandle: string, target: Node<NodeData>, targetHandle: string) => {
      nextEdges.push({
        id: `e-${source.id}-${target.id}-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        source: source.id,
        sourceHandle,
        target: target.id,
        targetHandle,
        animated: true,
      });
    };

    if (templateId === 'text-image') {
      const prompt = add('prompt', 0, 0);
      const model = add('model', 360, 0);
      const output = add('output', 720, 0);
      link(prompt, 'prompt', model, 'prompt');
      link(model, 'model', output, 'image');
    }

    if (templateId === 'ugc-demo') {
      const brief = add('prompt', 0, 0, { label: 'Presenter reference brief', value: UGC_PRESENTER_PROMPT });
      const presenter = add('model', 360, 0, { label: 'Consistent presenter', selected: 'VEO Studio Image', params: { aspectRatio: '9:16', aspectRatioMode: 'preset' } });
      const output = add('output', 720, 0, { label: 'Presenter reference output' });
      link(brief, 'prompt', presenter, 'prompt');
      link(presenter, 'model', output, 'image');
      const reviewBrief = add('prompt', 0, -350, { label: 'English demo script', value: `Review this fictional community-app UGC ad for English clarity, timing (15 scenes of 8 seconds) and unsupported claims. Do not invent real product availability. Return a concise review.\n${UGC_DEMO_LINES.map((line, index) => `${index + 1}. ${line}`).join('\n')}` });
      const review = add('llm', 360, -350, { label: 'Codex script review', params: { model: 'codex' } });
      link(reviewBrief, 'prompt', review, 'prompt');
      UGC_DEMO_LINES.forEach((_, index) => {
        const prompt = add('prompt', 720, 350 + index * 330, { label: `Scene ${String(index + 1).padStart(2, '0')} dialogue`, value: ugcScenePrompt(index) });
        const video = add('video', 1080, 350 + index * 330, { label: `Sanstan scene ${String(index + 1).padStart(2, '0')}`, selected: 'VEO Studio Video (8s)', params: { aspectRatio: '9:16', aspectRatioMode: 'preset' } });
        link(prompt, 'prompt', video, 'prompt');
        link(presenter, 'model', video, 'image');
      });
    }

    if (templateId === 'image-video') {
      const prompt = add('prompt', 0, 0);
      const image = add('imageInput', 0, 240);
      const video = add('video', 420, 120);
      link(prompt, 'prompt', video, 'prompt');
      link(image, 'image', video, 'image');
    }

    if (templateId === 'image-polish') {
      const image = add('imageInput', 0, 0);
      const filter = add('filter', 360, 0);
      const upscale = add('upscale', 720, 0);
      const output = add('output', 1080, 0);
      link(image, 'image', filter, 'image');
      link(filter, 'filtered', upscale, 'image');
      link(upscale, 'upscaled', output, 'image');
    }

    if (templateId === 'agent-concept') {
      const brief = add('prompt', 0, 0, {
        label: 'Creative Brief',
        value: 'Create a cinematic concept frame for a tense AI film scene with precise lens, lighting, character, and mood notes.',
      });
      const agent = add('llm', 360, 0, {
        label: 'Prompt Agent',
        params: {
          model: 'gemini-3-pro-replicate',
          systemPrompt: 'Rewrite the brief as one production-ready visual generation prompt. Include lens, lighting, composition, mood, and constraints.',
        },
      });
      const expandedPrompt = add('prompt', 720, 0, { label: 'Expanded Prompt', value: '' });
      const model = add('model', 1080, 0, {
        label: 'Image Model',
        selected: 'Gemini 3 Pro',
        params: {
          aspectRatio: '16:9',
          aspectRatioMode: 'preset',
          customAspectRatio: '',
          loraUrl: '',
          loraScale: 0.75,
        },
      });
      const output = add('output', 1440, 0);
      link(brief, 'prompt', agent, 'prompt');
      link(agent, 'text', expandedPrompt, 'text');
      link(expandedPrompt, 'prompt', model, 'prompt');
      link(model, 'model', output, 'image');
    }

    if (templateId === 'vfx-matte') {
      const image = add('imageInput', 0, 0, { label: 'Plate In' });
      const cutout = add('bgRemove', 360, 0, { label: 'Subject Cutout' });
      const filter = add('filter', 720, 0, {
        label: 'Look Match',
        params: {
          brightness: 104,
          contrast: 112,
          saturate: 94,
          hueRotate: 0,
          blur: 0,
          grain: 22,
          halation: 18,
          bloom: 10,
          vignette: 18,
          lut: 'kodak-2383',
          lutIntensity: 70,
          lutName: '',
          lutText: '',
        },
      });
      const upscale = add('upscale', 1080, 0, { label: 'Plate Upscale', selected: 'Crystal Upscaler', params: { scale: 2, resolution: '' } });
      const output = add('output', 1440, 0, { label: 'VFX Plate Out' });
      link(image, 'image', cutout, 'image');
      link(cutout, 'cutout', filter, 'image');
      link(filter, 'filtered', upscale, 'image');
      link(upscale, 'upscaled', output, 'image');
    }

    if (templateId === 'two-plate-comp') {
      const base = add('imageInput', 0, 0, { label: 'Base Plate' });
      const overlay = add('imageInput', 0, 220, { label: 'Overlay Plate' });
      const blend = add('blend', 380, 110, { label: 'Merge A/B', params: { mode: 'screen', opacity: 0.72 } });
      const filter = add('filter', 760, 110, {
        label: 'Final Look',
        params: {
          brightness: 100,
          contrast: 108,
          saturate: 105,
          hueRotate: 0,
          blur: 0,
          grain: 15,
          halation: 10,
          bloom: 16,
          vignette: 12,
          lut: 'none',
          lutIntensity: 100,
          lutName: '',
          lutText: '',
        },
      });
      const output = add('output', 1140, 110, { label: 'Composite Out' });
      link(base, 'image', blend, 'base');
      link(overlay, 'image', blend, 'overlay');
      link(blend, 'composited', filter, 'image');
      link(filter, 'filtered', output, 'image');
    }

    if (templateId === 'video-polish') {
      const video = add('imageInput', 0, 0, { label: 'Video In' });
      const interpolate = add('rife', 360, 0, { label: 'Motion Smooth' });
      const upscale = add('upscale', 720, 0, {
        label: 'Video Upscale',
        selected: 'Crystal Video Upscaler',
        params: { scale: 2, resolution: '1080p' },
      });
      link(video, 'image', interpolate, 'video');
      link(interpolate, 'video', upscale, 'image');
    }

    if (templateId === 'video-soundtrack') {
      const video = add('imageInput', 0, 0, { label: 'Rendered Cut' });
      const music = add('music', 360, 0, { label: 'Music' });
      link(video, 'image', music, 'video');
    }

    if (templateId === 'video-sfx') {
      const video = add('imageInput', 0, 0, { label: 'Rendered Cut' });
      const sfx = add('sfx', 360, 0, { label: 'SFX' });
      link(video, 'image', sfx, 'video');
    }

    if (created.length === 0) return;
    const withHandlers = attachNodeHandlers(created);
    setNodes((prev) => pristineStarter ? withHandlers : prev.concat(withHandlers));
    setEdges((prev) => pristineStarter ? nextEdges : prev.concat(nextEdges));
    setSelectedNodeId(withHandlers[0]?.id || null);
    if (withHandlers.some((node) => node.type === 'imageInput')) {
      const firstImageNode = withHandlers.find((node) => node.type === 'imageInput');
      if (firstImageNode) setSelectedImageNodeId(firstImageNode.id);
    }
    const template = quickTemplateOptions.find((item) => item.id === templateId);
    if (template?.backend === 'Local') setExecutionMode('local');
    if (template?.backend === 'Cloud') setExecutionMode('cloud');
    if (template?.backend === 'Hybrid') setExecutionMode('hybrid');
    setRunStatus(`Template inserted: ${template?.label || templateId}`);
  }, [attachNodeHandlers, createNodeInstance, getViewport, setEdges, setExecutionMode, setNodes, nodes, edges, mediaItems, buildNodeData]);

  const validation = useMemo(() => {
    const errors: string[] = [];
    const pipelines: PipelineTarget[] = [];
    const nodeMap = new Map(nodes.map((node) => [node.id, node]));
    const incoming = new Map<string, string[]>();

    edges.forEach((edge) => {
      if (!edge.target) return;
      const list = incoming.get(edge.target) || [];
      list.push(edge.source);
      incoming.set(edge.target, list);
    });

    const findUpstreamNode = (startId: string, type: NodeKind): Node<NodeData> | null => {
      const queue = [startId];
      const visited = new Set<string>();
      while (queue.length > 0) {
        const current = queue.shift();
        if (!current) continue;
        const sources = incoming.get(current) || [];
        for (const sourceId of sources) {
          if (visited.has(sourceId)) continue;
          visited.add(sourceId);
          const node = nodeMap.get(sourceId);
          if (node?.type === type) return node;
          queue.push(sourceId);
        }
      }
      return null;
    };

    const findUpstreamNodes = (startId: string, type: NodeKind): Node<NodeData>[] => {
      const queue = [startId];
      const visited = new Set<string>();
      const matches: Node<NodeData>[] = [];
      while (queue.length > 0) {
        const current = queue.shift();
        if (!current) continue;
        const sources = incoming.get(current) || [];
        for (const sourceId of sources) {
          if (visited.has(sourceId)) continue;
          visited.add(sourceId);
          const node = nodeMap.get(sourceId);
          if (node?.type === type) {
            matches.push(node);
          } else {
            queue.push(sourceId);
          }
        }
      }
      return matches;
    };

    const findHandleSource = (targetId: string, targetHandle: string) => {
      const edge = edges.find((edgeItem) => edgeItem.target === targetId && edgeItem.targetHandle === targetHandle);
      if (!edge) return null;
      const source = nodeMap.get(edge.source);
      return source || null;
    };

    const hasHandleConnection = (targetId: string, targetHandle: string) => {
      return edges.some((edgeItem) => edgeItem.target === targetId && edgeItem.targetHandle === targetHandle);
    };

    const addError = (message: string) => {
      if (errors.includes(message)) return;
      errors.push(message);
    };

    const outputNodes = nodes.filter((node) =>
      node.type === 'output'
      || node.type === 'video'
      || node.type === 'upscale'
      || node.type === 'filter'
      || node.type === 'chroma'
      || node.type === 'blend'
      || node.type === 'sketch'
      || node.type === 'openpose'
      || node.type === 'depth'
      || node.type === 'faceRestore'
      || node.type === 'bgRemove'
      || node.type === 'rife'
      || node.type === 'music'
      || node.type === 'sfx'
      || node.type === 'llm'
    );
    if (outputNodes.length === 0) {
      addError('Add an Output, Video, or Upscale node to run.');
      return { pipelines, errors };
    }

    outputNodes.forEach((node) => {
      const isSink = !edges.some((edgeItem) => edgeItem.source === node.id);

      if (node.type === 'output') {
        const hasImageInput = hasHandleConnection(node.id, 'image');
        const directImageSource = findHandleSource(node.id, 'image');
        const promptNode = findUpstreamNode(node.id, 'prompt');
        const modelNode = findUpstreamNode(node.id, 'model');
        if (directImageSource?.type === 'imageInput' && !directImageSource.data.value?.trim()) {
          addError(`Output ${node.id} image input is empty.`);
        }
        if (!hasImageInput || modelNode) {
          const promptValue = promptNode?.data.value?.trim() || '';
          const modelLabel = nodeModelLabel(modelNode?.data.selected);

          if (!promptValue) {
            addError(`Output ${node.id} needs a prompt node or an image input.`);
          }
          if (!modelLabel) {
            addError(`Output ${node.id} needs a model selection.`);
          } else if (!IMAGE_MODEL_SET.has(modelLabel) && !findEndpointNodeModel('model', modelLabel)) {
            addError(`Output ${node.id} uses an unsupported model (${modelLabel}).`);
          }
        }

        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'image',
            prompt: '',
            model: 'Output',
            task: 'generate',
          });
        }
      }

      if (node.type === 'video') {
        const promptNode = findUpstreamNode(node.id, 'prompt');
        const promptValue = promptNode?.data.value?.trim() || '';
        const modelLabel = nodeModelLabel(node.data.selected);
        const imageSource = findHandleSource(node.id, 'image');
        const hasImageInput = Boolean(imageSource);
        const imageValue = imageSource?.data.value?.trim() || '';

        if (!promptValue) {
          addError(`Video ${node.id} needs a prompt node.`);
        }
        if (!modelLabel) {
          addError(`Video ${node.id} needs a model selection.`);
        } else if (!VIDEO_MODEL_SET.has(modelLabel) && !findEndpointNodeModel('video', modelLabel)) {
          addError(`Video ${node.id} uses an unsupported model (${modelLabel}).`);
        }
        if (hasImageInput && findEndpointNodeModel('video', modelLabel) && !endpointFrames(modelLabel).start) {
          addError(`Video ${node.id}: this endpoint model takes no picture. Disconnect the image or pick another model.`);
        }
        if (modelLabel === 'Wan I2V' && !hasImageInput) {
          addError(`Video ${node.id} (Wan I2V) needs an Image In node.`);
        } else if (VIDEO_MODELS_NEEDING_PICTURE.has(modelLabel) && isEmptyImageIn(imageSource)) {
          const decision = emptyImageInDecision({ consumerType: 'video', consumerId: node.id, sourceId: imageSource!.id, modelLabel });
          if (decision.action === 'stop') addError(decision.message);
        }
        if (imageSource?.type === 'video') {
          addError(`Video ${node.id} expects an image reference, not a video node.`);
        }
        if (imageSource?.type === 'imageInput' && imageValue && isVideoAsset(imageValue)) {
          addError(`Video ${node.id} expects an image reference, not a video URL.`);
        }

        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'video',
            prompt: '',
            model: modelLabel || 'Video',
            task: 'generate',
          });
        }
      }

      if (node.type === 'upscale') {
        const imageSource = findHandleSource(node.id, 'image');
        const imageValue = imageSource?.data.value?.trim() || '';
        const modelLabel = nodeModelLabel(node.data.selected);

        if (!modelLabel) {
          addError(`Upscale ${node.id} needs a model selection.`);
        } else if (!UPSCALE_IMAGE_SET.has(modelLabel) && !UPSCALE_VIDEO_SET.has(modelLabel)) {
          addError(`Upscale ${node.id} uses an unsupported model (${modelLabel}).`);
        }
        if (!imageSource) {
          addError(`Upscale ${node.id} needs an Image In node.`);
        }
        if (modelLabel && UPSCALE_VIDEO_SET.has(modelLabel) && imageSource?.type === 'imageInput' && imageValue && !isVideoAsset(imageValue)) {
          addError(`Upscale ${node.id} uses video upscaler but input is not a video URL.`);
        }
        if (modelLabel && UPSCALE_IMAGE_SET.has(modelLabel) && imageSource?.type === 'video') {
          addError(`Upscale ${node.id} expects an image input, not a video node.`);
        }

        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: UPSCALE_VIDEO_SET.has(modelLabel) ? 'video' : 'image',
            prompt: '',
            model: modelLabel || 'Upscale',
            task: 'upscale',
          });
        }
      }

      if (node.type === 'filter') {
        const imageSource = findHandleSource(node.id, 'image');
        const imageValue = imageSource?.data.value?.trim() || '';
        if (!imageSource) {
          addError(`Filter ${node.id} needs an Image In node.`);
        } else if (imageSource?.type === 'video') {
          addError(`Filter ${node.id} requires an image input.`);
        } else if (imageSource?.type === 'imageInput' && isVideoAsset(imageValue)) {
          addError(`Filter ${node.id} requires an image input.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'image',
            prompt: '',
            model: 'Filter',
            task: 'filter',
          });
        }
      }

      if (node.type === 'chroma') {
        const imageSource = findHandleSource(node.id, 'image');
        const imageValue = imageSource?.data.value?.trim() || '';
        if (!imageSource) {
          addError(`Chroma ${node.id} needs an Image In node.`);
        } else if (imageSource?.type === 'video') {
          addError(`Chroma ${node.id} requires an image input.`);
        } else if (imageSource?.type === 'imageInput' && isVideoAsset(imageValue)) {
          addError(`Chroma ${node.id} requires an image input.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'image',
            prompt: '',
            model: 'Chroma Key',
            task: 'chroma',
          });
        }
      }

      if (node.type === 'sketch') {
        const imageSource = findHandleSource(node.id, 'image');
        const imageValue = imageSource?.data.value?.trim() || '';
        if (!imageSource) {
          addError(`Sketch ${node.id} needs an Image In node.`);
        } else if (imageSource?.type === 'video') {
          addError(`Sketch ${node.id} requires an image input.`);
        } else if (imageSource?.type === 'imageInput' && isVideoAsset(imageValue)) {
          addError(`Sketch ${node.id} requires an image input.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'image',
            prompt: '',
            model: 'Sketch',
            task: 'sketch',
          });
        }
      }

      if (node.type === 'openpose') {
        const imageSource = findHandleSource(node.id, 'image');
        const imageValue = imageSource?.data.value?.trim() || '';
        if (!imageSource) {
          addError(`OpenPose ${node.id} needs an Image In node.`);
        } else if (imageSource?.type === 'video') {
          addError(`OpenPose ${node.id} requires an image input.`);
        } else if (imageSource?.type === 'imageInput' && isVideoAsset(imageValue)) {
          addError(`OpenPose ${node.id} requires an image input.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'image',
            prompt: '',
            model: 'OpenPose',
            task: 'openpose',
          });
        }
      }

      if (node.type === 'depth') {
        const imageSource = findHandleSource(node.id, 'image');
        const imageValue = imageSource?.data.value?.trim() || '';
        if (!imageSource) {
          addError(`Depth ${node.id} needs an Image In node.`);
        } else if (imageSource?.type === 'video') {
          addError(`Depth ${node.id} requires an image input.`);
        } else if (imageSource?.type === 'imageInput' && isVideoAsset(imageValue)) {
          addError(`Depth ${node.id} requires an image input.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'image',
            prompt: '',
            model: 'Depth Map',
            task: 'depth',
          });
        }
      }

      if (node.type === 'faceRestore') {
        const imageSource = findHandleSource(node.id, 'image');
        const imageValue = imageSource?.data.value?.trim() || '';
        if (!imageSource) {
          addError(`Face Restore ${node.id} needs an Image In node.`);
        } else if (imageSource?.type === 'video') {
          addError(`Face Restore ${node.id} requires an image input.`);
        } else if (imageSource?.type === 'imageInput' && isVideoAsset(imageValue)) {
          addError(`Face Restore ${node.id} requires an image input.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'image',
            prompt: '',
            model: 'Face Restore',
            task: 'faceRestore',
          });
        }
      }

      if (node.type === 'bgRemove') {
        const imageSource = findHandleSource(node.id, 'image');
        const imageValue = imageSource?.data.value?.trim() || '';
        if (!imageSource) {
          addError(`Background Remove ${node.id} needs an Image In node.`);
        } else if (imageSource?.type === 'video') {
          addError(`Background Remove ${node.id} requires an image input.`);
        } else if (imageSource?.type === 'imageInput' && isVideoAsset(imageValue)) {
          addError(`Background Remove ${node.id} requires an image input.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'image',
            prompt: '',
            model: 'Background Remove',
            task: 'bgRemove',
          });
        }
      }

      if (node.type === 'rife') {
        const videoSource = findHandleSource(node.id, 'video');
        const videoValue = videoSource?.data.value?.trim() || '';
        if (!videoSource) {
          addError(`RIFE ${node.id} needs a video input.`);
        } else if (videoSource?.type === 'imageInput' && videoValue && !isVideoAsset(videoValue)) {
          addError(`RIFE ${node.id} requires a video URL.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'video',
            prompt: '',
            model: 'RIFE',
            task: 'rife',
          });
        }
      }

      if (node.type === 'music') {
        const videoSource = findHandleSource(node.id, 'video');
        const videoValue = videoSource?.data.value?.trim() || '';
        const modelLabel = nodeModelLabel(node.data.selected);
        if (!modelLabel) {
          addError(`Music ${node.id} needs a model selection.`);
        } else if (!MUSIC_MODEL_SET.has(modelLabel)) {
          addError(`Music ${node.id} uses an unsupported model (${modelLabel}).`);
        }
        if (!videoSource) {
          addError(`Music ${node.id} needs a video input.`);
        } else if (videoSource?.type === 'imageInput' && videoValue && !isVideoAsset(videoValue)) {
          addError(`Music ${node.id} requires a video URL.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'audio',
            prompt: '',
            model: modelLabel || 'Music',
            task: 'music',
          });
        }
      }

      if (node.type === 'sfx') {
        const videoSource = findHandleSource(node.id, 'video');
        const videoValue = videoSource?.data.value?.trim() || '';
        const modelLabel = nodeModelLabel(node.data.selected);
        if (!modelLabel) {
          addError(`SFX ${node.id} needs a model selection.`);
        } else if (!SFX_MODEL_SET.has(modelLabel)) {
          addError(`SFX ${node.id} uses an unsupported model (${modelLabel}).`);
        }
        if (!videoSource) {
          addError(`SFX ${node.id} needs a video input.`);
        } else if (videoSource?.type === 'imageInput' && videoValue && !isVideoAsset(videoValue)) {
          addError(`SFX ${node.id} requires a video URL.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'audio',
            prompt: '',
            model: modelLabel || 'SFX',
            task: 'sfx',
          });
        }
      }

      if (node.type === 'blend') {
        const baseNode = findHandleSource(node.id, 'base');
        const overlayNode = findHandleSource(node.id, 'overlay');
        const baseValue = baseNode?.data.value?.trim() || '';
        const overlayValue = overlayNode?.data.value?.trim() || '';
        if (!baseNode || !overlayNode) {
          addError(`Composite ${node.id} needs base + overlay inputs.`);
        } else if (baseNode?.type === 'video' || overlayNode?.type === 'video') {
          addError(`Composite ${node.id} requires image inputs.`);
        } else if (baseNode?.type === 'upscale' && UPSCALE_VIDEO_SET.has(nodeModelLabel(baseNode.data.selected))) {
          addError(`Composite ${node.id} requires image inputs.`);
        } else if (overlayNode?.type === 'upscale' && UPSCALE_VIDEO_SET.has(nodeModelLabel(overlayNode.data.selected))) {
          addError(`Composite ${node.id} requires image inputs.`);
        } else if (baseNode?.type === 'imageInput' && !baseValue) {
          addError(`Composite ${node.id} base input is empty.`);
        } else if (overlayNode?.type === 'imageInput' && !overlayValue) {
          addError(`Composite ${node.id} overlay input is empty.`);
        } else if (baseNode?.type === 'imageInput' && isVideoAsset(baseValue)) {
          addError(`Composite ${node.id} requires image inputs.`);
        } else if (overlayNode?.type === 'imageInput' && isVideoAsset(overlayValue)) {
          addError(`Composite ${node.id} requires image inputs.`);
        }
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'image',
            prompt: '',
            model: 'Composite',
            task: 'blend',
          });
        }
      }

      if (node.type === 'llm') {
        const promptNode = findUpstreamNode(node.id, 'prompt');
        const promptValue = promptNode?.data.value?.trim() || node.data.value?.trim() || '';
        if (!promptValue) {
          addError(`LLM ${node.id} needs a prompt.`);
        }
        const llmModel = node.data.params?.model === 'codex' ? 'Codex CLI' : node.data.params?.model === 'gpt-5-nano'
          ? 'GPT-5 Nano (Replicate)'
          : 'Gemini 3 Pro (Replicate)';
        if (isSink) {
          pipelines.push({
            nodeId: node.id,
            kind: 'text',
            prompt: '',
            model: llmModel,
            task: 'llm',
          });
        }
      }
    });

    if (pipelines.length === 0) {
      addError('No end nodes to run. Leave a node unconnected or add an Output node.');
    }

    // Typed ports: wrong-typed connections (also in graphs saved before the check existed), doubled inputs and loops.
    // Missing inputs are reported above in their own words.
    findGraphPortIssues(nodes, edges).filter((issue) => !/needs something connected/.test(issue)).forEach(addError);

    return { pipelines, errors };
  }, [nodes, edges, isVideoAsset]);

  const resolveAssetPayload = useCallback(async (value?: string | null) => {
    if (!value) return undefined;
    if (value.startsWith('data:')) {
      const match = value.match(/^data:(.*?);base64,(.*)$/);
      if (match) {
        return { mimeType: match[1], base64: match[2] };
      }
    }
    return getBase64FromUrl(value);
  }, []);

  const nodeMap = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const incomingMap = useMemo(() => {
    const map = new Map<string, string[]>();
    edges.forEach((edge) => {
      if (!edge.target) return;
      const list = map.get(edge.target) || [];
      list.push(edge.source);
      map.set(edge.target, list);
    });
    return map;
  }, [edges]);

  const findUpstreamNode = useCallback((startId: string, type: NodeKind) => {
    const queue = [startId];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) continue;
      const sources = incomingMap.get(current) || [];
      for (const sourceId of sources) {
        if (visited.has(sourceId)) continue;
        visited.add(sourceId);
        const node = nodeMap.get(sourceId);
        if (node?.type === type) return node;
        queue.push(sourceId);
      }
    }
    return null;
  }, [incomingMap, nodeMap]);

  const findHandleSource = useCallback((targetId: string, targetHandle: string) => {
    const edge = edges.find((edgeItem) => edgeItem.target === targetId && edgeItem.targetHandle === targetHandle);
    if (!edge) return null;
    return nodeMap.get(edge.source) || null;
  }, [edges, nodeMap]);

  const pipelineNeedsApi = useCallback((nodeId: string) => {
    const queue = [nodeId];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) continue;
      if (visited.has(current)) continue;
      visited.add(current);
      const node = nodeMap.get(current);
      if (node?.type && NODE_PROVIDER_KINDS.has(node.type)) {
        return true;
      }
      const sources = incomingMap.get(current) || [];
      sources.forEach((sourceId) => queue.push(sourceId));
    }
    return false;
  }, [incomingMap, nodeMap]);

  const loadImageElement = useCallback((src: string) => {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image.'));
      img.src = src;
    });
  }, []);

  const getGrainPattern = useCallback((ctx: CanvasRenderingContext2D) => {
    let canvas = grainCanvasRef.current;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 96;
      grainCanvasRef.current = canvas;
    }
    const grainCtx = canvas.getContext('2d');
    if (!grainCtx) return null;
    const imageData = grainCtx.createImageData(canvas.width, canvas.height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const value = Math.floor(Math.random() * 255);
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
    grainCtx.putImageData(imageData, 0, 0);
    return ctx.createPattern(canvas, 'repeat');
  }, []);

  const drawGrain = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number, strength: number) => {
    if (strength <= 0) return;
    const pattern = getGrainPattern(ctx);
    if (!pattern) return;
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = Math.min(0.6, (strength / 100) * 0.35);
    ctx.filter = 'none';
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }, [getGrainPattern]);

  const drawGlowOverlay = useCallback((
    ctx: CanvasRenderingContext2D,
    source: CanvasImageSource,
    width: number,
    height: number,
    baseFilter: string,
    strength: number,
    options: { blur: number; opacity: number; tint: boolean },
  ) => {
    if (strength <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = options.opacity;
    const blurFilter = `blur(${options.blur}px)`;
    const tintFilter = options.tint ? `${blurFilter} saturate(140%) hue-rotate(-8deg)` : blurFilter;
    ctx.filter = baseFilter ? `${baseFilter} ${tintFilter}` : tintFilter;
    ctx.drawImage(source, 0, 0, width, height);
    ctx.restore();
  }, []);

  const drawVignette = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number, strength: number) => {
    if (strength <= 0) return;
    const intensity = Math.min(1, Math.max(0, strength / 100));
    const maxRadius = Math.max(width, height) / 2;
    const innerRadius = maxRadius * (0.55 - intensity * 0.2);
    const outerRadius = maxRadius * 0.95;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = 'none';
    const gradient = ctx.createRadialGradient(width / 2, height / 2, innerRadius, width / 2, height / 2, outerRadius);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
    gradient.addColorStop(1, `rgba(0, 0, 0, ${Math.min(0.7, intensity * 0.75)})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }, []);

  const applyFilterToImage = useCallback(async (inputUrl: string, params: Record<string, any> = {}) => {
    const img = await loadImageElement(inputUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not available.');

    const filters: ClipFilters = normalizeFilters({
      brightness: Number(params.brightness ?? 100),
      contrast: Number(params.contrast ?? 100),
      saturate: Number(params.saturate ?? 100),
      hueRotate: Number(params.hueRotate ?? 0),
      grain: Number(params.grain ?? 0),
      halation: Number(params.halation ?? 0),
      bloom: Number(params.bloom ?? 0),
      vignette: Number(params.vignette ?? 0),
      lut: (params.lut as LutId) || 'none',
      lutIntensity: Number(params.lutIntensity ?? 100),
    });
    const blur = Number(params.blur ?? 0);
    const baseFilter = buildFilterString(filters);
    const combinedFilter = [baseFilter, blur > 0 ? `blur(${blur}px)` : ''].filter(Boolean).join(' ');

    let scratch = scratchCanvasRef.current;
    if (!scratch) {
      scratch = document.createElement('canvas');
      scratchCanvasRef.current = scratch;
    }
    scratch.width = width;
    scratch.height = height;
    const scratchCtx = scratch.getContext('2d');
    if (!scratchCtx) throw new Error('Canvas not available.');
    scratchCtx.clearRect(0, 0, width, height);
    scratchCtx.filter = combinedFilter || 'none';
    scratchCtx.drawImage(img, 0, 0, width, height);

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(scratch, 0, 0, width, height);

    if (filters.lut === 'custom' && params.lutText) {
      try {
        const lut = parseCubeLut(String(params.lutText));
        const imageData = ctx.getImageData(0, 0, width, height);
        applyCubeLutToImageData(imageData, lut, (filters.lutIntensity || 0) / 100);
        ctx.putImageData(imageData, 0, 0);
      } catch (error) {
        console.warn('Failed to apply custom LUT.', error);
      }
    }

    const halationStrength = getHalationStrength(filters);
    const bloomStrength = getBloomStrength(filters);
    if (halationStrength > 0) {
      const intensity = Math.min(1, Math.max(0, halationStrength / 100));
      drawGlowOverlay(ctx, scratch, width, height, baseFilter, halationStrength, {
        blur: 8 + intensity * 18,
        opacity: Math.min(0.45, intensity * 0.4),
        tint: true,
      });
    }
    if (bloomStrength > 0) {
      const intensity = Math.min(1, Math.max(0, bloomStrength / 100));
      drawGlowOverlay(ctx, scratch, width, height, baseFilter, bloomStrength, {
        blur: 6 + intensity * 20,
        opacity: Math.min(0.45, intensity * 0.5),
        tint: false,
      });
    }

    drawGrain(ctx, width, height, getGrainStrength(filters));
    drawVignette(ctx, width, height, getVignetteStrength(filters));

    return canvas.toDataURL('image/png');
  }, [buildFilterString, drawGlowOverlay, drawGrain, drawVignette, loadImageElement]);

  const applyChromaKeyToImage = useCallback(async (inputUrl: string, params: Record<string, any> = {}) => {
    const img = await loadImageElement(inputUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not available.');
    ctx.drawImage(img, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const keyColor = params.keyColor || '#00ff00';
    const tolerance = Number(params.tolerance ?? 0.25);
    const hex = keyColor.replace('#', '');
    const keyR = parseInt(hex.substring(0, 2), 16);
    const keyG = parseInt(hex.substring(2, 4), 16);
    const keyB = parseInt(hex.substring(4, 6), 16);
    const threshold = Math.max(0, Math.min(1, tolerance)) * 255 * Math.sqrt(3);
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const distance = Math.sqrt(
        Math.pow(r - keyR, 2) + Math.pow(g - keyG, 2) + Math.pow(b - keyB, 2)
      );
      if (distance < threshold) {
        data[i + 3] = 0;
      }
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  }, [loadImageElement]);

  const applySketchToImage = useCallback(async (inputUrl: string, params: Record<string, any> = {}) => {
    const img = await loadImageElement(inputUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not available.');
    ctx.drawImage(img, 0, 0, width, height);
    const src = ctx.getImageData(0, 0, width, height);
    const dst = ctx.createImageData(width, height);
    const gray = new Float32Array(width * height);
    for (let i = 0; i < src.data.length; i += 4) {
      const r = src.data[i];
      const g = src.data[i + 1];
      const b = src.data[i + 2];
      gray[i / 4] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
    const strength = Math.max(0.5, Math.min(3, Number(params.strength ?? 1)));
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        const gx =
          -gray[idx - width - 1] - 2 * gray[idx - 1] - gray[idx + width - 1]
          + gray[idx - width + 1] + 2 * gray[idx + 1] + gray[idx + width + 1];
        const gy =
          -gray[idx - width - 1] - 2 * gray[idx - width] - gray[idx - width + 1]
          + gray[idx + width - 1] + 2 * gray[idx + width] + gray[idx + width + 1];
        const mag = Math.min(255, Math.sqrt(gx * gx + gy * gy) * strength);
        const value = 255 - mag;
        const outIndex = idx * 4;
        dst.data[outIndex] = value;
        dst.data[outIndex + 1] = value;
        dst.data[outIndex + 2] = value;
        dst.data[outIndex + 3] = 255;
      }
    }
    ctx.putImageData(dst, 0, 0);
    return canvas.toDataURL('image/png');
  }, [loadImageElement]);

  const applyBlendToImage = useCallback(async (
    baseUrl: string,
    overlayUrl: string,
    params: Record<string, any> = {}
  ) => {
    const [base, overlay] = await Promise.all([loadImageElement(baseUrl), loadImageElement(overlayUrl)]);
    const width = base.naturalWidth || base.width;
    const height = base.naturalHeight || base.height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not available.');
    ctx.drawImage(base, 0, 0, width, height);
    const modeMap: Record<string, GlobalCompositeOperation> = {
      normal: 'source-over',
      screen: 'screen',
      multiply: 'multiply',
      overlay: 'overlay',
      'soft-light': 'soft-light',
      lighten: 'lighten',
      darken: 'darken',
    };
    ctx.globalCompositeOperation = modeMap[params.mode] || 'source-over';
    ctx.globalAlpha = Number(params.opacity ?? 0.8);
    ctx.drawImage(overlay, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    return canvas.toDataURL('image/png');
  }, [loadImageElement]);

  const runImagePipeline = useCallback(async (
    prompt: string,
    modelLabel: string,
    reference?: { base64: string; mimeType: string } | null,
    referenceIsSketch?: boolean,
    aspectRatio?: string,
    loraOptions?: { loraUrl?: string; loraScale?: number },
    imageSizeChoice?: unknown
  ) => {
    const ratio = aspectRatio || '16:9';
    // A picture the model cannot take stops the box before anything is sent (audit F-0041).
    const cannotTake = reference ? pictureProblem(modelLabel, referenceIsSketch) : '';
    if (cannotTake) throw new Error(cannotTake);
    // The model's own size: the node's choice, else what the node always sent for this model (config/nodeImageSizes).
    const size = resolveNodeImageSize(modelLabel, imageSizeChoice) ?? '1K';
    if (modelLabel.startsWith(CUSTOM_ENDPOINT_PREFIX)) {
      // A connected picture is never dropped in silence: an endpoint with no place for it refuses before anything is sent.
      return generateWithEndpoint(modelLabel, 'image', { prompt, aspectRatio: ratio, ...(reference ? { references: [reference] } : {}) }, { onProgress: setRunStatus });
    }
    switch (modelLabel) {
      case 'VEO Studio Image':
        return generateVeoStudioImage({ prompt, aspectRatio: ratio, images: reference ? [reference] : [] });
      case 'Nano Banana 3':
        return generateImageWithNanoBanana3(prompt, ratio as any);
      case 'Gemini 3 Pro':
        if (reference) {
          return generateImageWithReferences(
            prompt,
            referenceIsSketch ? [] : [reference],
            referenceIsSketch ? reference : undefined,
            'gemini-3-pro-image',
            { aspectRatio: ratio, imageSize: size }
          );
        }
        return generateImageWithGemini3Pro(prompt, ratio, size);
      case 'Nano Banana 2 (fast)':
        if (reference) {
          return generateImageWithReferences(
            prompt,
            referenceIsSketch ? [] : [reference],
            referenceIsSketch ? reference : undefined,
            'gemini-3.1-flash-image',
            { aspectRatio: ratio, imageSize: size }
          );
        }
        return generateImageWithNano(prompt, { aspectRatio: ratio, imageSize: size });
      case 'Gemini 3 Pro (Replicate)':
        return generateImageWithGemini3ProReplicateOnly(
          prompt,
          ratio as any,
          size,
          reference && !referenceIsSketch ? [reference] : undefined
        );
      case 'Seedream':
        if (reference) {
          return generateImageWithSeedreamReferences(prompt, [reference], ratio, size === '4K' ? '4K' : '2K');
        }
        return generateImageWithSeedream(prompt, ratio, size === '4K' ? '4K' : '2K');
      case 'Flux':
        return generateImageWithFlux(prompt, ratio, loraOptions);
      case 'Flux 2 Klein':
        return generateImageWithFluxKlein(prompt, ratio, reference || undefined, loraOptions);
      case 'Flux 2 Turbo':
        return generateImageWithFlux2Turbo(prompt, ratio, reference || undefined, loraOptions);
      case 'Z-Image':
        return generateImageWithZImage(prompt, ratio as any, loraOptions);
      case 'Z-Turbo':
        return generateImageWithZTurbo(prompt, ratio as any, loraOptions);
      case 'Qwen':
        return generateImageWithQwenImage(prompt, ratio);
      case 'Nano Banana Pro':
        return generateImageWithNanoBananaPro(prompt, ratio as any, size, reference ? [reference] : undefined);
      case 'Qwen Image Max (FAL)':
        return generateImageWithFalQwenImageMax(prompt, { aspectRatio: ratio as any });
      case 'Grok Imagine (FAL)':
        return generateImageWithFalGrokImagine(prompt, { aspectRatio: ratio as any });
      case 'GPT Image 1.5':
        return generateImageWithGptImage15(prompt, ratio, reference ? [reference] : undefined);
      case 'Runway Gen-4 Turbo':
        return generateImageWithRunwayGen4Turbo(prompt, ratio);
      case 'ControlNet':
        if (!reference) {
          throw new Error('ControlNet requires an Image In node.');
        }
        return generateImageWithControlNet(prompt, reference);
      case 'ControlNet Scribble':
        if (!reference) {
          throw new Error('ControlNet Scribble requires an Image In node.');
        }
        return generateImageWithControlNetScribble(prompt, reference);
      case 'ControlNet Normal':
        if (!reference) {
          throw new Error('ControlNet Normal requires an Image In node.');
        }
        return generateImageWithControlNetNormal(prompt, reference);
      case 'Rodin 3D':
        if (!reference) {
          throw new Error('Rodin 3D requires an Image In node.');
        }
        return generateModelWithRodin(prompt, reference);
      default:
        throw new Error(`Unsupported image model: ${modelLabel}`);
    }
  }, []);

  const runVideoPipeline = useCallback(async (
    prompt: string,
    modelLabel: string,
    imageInput?: string | null,
    aspectRatio?: string
  ) => {
    const ratio = aspectRatio || '16:9';
    const reference = await resolveAssetPayload(imageInput);
    if (modelLabel.startsWith(CUSTOM_ENDPOINT_PREFIX)) {
      if (reference && !endpointFrames(modelLabel).start) throw new Error('This endpoint model takes no picture. Disconnect the image or pick another model.');
      const item = await generateWithEndpoint(modelLabel, 'video', endpointVideoInput(modelLabel, { prompt, aspectRatio: ratio, startFrame: reference || undefined }), { onProgress: setRunStatus });
      try {
        const measured = await getVideoDuration(item.url);
        if (Number.isFinite(measured) && measured > 0) return { ...item, duration: measured };
      } catch { /* Keep the output available if metadata decoding is unsupported. */ }
      return item;
    }
    // The fal catalog models and the MachGen models (APP-876): the same generator calls the Make Video page makes, so keys, cost and usage behave the same.
    const route = nodeVideoRoute(modelLabel);
    if (route?.via === 'fal-catalog') return generateCatalogVideo(route.id, prompt, { image: reference, aspectRatio: ratio, audio: true });
    if (route?.via === 'machgen') return generateVideoWithMachgen(route.model, prompt, { aspectRatio: ratio, startImage: reference });
    // BytePlus Seedance 2.5 (APP-898): the one generator call the BytePlus request builder has; the connected picture is the start frame, audio is on.
    if (route?.via === 'byteplus') return generateVideoWithByteplus(route.model, prompt, { aspectRatio: ratio, startImage: reference, audio: true, onProgress: setRunStatus });
    switch (modelLabel) {
      case 'VEO Studio Video (8s)': {
        const config = getCustomVideoAdapterConfig();
        if (config.protocol !== 'veo-studio') throw new Error('Configure the VEO Studio connection in Settings before using this video node.');
        const item = await generateWithCustomVideoAdapter(config, { prompt, aspectRatio: ratio, durationSeconds: 8, imageBase64: reference?.base64, imageMimeType: reference?.mimeType }, { onProgress: setRunStatus });
        try {
          const measured = await getVideoDuration(item.url);
          if (Number.isFinite(measured) && measured > 0) return { ...item, duration: measured };
        } catch { /* Keep the output available if metadata decoding is unsupported. */ }
        return item;
      }
      case 'Veo 3.1 Fast':
        return generateVideoWithVeo(
          prompt,
          (message) => setRunStatus(message),
          ratio as any,
          reference,
          'veo-3.1-fast-generate-preview'
        );
      case 'Veo 3.1':
        return generateVideoWithVeo(
          prompt,
          (message) => setRunStatus(message),
          ratio as any,
          reference,
          'veo-3.1-generate-preview'
        );
      case 'Seedance 1.5':
        return generateVideoWithSeedance(prompt, reference);
      case 'Kling 2.6':
        return generateVideoWithKling26(prompt, {
          startImage: reference,
          aspectRatio: ratio as any,
          duration: 5,
          generateAudio: true,
        });
      case 'Wan I2V':
        if (!reference) throw new Error('Wan I2V requires an Image In node.');
        return generateVideoWithWanI2V(prompt, reference);
      default:
        throw new Error(`Unsupported video model: ${modelLabel}`);
    }
  }, [resolveAssetPayload]);

  const runUpscalePipeline = useCallback(async (
    modelLabel: string,
    assetInput?: string | null,
    params?: Record<string, any>
  ) => {
    const payload = await resolveAssetPayload(assetInput);
    if (!payload) {
      throw new Error('Upscale requires an Image In node.');
    }
    const options = {
      scale: Number.isFinite(Number(params?.scale)) ? Number(params.scale) : undefined,
      resolution: typeof params?.resolution === 'string' && params.resolution.trim() ? params.resolution.trim() : undefined,
    };
    switch (modelLabel) {
      case 'Crystal Upscaler':
        return upscaleImageWithCrystal(payload, options);
      case 'Clarity Upscaler':
        return upscaleImageWithClarity(payload, options);
      case 'Topaz Upscale':
        return upscaleImageWithTopaz(payload, options);
      case 'Real-ESRGAN 4x':
        return upscaleImage(payload, options);
      case 'Crystal Video Upscaler':
        return upscaleVideoWithCrystal(payload, options);
      case 'Topaz Video Upscale':
        return upscaleVideoWithTopaz(payload, options);
      default:
        throw new Error(`Unsupported upscale model: ${modelLabel}`);
    }
  }, [resolveAssetPayload]);

  const buildImageItem = useCallback((label: string, url: string): MediaItem => {
    return {
      id: `${label.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
      name: `${label.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}.png`,
      type: 'image',
      url,
      source: 'generated',
    };
  }, []);

  const runFilterPipeline = useCallback(async (inputUrl: string, params?: Record<string, any>) => {
    const outputUrl = await applyFilterToImage(inputUrl, params);
    return buildImageItem('filter', outputUrl);
  }, [applyFilterToImage, buildImageItem]);

  const runChromaPipeline = useCallback(async (inputUrl: string, params?: Record<string, any>) => {
    const outputUrl = await applyChromaKeyToImage(inputUrl, params);
    return buildImageItem('chroma_key', outputUrl);
  }, [applyChromaKeyToImage, buildImageItem]);

  const runSketchPipeline = useCallback(async (inputUrl: string, params?: Record<string, any>) => {
    const outputUrl = await applySketchToImage(inputUrl, params);
    return buildImageItem('sketch', outputUrl);
  }, [applySketchToImage, buildImageItem]);

  const runBlendPipeline = useCallback(async (
    baseUrl: string,
    overlayUrl: string,
    params?: Record<string, any>
  ) => {
    const outputUrl = await applyBlendToImage(baseUrl, overlayUrl, params);
    return buildImageItem('composite', outputUrl);
  }, [applyBlendToImage, buildImageItem]);

  const runOpenPosePipeline = useCallback(async (inputUrl: string, params?: Record<string, any>) => {
    const payload = await resolveAssetPayload(inputUrl);
    if (!payload) {
      throw new Error('OpenPose requires an Image In node.');
    }
    return generateOpenPose(payload, {
      includeFace: params?.includeFace ?? true,
      includeHands: params?.includeHands ?? true,
    });
  }, [resolveAssetPayload]);

  const runDepthPipeline = useCallback(async (inputUrl: string, params?: Record<string, any>) => {
    const payload = await resolveAssetPayload(inputUrl);
    if (!payload) {
      throw new Error('Depth Map requires an Image In node.');
    }
    return generateDepthMapWithDpt(payload, {
      model: params?.model === 'midas' ? 'midas' : 'dpt',
    });
  }, [resolveAssetPayload]);

  const runFaceRestorePipeline = useCallback(async (inputUrl: string, params?: Record<string, any>) => {
    const payload = await resolveAssetPayload(inputUrl);
    if (!payload) {
      throw new Error('Face Restore requires an Image In node.');
    }
    if (params?.model === 'restoreformer') {
      return restoreFaceWithRestoreFormer(payload);
    }
    return restoreFaceWithGfpgan(payload);
  }, [resolveAssetPayload]);

  const runBackgroundRemovePipeline = useCallback(async (inputUrl: string) => {
    const payload = await resolveAssetPayload(inputUrl);
    if (!payload) {
      throw new Error('Background Remove requires an Image In node.');
    }
    return removeBackgroundWithRembg(payload);
  }, [resolveAssetPayload]);

  const runRifePipeline = useCallback(async (inputUrl: string) => {
    const payload = await resolveAssetPayload(inputUrl);
    if (!payload) {
      throw new Error('RIFE requires a video input.');
    }
    return interpolateVideoWithRife(payload);
  }, [resolveAssetPayload]);

  const runMusicPipeline = useCallback(async (inputUrl: string, promptText: string, sourceName?: string) => {
    if (!hasSoniloApiKey()) {
      throw new Error('Sonilo API key is missing. Add it in Settings.');
    }
    return generateMusicFromVideoWithSonilo({
      videoUrl: inputUrl,
      videoName: sourceName,
      prompt: promptText || undefined,
      onStatus: (message) => setRunStatus(message),
    });
  }, []);

  const runSfxPipeline = useCallback(async (inputUrl: string, promptText: string, sourceName?: string) => {
    if (!hasSoniloApiKey()) {
      throw new Error('Sonilo API key is missing. Add it in Settings.');
    }
    return generateSfxFromVideoWithSonilo({
      videoUrl: inputUrl,
      videoName: sourceName,
      prompt: promptText || undefined,
      onStatus: (message) => setRunStatus(message),
    });
  }, []);

  const runLlmPipeline = useCallback(async (promptText: string, params?: Record<string, any>) => {
    const model = params?.model || 'gemini-3-pro-replicate';
    if (model === 'codex') {
      if (!isCodexTextReady()) throw new Error('Select the signed-in Codex text provider in Settings > Agents.');
      return generateTextWithGemini3Pro([params?.systemPrompt, promptText].filter(Boolean).join('\n\n'));
    }
    const options = {
      systemPrompt: params?.systemPrompt,
      temperature: 0.4,
      maxTokens: 800,
    };
    if (model === 'gpt-5-nano') {
      return generateTextWithGpt5NanoReplicate(promptText, options);
    }
    return generateTextWithGemini3ProReplicate(promptText, options);
  }, []);

  const resolveNodeOutput = useCallback(async (
    nodeId: string,
    cache: Map<string, EvaluatedOutput>,
    inProgress: Set<string>,
  ): Promise<EvaluatedOutput> => {
    if (cache.has(nodeId)) {
      return cache.get(nodeId)!;
    }
    if (inProgress.has(nodeId)) {
      throw new Error('Graph has a cycle. Remove circular connections.');
    }
    const node = nodeMap.get(nodeId);
    if (!node || !node.type) {
      throw new Error('Missing node in graph.');
    }

    inProgress.add(nodeId);
    // Stop pressed, or another project opened: no further box is sent to a provider (audit F-0043, F-0040).
    if (runStopped()) throw new Error(STOPPED_STEP);
    const store = (output: EvaluatedOutput) => {
      cache.set(nodeId, output);
      inProgress.delete(nodeId);
      // A paid result goes to the media bin and the job the moment it arrives, whatever happens after it (audit F-0003, F-0042).
      if (output.item && node.type && PAID_NODE_TYPES.has(node.type)) keepResultRef.current?.(nodeId, output.item);
      return output;
    };

    const resolvePromptText = async (targetId: string) => {
      const promptSource = findHandleSource(targetId, 'prompt');
      if (promptSource) {
        const output = await resolveNodeOutput(promptSource.id, cache, inProgress);
        if (output.kind === 'text' && output.text) {
          return output.text;
        }
      }
      const promptNode = findUpstreamNode(targetId, 'prompt');
      if (promptNode) {
        const output = await resolveNodeOutput(promptNode.id, cache, inProgress);
        if (output.kind === 'text' && output.text) {
          return output.text;
        }
      }
      return '';
    };

    const resolveMediaFromHandle = async (
      targetId: string,
      handle: string,
      allowedKinds: Array<'image' | 'video' | 'audio'> = ['image']
    ) => {
      const source = findHandleSource(targetId, handle);
      if (!source) return null;
      if (isEmptyImageIn(source)) {
        // An empty Image In is no input (APP-900): an optional picture is skipped and said so, a required one stops with what to do.
        const decision = emptyImageInDecision({ consumerType: nodeMap.get(targetId)?.type || 'node', consumerId: targetId, sourceId: source.id, modelLabel: nodeModelLabel(nodeMap.get(targetId)?.data.selected) });
        if (decision.action === 'stop') throw new Error(decision.message);
        emptyInputNotesRef.current.set(targetId, decision.note);
        setRunStatus(decision.note);
        return null;
      }
      const output = await resolveNodeOutput(source.id, cache, inProgress);
      if (!output.item || !allowedKinds.includes(output.kind as 'image' | 'video' | 'audio')) {
        throw new Error(`Node ${targetId} expects ${allowedKinds.join(' or ')} input.`);
      }
      return { item: output.item, sourceType: output.sourceType, kind: output.kind };
    };

    switch (node.type) {
      case 'prompt': {
        const textSource = findHandleSource(node.id, 'text');
        if (textSource) {
          const output = await resolveNodeOutput(textSource.id, cache, inProgress);
          if (output.kind === 'text' && output.text) {
            return store({ kind: 'text', text: output.text, sourceType: node.type });
          }
        }
        const value = node.data.value?.trim();
        if (!value) {
          throw new Error(`Prompt ${node.id} is empty.`);
        }
        return store({ kind: 'text', text: value, sourceType: node.type });
      }
      case 'camera': {
        // The prompt that comes in plus the camera words; with nothing coming in, the camera words alone.
        const text = compileCameraPrompt(await resolvePromptText(node.id), cameraChoiceOf(node.data.params), { allowEmptyBase: true });
        if (!text) {
          throw new Error(`Camera ${node.id} has no prompt connected and no shot type, lens or movement chosen.`);
        }
        return store({ kind: 'text', text, sourceType: node.type });
      }
      case 'llm': {
        const promptText = (await resolvePromptText(node.id)) || node.data.value?.trim() || '';
        if (!promptText) {
          throw new Error(`LLM ${node.id} needs a prompt.`);
        }
        const text = await runLlmPipeline(promptText, node.data.params);
        return store({ kind: 'text', text, sourceType: node.type });
      }
      case 'imageInput': {
        const value = node.data.value?.trim() || '';
        if (!value) {
          throw new Error(`Image In ${node.id} is empty. Add a picture to it, or remove its connection.`);
        }
        const isVideo = isVideoAsset(value);
        const item: MediaItem = {
          id: `input-${node.id}`,
          name: `input_${node.id}`,
          type: isVideo ? 'video' : 'image',
          url: value,
          source: 'upload',
        };
        return store({ kind: isVideo ? 'video' : 'image', item, sourceType: node.type });
      }
      case 'model': {
        const promptText = await resolvePromptText(node.id);
        if (!promptText) {
          throw new Error(`Model ${node.id} needs a prompt.`);
        }
        const reference = await resolveMediaFromHandle(node.id, 'image', ['image']);
        const referencePayload = reference ? await resolveAssetPayload(reference.item.url) : undefined;
        const referenceIsSketch = reference?.sourceType === 'sketch' || reference?.sourceType === 'openpose';
        const modelLabel = nodeModelLabel(node.data.selected);
        if (!modelLabel) {
          throw new Error(`Model ${node.id} needs a selection.`);
        }
        if (MODEL_REQUIRES_IMAGE.has(modelLabel) && !referencePayload) {
          throw new Error(`Model ${node.id} (${modelLabel}) needs an Image In node.`);
        }
        const aspectRatio = resolveAspectRatioParam(node.data.params);
        const loraOptions = resolveLoraParams(node.data.params, modelLabel);
        const item = await runImagePipeline(promptText, modelLabel, referencePayload || null, referenceIsSketch, aspectRatio, loraOptions, node.data.params?.imageSize);
        const itemWithMeta = { ...item, generatedBy: findEndpointNodeModel('model', modelLabel)?.label ?? modelLabel };
        return store({ kind: 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'sampler': {
        const modelSource = findHandleSource(node.id, 'model') || findUpstreamNode(node.id, 'model');
        if (!modelSource) {
          throw new Error(`Sampler ${node.id} needs a model input.`);
        }
        const output = await resolveNodeOutput(modelSource.id, cache, inProgress);
        if (output.kind !== 'image' || !output.item) {
          throw new Error(`Sampler ${node.id} could not resolve image.`);
        }
        return store({ ...output, sourceType: node.type });
      }
      case 'video': {
        const promptText = await resolvePromptText(node.id);
        if (!promptText) {
          throw new Error(`Video ${node.id} needs a prompt.`);
        }
        const reference = await resolveMediaFromHandle(node.id, 'image', ['image']);
        const modelLabel = nodeModelLabel(node.data.selected);
        if (!modelLabel) {
          throw new Error(`Video ${node.id} needs a model selection.`);
        }
        const aspectRatio = resolveAspectRatioParam(node.data.params);
        const item = await runVideoPipeline(promptText, modelLabel, reference?.item.url, aspectRatio);
        const itemWithMeta = { ...item, generatedBy: findEndpointNodeModel('video', modelLabel)?.label ?? modelLabel };
        setNodePreview(node.id, itemWithMeta);
        return store({ kind: 'video', item: itemWithMeta, sourceType: node.type });
      }
      case 'upscale': {
        const modelLabel = nodeModelLabel(node.data.selected);
        const allowVideo = UPSCALE_VIDEO_SET.has(modelLabel);
        const input = await resolveMediaFromHandle(node.id, 'image', allowVideo ? ['video'] : ['image']);
        if (!input) {
          throw new Error(`Upscale ${node.id} needs an image input.`);
        }
        if (!modelLabel) {
          throw new Error(`Upscale ${node.id} needs a model selection.`);
        }
        const item = await runUpscalePipeline(modelLabel, input.item.url, node.data.params);
        const itemWithMeta = { ...item, generatedBy: modelLabel };
        return store({ kind: item.type === 'video' ? 'video' : 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'filter': {
        const input = await resolveMediaFromHandle(node.id, 'image', ['image']);
        if (!input) {
          throw new Error(`Filter ${node.id} needs an image input.`);
        }
        const item = await runFilterPipeline(input.item.url, node.data.params);
        const itemWithMeta = { ...item, generatedBy: 'Filter' };
        return store({ kind: 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'chroma': {
        const input = await resolveMediaFromHandle(node.id, 'image', ['image']);
        if (!input) {
          throw new Error(`Chroma ${node.id} needs an image input.`);
        }
        const item = await runChromaPipeline(input.item.url, node.data.params);
        const itemWithMeta = { ...item, generatedBy: 'Chroma Key' };
        return store({ kind: 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'sketch': {
        const input = await resolveMediaFromHandle(node.id, 'image', ['image']);
        if (!input) {
          throw new Error(`Sketch ${node.id} needs an image input.`);
        }
        const item = await runSketchPipeline(input.item.url, node.data.params);
        const itemWithMeta = { ...item, generatedBy: 'Sketch' };
        return store({ kind: 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'openpose': {
        const input = await resolveMediaFromHandle(node.id, 'image', ['image']);
        if (!input) {
          throw new Error(`OpenPose ${node.id} needs an image input.`);
        }
        const item = await runOpenPosePipeline(input.item.url, node.data.params);
        const itemWithMeta = { ...item, generatedBy: 'OpenPose' };
        return store({ kind: 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'depth': {
        const input = await resolveMediaFromHandle(node.id, 'image', ['image']);
        if (!input) {
          throw new Error(`Depth ${node.id} needs an image input.`);
        }
        const item = await runDepthPipeline(input.item.url, node.data.params);
        const itemWithMeta = { ...item, generatedBy: 'Depth Map' };
        return store({ kind: 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'faceRestore': {
        const input = await resolveMediaFromHandle(node.id, 'image', ['image']);
        if (!input) {
          throw new Error(`Face Restore ${node.id} needs an image input.`);
        }
        const item = await runFaceRestorePipeline(input.item.url, node.data.params);
        const itemWithMeta = { ...item, generatedBy: 'Face Restore' };
        return store({ kind: 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'bgRemove': {
        const input = await resolveMediaFromHandle(node.id, 'image', ['image']);
        if (!input) {
          throw new Error(`Background Remove ${node.id} needs an image input.`);
        }
        const item = await runBackgroundRemovePipeline(input.item.url);
        const itemWithMeta = { ...item, generatedBy: 'Background Remove' };
        return store({ kind: 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'rife': {
        const input = await resolveMediaFromHandle(node.id, 'video', ['video']);
        if (!input) {
          throw new Error(`RIFE ${node.id} needs a video input.`);
        }
        const item = await runRifePipeline(input.item.url);
        const itemWithMeta = { ...item, generatedBy: 'RIFE' };
        setNodePreview(node.id, itemWithMeta);
        return store({ kind: 'video', item: itemWithMeta, sourceType: node.type });
      }
      case 'music': {
        const input = await resolveMediaFromHandle(node.id, 'video', ['video']);
        if (!input) {
          throw new Error(`Music ${node.id} needs a video input.`);
        }
        const promptText = (await resolvePromptText(node.id)) || node.data.value?.trim() || '';
        const modelLabel = nodeModelLabel(node.data.selected) || 'Sonilo Video-to-Music';
        const item = await runMusicPipeline(input.item.url, promptText, input.item.name);
        const itemWithMeta = { ...item, generatedBy: modelLabel };
        setNodePreview(node.id, itemWithMeta);
        return store({ kind: 'audio', item: itemWithMeta, sourceType: node.type });
      }
      case 'sfx': {
        const input = await resolveMediaFromHandle(node.id, 'video', ['video']);
        if (!input) {
          throw new Error(`SFX ${node.id} needs a video input.`);
        }
        const promptText = (await resolvePromptText(node.id)) || node.data.value?.trim() || '';
        const modelLabel = nodeModelLabel(node.data.selected) || 'Sonilo Video-to-SFX';
        const item = await runSfxPipeline(input.item.url, promptText, input.item.name);
        const itemWithMeta = { ...item, generatedBy: modelLabel };
        setNodePreview(node.id, itemWithMeta);
        return store({ kind: 'audio', item: itemWithMeta, sourceType: node.type });
      }
      case 'blend': {
        const base = await resolveMediaFromHandle(node.id, 'base', ['image']);
        const overlay = await resolveMediaFromHandle(node.id, 'overlay', ['image']);
        if (!base || !overlay) {
          throw new Error(`Composite ${node.id} needs base + overlay inputs.`);
        }
        const item = await runBlendPipeline(base.item.url, overlay.item.url, node.data.params);
        const itemWithMeta = { ...item, generatedBy: 'Composite' };
        return store({ kind: 'image', item: itemWithMeta, sourceType: node.type });
      }
      case 'output': {
        // Output takes what is wired into it: a picture, a clip or a sound (audit F-0003).
        const upstreamImage = await resolveMediaFromHandle(node.id, 'image', ['image', 'video', 'audio']);
        if (upstreamImage) {
          if (upstreamImage.kind !== 'audio') setNodePreview(node.id, upstreamImage.item);
          return store({ kind: upstreamImage.kind, item: upstreamImage.item, sourceType: node.type });
        }
        const modelSource = findUpstreamNode(node.id, 'model') || findUpstreamNode(node.id, 'sampler');
        if (modelSource) {
          const output = await resolveNodeOutput(modelSource.id, cache, inProgress);
          if (output.kind === 'image' && output.item) {
            setNodePreview(node.id, output.item);
            return store({ kind: 'image', item: output.item, sourceType: node.type });
          }
        }
        throw new Error(`Output ${node.id} cannot resolve an image.`);
      }
      default:
        throw new Error(`Unsupported node type: ${node.type}`);
    }
  }, [
    findHandleSource,
    findUpstreamNode,
    isVideoAsset,
    nodeMap,
    resolveAssetPayload,
    runBlendPipeline,
    runChromaPipeline,
    runDepthPipeline,
    runFaceRestorePipeline,
    runFilterPipeline,
    runBackgroundRemovePipeline,
    runImagePipeline,
    runLlmPipeline,
    runMusicPipeline,
    runOpenPosePipeline,
    runRifePipeline,
    runSfxPipeline,
    runSketchPipeline,
    runUpscalePipeline,
    runVideoPipeline,
    setNodePreview,
  ]);

  const handleRun = useCallback(async (retryOf?: string) => {
    if (isRunning) return;
    const needsApi = validation.pipelines.some((pipeline) => pipelineNeedsApi(pipeline.nodeId));
    const blocked = nodeRunBlockedReason(safetyMode, executionMode, needsApi);
    if (blocked) { setRunStatus(blocked); return; }
    if (validation.pipelines.length === 0) {
      setRunStatus('No valid pipeline. Fix the validation errors and try again.');
      return;
    }
    if (validation.errors.length > 0) {
      setRunStatus(`Fix ${validation.errors.length} graph issue${validation.errors.length > 1 ? 's' : ''} before review or submission.`);
      return;
    }

    const graphFingerprint = nodeRunFingerprint(nodes, edges, executionMode);
    const gateAction = nodeReviewGateAction(safetyMode, reviewedGraphFingerprint === graphFingerprint);
    if (gateAction === 'stage') {
      setReviewedGraphFingerprint(graphFingerprint);
      setRunStatus(`Review prepared for ${validation.pipelines.length} pipeline${validation.pipelines.length > 1 ? 's' : ''}. Check routes and inputs, then select Approve & run.`);
      setRunTrace(validation.pipelines.map((pipeline) => ({ id: `review-${pipeline.nodeId}`, nodeId: pipeline.nodeId, label: pipeline.model || pipeline.nodeId, status: 'queued', detail: `Validated ${pipeline.kind} ${pipeline.task || 'run'} · not submitted` })));
      return;
    }
    setReviewedGraphFingerprint(null);

    const jobId = `nodes-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const retrySource = typeof retryOf === 'string' ? retryOf : pendingRetryOfRef.current || undefined;
    if (retrySource) {
      const sourceJob = jobs.find((entry) => entry.id === retrySource);
      if (!sourceJob || !sameGraph(sourceJob.graphFingerprint, graphFingerprint)) {
        pendingRetryOfRef.current = null;
        setReviewedGraphFingerprint(null);
        setRunStatus('Retry stopped because the graph changed. Review and run the current graph as a new job.');
        return;
      }
    }
    const job = createNodeJob({
      id: jobId,
      graphFingerprint,
      executionMode,
      steps: validation.pipelines.map((pipeline) => ({
        id: `${jobId}-${pipeline.nodeId}`,
        nodeId: pipeline.nodeId,
        label: pipeline.model || pipeline.nodeId,
        detail: `${pipeline.kind} ${pipeline.task || 'run'}`,
      })),
      retryOf: retrySource,
    });
    pendingRetryOfRef.current = null;
    cancelRequestedRef.current = false;
    startedInRef.current = projectSerial();
    const keptIds = new Set<string>();
    keepResultRef.current = (nodeId, item) => {
      if (keptIds.has(item.id)) return;
      keptIds.add(item.id);
      onAddGeneratedMedia?.(item);
      setJobs((prev) => {
        const current = prev.find((entry) => entry.id === jobId);
        return current ? updateNodeJob(prev, jobId, { boxResults: { ...(current.boxResults || {}), [nodeId]: item.id } }) : prev;
      });
    };
    // Resume: what the earlier run already finished (and still has its picture or clip) is kept and not run, or paid for, again.
    const earlierJob = retrySource ? jobs.find((entry) => entry.id === retrySource) : undefined;
    const kept = earlierJob ? finishedSteps(earlierJob, (mediaId) => (mediaItems || []).some((item) => item.id === mediaId)) : null;
    if (kept && kept.nodeIds.size > 0) {
      job.steps = job.steps.map((step) => {
        if (!kept.nodeIds.has(step.nodeId)) return step;
        const earlierStep = earlierJob!.steps.find((entry) => entry.nodeId === step.nodeId);
        return { ...step, status: 'completed' as const, detail: 'Kept from the earlier run (not run again).', ...(earlierStep?.outputMediaId ? { outputMediaId: earlierStep.outputMediaId } : {}) };
      });
      job.outputMediaIds = [...kept.outputMediaIds];
      if (kept.textOutputs.length) job.textOutputs = [...kept.textOutputs];
    }
    const startedAt = new Date().toISOString();
    setJobs((prev) => [{ ...job, status: 'running' as const, startedAt, updatedAt: startedAt }, ...prev].slice(0, 50));
    setIsRunning(true);
    setRunStatus(`Running ${validation.pipelines.length} pipeline${validation.pipelines.length > 1 ? 's' : ''}...`);
    setRunTrace(
      validation.pipelines.map((pipeline) => ({
        id: `${pipeline.nodeId}-${Date.now()}`,
        nodeId: pipeline.nodeId,
        label: pipeline.model || pipeline.nodeId,
        status: 'queued',
        detail: `${pipeline.kind} ${pipeline.task || 'run'}`,
      }))
    );
    const newResults: MediaItem[] = [];
    const newTextResults: Array<{ id: string; model: string; text: string }> = [];
    const failures: string[] = [];
    const skippedInputs: string[] = [];
    emptyInputNotesRef.current.clear();
    const cache = new Map<string, EvaluatedOutput>();
    const inProgress = new Set<string>();
    // A resume starts with every result the earlier run paid for, the shared middle ones too (audit F-0042).
    for (const [nodeId, mediaId] of Object.entries(earlierJob?.boxResults || {})) {
      const item = (mediaItems || []).find((entry) => entry.id === mediaId);
      if (!item || (item.type !== 'image' && item.type !== 'video' && item.type !== 'audio')) continue;
      cache.set(nodeId, { kind: item.type, item, sourceType: nodeMap.get(nodeId)?.type } as EvaluatedOutput);
      keptIds.add(mediaId);
      job.boxResults = { ...(job.boxResults || {}), [nodeId]: mediaId };
    }

    for (const pipeline of validation.pipelines) {
      if (runStopped()) {
        cancelRequestedRef.current = true;
        setRunTrace((prev) => prev.map((entry) => entry.status === 'queued' ? { ...entry, status: 'error', detail: 'Cancelled before submission.' } : entry));
        break;
      }
      if (kept?.nodeIds.has(pipeline.nodeId)) {
        setRunTrace((prev) => prev.map((entry) => entry.nodeId === pipeline.nodeId ? { ...entry, status: 'done', detail: 'Kept from the earlier run (not run again).' } : entry));
        continue;
      }
      try {
        setJobs((prev) => {
          const current = prev.find((entry) => entry.id === jobId);
          if (!current) return prev;
          return updateNodeJob(prev, jobId, {
            status: 'running',
            steps: current.steps.map((step) => step.nodeId === pipeline.nodeId ? { ...step, status: 'running', detail: `${pipeline.kind} pipeline active` } : step),
          });
        });
        setRunTrace((prev) =>
          prev.map((entry) =>
            entry.nodeId === pipeline.nodeId
              ? { ...entry, status: 'running', detail: `${pipeline.kind} pipeline active` }
              : entry
          )
        );
        const output = await resolveNodeOutput(pipeline.nodeId, cache, inProgress);
        const skipNote = [...emptyInputNotesRef.current.values()].join('. ');
        if (skipNote) skippedInputs.push(skipNote);
        emptyInputNotesRef.current.clear();
        const withSkip = (detail: string) => (skipNote ? `${detail}. ${skipNote}` : detail);
        if (output.kind === 'text' && output.text) {
          newTextResults.push({
            id: `llm-${Date.now()}-${pipeline.nodeId}`,
            model: pipeline.model || 'LLM',
            text: output.text,
          });
          setRunTrace((prev) =>
            prev.map((entry) =>
              entry.nodeId === pipeline.nodeId
                ? { ...entry, status: 'done', detail: 'Text output captured' }
                : entry
            )
          );
          setJobs((prev) => {
            const current = prev.find((entry) => entry.id === jobId);
            if (!current) return prev;
            return updateNodeJob(prev, jobId, {
              textOutputs: [...(current.textOutputs || []), newTextResults[newTextResults.length - 1]],
              steps: current.steps.map((step) => step.nodeId === pipeline.nodeId ? { ...step, status: 'completed', detail: 'Text output captured' } : step),
            });
          });
          continue;
        }
        if (output.item) {
          const itemWithMeta = { ...output.item, generatedBy: output.item.generatedBy || pipeline.model };
          onAddGeneratedMedia?.(itemWithMeta);
          newResults.push(itemWithMeta);
          setNodes((prev) => prev.map((node) => (node.id === pipeline.nodeId ? { ...node, data: { ...node.data, resultMediaId: itemWithMeta.id } } : node)));
          setRunTrace((prev) =>
            prev.map((entry) =>
              entry.nodeId === pipeline.nodeId
                ? { ...entry, status: 'done', detail: withSkip(`${itemWithMeta.type} output captured`) }
                : entry
            )
          );
          setJobs((prev) => {
            const current = prev.find((entry) => entry.id === jobId);
            if (!current) return prev;
            return updateNodeJob(prev, jobId, {
              outputMediaIds: current.outputMediaIds.includes(itemWithMeta.id) ? current.outputMediaIds : [...current.outputMediaIds, itemWithMeta.id],
              steps: current.steps.map((step) => step.nodeId === pipeline.nodeId ? { ...step, status: 'completed', detail: withSkip(`${itemWithMeta.type} output captured`), outputMediaId: itemWithMeta.id } : step),
            });
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Pipeline failed.';
        if (message === STOPPED_STEP) { cancelRequestedRef.current = true; setRunTrace((prev) => prev.map((entry) => entry.status === 'queued' || entry.status === 'running' ? { ...entry, status: 'error', detail: STOPPED_STEP } : entry)); break; }
        failures.push(message);
        setRunTrace((prev) =>
          prev.map((entry) =>
            entry.nodeId === pipeline.nodeId
              ? { ...entry, status: 'error', detail: message }
              : entry
          )
        );
        setJobs((prev) => {
          const current = prev.find((entry) => entry.id === jobId);
          if (!current) return prev;
          return updateNodeJob(prev, jobId, {
            error: message,
            steps: current.steps.map((step) => step.nodeId === pipeline.nodeId ? { ...step, status: 'failed', detail: message } : step),
          });
        });
        if (message.includes('PUBLIC_ERROR_UNUSUAL_ACTIVITY')) {
          setRunTrace(prev => prev.map(entry => entry.status === 'queued' ? { ...entry, status: 'error', detail: 'Not submitted after a provider activity restriction. Check the provider before running again.' } : entry));
          break;
        }
      }
    }

    const produced: Record<string, MediaItem> = {};
    cache.forEach((output, nodeId) => {
      if (output.item && output.item.type !== 'audio' && canSendToShot(nodeMap.get(nodeId)?.type)) produced[nodeId] = output.item;
    });
    setSessionResults((prev) => ({ ...prev, ...produced }));

    if (newResults.length > 0) {
      setRunResults((prev) => [...newResults, ...prev].slice(0, 6));
    }
    if (newTextResults.length > 0) {
      setRunTextResults((prev) => [...newTextResults, ...prev].slice(0, 6));
    }

    const cancelled = cancelRequestedRef.current;
    if (cancelled) {
      setRunStatus('Run cancelled. An active provider step was allowed to settle; remaining steps were not submitted.');
    } else if (failures.length > 0) {
      const errorSummary = failures.slice(0, 2).join(' | ');
      setRunStatus(
        `Completed with ${failures.length} error${failures.length > 1 ? 's' : ''}. ${errorSummary}`
      );
    } else if (newResults.length > 0 && newTextResults.length > 0) {
      setRunStatus(
        `Generated ${newResults.length} asset${newResults.length > 1 ? 's' : ''} and ${newTextResults.length} text output${newTextResults.length > 1 ? 's' : ''}.`
      );
    } else if (newResults.length > 0) {
      setRunStatus(`Generated ${newResults.length} asset${newResults.length > 1 ? 's' : ''}.${skippedInputs.length ? ` ${skippedInputs.join('. ')}.` : ''}`);
    } else if (newTextResults.length > 0) {
      setRunStatus(`Generated ${newTextResults.length} text output${newTextResults.length > 1 ? 's' : ''}.`);
    } else {
      setRunStatus('No new outputs were produced.');
    }

    const finishedAt = new Date().toISOString();
    setJobs((prev) => {
      const current = prev.find((entry) => entry.id === jobId);
      if (!current) return prev;
      return updateNodeJob(prev, jobId, {
        status: cancelled ? 'cancelled' : failures.length > 0 ? 'failed' : 'completed',
        completedAt: finishedAt,
        error: cancelled ? 'Cancelled by the user; remaining steps were not submitted.' : failures.length > 0 ? failures.slice(0, 2).join(' | ') : undefined,
        steps: current.steps.map((step) => step.status === 'queued' || step.status === 'running'
          ? { ...step, status: cancelled ? 'cancelled' : failures.length > 0 ? 'failed' : 'completed', detail: cancelled ? 'Cancelled; not submitted.' : failures.length > 0 ? 'Not completed after an earlier route failure.' : step.detail }
          : step),
      }, finishedAt);
    });
    setIsRunning(false);
  }, [onAddGeneratedMedia, pipelineNeedsApi, resolveNodeOutput, validation.pipelines, validation.errors.length, safetyMode, executionMode, isRunning, nodes, nodeMap, setNodes, edges, jobs, mediaItems, reviewedGraphFingerprint]);

  const finishableVideos = useMemo(() => {
    const isSavedLocalVideo = (item: MediaItem | undefined): item is MediaItem => Boolean(item?.type === 'video' && (/^file:/i.test(item.url) || /^[a-zA-Z]:[\\/]/.test(item.url)));
    const sourceJob = jobs.find((job) => job.kind !== 'finish' && job.outputMediaIds.length >= 2);
    const ids = sourceJob?.outputMediaIds || [];
    const stored = ids.map((id) => mediaItems.find((item) => item.id === id)).filter(isSavedLocalVideo);
    if (stored.length >= 2) return stored;
    return runResults.filter(isSavedLocalVideo);
  }, [jobs, mediaItems, runResults]);

  const handleNativeFinish = useCallback(async () => {
    if (!currentProjectPath) { setRunStatus('Save the project before native finishing.'); return; }
    if (!window.electron?.nodes) { setRunStatus('Native finishing is available in the Electron app.'); return; }
    if (finishableVideos.length < 2) { setRunStatus('Native finishing needs at least two saved video outputs from one Nodes run.'); return; }
    const jobId = `finish-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const now = new Date().toISOString();
    const finishJob: NodeJobRecord = {
      id: jobId, graphFingerprint: '', kind: 'finish', status: 'running', createdAt: now, updatedAt: now, startedAt: now,
      executionMode: 'local', sourceMediaIds: finishableVideos.map((item) => item.id), outputMediaIds: [],
      steps: [{ id: `${jobId}-finish`, nodeId: 'native-finish', label: 'Native video finish', status: 'running', detail: `Preparing ${finishableVideos.length} saved videos` }],
    };
    setJobs((prev) => [finishJob, ...prev].slice(0, 50));
    setRunStatus(`Native finishing ${finishableVideos.length} videos…`);
    const result = await window.electron.nodes.finishVideos({
      jobId, projectPath: currentProjectPath, outputName: `nodes-finished-${Date.now()}.mp4`,
      sources: finishableVideos.map((item) => ({ id: item.id, url: item.url, slotDuration: finishSlotMode === '8s' ? 8 : null })), settings: finishFormat === 'portrait' ? { width: 1080, height: 1920, fps: 24 } : { width: 1920, height: 1080, fps: 24 },
    });
    const finishedAt = new Date().toISOString();
    if (!result.ok || !result.outputUrl) {
      setJobs((prev) => updateNodeJob(prev, jobId, { status: result.cancelled ? 'cancelled' : 'failed', completedAt: finishedAt, error: result.error || 'Native finishing failed.', steps: prev.find((job) => job.id === jobId)?.steps.map((step) => ({ ...step, status: result.cancelled ? 'cancelled' : 'failed', detail: result.error || 'Native finishing failed.' })) || [] }, finishedAt));
      setRunStatus(result.cancelled ? 'Native finishing cancelled.' : `Native finishing failed: ${result.error || 'Unknown error'}`);
      return;
    }
    const item: MediaItem = { id: `nodes-finish-${Date.now()}`, name: result.outputName || 'Nodes finished video.mp4', type: 'video', url: result.outputUrl, source: 'generated', generatedBy: 'Nodes native finishing', duration: finishSlotMode === '8s' ? finishableVideos.length * 8 : finishableVideos.reduce((sum, source) => sum + (source.duration || 0), 0) || undefined };
    onAddGeneratedMedia?.(item);
    setRunResults((prev) => [item, ...prev].slice(0, 6));
    setJobs((prev) => updateNodeJob(prev, jobId, { status: 'completed', completedAt: finishedAt, outputMediaIds: [item.id], steps: prev.find((job) => job.id === jobId)?.steps.map((step) => ({ ...step, status: 'completed', detail: 'Saved into project exports', outputMediaId: item.id })) || [] }, finishedAt));
    setRunStatus(`Native finish saved as ${item.name}.`);
  }, [currentProjectPath, finishFormat, finishSlotMode, finishableVideos, onAddGeneratedMedia]);

  const handleCancelJob = useCallback(async (job: NodeJobRecord) => {
    if (job.kind === 'finish') {
      const result = await window.electron?.nodes?.cancelFinish({ jobId: job.id });
      setRunStatus(result?.ok ? 'Cancelling native finishing…' : result?.error || 'Finishing job is no longer running.');
      return;
    }
    cancelRequestedRef.current = true;
    setRunStatus('Cancellation requested. The active provider request cannot be revoked; no remaining step will be submitted.');
  }, []);

  const handlePrepareRetry = useCallback((job: NodeJobRecord) => {
    if (job.kind === 'finish') { void handleNativeFinish(); return; }
    const currentFingerprint = nodeRunFingerprint(nodes, edges, executionMode);
    if (!sameGraph(job.graphFingerprint, currentFingerprint)) { setRunStatus('This job belongs to an earlier graph revision. Restore that graph or run the current graph as a new job.'); return; }
    pendingRetryOfRef.current = job.id;
    setReviewedGraphFingerprint(null);
    if (safetyMode === 'draft') void handleRun(job.id);
    else setRunStatus('Retry prepared without submission. Review the unchanged graph, then approve it explicitly.');
  }, [edges, executionMode, handleNativeFinish, handleRun, nodes, safetyMode]);

  // Graph files: write the graph to a file, or read one back (typed connections are checked when it opens).
  const graphFileInputRef = useRef<HTMLInputElement | null>(null);
  const handleExportGraph = useCallback(() => {
    const text = serializeNodeGraph(nodes.map((node) => ({ id: node.id, type: node.type, position: node.position, data: node.data as unknown as Record<string, unknown> })), edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle })));
    downloadTextFile('node-graph.json', text, 'application/json');
    setRunStatus(`Graph written to node-graph.json (${nodes.length} nodes, ${edges.length} connections).`);
  }, [edges, nodes]);
  const handleImportGraph = useCallback(async (file: File | undefined) => {
    if (!file) return;
    const parsed = parseNodeGraph(await file.text());
    if (!parsed.ok) { setRunStatus(`Graph not opened: ${parsed.error}`); return; }
    if (nodes.length > 0 && !(await confirmAction(`Replace the ${nodes.length} nodes now on the canvas with the ${parsed.nodes.length} nodes in this file?`, { confirmLabel: 'Replace', danger: true }))) return;
    const created = parsed.nodes.map((entry) => ({ id: entry.id, type: entry.type, position: entry.position, data: buildNodeData(entry.type as NodeKind, entry.data as NodeData) })) as Node<NodeData>[];
    setNodes(attachNodeHandlers(created));
    setSessionResults({});
    setEdges(parsed.edges.map((edge) => ({ id: edge.id || `e-${edge.source}-${edge.target}`, source: edge.source, target: edge.target, sourceHandle: edge.sourceHandle ?? undefined, targetHandle: edge.targetHandle ?? undefined, animated: true })));
    setSelectedNodeId(null);
    setRunStatus(parsed.issues.length ? `Graph opened with ${parsed.issues.length} problem${parsed.issues.length === 1 ? '' : 's'}: ${parsed.issues[0]}` : `Graph opened: ${parsed.nodes.length} nodes, ${parsed.edges.length} connections.`);
  }, [attachNodeHandlers, buildNodeData, nodes.length, setEdges, setNodes]);

  const handleAutoSpace = useCallback(() => {
    setNodes((prev) => {
      if (prev.length <= 1) return prev;
      const indegree = new Map<string, number>();
      const outgoing = new Map<string, string[]>();
      prev.forEach((node) => {
        indegree.set(node.id, 0);
        outgoing.set(node.id, []);
      });
      edges.forEach((edge) => {
        if (!indegree.has(edge.target) || !outgoing.has(edge.source)) return;
        indegree.set(edge.target, (indegree.get(edge.target) || 0) + 1);
        outgoing.get(edge.source)!.push(edge.target);
      });

      const queue: string[] = [];
      indegree.forEach((value, id) => {
        if (value === 0) queue.push(id);
      });
      const level = new Map<string, number>();
      queue.forEach((id) => level.set(id, 0));
      while (queue.length > 0) {
        const current = queue.shift()!;
        const currentLevel = level.get(current) || 0;
        (outgoing.get(current) || []).forEach((target) => {
          const nextLevel = Math.max(level.get(target) || 0, currentLevel + 1);
          level.set(target, nextLevel);
          const nextIn = (indegree.get(target) || 0) - 1;
          indegree.set(target, nextIn);
          if (nextIn === 0) queue.push(target);
        });
      }

      const layers = new Map<number, Node<NodeData>[]>();
      prev.forEach((node) => {
        const nodeLevel = level.get(node.id) ?? 0;
        const list = layers.get(nodeLevel) || [];
        list.push(node);
        layers.set(nodeLevel, list);
      });

      const orderedLevels = Array.from(layers.keys()).sort((a, b) => a - b);
      const xGap = 360;
      const startX = 80;
      const startY = 80;
      const nextPosition = new Map<string, { x: number; y: number }>();
      orderedLevels.forEach((layerLevel) => {
        const layerNodes = (layers.get(layerLevel) || []).sort((a, b) => a.position.y - b.position.y);
        let nextY = startY;
        layerNodes.forEach((node) => {
          nextPosition.set(node.id, {
            x: startX + layerLevel * xGap,
            y: nextY,
          });
          nextY += Math.max(190, node.height || 240) + 40;
        });
      });

      return prev.map((node) => ({
        ...node,
        position: nextPosition.get(node.id) || node.position,
      }));
    });
    window.setTimeout(() => {
      fitView({ padding: 0.24, duration: 260 });
    }, 20);
  }, [edges, fitView, setNodes]);

  const requiresApi = useMemo(() => {
    return validation.pipelines.some((pipeline) => pipelineNeedsApi(pipeline.nodeId));
  }, [pipelineNeedsApi, validation.pipelines]);

  const readyForRun = validation.pipelines.length > 0 && validation.errors.length === 0;
  const runBlockedReason = nodeRunBlockedReason(safetyMode, executionMode, requiresApi);
  const runActionEnabled = readyForRun && !runBlockedReason;

  // Storyboard shot links (utils/nodeShotLink): taking from a shot and sending to it happen only on request.
  const linkShot = (node: Node<NodeData>, shotId: string | null) => {
    handleNodeDataChange(node.id, { params: withShotLink(node.data.params, shotId) });
  };
  const takeFromShot = (node: Node<NodeData>, source: ShotSource) => {
    const link = resolveShotLink(node.data.params, shotPrompts);
    if (link.status !== 'ok') return;
    const value = shotSourceValue(link.shot, source);
    if (!value) { setRunStatus(`${shotName(link.shot)} has no ${source === 'picture' ? 'picture' : source === 'motion' ? 'motion prompt' : 'prompt'} yet.`); return; }
    handleNodeDataChange(node.id, { value });
    setRunStatus(`${shotName(link.shot)}: ${source === 'picture' ? 'picture' : source === 'motion' ? 'motion prompt' : 'prompt'} copied into ${node.id}.`);
  };
  const sendToShot = async (node: Node<NodeData>) => {
    if (!onUpdateShotPrompts) throw new Error('The storyboard cannot be changed here.');
    const link = resolveShotLink(node.data.params, shotPrompts);
    if (link.status === 'none') throw new Error(`Link ${node.id} to a storyboard shot first.`);
    if (link.status === 'missing') throw new Error('The linked shot is no longer in the storyboard.');
    const result = findNodeResult(node, { sessionResults, mediaItems });
    if (!result) throw new Error(`${node.id} has no picture or video to send yet. Run the graph first.`);
    setSendingNodeId(node.id);
    try {
      const lasting: Record<string, string> = {};
      for (const url of temporaryUrlsForSend(link.shot, result)) {
        try {
          lasting[url] = await lastingUrl(url);
        } catch {
          if (url === result.url) throw new Error('The result is no longer available. Run the node again.');
        }
      }
      // The storyboard may have changed while the copy was made.
      const outcome = sendResultToShot(shotPromptsRef.current, link.shotId, result, lasting);
      if ('error' in outcome) throw new Error(outcome.error);
      onUpdateShotPrompts((previous) => {
        const applied = sendResultToShot(previous, link.shotId, result, lasting);
        return 'shots' in applied ? applied.shots : previous;
      });
      const what = outcome.kind === 'video' ? 'video' : 'picture';
      setRunStatus(`${shotName(link.shot)}: ${what} version ${outcome.versionIndex + 1} of ${outcome.versionCount} ${outcome.added ? 'added and selected' : 'was already there and is selected'}.`);
      return { shotId: link.shotId, shot: link.shot.shot, kind: outcome.kind, versionIndex: outcome.versionIndex, versionCount: outcome.versionCount, added: outcome.added };
    } finally {
      setSendingNodeId(null);
    }
  };

  const drafts = useNodeDrafts({
    nodes, edges, shots: shotPrompts, shotsRef: shotPromptsRef, lastingUrl, setStatus: setRunStatus, busy: isRunning || sendingNodeId !== null,
    onUpdateShots: onUpdateShotPrompts,
    resultOf: (node) => findNodeResult(node, { sessionResults, mediaItems }),
    place: (steps, links) => {
      const placed = placeRecipe({ nodes: steps, edges: links }, nodes, getNextNodeId);
      // The page's own settings fill what a step leaves out.
      const created = placed.nodes.map((node) => ({ ...node, data: { ...node.data, params: { ...buildNodeData(node.type).params, ...node.data.params } } })) as Node<NodeData>[];
      setNodes((previous) => previous.concat(attachNodeHandlers(created)));
      setEdges((previous) => previous.concat(placed.edges.map((edge) => ({ ...edge, animated: true }))));
      setReviewedGraphFingerprint(null);
      setSafetyMode((mode) => (mode === 'locked' ? mode : 'review'));
      setSelectedNodeId(null);
      window.setTimeout(() => { fitView({ padding: 0.24, duration: 260 }); }, 20);
      return created.map((node) => node.id);
    },
  });

  // MCP (nodes_* tools): graph editing, templates, layout and Run as live commands.
  const nodeById = (id: unknown) => {
    const node = nodes.find((entry) => entry.id === id);
    if (!node) throw new Error(`Node ${String(id)} not found.`);
    return node;
  };
  const dataUpdates = (node: Node<NodeData>, args: Record<string, unknown>): Partial<NodeData> => {
    const updates: Partial<NodeData> = {};
    if (typeof args.label === 'string') updates.label = args.label;
    if (args.value !== undefined) updates.value = args.value === null ? '' : String(args.value);
    if (typeof args.selected === 'string') updates.selected = resolveNodeModelInput(node.type, args.selected);
    if (args.params && typeof args.params === 'object') updates.params = { ...(node.data.params || {}), ...(args.params as Record<string, unknown>) } as NodeData['params'];
    return updates;
  };
  useLivePage('nodes', {
    settings: {
      executionMode: { value: executionMode, set: setExecutionMode, type: 'string', options: ['local', 'cloud', 'hybrid'] },
      safetyMode: { value: safetyMode, set: setSafetyMode, type: 'string', options: ['draft', 'review', 'locked'] },
      paletteSearch: { value: paletteSearch, set: setPaletteSearch, type: 'string' },
      activePaletteGroup: { value: activePaletteGroup, set: setActivePaletteGroup, type: 'string', options: ['all', ...paletteGroupOrder] },
      librarySearch: { value: librarySearch, set: setLibrarySearch, type: 'string' },
    },
    info: () => ({
      nodes: nodes.map((node) => {
        const { previewUrl, previewType, ...params } = (node.data.params || {}) as Record<string, unknown>;
        const link = resolveShotLink(node.data.params, shotPrompts);
        return {
          id: node.id, type: node.type, position: node.position, label: node.data.label, value: node.data.value, selected: node.data.selected, options: node.data.options, params, preview: previewUrl ? { url: previewUrl, type: previewType } : null,
          ...(findNodeModel(node.data.selected) ? { selectedLabel: nodeModelLabel(node.data.selected) } : {}),
          ...(isUnknownNodeModel(node.type, node.data.selected) ? { unknownModel: true } : {}),
          ...(link.status !== 'none' ? { shotLink: { shotId: link.shotId, status: link.status, ...(link.status === 'ok' ? { shot: link.shot.shot } : {}) } } : {}),
          ...(findNodeResult(node, { sessionResults, mediaItems }) ? { canSendResult: true } : {}),
        };
      }),
      shots: shotPrompts.map((shot) => ({ shotId: shot.shotId, shot: shot.shot, label: shotOptionLabel(shot) })),
      edges: edges.map(({ id, source, sourceHandle, target, targetHandle }) => ({ id, source, sourceHandle, target, targetHandle })),
      selectedNodeId,
      validation: { errors: validation.errors, targets: validation.pipelines.map((pipeline) => ({ nodeId: pipeline.nodeId, kind: pipeline.kind, model: pipeline.model })) },
      readyForRun,
      requiresApi,
      isRunning,
      runStatus,
      runTrace,
      runResults: runResults.map(({ id, name, type, url, generatedBy }) => ({ id, name, type, url, generatedBy })),
      runTextResults,
      library: filteredLibraryAssets.slice(0, 40).map(({ id, name, url, kind }) => ({ id, name, url, kind })),
      catalogs: {
        nodeTypes: paletteItems.map((item) => ({ ...item, ports: NODE_PORTS[item.type] })),
        templates: quickTemplateOptions,
        imageModels: [...IMAGE_MODEL_SET, ...endpointNodeModels('model').map((entry) => entry.id)],
        videoModels: [...VIDEO_MODEL_SET, ...endpointNodeModels('video').map((entry) => entry.id)],
        models: [...NODE_MODELS.map(({ id, label, provider, kind }) => ({ id, label, provider, kind })), ...endpointModelList()],
        modelCapabilities: [...IMAGE_MODEL_SET, ...VIDEO_MODEL_SET, ...endpointModelList().map((entry) => entry.id)].map((id) => {
          const capability = findModelCapability(nodeModelId(id), 'nodes');
          return { id, media: capability?.media, tasks: capability?.tasks || [], inputs: capability?.inputs || null, availability: capability?.availability || null, verification: capability ? describeModelStatus(capability) : 'Capability not recorded' };
        }),
        imageUpscalers: [...UPSCALE_IMAGE_SET],
        videoUpscalers: [...UPSCALE_VIDEO_SET],
      },
    }),
    actions: {
      add_node: (args) => {
        const type = String(args.type) as NodeKind;
        if (!NODE_PORTS[type]) throw new Error(`Unknown node type ${type}.`);
        const viewportNow = getViewport();
        const position = {
          x: typeof args.x === 'number' ? args.x : Math.round((220 - viewportNow.x) / viewportNow.zoom),
          y: typeof args.y === 'number' ? args.y : Math.round((160 - viewportNow.y) / viewportNow.zoom),
        };
        const created = createNodeInstance(type, position);
        const node = { ...created, data: { ...created.data, ...dataUpdates(created, args) } };
        const [withHandlers] = attachNodeHandlers([node]);
        setNodes((prev) => prev.concat(withHandlers));
        setSelectedNodeId(withHandlers.id);
        if (type === 'imageInput') setSelectedImageNodeId(withHandlers.id);
        return { nodeId: withHandlers.id };
      },
      update_node: (args) => {
        const node = nodeById(args.nodeId);
        handleNodeDataChange(node.id, dataUpdates(node, args));
        if (typeof args.x === 'number' || typeof args.y === 'number') {
          setNodes((prev) => prev.map((entry) => (entry.id === node.id ? { ...entry, position: { x: typeof args.x === 'number' ? args.x : entry.position.x, y: typeof args.y === 'number' ? args.y : entry.position.y } } : entry)));
        }
        return { nodeId: node.id };
      },
      select_node: (args) => {
        const node = args.nodeId ? nodeById(args.nodeId) : null;
        setSelectedNodeId(node?.id ?? null);
        if (node?.type === 'imageInput') setSelectedImageNodeId(node.id);
      },
      duplicate_node: (args) => {
        const node = nodeById(args.nodeId);
        const clone = createNodeInstance(node.type as NodeKind, { x: node.position.x + 60, y: node.position.y + 60 }, { ...node.data, resultMediaId: undefined });
        const [withHandlers] = attachNodeHandlers([clone]);
        setNodes((prev) => prev.concat(withHandlers));
        setSelectedNodeId(withHandlers.id);
        return { nodeId: withHandlers.id };
      },
      delete_node: (args) => {
        const node = nodeById(args.nodeId);
        setEdges((prev) => prev.filter((edge) => edge.source !== node.id && edge.target !== node.id));
        setNodes((prev) => prev.filter((entry) => entry.id !== node.id));
        if (selectedImageNodeId === node.id) setSelectedImageNodeId(null);
        if (selectedNodeId === node.id) setSelectedNodeId(null);
        return { removed: node.id };
      },
      connect: (args) => {
        const source = nodeById(args.source);
        const target = nodeById(args.target);
        const sourceHandle = typeof args.sourceHandle === 'string' ? args.sourceHandle : NODE_PORTS[source.type as NodeKind]?.output;
        const inputs = NODE_PORTS[target.type as NodeKind]?.inputs ?? [];
        const targetHandle = typeof args.targetHandle === 'string' ? args.targetHandle : inputs[0];
        if (!sourceHandle) throw new Error(`${source.type} has no output.`);
        if (!targetHandle || !inputs.includes(targetHandle)) throw new Error(`${target.type} inputs: ${inputs.join(', ') || 'none'}.`);
        onConnect({ source: source.id, target: target.id, sourceHandle, targetHandle });
        return { source: source.id, sourceHandle, target: target.id, targetHandle };
      },
      disconnect: (args) => {
        if (!edges.some((edge) => edge.id === args.edgeId)) throw new Error(`Connection ${String(args.edgeId)} not found.`);
        setEdges((prev) => prev.filter((edge) => edge.id !== args.edgeId));
      },
      insert_template: (args) => {
        if (!quickTemplateOptions.some((option) => option.id === args.templateId)) throw new Error(`Unknown template ${String(args.templateId)}.`);
        handleInsertQuickTemplate(String(args.templateId));
      },
      auto_layout: () => handleAutoSpace(),
      use_library_asset: (args) => {
        const node = nodeById(args.nodeId);
        if (node.type !== 'imageInput') throw new Error('Library assets go into an Image In node.');
        const asset = libraryAssets.find((entry) => entry.id === args.assetId);
        if (!asset?.url) throw new Error(`Library asset ${String(args.assetId)} not found.`);
        handleNodeDataChange(node.id, { value: asset.url });
      },
      link_shot: (args) => {
        const node = nodeById(args.nodeId);
        const clear = !args.shotId && typeof args.shot !== 'number';
        const shot = clear ? null : findShotForLink(shotPrompts, args);
        linkShot(node, shot?.shotId ?? null);
        return { nodeId: node.id, shotId: shot?.shotId ?? null, shot: shot?.shot ?? null };
      },
      send_to_shot: (args) => sendToShot(nodeById(args.nodeId)),
      ...drafts.actions,
      run: () => handleRun(),
    },
  });

  const shouldFitView = !nodeGraph?.viewport;
  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );
  const selectedNodeMeta = selectedNode
    ? paletteItems.find((item) => item.type === selectedNode.type)
    : null;
  const selectedIncoming = useMemo(() => {
    if (!selectedNodeId) return [];
    return edges
      .filter((edge) => edge.target === selectedNodeId)
      .map((edge) => nodeMap.get(edge.source)?.data.label || edge.source);
  }, [edges, nodeMap, selectedNodeId]);
  const selectedOutgoing = useMemo(() => {
    if (!selectedNodeId) return [];
    return edges
      .filter((edge) => edge.source === selectedNodeId)
      .map((edge) => nodeMap.get(edge.target)?.data.label || edge.target);
  }, [edges, nodeMap, selectedNodeId]);
  const selectedParams = useMemo(() => {
    if (!selectedNode?.data.params) return [];
    return Object.entries(selectedNode.data.params)
      .filter(([key]) => key !== 'previewUrl' && key !== 'previewType' && key !== 'lutText' && key !== NODE_SHOT_PARAM)
      .slice(0, 6)
      .map(([key, value]) => ({
        key,
        value: typeof value === 'number' ? value.toFixed(Number.isInteger(value) ? 0 : 2) : String(value || 'none'),
      }));
  }, [selectedNode]);
  const selectedCapability = useMemo(() => {
    if (!selectedNode) return null;
    const routeId = selectedNode.type === 'llm'
      ? String(selectedNode.data.params?.model || 'gemini-3-pro-replicate')
      : nodeModelId(String(selectedNode.data.selected ?? ''));
    return routeId ? findModelCapability(routeId, 'nodes') || null : null;
  }, [selectedNode]);
  const graphHealth = useMemo(() => {
    if (isRunning) return { label: 'Running', tone: 'text-accent', icon: Activity };
    if (safetyMode === 'locked') return { label: 'Locked', tone: 'text-warn', icon: ShieldCheck };
    if (runTrace.some(entry => entry.status === 'error')) return { label: 'Run errors', tone: 'text-warn', icon: Activity };
    if (validation.errors.length > 0) return { label: 'Needs review', tone: 'text-warn', icon: Activity };
    if (!readyForRun) return { label: 'Not ready', tone: 'text-warn', icon: ShieldCheck };
    return { label: 'Ready', tone: 'text-success', icon: CheckCircle2 };
  }, [readyForRun, validation.errors.length, isRunning, safetyMode, runTrace]);
  const executionModeMeta = useMemo(() => {
    const icon = executionMode === 'local' ? HardDrive : executionMode === 'cloud' ? Cloud : Zap;
    return { icon, ...NODE_EXECUTION_MODE_COPY[executionMode] };
  }, [executionMode]);
  const safetyModeMeta = NODE_SAFETY_MODE_COPY[safetyMode];
  const graphPrice = useMemo(() => {
    const rows = nodes.filter((node) => node.type === 'model' || node.type === 'video').map((node) => ({
      label: nodeModelLabel(String(node.data.selected ?? '')), kind: node.type === 'video' ? 'video' as const : 'image' as const, seconds: Number(node.data.params?.duration) || undefined,
    }));
    if (!rows.length) return '';
    const { total, priced, unpriced } = listedBatchCost(rows);
    return `${priced ? `About $${total.toFixed(2)} a run` : 'Cost not known'}${priced && unpriced ? `, ${unpriced} without a price` : ''}`;
  }, [nodes]);
  const graphFingerprint = useMemo(() => nodeRunFingerprint(nodes, edges, executionMode), [nodes, edges, executionMode]);
  const missingShotNodes = useMemo(() => nodesWithMissingShot(nodes, shotPrompts), [nodes, shotPrompts]);
  const selectedShotLink = selectedNode ? resolveShotLink(selectedNode.data.params, shotPrompts) : null;
  const selectedResult = selectedNode ? findNodeResult(selectedNode, { sessionResults, mediaItems }) : null;
  const reviewGateReady = safetyMode === 'review' && reviewedGraphFingerprint === graphFingerprint;
  const runTracePreview = runTrace;
  const HealthIcon = graphHealth.icon;
  const ExecutionIcon = executionModeMeta.icon;

  return (
    <div className="studio-workspace node-workspace h-full overflow-hidden p-4 lg:p-6">
      {drafts.dialogs}
      <div className="mx-auto flex h-full max-w-[1800px] flex-col gap-4">
        <div className="app-panel flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="min-w-0">
              <h2 className="text-base font-bold" title="Modular AI workflows for images, video, text agents, compositing, and finishing.">Node Space</h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-lg border border-fg/10 bg-inset px-3 py-2 text-xs text-fg-muted">
              <HealthIcon className={`h-4 w-4 ${graphHealth.tone}`} />
              <span>{graphHealth.label}</span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-fg/10 bg-inset px-3 py-2 text-xs text-fg-muted">
              <ExecutionIcon className="h-4 w-4 text-accent" />
              <span title={executionModeMeta.description}>{executionModeMeta.label}</span>
            </div>
            <button
              className="app-button app-primary justify-center text-xs disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!runActionEnabled || isRunning}
              onClick={() => { void handleRun(); }}
              title={runBlockedReason || (validation.errors[0] ?? undefined)}
            >
              <Play className="h-4 w-4" />
              {isRunning ? 'Running' : safetyMode === 'locked' ? 'Locked' : reviewGateReady ? 'Approve & run' : safetyMode === 'review' ? 'Review graph' : 'Run graph'}
            </button>
            <button
              className="app-button app-secondary justify-center text-xs"
              onClick={handleAutoSpace}
            >
              <GitBranch className="h-4 w-4" />
              Auto space
            </button>
            <details className="relative" onClick={(event) => { if ((event.target as HTMLElement).closest('.node-more button')) event.currentTarget.open = false; }}>
              <summary className="app-button app-secondary cursor-pointer list-none justify-center text-xs">Graph file ▾</summary>
              <div className="node-more absolute right-0 top-full z-40 mt-1 grid min-w-[12rem] gap-1 rounded-lg border border-line bg-panel p-1 shadow-2xl">
                <button className="app-button app-secondary justify-center text-xs" onClick={handleExportGraph} title="Write this graph to a file">Save graph file</button>
                <button className="app-button app-secondary justify-center text-xs" onClick={() => graphFileInputRef.current?.click()} title="Open a graph file (replaces the canvas)">Open graph file</button>
              </div>
            </details>
            {drafts.toolbar}
            <input ref={graphFileInputRef} type="file" accept="application/json,.json" className="hidden" onChange={(event) => { void handleImportGraph(event.target.files?.[0]); event.target.value = ''; }} />
            <button className="app-button app-secondary justify-center text-xs" onClick={() => { void getVeoStudioJobSummary().then(setRunStatus).catch(error => setRunStatus(error instanceof Error ? error.message : String(error))); }}>VEO jobs</button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_360px]">
          <aside className="app-panel flex min-h-0 flex-col overflow-hidden">
            <div className="border-b border-fg/10 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-fg-muted">
                  <Boxes className="h-4 w-4 text-accent" />
                  Node library
                </div>
                <span className="text-[10px] text-fg-subtle">{paletteItems.length} nodes</span>
              </div>
              <div className="relative mt-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                <input
                  value={paletteSearch}
                  onChange={(event) => setPaletteSearch(event.target.value)}
                  placeholder="Search nodes"
                  className="app-input py-2 !pl-9 text-xs"
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActivePaletteGroup('all')}
                  className={`rounded-md border px-2 py-1 text-[10px] font-semibold ${
                    activePaletteGroup === 'all'
                      ? 'border-accent/50 bg-accent/15 text-accent'
                      : 'border-fg/10 bg-fg/5 text-fg-muted hover:text-fg'
                  }`}
                >
                  All {paletteItems.length}
                </button>
                {paletteGroupOrder.map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setActivePaletteGroup(group)}
                    className={`rounded-md border px-2 py-1 text-[10px] font-semibold ${
                      activePaletteGroup === group
                        ? 'border-accent/50 bg-accent/15 text-accent'
                        : 'border-fg/10 bg-fg/5 text-fg-muted hover:text-fg'
                    }`}
                  >
                    {paletteGroupLabels[group]} {paletteCounts[group] || 0}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-4">
              <div className={`mb-5 space-y-2 ${paletteSearch.trim() || activePaletteGroup !== 'all' ? 'hidden' : ''}`}>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-fg-muted">
                  <LayoutTemplate className="h-4 w-4 text-warn" />
                  Blueprints
                </div>
                <div className="grid gap-2">
                  {quickTemplateOptions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleInsertQuickTemplate(item.id)}
                      className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3 text-left transition hover:border-accent/45 hover:bg-accent/10"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-fg">{item.label}</div>
                          <div className="mt-1 text-[11px] leading-relaxed text-fg-subtle">{item.description}</div>
                        </div>
                        <span className="rounded border border-fg/10 bg-inset px-2 py-1 text-[10px] text-fg-muted">
                          {item.backend}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-[10px] text-fg-subtle">
                        <Sparkles className="h-3.5 w-3.5 text-warn" />
                        {item.nodeCount} nodes
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {filteredPalette.map((item) => (
                  <div
                    key={item.type}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.setData('application/reactflow', item.type);
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                    className={`cursor-grab rounded-lg border bg-gradient-to-br p-3 active:cursor-grabbing ${item.tone}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-fg">{item.label}</span>
                          <span className="rounded bg-inset px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em] text-fg-muted">
                            {paletteGroupLabels[item.group]}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] leading-relaxed text-fg-muted">{item.description}</div>
                        <div className="mt-2 font-mono text-[10px] text-fg-subtle">{item.portLabel}</div>
                      </div>
                      <button
                        type="button"
                        className="rounded-md border border-fg/10 bg-inset p-1.5 text-accent hover:border-accent/50 hover:text-fg"
                        aria-label={`Add ${item.label}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          handleAddNodeFromPalette(item.type);
                        }}
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {filteredPalette.length === 0 && (
                  <div className="rounded-lg border border-dashed border-fg/10 p-4 text-center text-xs text-fg-subtle">
                    No matching node types.
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-fg/10 p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-fg-muted">
                  <Database className="h-4 w-4 text-accent" />
                  Assets
                </div>
                <span className="text-[10px] text-fg-subtle">{selectedImageNodeId || 'no target'}</span>
              </div>
              <input
                value={librarySearch}
                onChange={(event) => setLibrarySearch(event.target.value)}
                placeholder="Search project media"
                className="app-input py-2 text-xs"
              />
              {libraryError && <div className="mt-2 text-[10px] text-warn">{libraryError}</div>}
              <div className="mt-3 grid max-h-52 gap-2 overflow-auto">
                {filteredLibraryAssets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => handleLibrarySelect(asset)}
                    className="rounded-lg border border-fg/10 bg-fg/[0.045] p-2 text-left hover:border-accent/45"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black/60 text-[10px] text-fg-muted">
                        {asset.kind === 'video' && asset.url ? (
                          <NearViewport><video src={asset.url} preload="metadata" className="h-full w-full object-cover" /></NearViewport>
                        ) : asset.url && isLikelyImageUrl(asset.url) ? (
                          <NearViewport><img src={asset.url} alt={asset.name} decoding="async" className="h-full w-full object-cover" /></NearViewport>
                        ) : (
                          <span>{asset.kind}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs text-fg">{asset.name}</div>
                        <div className="truncate text-[10px] text-fg-subtle">{asset.projectName}</div>
                      </div>
                    </div>
                  </button>
                ))}
                {filteredLibraryAssets.length === 0 && !libraryLoading && (
                  <div className="text-[10px] text-fg-subtle">No library assets found.</div>
                )}
                {libraryLoading && (
                  <div className="text-[10px] text-fg-subtle">Loading library assets...</div>
                )}
              </div>
            </div>
          </aside>

          <main className="app-panel flex min-h-0 min-w-0 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-fg/10 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-fg/10 bg-inset px-2.5 py-1.5 text-xs text-fg-muted">
                  {nodes.length} nodes
                </span>
                <span className="rounded-md border border-fg/10 bg-inset px-2.5 py-1.5 text-xs text-fg-muted">
                  {edges.length} links
                </span>
                <span className="rounded-md border border-fg/10 bg-inset px-2.5 py-1.5 text-xs text-fg-muted">
                  {validation.pipelines.length} runnable
                </span>
                {graphPrice && <span className="rounded-md border border-fg/10 bg-inset px-2.5 py-1.5 text-xs text-fg-muted" data-testid="price-line" title="Pictures and videos of this graph, from the price list. The provider's bill decides.">{graphPrice}</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['local', 'hybrid', 'cloud'] as ExecutionMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setExecutionMode(mode)}
                    aria-pressed={executionMode === mode}
                    aria-label={`Execution mode: ${NODE_EXECUTION_MODE_COPY[mode].label}`}
                    title={NODE_EXECUTION_MODE_COPY[mode].description}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold capitalize ${
                      executionMode === mode
                        ? 'border-accent/50 bg-accent/15 text-accent'
                        : 'border-fg/10 bg-fg/5 text-fg-muted hover:text-fg'
                    }`}
                  >
                    {NODE_EXECUTION_MODE_COPY[mode].label}
                  </button>
                ))}
                {(['draft', 'review', 'locked'] as SafetyMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSafetyMode(mode)}
                    aria-pressed={safetyMode === mode}
                    aria-label={`Run mode: ${NODE_SAFETY_MODE_COPY[mode].label}`}
                    title={NODE_SAFETY_MODE_COPY[mode].description}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold capitalize ${
                      safetyMode === mode
                        ? 'border-success/50 bg-success/15 text-success'
                        : 'border-fg/10 bg-fg/5 text-fg-muted hover:text-fg'
                    }`}
                  >
                    {NODE_SAFETY_MODE_COPY[mode].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="node-notice border-b border-fg/10">

            <div data-testid="node-mode-truth" className="grid gap-1 px-4 pt-2 pb-1 text-[11px] text-fg-muted sm:grid-cols-2">
              <div><span className="font-semibold text-accent">Routing · {executionModeMeta.label}:</span> {executionModeMeta.description}</div>
              <div><span className="font-semibold text-success">Run policy · {safetyModeMeta.label}:</span> {safetyModeMeta.description}</div>
            </div>

            {requiresApi && (
              <div className="px-4 pb-1 text-xs text-warn">
                Provider-backed nodes check their own setup before submission. Missing setup fails only that route; local branches remain available.
              </div>
            )}
            {validation.errors.length > 0 && (
              <div className="node-validation-errors grid gap-1 px-4 pb-1 text-xs text-warn">
                {validation.errors.slice(0, 3).map((error) => (
                  <div key={error}>{error}</div>
                ))}
                {validation.errors.length > 3 && (
                  <div className="text-warn">+{validation.errors.length - 3} more</div>
                )}
              </div>
            )}

            {missingShotNodes.length > 0 && (
              <div data-testid="node-missing-shot" className="px-4 pb-1 text-xs text-warn">
                {missingShotNodes.length === 1 ? 'A node is linked' : `${missingShotNodes.length} nodes are linked`} to a shot that is no longer in the storyboard: {missingShotNodes.map((node) => node.data.label || node.id).slice(0, 3).join(', ')}. Pick another shot or remove the link in the Inspector.
              </div>
            )}

            </div>

            <div
              ref={flowWrapperRef}
              className="min-h-0 flex-1 overflow-hidden p-2"
              style={{ minHeight: 180 }}
            >
              <ShotLinkContext.Provider value={shotPrompts}>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                isValidConnection={isValidConnection}
                onDrop={onDrop}
                onDragOver={onDragOver}
                onMoveEnd={handleMoveEnd}
                onInit={(instance) => setViewportState(instance.getViewport())}
                onNodeClick={handleNodeClick}
                onPaneClick={() => setSelectedNodeId(null)}
                nodeTypes={nodeTypes}
                minZoom={0.05}
                fitView={shouldFitView}
                fitViewOptions={{ padding: 0.24 }}
                snapToGrid
                snapGrid={[20, 20]}
              >
                <MiniMap pannable zoomable style={{ width: 130, height: 90 }} />
                <Controls />
                <Background gap={20} size={1} color="#1f2937" />
              </ReactFlow>
              </ShotLinkContext.Provider>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-fg/10 px-4 py-3 text-xs text-fg-muted">
              <div className="flex items-center gap-2">
                <LayersIcon className="h-4 w-4 text-accent" />
                <span>{runStatus || 'Graph idle'}</span>
              </div>
              <div className="font-mono text-[10px] text-fg-subtle">
                x {Math.round(viewport.x)} / y {Math.round(viewport.y)} / {Math.round(viewport.zoom * 100)}%
              </div>
            </div>
          </main>

          <aside className="app-panel flex min-h-0 flex-col overflow-hidden lg:col-span-2 xl:col-span-1">
            <div className="border-b border-fg/10 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-fg-muted">
                  <Activity className="h-4 w-4 text-success" />
                  Inspector
                </div>
                <span className="text-[10px] text-fg-subtle">{safetyModeMeta.label}</span>
              </div>
                    {onUpdateMediaItem && mediaItems.some(item => item.type === 'video') && (
                      <button className="app-button app-secondary mb-3 text-xs" disabled={isRunning} onClick={async () => {
                        let verified = 0;
                        const videos = mediaItems.filter(item => item.type === 'video');
                        await Promise.all(videos.map(async item => {
                          try {
                            const duration = await getVideoDuration(item.url);
                            if (Number.isFinite(duration) && duration > 0) { onUpdateMediaItem({ ...item, duration }); verified++; }
                          } catch { /* Report the number that could be measured below. */ }
                        }));
                        setRunStatus(`Verified actual durations for ${verified}/${videos.length} videos. Original media files were preserved.`);
                      }}>Verify output durations</button>
                    )}
              {selectedNode ? (
                <div className="mt-4 rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-base font-semibold text-fg">{selectedNode.data.label}</div>
                      <div className="mt-1 font-mono text-[10px] text-fg-subtle">{selectedNode.id}</div>
                    </div>
                    <span className="rounded-md border border-fg/10 bg-inset px-2 py-1 text-[10px] text-fg-muted">
                      {selectedNodeMeta?.label || selectedNode.type}
                    </span>
                  </div>
                  {selectedNodeMeta && (
                    <div className="mt-3 text-xs leading-relaxed text-fg-muted">{selectedNodeMeta.description}</div>
                  )}
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      className="app-button app-secondary justify-center text-xs disabled:opacity-50"
                      disabled={!selectedNodeId}
                      onClick={handleDuplicateSelectedNode}
                    >
                      <Copy className="h-4 w-4" />
                      Duplicate
                    </button>
                    <button
                      className="app-button app-secondary justify-center text-xs disabled:opacity-50"
                      disabled={!selectedNodeId}
                      onClick={handleDeleteSelectedNode}
                    >
                      <Trash2 className="h-4 w-4" />
                      Delete
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-lg border border-dashed border-fg/10 p-4 text-sm text-fg-subtle">
                  Select a node to inspect its role, links, and parameters.
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-auto p-4">
              <div className="grid gap-3">
                {selectedNode && selectedShotLink && (
                  <div data-testid="node-shot-link" className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-fg-muted">Storyboard shot</div>
                    <select
                      aria-label="Linked storyboard shot"
                      value={selectedShotLink.status === 'none' ? '' : selectedShotLink.shotId}
                      onChange={(event) => linkShot(selectedNode, event.target.value || null)}
                      className="w-full rounded border border-fg/10 bg-inset p-1.5 text-xs text-fg"
                    >
                      <option value="">Not linked</option>
                      {selectedShotLink.status === 'missing' && <option value={selectedShotLink.shotId}>Missing shot</option>}
                      {shotPrompts.filter((shot) => shot.shotId).map((shot) => (
                        <option key={shot.shotId} value={shot.shotId}>{shotOptionLabel(shot)}</option>
                      ))}
                    </select>
                    {selectedShotLink.status === 'missing' && (
                      <div role="alert" className="mt-2 text-[11px] text-warn">The linked shot is no longer in the storyboard. Pick another shot or choose "Not linked".</div>
                    )}
                    {selectedShotLink.status === 'ok' && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {shotSourcesFor(selectedNode.type).map((source) => (
                          <button
                            key={source}
                            type="button"
                            className="app-button app-secondary px-2 py-1 text-[10px] disabled:opacity-50"
                            disabled={!shotSourceValue(selectedShotLink.shot, source)}
                            title="Copies the shot's current value into this node, replacing what the node holds"
                            onClick={() => takeFromShot(selectedNode, source)}
                          >
                            {source === 'picture' ? 'Use shot picture' : source === 'motion' ? 'Use motion prompt' : 'Use shot prompt'}
                          </button>
                        ))}
                        {canSendToShot(selectedNode.type) && (
                          <button
                            type="button"
                            className="app-button app-secondary px-2 py-1 text-[10px] disabled:opacity-50"
                            disabled={!selectedResult || !onUpdateShotPrompts || isRunning || sendingNodeId !== null}
                            title="Shows what changes in the shot, then adds this node's result as a new version"
                            onClick={() => drafts.openSend(selectedNode.id)}
                          >
                            {sendingNodeId === selectedNode.id ? 'Sending' : 'Send result to shot'}
                          </button>
                        )}
                      </div>
                    )}
                    {selectedShotLink.status === 'ok' && canSendToShot(selectedNode.type) && (
                      selectedResult ? (
                        <div className="mt-2 overflow-hidden rounded border border-fg/10 bg-black/50">
                          {selectedResult.type === 'video'
                            ? <video controls playsInline preload="metadata" src={selectedResult.url} className="h-24 w-full object-contain" />
                            : <img src={selectedResult.url} alt="Result to send" className="h-24 w-full object-contain" />}
                        </div>
                      ) : (
                        <div className="mt-2 text-[10px] text-fg-subtle">No result to send yet. Run the graph first.</div>
                      )
                    )}
                  </div>
                )}

                <div className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold uppercase tracking-[0.16em] text-fg-muted">Graph health</div>
                    <HealthIcon className={`h-4 w-4 ${graphHealth.tone}`} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-md bg-inset p-2">
                      <div className="text-lg font-semibold text-fg">{nodes.length}</div>
                      <div className="text-[10px] text-fg-subtle">Nodes</div>
                    </div>
                    <div className="rounded-md bg-inset p-2">
                      <div className="text-lg font-semibold text-fg">{edges.length}</div>
                      <div className="text-[10px] text-fg-subtle">Links</div>
                    </div>
                    <div className="rounded-md bg-inset p-2">
                      <div className="text-lg font-semibold text-fg">{validation.errors.length}</div>
                      <div className="text-[10px] text-fg-subtle">Issues</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                  <div className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-fg-muted">Connections</div>
                  <div className="grid gap-2 text-xs">
                    <div>
                      <div className="mb-1 text-[10px] uppercase tracking-[0.14em] text-fg-subtle">Incoming</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(selectedIncoming.length ? selectedIncoming : ['none']).map((item) => (
                          <span key={item} className="rounded border border-fg/10 bg-inset px-2 py-1 text-fg-muted">
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 text-[10px] uppercase tracking-[0.14em] text-fg-subtle">Outgoing</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(selectedOutgoing.length ? selectedOutgoing : ['none']).map((item) => (
                          <span key={item} className="rounded border border-fg/10 bg-inset px-2 py-1 text-fg-muted">
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {selectedParams.length > 0 && (
                  <div className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                    <div className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-fg-muted">Parameters</div>
                    <div className="grid gap-2">
                      {selectedParams.map((param) => (
                        <div key={param.key} className="flex items-center justify-between gap-3 rounded-md bg-inset px-2 py-1.5 text-xs">
                          <span className="text-fg-subtle">{param.key}</span>
                          <span className="truncate text-fg">{param.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedCapability && (
                  <div data-testid="node-capability-contract" className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                    <div className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-fg-muted">Execution contract</div>
                    <div className="grid gap-2 text-xs">
                      <div className="flex justify-between gap-3"><span className="text-fg-subtle">Provider</span><span className="text-right text-fg">{selectedCapability.provider}</span></div>
                      <div className="flex justify-between gap-3"><span className="text-fg-subtle">Tasks</span><span className="text-right text-fg">{selectedCapability.tasks.join(', ')}</span></div>
                      <div className="flex justify-between gap-3"><span className="text-fg-subtle">Inputs</span><span className="text-right text-fg">{Object.entries(selectedCapability.inputs).filter(([, value]) => Boolean(value)).map(([key, value]) => `${key}${value === 'required' ? ' required' : value === 'optional' ? ' optional' : ''}`).join(', ')}</span></div>
                      <div className="flex justify-between gap-3"><span className="text-fg-subtle">Setup</span><span className="text-right text-fg">{describeModelAvailabilityRequirement(selectedCapability)}</span></div>
                      <div className="flex justify-between gap-3"><span className="text-fg-subtle">Output evidence</span><span className="text-right text-fg">{describeModelStatus(selectedCapability)}</span></div>
                    </div>
                  </div>
                )}

                <div data-testid="node-native-finishing" className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-fg-muted"><Clapperboard className="h-4 w-4 text-accent" />Native finishing</div>
                  <p className="mb-3 text-[10px] leading-4 text-fg-subtle">Uses 2–100 saved videos from the latest Nodes run, in run order. Sources are normalized to the selected frame, 24 fps, H.264/AAC; source audio is kept and silent tracks are added only when absent. Remote-only URLs are rejected.</p>
                  <div className="mb-3 grid grid-cols-2 gap-2">
                    <label className="text-[10px] text-fg-subtle">Frame<select aria-label="Native finish frame" value={finishFormat} onChange={(event) => setFinishFormat(event.target.value as 'portrait' | 'landscape')} className="mt-1 w-full rounded border border-fg/10 bg-inset p-1.5 text-xs text-fg"><option value="portrait">1080 × 1920</option><option value="landscape">1920 × 1080</option></select></label>
                    <label className="text-[10px] text-fg-subtle">Timing<select aria-label="Native finish timing" value={finishSlotMode} onChange={(event) => setFinishSlotMode(event.target.value as 'source' | '8s')} className="mt-1 w-full rounded border border-fg/10 bg-inset p-1.5 text-xs text-fg"><option value="source">Source length</option><option value="8s">8-second slots</option></select></label>
                  </div>
                  <button className="app-button app-secondary w-full justify-center text-xs disabled:cursor-not-allowed disabled:opacity-50" disabled={finishableVideos.length < 2 || jobs.some((job) => job.kind === 'finish' && job.status === 'running')} onClick={() => { void handleNativeFinish(); }}>
                    <Clapperboard className="h-4 w-4" /> Finish {finishableVideos.length} videos
                  </button>
                </div>

                <div data-testid="node-job-queue" className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold uppercase tracking-[0.16em] text-fg-muted">Durable jobs</div>
                    <span className="text-[10px] text-fg-subtle">{jobs.length} saved</span>
                  </div>
                  <div className="grid gap-2">
                    {jobs.length ? jobs.slice(0, 8).map((job) => (
                      <div key={job.id} className="rounded-md border border-fg/10 bg-inset p-2">
                        <div className="flex items-center justify-between gap-2">
                          <button className="truncate text-left text-xs font-semibold text-fg hover:text-accent" onClick={() => { const nodeId = job.steps.find((step) => nodes.some((node) => node.id === step.nodeId))?.nodeId; if (nodeId) setSelectedNodeId(nodeId); }}>{job.kind === 'finish' ? 'Native finish' : `Graph · ${job.steps.length} steps`}</button>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] ${job.status === 'completed' ? 'bg-success/15 text-success' : job.status === 'running' ? 'bg-accent/15 text-accent' : job.status === 'failed' || job.status === 'interrupted' ? 'bg-danger/15 text-danger' : 'bg-fg/10 text-fg-muted'}`}>{job.status}</span>
                        </div>
                        <div className="mt-1 text-[10px] text-fg-subtle">{job.steps.filter((step) => step.status === 'completed').length}/{job.steps.length} complete · {formatDayTime(job.updatedAt)}</div>
                        {(job.error || job.steps[0]?.detail) && <div className="mt-1 line-clamp-2 text-[10px] text-fg-subtle">{job.error || job.steps[0]?.detail}</div>}
                        <details className="mt-2 text-[10px] text-fg-subtle">
                          <summary className="cursor-pointer select-none hover:text-fg-muted">Trace · {job.steps.length} step{job.steps.length === 1 ? '' : 's'}</summary>
                          <div className="mt-1 grid gap-1">
                            {job.steps.map((step) => <button key={step.id} className="flex w-full items-start justify-between gap-2 rounded bg-fg/[0.035] px-1.5 py-1 text-left" onClick={() => { if (nodes.some((node) => node.id === step.nodeId)) setSelectedNodeId(step.nodeId); }}><span className="min-w-0"><span className="block truncate text-fg-muted">{step.label}</span><span className="block line-clamp-2">{step.detail}</span></span><span className="shrink-0">{step.status}</span></button>)}
                          </div>
                        </details>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {(job.status === 'running' || job.status === 'queued') && <button className="app-button app-secondary px-2 py-1 text-[10px]" onClick={() => { void handleCancelJob(job); }}><Square className="h-3 w-3" />{job.kind === 'finish' ? 'Cancel now' : 'Stop after step'}</button>}
                          {(job.status === 'failed' || job.status === 'cancelled' || job.status === 'interrupted') && <button className="app-button app-secondary px-2 py-1 text-[10px]" onClick={() => handlePrepareRetry(job)} title="Runs the unchanged graph again; steps this run already finished are kept, not run or paid for again">Prepare retry (resume)</button>}
                          {job.outputMediaIds.length > 0 && <button className="app-button app-secondary px-2 py-1 text-[10px]" onClick={() => { const item = mediaItems.find((media) => job.outputMediaIds.includes(media.id)); if (item) { setRunResults((prev) => [item, ...prev.filter((entry) => entry.id !== item.id)].slice(0, 6)); setRunStatus(`Opened output ${item.name}.`); } }}>Open output</button>}
                        </div>
                      </div>
                    )) : <div className="text-xs text-fg-subtle">No saved jobs yet. Runs appear here and recover safely after restart.</div>}
                  </div>
                </div>

                <div className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold uppercase tracking-[0.16em] text-fg-muted">Run trace</div>
                    <ShieldCheck className="h-4 w-4 text-success" />
                  </div>
                  <div className="grid gap-2">
                    {runTracePreview.length > 0 ? (
                      runTracePreview.map((entry) => (
                        <div key={entry.id} className="rounded-md border border-fg/10 bg-inset p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-fg">{entry.label}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] ${
                                entry.status === 'done'
                                  ? 'bg-success/15 text-success'
                                  : entry.status === 'error'
                                    ? 'bg-danger/15 text-danger'
                                    : entry.status === 'running'
                                      ? 'bg-accent/15 text-accent'
                                      : 'bg-fg/10 text-fg-muted'
                              }`}
                            >
                              {entry.status}
                            </span>
                          </div>
                          <div className="mt-1 line-clamp-2 text-[10px] text-fg-subtle">{entry.detail}</div>
                        </div>
                      ))
                    ) : (
                      <div className="text-xs text-fg-subtle">No run trace yet.</div>
                    )}
                  </div>
                </div>

                {(runResults.length > 0 || runTextResults.length > 0) && (
                  <div className="rounded-lg border border-fg/10 bg-fg/[0.045] p-3">
                    <div className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-fg-muted">Latest outputs</div>
                    <div className="grid gap-2">
                      {runResults.slice(0, 3).map((item) => (
                        <div key={item.id} className="rounded-md border border-fg/10 bg-inset p-2">
                          <div className="aspect-video overflow-hidden rounded bg-black/50">
                            {item.type === 'video' ? (
                              <video controls playsInline preload="metadata" src={item.url} className="h-full w-full object-cover" />
                            ) : item.type === 'audio' ? (
                              <div className="flex h-full items-center justify-center px-2">
                                <audio controls src={item.url} className="w-full" />
                              </div>
                            ) : isLikelyImageUrl(item.url) ? (
                              <img src={item.url} alt={item.name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full items-center justify-center text-[10px] text-fg-subtle">
                                Output ready
                              </div>
                            )}
                          </div>
                          <div className="mt-2 truncate text-[10px] text-fg-muted">{item.name}</div>
                        </div>
                      ))}
                      {runTextResults.slice(0, 2).map((item) => (
                        <div key={item.id} className="rounded-md border border-fg/10 bg-inset p-2">
                          <div className="text-[10px] text-accent">{item.model}</div>
                          <div className="mt-1 line-clamp-4 whitespace-pre-wrap text-[11px] text-fg-muted">
                            {item.text}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

const NodeWorkspace: React.FC<NodeWorkspaceProps> = (props) => {
  return (
    <ReactFlowProvider>
      <NodeWorkspaceContent {...props} />
    </ReactFlowProvider>
  );
};

export default NodeWorkspace;
