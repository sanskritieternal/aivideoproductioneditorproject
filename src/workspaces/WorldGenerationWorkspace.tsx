import { formatDayTime } from '../utils/formatDay';
import { projectSerial } from '../services/lateResults';
import React, { useRef, useCallback, useEffect, useMemo, useState } from 'react';
import { useModelPrefs } from '../components/ModelPicker';
import { isModelOptionVisible } from '../services/modelPrefs';
import {
  MediaItem,
  SetDesignAsset,
  WorldGenerationEntry,
  WorldGenerationState,
} from '../types';
import {
  generateWorldFromImageFile,
  generateWorldFromImageUrl,
  generateWorldFromText,
  generateWorldFromVideoUrl,
  getWorldAssetUrls,
  hasWorldLabsApiKey,
  MARBLE_MODELS,
  MarbleModel,
} from '../services/worldLabsService';
import {
  getWorldModelGeneratedBy,
  getWorldModelLabel,
  getWorldModelOptionsForProvider,
} from '../services/worldModelProviderRegistry';
import { addWorldEntry, buildWorldEntry, worldMeshToSetDesignAsset } from '../services/worldHistory';
import { MagicWandIcon, UploadIcon } from '../components/icons';
import './generatorsCalm.css';
import { ActionBar } from '../components/calm/CalmParts';
import { defineModelCatalog } from '../services/modelCapabilityRegistry';
import { triggerDownload } from '../utils/helpers';
import { isWorldViewerUrl } from '../services/worldViewerUrl';

type WorldMode = 'text' | 'image' | 'video';

type WorldGenerationWorkspaceProps = {
  worldGen: WorldGenerationState | null;
  onChange: (next: WorldGenerationState) => void;
  onAddGeneratedMedia?: (item: MediaItem) => void;
  onSendToSetDesign?: (asset: SetDesignAsset) => void;
};

const DEFAULT_WORLD_STATE: WorldGenerationState = { history: [] };
const WORLD_MODEL_OPTIONS = defineModelCatalog(['world-workspace', 'project-hub', 'assistant'], 'world', getWorldModelOptionsForProvider('worldlabs'), () => ({
  tasks: ['world-generation'],
  inputs: { prompt: true, image: 'optional', video: 'optional' },
  availability: { kind: 'provider-configuration', providerSetting: 'worldlabs' },
  notes: 'World Labs output remains live-output unverified until a real returned world and its viewer assets pass persistence checks.',
}));

const buildId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `world_${Date.now()}_${Math.random().toString(16).slice(2)}`;
};

const toDisplayDate = (value?: string) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return formatDayTime(parsed);
};


