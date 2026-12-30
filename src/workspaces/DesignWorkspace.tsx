import React, { useSyncExternalStore, useEffect, useMemo, useRef, useState } from 'react';
import { rememberDesign, replaceQuestion, replacedCount, subscribeDesignUndo, takeBackDesign } from '../services/designUndo';
import { confirmAction } from '../services/appDialogs';
import {
  DesignCanvasElement,
  DesignCanvasPreset,
  DesignCanvasState,
  MediaItem,
} from '../types';
import {
  DESIGN_CANVAS_PRESETS,
  addDesignElement,
  createDefaultDesignState,
  duplicateDesignElement,
  moveDesignElementLayer,
  normalizeDesignState,
  removeDesignElement,
  resizeDesignCanvas,
  updateDesignElement,
} from '../utils/designCanvas';
import {
  AddIcon,
  DownloadIcon,
  LayersIcon,
  SparklesIcon,
  TextIcon,
  TrashIcon,
} from '../components/icons';
import { getBase64FromUrl } from '../utils/helpers';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { removeBackgroundWithRembg } from '../services/replicateService';
import { useLivePage } from '../mcp/livePage';
import { ActionBar } from '../components/calm/CalmParts';
import { PriceLine } from '../components/PriceLine';
import { DESIGN_TEMPLATES, buildDesignFromTemplate, designLineHeight, getDesignTemplate, type DesignTemplateGroup } from '../data/designTemplates';
import { renderDesignToPng, renderDesignToSvg } from '../services/designRender';
import { drawPlainPicture, loadPlainPictureModel, plainPictureModels, savePlainPictureModel } from '../services/plainPicture';
import { loadBrandKits, useActiveBrandKit } from '../services/brandKitStore';
import './generatorsCalm.css';

interface DesignWorkspaceProps {
  designState: DesignCanvasState | null;
  onChange: (state: DesignCanvasState) => void;
  mediaItems: MediaItem[];
  projectName?: string | null;
  apiKeyReady?: boolean;
  onAddGeneratedMedia: (item: MediaItem) => void;
  onExportDesign: (dataUrl: string, name: string, sendToTimeline?: boolean) => void | Promise<void>;
}

const TEMPLATE_GROUPS: DesignTemplateGroup[] = ['Titles', 'Thumbnails', 'Posts', 'Stories', 'Posters'];

type CanvasAction = {
  id: string;
  mode: 'move' | 'resize';
  startClientX: number;
  startClientY: number;
  element: DesignCanvasElement;
};

const PRESET_ORDER: DesignCanvasPreset[] = ['16:9', '9:16', '1:1', '4:5'];

const safeFileName = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.-]/gi, '')
    .replace(/^_+|_+$/g, '')
    || 'design';

const getGenerationAspectRatio = (preset: DesignCanvasPreset): '1:1' | '16:9' | '9:16' | '3:4' => {
  if (preset === '4:5') return '3:4';
  return preset;
};