const WorldGenerationWorkspace: React.FC<WorldGenerationWorkspaceProps> = ({
  worldGen,
  onChange,
  onAddGeneratedMedia,
  onSendToSetDesign,
}) => {
  useModelPrefs();
  const [worldState, setWorldState] = useState<WorldGenerationState>(worldGen || DEFAULT_WORLD_STATE);
  const worldStateRef = useRef(worldState); worldStateRef.current = worldState;
  const [mode, setMode] = useState<WorldMode>('text');
  const [worldName, setWorldName] = useState('New World');
  const [prompt, setPrompt] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [isPano, setIsPano] = useState(false);
  const [model, setModel] = useState<MarbleModel>(MARBLE_MODELS.PLUS);
  const [status, setStatus] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(() => hasWorldLabsApiKey());
  const [viewerUrl, setViewerUrl] = useState<string | null>(null);
  const [viewerTitle, setViewerTitle] = useState<string>('Splat Viewer');
  const worldModelOptions = useMemo(() => WORLD_MODEL_OPTIONS, []);

  const emitChange = useCallback((next: WorldGenerationState) => {
    setWorldState(next);
    onChange(next);
  }, [onChange]);

  useEffect(() => {
    setWorldState(worldGen || DEFAULT_WORLD_STATE);
  }, [worldGen]);

  useEffect(() => {
    if (!selectedId && worldState.history.length > 0) {
      setSelectedId(worldState.history[0].id);
    }
  }, [selectedId, worldState.history]);

  const imagePreviewUrl = useMemo(() => {
    if (imageFile) return URL.createObjectURL(imageFile);
    return imageUrl.trim() || null;
  }, [imageFile, imageUrl]);

  useEffect(() => {
    return () => {
      if (imageFile && imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imageFile, imagePreviewUrl]);

  const selectedWorld = worldState.history.find((entry) => entry.id === selectedId) || null;

  const handleGenerate = async () => {
    const keyAvailable = hasWorldLabsApiKey();
    setHasKey(keyAvailable);
    if (!keyAvailable) {
      setStatus('Add your World Labs API key in Settings.');
      return;
    }

    const trimmedPrompt = prompt.trim();
    const trimmedName = worldName.trim() || 'New World';
    const trimmedImageUrl = imageUrl.trim();
    const trimmedVideoUrl = videoUrl.trim();

    if (mode === 'text' && !trimmedPrompt) {
      setStatus('Add a prompt to generate a world.');
      return;
    }
    if (mode === 'image' && !imageFile && !trimmedImageUrl) {
      setStatus('Upload or paste an image URL.');
      return;
    }
    if (mode === 'video' && !trimmedVideoUrl) {
      setStatus('Paste a video URL.');
      return;
    }

    setIsGenerating(true);
    setStatus('Starting world generation...');
    const startedIn = projectSerial();
    try {
      let world;
      if (mode === 'image') {
        if (imageFile) {
          world = await generateWorldFromImageFile(
            trimmedName,
            imageFile,
            trimmedPrompt || undefined,
            isPano,
            model,
            (msg) => setStatus(msg),
          );
        } else {
          world = await generateWorldFromImageUrl(
            trimmedName,
            trimmedImageUrl,
            trimmedPrompt || undefined,
            isPano,
            model,
            (msg) => setStatus(msg),
          );
        }
      } else if (mode === 'video') {
        world = await generateWorldFromVideoUrl(
          trimmedName,
          trimmedVideoUrl,
          trimmedPrompt || undefined,
          model,
          (msg) => setStatus(msg),
        );
      } else {
        world = await generateWorldFromText(
          trimmedName,
          trimmedPrompt,
          model,
          (msg) => setStatus(msg),
        );
      }

      const entry = buildWorldEntry(world, getWorldAssetUrls(world), {
        mode,
        name: trimmedName,
        prompt: trimmedPrompt,
        imageUrl: trimmedImageUrl,
        videoUrl: trimmedVideoUrl,
        isPano,
        model,
      });
      // Another film opened meanwhile: its history is not this one (audit F-0505).
      if (projectSerial() !== startedIn) { setStatus('World ready. It was asked for in another project, so it was not added here.'); return; }
      emitChange(addWorldEntry(worldStateRef.current, entry));
      setSelectedId(entry.id);
      setStatus('World ready.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'World generation failed.';
      setStatus(message);
      if (message.toLowerCase().includes('api key')) {
        setHasKey(false);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const addAssetToLibrary = useCallback((label: string, url?: string | null, type: MediaItem['type'] = 'image') => {
    if (!url || !onAddGeneratedMedia) return false;
    const item: MediaItem = {
      id: buildId(),
      name: label,
      type,
      url,
      source: 'generated',
      generatedBy: getWorldModelGeneratedBy(selectedWorld?.model || model),
    };
    onAddGeneratedMedia(item);
    return true;
  }, [model, onAddGeneratedMedia, selectedWorld?.model]);

  const handleSaveAllAssets = () => {
    if (!selectedWorld) return;
    const saved = [
      addAssetToLibrary(`${selectedWorld.name}_mesh.glb`, selectedWorld.assets.meshUrl || null),
      addAssetToLibrary(`${selectedWorld.name}_panorama.jpg`, selectedWorld.assets.panoramaUrl || null),
      addAssetToLibrary(`${selectedWorld.name}_thumbnail.jpg`, selectedWorld.assets.thumbnailUrl || null),
      addAssetToLibrary(`${selectedWorld.name}_splat_full.spz`, selectedWorld.assets.splatFullResUrl || null),
    ].some(Boolean);
    if (!saved) {
      setStatus('No downloadable assets found for this world.');
      return;
    }
    setStatus('Assets saved to Library.');
  };

  const handleSendToSetDesign = () => {
    if (!selectedWorld?.assets.meshUrl || !onSendToSetDesign) {
      setStatus('No mesh available to send to Set Design.');
      return;
    }
    const asset = worldMeshToSetDesignAsset(selectedWorld);
    if (asset) onSendToSetDesign(asset);
    setStatus('Mesh sent to Set Design.');
  };

  const handleOpenViewer = (url?: string | null, title?: string) => {
    if (!url) {
      setStatus('Viewer URL not available for this world.');
      return;
    }
    if (!isWorldViewerUrl(url)) {
      setStatus('The in-app viewer shows only World Labs viewer pages. Use "Open Viewer (New Tab)" for this address.');
      return;
    }
    setViewerTitle(title || 'Splat Viewer');
    setViewerUrl(url);
  };

  return (
    <div className="studio-workspace wb-shell">
      <header className="wb-topbar">
        <ActionBar title="World Generation" hint="Generate explorable environments with World Model providers, manage results, and save assets.">
          <button
            className="app-button app-primary text-sm"
            onClick={handleGenerate}
            disabled={isGenerating || !hasKey}
            title={hasKey ? undefined : 'Add a key for the world provider in Settings first'}
          >
            <MagicWandIcon className="w-4 h-4" />
            {isGenerating ? 'Generating World...' : 'Generate World'}
          </button>
        </ActionBar>
      </header>

      <div className="wb-body">
        <section className="wb-inspector">
          <div className="wb-inspector__stack">
            {!hasKey && (
              <div className="app-panel p-3 text-sm text-warn border border-warn/40 bg-warn/10">
                Add your World Labs API key in Settings to generate worlds.
              </div>
            )}
            <div className="app-panel p-5 space-y-5">
            <div className="flex flex-wrap gap-2">
              {(['text', 'image', 'video'] as WorldMode[]).map((value) => (
                <button
                  key={value}
                  className={`app-button text-xs ${mode === value ? 'app-primary' : 'app-secondary'}`}
                  onClick={() => setMode(value)}
                >
                  {value}
                </button>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs uppercase tracking-[0.2em] text-fg-muted">World Name</label>
                <input aria-label="World Name"
                  className="app-input mt-2"
                  value={worldName}
                  onChange={(event) => setWorldName(event.target.value)}
                />
              </div>
              <div>
                <label className="text-xs uppercase tracking-[0.2em] text-fg-muted">World Model</label>
                <select aria-label="World Model"
                  className="app-select mt-2"
                  value={model}
                  onChange={(event) => setModel(event.target.value as MarbleModel)}
                >
                  {worldModelOptions.filter((option) => isModelOptionVisible(option.id, 'world-workspace', model)).map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs uppercase tracking-[0.2em] text-fg-muted">Prompt</label>
              <textarea
                className="app-textarea mt-2 h-28"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="Describe the world, atmosphere, and key landmarks..."
              />
            </div>

            {mode === 'image' && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="app-panel p-4 border border-dashed border-line-strong space-y-3">
                  <label className="text-xs uppercase tracking-[0.2em] text-fg-muted">Image Input</label>
                  {imagePreviewUrl ? (
                    <img src={imagePreviewUrl} alt="World input" className="w-full rounded-lg object-cover" />
                  ) : (
                    <p className="text-xs text-fg-subtle">Upload an image or paste a URL.</p>
                  )}
                  <label className="app-button app-secondary text-xs cursor-pointer inline-flex items-center gap-2">
                    <UploadIcon className="w-4 h-4" />
                    Upload Image
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0] || null;
                        setImageFile(file);
                        if (file) setImageUrl('');
                        event.currentTarget.value = '';
                      }}
                    />
                  </label>
                  <input
                    className="app-input text-xs"
                    value={imageUrl}
                    onChange={(event) => {
                      setImageUrl(event.target.value);
                      if (event.target.value) setImageFile(null);
                    }}
                    placeholder="https://..."
                  />
                  <label className="flex items-center gap-2 text-xs text-fg-muted">
                    <input
                      type="checkbox"
                      checked={isPano}
                      onChange={(event) => setIsPano(event.target.checked)}
                    />
                    Image is 360° panorama
                  </label>
                </div>
              </div>
            )}

            {mode === 'video' && (
              <div className="app-panel p-4 border border-dashed border-line-strong space-y-2">
                <label className="text-xs uppercase tracking-[0.2em] text-fg-muted">Video URL</label>
                <input
                  className="app-input"
                  value={videoUrl}
                  onChange={(event) => setVideoUrl(event.target.value)}
                  placeholder="https://..."
                />
                <p className="text-[10px] text-fg-subtle">Video uploads are not supported yet, use a URL.</p>
              </div>
            )}

            {status && <p className="text-xs text-fg-muted">{status}</p>}
            </div>
          </div>
        </section>

        <aside className="wb-stage">
          <section className="wb-hero" aria-label="World viewer stage">
            <div className="wb-hero__head">
              <span className="uppercase tracking-[0.16em]">World Stage</span>
              <span>{selectedWorld ? getWorldModelLabel(selectedWorld.model) : 'No world yet'}</span>
            </div>
            <div className="wb-hero__frame">
              {selectedWorld?.assets.thumbnailUrl ? (
                <img
                  src={selectedWorld.assets.thumbnailUrl}
                  alt={selectedWorld.name}
                  className="wb-hero__media"
                />
              ) : (
                <div className="wb-hero__empty">
                  <div className="wb-hero__empty-title">Your world stage is ready</div>
                  <p className="text-xs">Choose a mode, describe the environment in the left rail, and press Generate World.</p>
                </div>
              )}
            </div>
            {selectedWorld && (
              <div className="wb-hero__footer">
                <div className="wb-hero__meta">
                  <p className="text-xs font-medium text-fg truncate">{selectedWorld.name}</p>
                  <p className="text-[11px] text-fg-muted truncate">{toDisplayDate(selectedWorld.createdAt)}</p>
                </div>
                <div className="wb-hero__actions">
                  <button
                    type="button"
                    className="app-button app-secondary text-xs"
                    onClick={() => handleOpenViewer(selectedWorld.assets.viewUrl, selectedWorld.name)}
                    disabled={!selectedWorld.assets.viewUrl}
                  >
                    Open Viewer (In-App)
                  </button>
                  <button type="button" className="app-button app-primary text-xs" onClick={handleSaveAllAssets}>
                    Save All Assets
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="app-panel p-4 space-y-3">
            <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">World History</div>
              {worldState.history.length === 0 && (
                <p className="text-xs text-fg-subtle">No worlds generated yet.</p>
              )}
              <div className="space-y-2 max-h-[320px] overflow-auto pr-1">
                {worldState.history.map((entry) => (
                  <button
                    key={entry.id}
                    className={`w-full flex items-center gap-3 text-left p-3 rounded-lg border ${entry.id === selectedId ? 'border-accent bg-accent/30' : 'border-line bg-card/60'}`}
                    onClick={() => setSelectedId(entry.id)}
                  >
                    {entry.assets.thumbnailUrl ? (
                      <img
                        src={entry.assets.thumbnailUrl}
                        alt={entry.name}
                        className="w-12 h-12 rounded-md object-cover"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-md bg-raised" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs text-fg truncate">{entry.name}</p>
                      <p className="text-[10px] text-fg-subtle">{getWorldModelLabel(entry.model)}</p>
                      <p className="text-[10px] text-fg-subtle">{toDisplayDate(entry.createdAt)}</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            <section className="app-panel p-4 space-y-3">
              <div className="text-xs uppercase tracking-[0.2em] text-fg-muted">Selected World</div>
              {!selectedWorld && <p className="text-xs text-fg-subtle">Select a world to manage assets.</p>}
              {selectedWorld && (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm text-fg">{selectedWorld.name}</p>
                    <p className="text-[10px] text-fg-subtle">{getWorldModelLabel(selectedWorld.model)}</p>
                  </div>
                  {selectedWorld.assets.thumbnailUrl && (
                    <img
                      src={selectedWorld.assets.thumbnailUrl}
                      alt={selectedWorld.name}
                      className="w-full rounded-lg object-cover"
                    />
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      className="app-button app-secondary text-xs"
                      onClick={() => {
                        handleOpenViewer(selectedWorld.assets.viewUrl, selectedWorld.name);
                      }}
                    >
                      Open Viewer (In-App)
                    </button>
                    <button
                      className="app-button app-tertiary text-xs"
                      onClick={handleSaveAllAssets}
                    >
                      Save All Assets
                    </button>
                  </div>
                  <button
                    className="app-button app-secondary text-xs w-full"
                    onClick={() => {
                      const raw = selectedWorld.assets.viewUrl;
                      if (!raw) return;
                      try {
                        const parsed = new URL(raw);
                        if (parsed.protocol === 'https:') {
                          window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
                        }
                      } catch {
                        // ignore invalid viewer URL
                      }
                    }}
                    disabled={!selectedWorld.assets.viewUrl}
                  >
                    Open Viewer (New Tab)
                  </button>
                  <div className="space-y-2">
                    <button
                      className="app-button app-primary text-xs w-full"
                      onClick={handleSendToSetDesign}
                      disabled={!selectedWorld.assets.meshUrl || !onSendToSetDesign}
                    >
                      Add Mesh to Set Design
                    </button>
                    <button
                      className="app-button app-secondary text-xs w-full"
                      onClick={() => addAssetToLibrary(`${selectedWorld.name}_mesh.glb`, selectedWorld.assets.meshUrl || null)}
                    >
                      Save Mesh (GLB)
                    </button>
                    <button
                      className="app-button app-tertiary text-xs w-full"
                      onClick={() => {
                        // window.open just hands this to the system browser (invisible to the
                        // app, no file anywhere it can see) — a real download link instead
                        // goes through Electron's own download manager.
                        if (selectedWorld.assets.meshUrl) triggerDownload(selectedWorld.assets.meshUrl, `${selectedWorld.name}_mesh.glb`);
                      }}
                      disabled={!selectedWorld.assets.meshUrl}
                    >
                      Download Mesh (GLB)
                    </button>
                    <button
                      className="app-button app-secondary text-xs w-full"
                      onClick={() => addAssetToLibrary(`${selectedWorld.name}_splat_full.spz`, selectedWorld.assets.splatFullResUrl || null)}
                      disabled={!selectedWorld.assets.splatFullResUrl}
                    >
                      Save Splat (Full)
                    </button>
                    <button
                      className="app-button app-tertiary text-xs w-full"
                      onClick={() => {
                        if (selectedWorld.assets.splatFullResUrl) triggerDownload(selectedWorld.assets.splatFullResUrl, `${selectedWorld.name}_splat_full.spz`);
                      }}
                      disabled={!selectedWorld.assets.splatFullResUrl}
                    >
                      Download Splat (Full)
                    </button>
                    <button
                      className="app-button app-secondary text-xs w-full"
                      onClick={() => addAssetToLibrary(`${selectedWorld.name}_panorama.jpg`, selectedWorld.assets.panoramaUrl || null)}
                    >
                      Save Panorama
                    </button>
                    <button
                      className="app-button app-secondary text-xs w-full"
                      onClick={() => addAssetToLibrary(`${selectedWorld.name}_thumbnail.jpg`, selectedWorld.assets.thumbnailUrl || null)}
                    >
                      Save Thumbnail
                    </button>
                  </div>
                  {!selectedWorld.assets.meshUrl && selectedWorld.assets.splatFullResUrl && (
                    <div className="app-panel p-3 border border-line/60 text-[10px] text-fg-muted space-y-2">
                      <p>Mesh conversion is not available in the World Labs API yet.</p>
                      <button className="app-button app-tertiary text-[10px] w-full" disabled>
                        Convert Splat → Mesh (Coming soon)
                      </button>
                    </div>
                  )}
                  <div className="text-[10px] text-fg-subtle space-y-1">
                    {selectedWorld.assets.splatFullResUrl && (
                      <p className="truncate">Splat full: {selectedWorld.assets.splatFullResUrl}</p>
                    )}
                    {selectedWorld.assets.splat500kUrl && (
                      <p className="truncate">Splat 500k: {selectedWorld.assets.splat500kUrl}</p>
                    )}
                    {selectedWorld.assets.splat100kUrl && (
                      <p className="truncate">Splat 100k: {selectedWorld.assets.splat100kUrl}</p>
                    )}
                  </div>
                </div>
              )}
            </section>
        </aside>
      </div>

      {viewerUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="bg-panel border border-line rounded-2xl shadow-2xl w-full max-w-6xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-4 border-b border-line flex items-center justify-between">
              <div className="text-sm font-semibold text-fg">{viewerTitle}</div>
              <button onClick={() => setViewerUrl(null)} className="text-fg-muted hover:text-fg text-xl font-bold">&times;</button>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-black/70">
              <iframe
                title={viewerTitle}
                src={viewerUrl}
                sandbox="allow-scripts allow-same-origin allow-popups"
                referrerPolicy="no-referrer"
                className="w-full h-[70vh] rounded-lg border border-line"
              />
              <p className="text-[10px] text-fg-subtle mt-3">
                If the viewer blocks embedding, use "Open Viewer (New Tab)".
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WorldGenerationWorkspace;