const DesignWorkspace: React.FC<DesignWorkspaceProps> = ({
  designState,
  onChange,
  mediaItems,
  projectName,
  apiKeyReady,
  onAddGeneratedMedia,
  onExportDesign,
}) => {
  const kit = useActiveBrandKit();
  useEffect(() => { void loadBrandKits(); }, []);
  const [pictureModel, setPictureModel] = useState(loadPlainPictureModel);
  const models = plainPictureModels();
  const model = models.find((entry) => entry.id === pictureModel) ?? models[0];
  const stageRef = useRef<HTMLDivElement>(null);
  const design = useMemo(() => normalizeDesignState(designState), [designState]);
  const designRef = useRef(design);
  const [stageScale, setStageScale] = useState(1);
  const [action, setAction] = useState<CanvasAction | null>(null);
  const [aiPrompt, setAiPrompt] = useState('cinematic product background, clean negative space, premium lighting');
  const [isGenerating, setIsGenerating] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    designRef.current = design;
  }, [design]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const updateScale = () => {
      const rect = stage.getBoundingClientRect();
      setStageScale(rect.width > 0 ? rect.width / Math.max(1, design.width) : 1);
    };
    updateScale();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScale) : null;
    observer?.observe(stage);
    window.addEventListener('resize', updateScale);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateScale);
    };
  }, [design.width]);

  useEffect(() => {
    if (!designState) {
      onChange(createDefaultDesignState('16:9'));
    }
  }, [designState, onChange]);

  const imageAssets = useMemo(
    () => mediaItems.filter((item) => item.type === 'image'),
    [mediaItems],
  );

  const selectedElement = useMemo(
    () => design.elements.find((element) => element.id === design.selectedElementId) || null,
    [design.elements, design.selectedElementId],
  );

  const setDesign = (updater: (current: DesignCanvasState) => DesignCanvasState) => {
    onChange(updater(normalizeDesignState(designRef.current)));
  };

  const selectElement = (id: string | null) => {
    onChange({ ...design, selectedElementId: id, updatedAt: new Date().toISOString() });
  };

  const addText = () => {
    setDesign((current) => addDesignElement(current, {
      type: 'text',
      name: 'Headline',
      text: 'Your title',
      x: Math.round(current.width * 0.18),
      y: Math.round(current.height * 0.42),
      width: Math.round(current.width * 0.64),
    }));
  };

  const addShape = (shape: 'rect' | 'ellipse') => {
    setDesign((current) => addDesignElement(current, {
      type: 'shape',
      name: shape === 'ellipse' ? 'Ellipse' : 'Rectangle',
      shape,
      x: Math.round(current.width * 0.34),
      y: Math.round(current.height * 0.36),
      width: Math.round(current.width * 0.32),
      height: Math.round(current.height * 0.18),
      fill: shape === 'ellipse' ? '#F97316' : '#2563EB',
      borderRadius: shape === 'ellipse' ? 999 : 16,
    }));
  };

  const addImageAsset = (item: MediaItem) => {
    setDesign((current) => addDesignElement(current, {
      type: 'image',
      name: item.name || 'Image',
      mediaId: item.id,
      imageUrl: item.url,
      x: Math.round(current.width * 0.28),
      y: Math.round(current.height * 0.22),
      width: Math.round(current.width * 0.44),
      height: Math.round(current.height * 0.44),
    }));
  };

  const brandLogo = kit?.logos[0];
  /** Replaces the canvas with a template in the brand's colours, fonts and logo. */
  const applyTemplate = (id: string) => {
    const template = getDesignTemplate(id);
    if (!template) throw new Error(`Unknown template. Use one of: ${DESIGN_TEMPLATES.map((entry) => entry.id).join(', ')}.`);
    // The picture on the canvas (or the newest one of the project) goes into the template's picture box.
    const used = [...design.elements].reverse().find((element) => element.type === 'image' && element.mediaId)?.mediaId;
    const picture = imageAssets.find((item) => item.id === used) ?? imageAssets[imageAssets.length - 1];
    const next = buildDesignFromTemplate(template, {
      identity: kit?.identity, preset: design.preset, name: design.name,
      logo: brandLogo ? { url: brandLogo.url } : undefined,
      picture: picture ? { mediaId: picture.id, url: picture.url } : undefined,
      words: template.id === 'title' && projectName ? { headline: projectName } : undefined,
    });
    rememberDesign(designState);
    onChange(next);
    return next;
  };
  const replaced = useSyncExternalStore(subscribeDesignUndo, replacedCount);
  const chooseTemplate = async (id: string) => {
    const question = replaceQuestion(designState);
    if (question && !(await confirmAction(question, { title: 'Use this template?', confirmLabel: 'Replace' }))) return;
    applyTemplate(id);
  };
  const undoReplace = () => { const previous = takeBackDesign(); if (previous) onChange(previous); };

  const handlePointerDown = (event: React.PointerEvent, element: DesignCanvasElement, mode: CanvasAction['mode'] = 'move') => {
    event.stopPropagation();
    if (element.locked) {
      selectElement(element.id);
      return;
    }
    setAction({
      id: element.id,
      mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      element,
    });
    selectElement(element.id);
  };

  useEffect(() => {
    if (!action) return;

    const handleMove = (event: PointerEvent) => {
      const stage = stageRef.current;
      const current = designRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const scaleX = current.width / Math.max(1, rect.width);
      const scaleY = current.height / Math.max(1, rect.height);
      const deltaX = (event.clientX - action.startClientX) * scaleX;
      const deltaY = (event.clientY - action.startClientY) * scaleY;
      if (action.mode === 'resize') {
        onChange(updateDesignElement(current, action.id, {
          width: Math.max(32, Math.round(action.element.width + deltaX)),
          height: Math.max(32, Math.round(action.element.height + deltaY)),
        }));
        return;
      }
      onChange(updateDesignElement(current, action.id, {
        x: Math.round(action.element.x + deltaX),
        y: Math.round(action.element.y + deltaY),
      }));
    };

    const handleUp = () => setAction(null);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [action, onChange]);

  const updateSelected = (updates: Partial<DesignCanvasElement>) => {
    if (!selectedElement) return;
    setDesign((current) => updateDesignElement(current, selectedElement.id, updates));
  };

  /** Generates an image (paid) and adds it to the media bin and as a layer. Throws on errors. */
  const generateLayer = async (rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (!prompt) throw new Error('Enter a prompt first.');
    if (model.id === 'imagen' && apiKeyReady === false) throw new Error('Add a Gemini API key first, or choose another picture model.');
    const item = await drawPlainPicture({ model: model.id, prompt, aspectRatio: getGenerationAspectRatio(designRef.current.preset) });
    onAddGeneratedMedia(item);
    setDesign((current) => addDesignElement(current, {
      type: 'image',
      name: item.name || 'AI asset',
      mediaId: item.id,
      imageUrl: item.url,
      prompt,
      x: Math.round(current.width * 0.18),
      y: Math.round(current.height * 0.14),
      width: Math.round(current.width * 0.64),
      height: Math.round(current.height * 0.58),
    }));
    return item;
  };

  const handleGenerateAsset = async () => {
    if (!aiPrompt.trim()) return;
    setIsGenerating(true);
    setStatus(null);
    try {
      await generateLayer(aiPrompt);
      setStatus('Generated asset added to canvas.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setIsGenerating(false);
    }
  };

  /** Renders the canvas to PNG and hands it to the media bin (and timeline). Throws on errors. */
  const exportDesign = async (sendToTimeline = false) => {
    const current = designRef.current;
    const dataUrl = await renderDesignToPng(current, mediaItems);
    const name = `${safeFileName(projectName || current.name)}_${current.preset}_${Date.now()}.png`;
    await onExportDesign(dataUrl, name, sendToTimeline);
    return name;
  };

  const saveSvg = async () => {
    setIsExporting(true);
    setStatus(null);
    try {
      const svg = await renderDesignToSvg(designRef.current, mediaItems);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      link.download = `${safeFileName(projectName || designRef.current.name)}_${designRef.current.preset}.svg`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      setStatus('Saved an SVG file. Its text and shapes stay sharp at any print size.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setIsExporting(false);
    }
  };

  /** Cuts the background away from the selected picture (paid). The old picture stays in the Media Bin. */
  const cutOutSelected = async () => {
    if (selectedElement?.type !== 'image') return;
    const url = mediaItems.find((item) => item.id === selectedElement.mediaId)?.url || selectedElement.imageUrl;
    if (!url) return;
    const layerId = selectedElement.id;
    setIsGenerating(true);
    setStatus('Removing the background…');
    try {
      const gate = checkSpend({ provider: 'replicate' });
      if (!gate.ok) throw new Error(gate.reason || 'The spending limit stops this.');
      recordSpend({ provider: 'replicate' });
      const item = await removeBackgroundWithRembg(await getBase64FromUrl(url));
      onAddGeneratedMedia(item);
      setDesign((current) => updateDesignElement(current, layerId, { mediaId: item.id, imageUrl: item.url, fit: 'contain' }));
      setStatus('Background removed.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleExport = async (sendToTimeline = false) => {
    setIsExporting(true);
    setStatus(null);
    try {
      await exportDesign(sendToTimeline);
      setStatus(sendToTimeline ? 'Exported PNG and sent it to the timeline.' : 'Exported PNG to the media bin.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setIsExporting(false);
    }
  };

  // MCP (design_* tools): the same actions as the buttons while this page is open.
  useLivePage('design', {
    settings: { aiPrompt: { value: aiPrompt, set: setAiPrompt, type: 'string' } },
    info: () => ({ status, isGenerating, isExporting }),
    actions: {
      apply_template: (args) => {
        const kind = String(args.kind ?? '');
        const next = applyTemplate(kind);
        return { template: kind, layers: next.elements.map((element) => ({ id: element.id, name: element.name, type: element.type })) };
      },
      export_png: async (args) => ({ name: await exportDesign(args.sendToTimeline === true), sentToTimeline: args.sendToTimeline === true }),
      generate_layer: async (args) => {
        const item = await generateLayer(String(args.prompt ?? ''));
        return { mediaItem: { id: item.id, name: item.name, url: item.url } };
      },
    },
  });

  const sortedElements = [...design.elements].sort((a, b) => b.zIndex - a.zIndex);
  const stageAspect = `${design.width} / ${design.height}`;

  return (
    <div className="design-workspace h-full bg-surface text-fg flex flex-col overflow-auto xl:overflow-hidden">
      <div className="gn-bar-wrap px-3 pt-3">
      <ActionBar title="AI Design Canvas" hint="Compose thumbnails, title cards, posters, lower thirds, and social covers from generated or library assets.">
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_ORDER.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setDesign((current) => resizeDesignCanvas(current, preset))}
              className={`px-3 py-2 rounded-lg border text-xs ${design.preset === preset ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-panel text-fg-muted hover:bg-card'}`}
              title={`${DESIGN_CANVAS_PRESETS[preset].label} ${preset}`}
            >
              {preset}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleExport(false)}
            disabled={isExporting}
            className="app-button app-secondary disabled:opacity-50"
            title="Export PNG to media bin"
          >
            <DownloadIcon className="w-4 h-4" />
            Export
          </button>
          <button type="button" onClick={() => { void saveSvg(); }} disabled={isExporting} className="app-button app-secondary disabled:opacity-50" title="Save an SVG file for print: text and shapes stay sharp at any size">
            <DownloadIcon className="w-4 h-4" />
            SVG
          </button>
          <button
            type="button"
            onClick={() => handleExport(true)}
            disabled={isExporting}
            className="app-button app-primary disabled:opacity-50"
            title="Export PNG and add it to the timeline"
          >
            <AddIcon className="w-4 h-4" />
            Timeline
          </button>
        </div>
      </ActionBar>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[280px_minmax(0,1fr)_300px] overflow-auto xl:overflow-hidden">
        <aside className="border-b xl:border-b-0 xl:border-r border-line bg-panel/70 xl:overflow-y-auto">
          <div className="p-4 space-y-4">
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs uppercase tracking-widest text-fg-subtle">Tools</h3>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={addText} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-card hover:bg-raised text-sm" title="Add text">
                  <TextIcon className="w-4 h-4" /> Text
                </button>
                <button type="button" onClick={() => addShape('rect')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-card hover:bg-raised text-sm" title="Add rectangle">
                  <AddIcon className="w-4 h-4" /> Rect
                </button>
                <button type="button" onClick={() => addShape('ellipse')} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-card hover:bg-raised text-sm" title="Add ellipse">
                  <AddIcon className="w-4 h-4" /> Circle
                </button>
                <button
                  type="button"
                  onClick={() => selectedElement && setDesign((current) => duplicateDesignElement(current, selectedElement.id))}
                  disabled={!selectedElement}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-card hover:bg-raised disabled:opacity-40 text-sm"
                  title="Duplicate selected layer"
                >
                  <LayersIcon className="w-4 h-4" /> Duplicate
                </button>
              </div>
            </section>

            <section>
              <h3 className="text-xs uppercase tracking-widest text-fg-subtle mb-2">Templates</h3>
              <p className="mb-2 text-xs text-fg-muted">{kit ? `In the colours of "${kit.name}". ` : ''}A template replaces the layers on the canvas. All words stay editable.</p>
              {replaced > 0 && <button type="button" className="app-button app-secondary text-xs" onClick={undoReplace} data-testid="design-undo-replace">Undo replace</button>}
              <div className="space-y-2">
                {TEMPLATE_GROUPS.map((group) => (
                  <details key={group} className="rounded-lg border border-line" open={group === 'Titles'}>
                    <summary className="cursor-pointer px-3 py-2 text-sm">{group}</summary>
                    <div className="grid gap-1 p-2 pt-0">
                      {DESIGN_TEMPLATES.filter((entry) => entry.group === group).map((entry) => (
                        <button key={entry.id} type="button" onClick={() => void chooseTemplate(entry.id)} className="w-full text-left px-3 py-1.5 rounded-lg bg-card hover:bg-raised text-sm">{entry.name} <span className="text-[11px] text-fg-muted">{entry.anyShape ? 'any shape' : entry.preset}</span></button>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
            </section>

            <section>
              <h3 className="text-xs uppercase tracking-widest text-fg-subtle mb-2">AI Asset</h3>
              <textarea aria-label="AI Asset prompt"
                value={aiPrompt}
                onChange={(event) => setAiPrompt(event.target.value)}
                rows={4}
                className="w-full rounded-lg border border-line bg-surface p-2 text-sm"
              />
              <label className="mt-2 block text-xs text-fg-muted">Picture model
                <select className="mt-1 w-full rounded-lg border border-line bg-surface p-2 text-sm" value={model.id} onChange={(event) => { setPictureModel(event.target.value); savePlainPictureModel(event.target.value); }}>
                  {models.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
                </select>
              </label>
              <PriceLine ask={model.price} className="mt-1 block" />
              <button
                type="button"
                onClick={handleGenerateAsset}
                disabled={isGenerating || !aiPrompt.trim()}
                className="app-button app-secondary mt-2 w-full justify-center gap-2 disabled:opacity-50"
                title="Generate an image asset and place it on the canvas"
              >
                <SparklesIcon className="w-4 h-4" />
                {isGenerating ? 'Generating...' : 'Generate Layer'}
              </button>
            </section>

            <section>
              <h3 className="text-xs uppercase tracking-widest text-fg-subtle mb-2">Project Assets</h3>
              <div className="grid grid-cols-2 gap-2">
                {imageAssets.slice(0, 24).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addImageAsset(item)}
                    className="group aspect-square rounded-lg overflow-hidden bg-card border border-line hover:border-accent relative"
                    title={`Add ${item.name}`}
                  >
                    <img src={item.url} alt={item.name} className="w-full h-full object-cover" />
                    <span className="absolute inset-x-0 bottom-0 bg-black/70 p-1 text-[10px] text-left truncate">{item.name}</span>
                  </button>
                ))}
                {imageAssets.length === 0 && (
                  <div className="col-span-2 rounded-lg border border-dashed border-line p-4 text-center text-xs text-fg-subtle">
                    Generated and imported images appear here.
                  </div>
                )}
              </div>
            </section>
          </div>
        </aside>

        <main className="order-first xl:order-none min-w-0 min-h-[420px] xl:min-h-0 bg-surface flex flex-col">
          <div className="px-4 py-2 border-b border-line flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-xs text-fg-subtle">
            <span>{design.width} x {design.height}px</span>
            <span>{status || 'Drag layers on the canvas. Use the corner handle to resize.'}</span>
          </div>
          <div className="min-h-[420px] xl:min-h-0 xl:flex-1 overflow-auto p-4 xl:p-8 flex items-center justify-center">
            <div
              ref={stageRef}
              onPointerDown={() => selectElement(null)}
              className="relative shadow-2xl border border-line overflow-hidden bg-panel"
              style={{
                aspectRatio: stageAspect,
                width: design.preset === '9:16' ? 'min(46vh, 62%)' : 'min(100%, 92vh)',
                maxHeight: '100%',
                background: design.background,
              }}
            >
              {[...design.elements].sort((a, b) => a.zIndex - b.zIndex).map((element) => {
                if (element.visible === false) return null;
                const isSelected = element.id === design.selectedElementId;
                const media = element.mediaId ? mediaItems.find((item) => item.id === element.mediaId) : null;
                return (
                  <div
                    key={element.id}
                    onPointerDown={(event) => handlePointerDown(event, element)}
                    className={`absolute select-none ${element.locked ? 'cursor-default' : 'cursor-move'} ${isSelected ? 'ring-2 ring-accent' : ''}`}
                    style={{
                      left: `${(element.x / design.width) * 100}%`,
                      top: `${(element.y / design.height) * 100}%`,
                      width: `${(element.width / design.width) * 100}%`,
                      height: `${(element.height / design.height) * 100}%`,
                      transform: `rotate(${element.rotation || 0}deg)`,
                      opacity: element.opacity ?? 1,
                      zIndex: element.zIndex,
                    }}
                  >
                    {element.type === 'shape' && (
                      <div
                        className="w-full h-full"
                        style={{
                          background: element.fill || '#2563EB',
                          borderRadius: element.shape === 'ellipse' ? '50%' : `${(element.borderRadius || 0) * stageScale}px`,
                          border: `${(element.strokeWidth || 0) * stageScale}px solid ${element.stroke || 'transparent'}`,
                        }}
                      />
                    )}
                    {element.type === 'image' && (
                      <img
                        src={media?.url || element.imageUrl}
                        alt={element.name}
                        className={`w-full h-full pointer-events-none ${element.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
                        style={{ borderRadius: `${(element.borderRadius || 0) * stageScale}px` }}
                        draggable={false}
                      />
                    )}
                    {element.type === 'text' && (
                      <div
                        className="w-full h-full overflow-visible flex items-center whitespace-pre-wrap"
                        style={{
                          color: element.color || '#FFFFFF',
                          fontFamily: element.fontFamily || 'Inter, Arial, sans-serif',
                          fontSize: `${Math.max(8, (element.fontSize || 72) * stageScale)}px`,
                          fontWeight: element.fontWeight || 'bold',
                          lineHeight: designLineHeight(element.text || ''),
                          justifyContent: element.textAlign === 'left' ? 'flex-start' : element.textAlign === 'right' ? 'flex-end' : 'center',
                          textAlign: element.textAlign || 'center',
                        }}
                      >
                        {element.text}
                      </div>
                    )}
                    {isSelected && !element.locked && (
                      <button
                        type="button"
                        onPointerDown={(event) => handlePointerDown(event, element, 'resize')}
                        className="absolute -right-2 -bottom-2 h-4 w-4 rounded-full bg-action border-2 border-line cursor-nwse-resize"
                        title="Resize"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </main>

        <aside className="border-t xl:border-t-0 xl:border-l border-line bg-panel/70 xl:overflow-y-auto">
          <div className="p-4 space-y-4">
            <section>
              <h3 className="text-xs uppercase tracking-widest text-fg-subtle mb-2">Layers</h3>
              <div className="space-y-2">
                {sortedElements.map((element) => (
                  <button
                    key={element.id}
                    type="button"
                    onClick={() => selectElement(element.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border ${element.id === design.selectedElementId ? 'border-accent bg-accent/15' : 'border-line bg-card hover:bg-raised'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm truncate">{element.name}</span>
                      <span className="text-[10px] uppercase text-fg-subtle">{element.type}</span>
                    </div>
                  </button>
                ))}
                {sortedElements.length === 0 && (
                  <div className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-fg-subtle">
                    Add text, shapes, AI images, or project assets.
                  </div>
                )}
              </div>
            </section>

            <section>
              <h3 className="text-xs uppercase tracking-widest text-fg-subtle mb-2">Inspector</h3>
              {!selectedElement ? (
                <div className="space-y-3">
                  <label className="block text-xs text-fg-muted">
                    Background
                    <input
                      type="color"
                      value={design.background}
                      onChange={(event) => onChange({ ...design, background: event.target.value, updatedAt: new Date().toISOString() })}
                      className="mt-2 h-9 w-full rounded bg-card"
                    />
                  </label>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block text-xs text-fg-muted">
                    Name
                    <input
                      value={selectedElement.name}
                      onChange={(event) => updateSelected({ name: event.target.value })}
                      className="mt-1 w-full rounded border border-line bg-surface p-2 text-sm text-fg"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['x', 'y', 'width', 'height'] as const).map((key) => (
                      <label key={key} className="block text-xs text-fg-muted">
                        {key.toUpperCase()}
                        <input
                          type="number"
                          value={Math.round(selectedElement[key])}
                          onChange={(event) => updateSelected({ [key]: Number(event.target.value) } as Partial<DesignCanvasElement>)}
                          className="mt-1 w-full rounded border border-line bg-surface p-2 text-sm text-fg"
                        />
                      </label>
                    ))}
                  </div>
                  <label className="block text-xs text-fg-muted">
                    Rotation
                    <input
                      type="range"
                      min="-180"
                      max="180"
                      value={selectedElement.rotation || 0}
                      onChange={(event) => updateSelected({ rotation: Number(event.target.value) })}
                      className="mt-2 w-full"
                    />
                  </label>
                  <label className="block text-xs text-fg-muted">
                    Opacity
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={selectedElement.opacity ?? 1}
                      onChange={(event) => updateSelected({ opacity: Number(event.target.value) })}
                      className="mt-2 w-full"
                    />
                  </label>

                  {selectedElement.type === 'text' && (
                    <>
                      <label className="block text-xs text-fg-muted">
                        Text
                        <textarea
                          value={selectedElement.text || ''}
                          onChange={(event) => updateSelected({ text: event.target.value })}
                          rows={4}
                          className="mt-1 w-full rounded border border-line bg-surface p-2 text-sm text-fg"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block text-xs text-fg-muted">
                          Size
                          <input
                            type="number"
                            min="8"
                            value={selectedElement.fontSize || 72}
                            onChange={(event) => updateSelected({ fontSize: Number(event.target.value) })}
                            className="mt-1 w-full rounded border border-line bg-surface p-2 text-sm text-fg"
                          />
                        </label>
                        <label className="block text-xs text-fg-muted">
                          Color
                          <input
                            type="color"
                            value={selectedElement.color || '#FFFFFF'}
                            onChange={(event) => updateSelected({ color: event.target.value })}
                            className="mt-1 h-9 w-full rounded bg-card"
                          />
                        </label>
                      </div>
                      <select aria-label="Text align"
                        value={selectedElement.textAlign || 'center'}
                        onChange={(event) => updateSelected({ textAlign: event.target.value as DesignCanvasElement['textAlign'] })}
                        className="w-full rounded border border-line bg-surface p-2 text-sm"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </>
                  )}

                  {selectedElement.type === 'image' && (
                    <div className="grid gap-1">
                      <button type="button" disabled={isGenerating} onClick={() => { void cutOutSelected(); }} className="app-button app-secondary justify-center disabled:opacity-50">Remove background</button>
                      <PriceLine ask={{ provider: 'replicate', kind: 'image', model: 'cjwbw/rembg', units: 1 }} />
                    </div>
                  )}

                  {selectedElement.type === 'shape' && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block text-xs text-fg-muted">
                        Fill
                        <input
                          type="color"
                          value={selectedElement.fill || '#2563EB'}
                          onChange={(event) => updateSelected({ fill: event.target.value })}
                          className="mt-1 h-9 w-full rounded bg-card"
                        />
                      </label>
                      <label className="block text-xs text-fg-muted">
                        Radius
                        <input
                          type="number"
                          min="0"
                          value={selectedElement.borderRadius || 0}
                          onChange={(event) => updateSelected({ borderRadius: Number(event.target.value) })}
                          className="mt-1 w-full rounded border border-line bg-surface p-2 text-sm text-fg"
                        />
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDesign((current) => moveDesignElementLayer(current, selectedElement.id, 'front'))}
                      className="px-3 py-2 rounded-lg bg-card hover:bg-raised text-sm"
                    >
                      To front
                    </button>
                    <button
                      type="button"
                      onClick={() => setDesign((current) => moveDesignElementLayer(current, selectedElement.id, 'back'))}
                      className="px-3 py-2 rounded-lg bg-card hover:bg-raised text-sm"
                    >
                      To back
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex items-center gap-2 rounded-lg bg-card px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selectedElement.visible !== false}
                        onChange={(event) => updateSelected({ visible: event.target.checked })}
                      />
                      Visible
                    </label>
                    <label className="flex items-center gap-2 rounded-lg bg-card px-3 py-2 text-sm">
                      <input
                        type="checkbox"
                        checked={selectedElement.locked === true}
                        onChange={(event) => updateSelected({ locked: event.target.checked })}
                      />
                      Locked
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDesign((current) => removeDesignElement(current, selectedElement.id))}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-danger/15 hover:bg-danger/25 text-danger text-sm"
                  >
                    <TrashIcon className="w-4 h-4" />
                    Delete layer
                  </button>
                </div>
              )}
            </section>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default DesignWorkspace;
