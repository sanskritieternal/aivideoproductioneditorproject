/**
 * PHOTO workspace — a layer-based image editor with an image-editor style
 * frame (menu bar, options bar, tools panel, document tabs, docked panels,
 * status bar). Pure model/maths live in ./photo-pro (layers, history,
 * selection, adjustments, viewport, tools); this file wires state, pointer
 * input, rendering and the AI services together.
 *
 * Kept from the previous editor: Lens & Film FX (now per-layer Smart Filters
 * rendered live on the GPU, "Apply Effects to Image" bakes them, export
 * renders them via renderFx), AI inpaint/expand (Replicate/FAL/Nano Banana),
 * neural looks, crop, text layers, mask painting (quick mask) and Save to
 * Media Bin.
 */
import { isControl } from '../utils/isControl';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { FilePlus, FolderOpen, History as HistoryIcon, Palette, SlidersHorizontal, Sparkles, WandSparkles, X } from 'lucide-react';
import { MediaItem } from '../types';
import { inpaintWithNanoBanana, inpaintWithFlux2Pro, inpaintWithZTurboInpaint, removeBackgroundWithRembg } from '../services/replicateService';
import { editImageWithFalNanoBanana2 } from '../services/falAiService';
import { gradeImageFromPrompt, matchReferenceGrade } from '../services/geminiService';
import { fileToBase64 } from '../utils/helpers';
import FxStackPanel from '../fx/ui/FxStackPanel';
import { FxRenderer } from '../fx/renderer';
import { hasActiveFx, needsNativeHost } from '../fx/registry';
import { renderStackAsync } from '../fx/ofx';
import type { FxStack } from '../fx/types';

import '../workspaces/photo-pro/photoPro.css';
import MenuBar from './photo-pro/MenuBar.tsx';
import type { MenuDef, MenuItem } from './photo-pro/MenuBar.tsx';
import ToolsPanel from './photo-pro/ToolsPanel.tsx';
import OptionsBar from './photo-pro/OptionsBar.tsx';
import type { TextStyle } from './photo-pro/OptionsBar.tsx';
import LayersPanel from './photo-pro/LayersPanel.tsx';
import { AdjustmentsPanel, PropertiesPanel } from './photo-pro/PropertiesPanel.tsx';
import { ColorPanel, Dialog, HistoryPanel, SwatchesPanel } from './photo-pro/panels.tsx';
import type { DialogSpec } from './photo-pro/panels.tsx';
import { photoEditor } from './photo-pro/editorStore.ts';
import type { PhotoSession } from './photo-pro/editorStore.ts';
import { cloneSampleLayers, cloneStrokeOffset } from './photo-pro/cloneStamp.ts';
import { TONAL_RANGES, alphaBounds, borderSelectionAlpha, colourRange, combineAlpha, growSelectionAlpha, luminosityRange, magicWand, parseHexColour, shrinkSelectionAlpha, smoothSelectionAlpha } from './photo-pro/selectionOps.ts';
import { confirmAction } from '../services/appDialogs';
import { usePhotoAiLiveCommands } from './photo-pro/usePhotoAiLiveCommands';
import ShotMatchPanel, { openShotMatchPanel, type ShotMatchHost } from './photo-pro/ShotMatchPanel.tsx';
import {
  canMergeDown, createDoc, docPixelKeys, docReducer, getActiveLayer, getLayer, makeAdjustmentLayer, makeRasterLayer,
  makeTextLayer, nextLayerName,
} from './photo-pro/layers.ts';
import type { DocAction, Layer, PhotoDoc, RasterLayer, TextLayer } from './photo-pro/layers.ts';
import { canRedo, canUndo, commit, createHistory, currentState, dropOldest, jumpTo, redo, replaceCurrent, undo } from './photo-pro/history.ts';
import type { History } from './photo-pro/history.ts';
import { TOOL_INFO, groupOfTool, isPaintTool, isSelectionTool, toolForShortcut } from './photo-pro/tools.ts';
import type { ToolId } from './photo-pro/tools.ts';
import {
  centerView, clampZoom, docToScreen, fitView, formatDocSize, formatZoom, parseZoom, proxyScale, screenToDoc,
  stepZoom, wheelZoomFactor, zoomAt,
} from './photo-pro/viewport.ts';
import type { View } from './photo-pro/viewport.ts';
import {
  CROP_RATIOS, SELECTION_MODES, clampRect, dragCropHandle, fitRatioRect, pointsBounds, rectFromDrag, rectIsEmpty, resolveCropRatio,
  roundOutRect, selectionModeFromModifiers, unionRect,
} from './photo-pro/selection.ts';
import type { CropHandle, Point, Rect, SelectionMode } from './photo-pro/selection.ts';
import { ADJUSTMENT_LABELS, defaultAdjustment, lookFromAiFilters } from './photo-pro/adjustments.ts';
import type { AdjustmentType } from './photo-pro/adjustments.ts';
import { DEFAULT_BRUSH, dabSpacing, dabsBounds, interpolateDabs, rgbToHex, stepBrushSize } from './photo-pro/brush.ts';
import type { BrushSettings } from './photo-pro/brush.ts';
import {
  alphaOfCanvas, antsPattern, blurCanvas, canvasFromAlpha, canvasPayload, checkerTile, cloneCanvas, combineMask, ctx2d, drawLinearGradient,
  featherMask, flipCanvas, fullMask, invertMask, loadImage, makeCanvas, makeDab, maskFromAlpha, renderMaskOutline,
  scaleCanvas, scanMaskBounds, traceShape,
} from './photo-pro/canvasOps.ts';
import type { MaskShape } from './photo-pro/canvasOps.ts';
import { compositeDoc, createPrefixCache, flattenDoc, measureTextLayer, TEXT_LINE_HEIGHT } from './photo-pro/compositor.ts';
import type { CompositeEnv } from './photo-pro/compositor.ts';
import {
  applyMaskToPixels, cloneSized, combineLayerMask, featherLayerMask, growLayerMask, hideAllMask, invertLayerMask, layerMaskLabel,
  maskCoverage, maskPaintMode, maskStats, revealAllMask, selectionCombineFor,
  MASK_PAINT,
} from './photo-pro/layerMask.ts';
import type { LayerMaskAction } from './photo-pro/layerMask.ts';
import { recomposeStroke } from './photo-pro/paintCompose.ts';
import { PHOTO_LIVE, describeDoc, describeLayer, describeLayers, layerPatchFromArgs, parseLayerMaskArgs, resolveLayer } from './photo-pro/mcpModel.ts';
import { registerLiveCommands } from '../mcp/liveCommands';
import { MAX_ANIMATED_POINTS, VIEW_BACKGROUND, brushPixels, parseColour, parsePaintTool, parsePoint, parsePoints, parseStrokes, strokeSteps, type AgentStroke } from './photo-pro/agentPaint';

interface PhotoWorkspaceProps {
  onAddGeneratedMedia?: (item: MediaItem) => void;
  seedImageUrl?: string | null;
  onConsumeSeed?: () => void;
}

type NeuralPreset = {
  id: 'harmonize' | 'portrait_balance' | 'cinematic_pop' | 'dehaze' | 'soft_skin' | 'custom_prompt';
  label: string;
  description: string;
  requiresReference?: boolean;
  aiPrompt?: string;
  fallback?: Record<string, number>;
};

const NEURAL_PRESETS: NeuralPreset[] = [
  { id: 'harmonize', label: 'Harmonize', description: 'Match color and mood to a reference image.', requiresReference: true },
  {
    id: 'portrait_balance',
    label: 'Portrait balance',
    description: 'Natural skin tones, soft contrast, and clean midtones.',
    aiPrompt: 'Create a portrait-balanced grade: natural skin tones, gentle contrast, subtle warmth, clean highlights, avoid oversaturation.',
  },
  {
    id: 'cinematic_pop',
    label: 'Cinematic Pop',
    description: 'Modern cinematic contrast with controlled saturation.',
    aiPrompt: 'Create a cinematic blockbuster grade with punchy contrast, slightly cool shadows, warm skin highlights, and controlled saturation.',
  },
  { id: 'dehaze', label: 'Dehaze', description: 'Add local contrast and clarity.', fallback: { brightness: 103, contrast: 122, saturate: 108, hue: 0, blur: 0 } },
  { id: 'soft_skin', label: 'Soft skin', description: 'Subtle smoothing for portraits without heavy blur.', fallback: { brightness: 102, contrast: 95, saturate: 96, hue: 2, blur: 2 } },
  { id: 'custom_prompt', label: 'Custom AI Look', description: 'Write your own grading prompt.', aiPrompt: '' },
];

type InpaintModel = 'nano-banana-pro' | 'nano-banana-2-fal' | 'flux-2-pro' | 'z-turbo-inpaint';
type Resolution = '1K' | '2K' | '4K' | 'match_input_image' | '0.5 MP' | '1 MP' | '2 MP' | '4 MP';

type Session = PhotoSession;
type FlyPanel = 'history' | 'fx' | 'generative' | 'neural' | null;
type DockState = {
  showColor: boolean;
  colorTab: 'color' | 'swatches';
  showProps: boolean;
  propsTab: 'properties' | 'adjustments';
  showLayers: boolean;
  fly: FlyPanel;
};

const DEFAULT_DOCK: DockState = { showColor: true, colorTab: 'color', showProps: true, propsTab: 'properties', showLayers: true, fly: null };
const DOCK_STORAGE_KEY = 'avpe.photo.dock.v1';
const HISTORY_BYTE_BUDGET = 1.6 * 1024 * 1024 * 1024;

let idCounter = 0;
const uid = (prefix: string) => {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
};

const isTypingTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select';
};

const readDock = (): DockState => {
  try {
    const raw = window.localStorage.getItem(DOCK_STORAGE_KEY);
    return raw ? { ...DEFAULT_DOCK, ...JSON.parse(raw), fly: null } : DEFAULT_DOCK;
  } catch {
    return DEFAULT_DOCK;
  }
};

const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
const sc = (keys: string) => keys.replace('Mod+', MOD).replace('Shift+', '⇧').replace('Alt+', '⌥');

type PaintStroke = {
  tool: ToolId;
  /** layer = layer pixels, mask = selection (quick mask), layerMask = the layer mask of layer `layerId`. */
  target: 'layer' | 'mask' | 'layerMask';
  mode: 'add' | 'erase' | 'dodge';
  layerId: string | null;
  key: string;
  base: HTMLCanvasElement | undefined;
  working: HTMLCanvasElement;
  buffer: HTMLCanvasElement;
  offset: Point;
  dab: HTMLCanvasElement;
  size: number;
  flow: number;
  opacity: number;
  clip: HTMLCanvasElement | undefined;
  last: Point;
  carry: number;
  cloneOffset: Point | null;
  /** "Sample all layers": the composite the clone stamp reads instead of the layer itself. */
  sample: HTMLCanvasElement | null;
  bounds: Rect | null;
};

type Interaction =
  | { kind: 'pan'; start: Point; view: View }
  | { kind: 'marquee'; start: Point; end: Point; startScreen: Point; mode: SelectionMode; alt: boolean; shift: boolean }
  | { kind: 'lasso'; points: Point[]; mode: SelectionMode }
  | { kind: 'move'; start: Point; layerId: string; origin: Point; base: PhotoDoc }
  | { kind: 'crop'; handle: CropHandle | 'new'; start: Point; rect: Rect }
  | { kind: 'gradient'; start: Point; end: Point }
  | { kind: 'paint' };

const PhotoWorkspace: React.FC<PhotoWorkspaceProps> = ({ onAddGeneratedMedia, seedImageUrl, onConsumeSeed }) => {
  // ---------- Documents & history ----------
  // Documents and pixels live in photoEditor, so they survive leaving the page; another project closes them.
  const { sessions, activeId, views, busy, epoch } = useSyncExternalStore(photoEditor.subscribe, photoEditor.getSnapshot);
  const { pixels: store, setSessions, setActiveId, setViews, setBusy } = photoEditor;
  const session = sessions.find((s) => s.id === activeId) ?? null;
  const doc = session ? currentState(session.history) : null;
  const [liveDoc, setLiveDoc] = useState<PhotoDoc | null>(null);
  const shownDoc = liveDoc ?? doc;
  const view = activeId ? views[activeId] ?? null : null;
  const activeLayer = shownDoc ? getActiveLayer(shownDoc) : null;

  const docRef = useRef<PhotoDoc | null>(doc);
  docRef.current = doc;
  const shownDocRef = useRef<PhotoDoc | null>(shownDoc);
  shownDocRef.current = shownDoc;
  const viewRef = useRef<View | null>(view);
  viewRef.current = view;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  // ---------- Tool & UI state ----------
  const [tool, setToolState] = useState<ToolId>('move');
  const [lastUsed, setLastUsed] = useState<Partial<Record<string, ToolId>>>({});
  const [fg, setFg] = useState('#000000');
  const [bg, setBg] = useState('#ffffff');
  const [brush, setBrushState] = useState<BrushSettings>(DEFAULT_BRUSH);
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('new');
  const [wand, setWand] = useState({ tolerance: 32, contiguous: true, sampleAll: false });
  const [clone, setClone] = useState({ aligned: false, sampleAll: false });
  const [featherState, setFeather] = useState(0);
  const feather = featherState;
  const [cropRatioId, setCropRatioId] = useState('free');
  const [crop, setCrop] = useState<Rect | null>(null);
  const [autoSelect, setAutoSelect] = useState(false);
  const [quickMask, setQuickMask] = useState(false);
  /** Layer whose mask is being painted (click on its thumbnail); null: the layer pixels. */
  const [maskEditId, setMaskEditId] = useState<string | null>(null);
  const [textStyle, setTextStyle] = useState<TextStyle>({ fontFamily: 'Inter, Helvetica, Arial, sans-serif', fontSize: 72, color: '#ffffff', bold: false, italic: false, align: 'left' });
  const [textEdit, setTextEdit] = useState<{ layerId: string; isNew: boolean; draft: string; x: number; y: number; style: TextStyle } | null>(null);
  const [status, setStatus] = useState('');
  const [showGrid, setShowGrid] = useState(true);
  const [dock, setDock] = useState<DockState>(readDock);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [adjMenu, setAdjMenu] = useState<{ x: number; y: number } | null>(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [vpSize, setVpSize] = useState({ w: 0, h: 0 });
  const [fxVersion, setFxVersion] = useState(0);
  const [fxError, setFxError] = useState<string | null>(null);
  const [taskPrompt, setTaskPrompt] = useState('');

  // Generative / neural (unchanged behaviour of the previous editor)
  const [inpaintPrompt, setInpaintPrompt] = useState('');
  const [inpaintModel, setInpaintModel] = useState<InpaintModel>('nano-banana-pro');
  const [resolution, setResolution] = useState<Resolution>('2K');
  const [expandPadding, setExpandPadding] = useState(128);
  const [expandPrompt, setExpandPrompt] = useState('Extend the scene naturally, matching lighting and style.');
  const [neuralIntensity, setNeuralIntensity] = useState(75);
  const [neuralPrompt, setNeuralPrompt] = useState('Balance skin tones and harmonize palette while preserving detail.');
  const [neuralReference, setNeuralReference] = useState<{ file: File; url: string; base64: string; mimeType: string } | null>(null);

  // Each reference load replaces this with a fresh blob: URL; without this, the previous one
  // (on reload, on Remove, on unmount) was never revoked and leaked for the session.
  useEffect(() => {
    if (!neuralReference) return;
    return () => URL.revokeObjectURL(neuralReference.url);
  }, [neuralReference]);

  useEffect(() => {
    if (inpaintModel === 'flux-2-pro') setResolution('match_input_image');
    else setResolution('2K');
  }, [inpaintModel]);

  useEffect(() => {
    try { window.localStorage.setItem(DOCK_STORAGE_KEY, JSON.stringify({ ...dock, fly: null })); } catch { /* storage unavailable */ }
  }, [dock]);

  // ---------- Refs for rendering ----------
  const viewportRef = useRef<HTMLDivElement>(null);
  const displayRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileModeRef = useRef<'open' | 'place'>('open');
  const neuralRefInputRef = useRef<HTMLInputElement>(null);
  const compRef = useRef<HTMLCanvasElement | null>(null);
  const compScaleRef = useRef(1);
  const prefixCacheRef = useRef(createPrefixCache());
  const strokeRef = useRef<PaintStroke | null>(null);
  /** Brush colour of agent strokes (photo_paint), so the user's foreground colour is left alone. */
  const agentColorRef = useRef<string | null>(null);
  const agentPaintingRef = useRef(false);
  const interRef = useRef<Interaction | null>(null);
  const polyRef = useRef<Point[] | null>(null);
  const pointerRef = useRef<Point | null>(null);
  const cloneSourceRef = useRef<Point | null>(null);
  /** Offset kept between strokes while the clone stamp is aligned. */
  const cloneKeptRef = useRef<Point | null>(null);
  const lastPaintRef = useRef<Point | null>(null);
  const edgesRef = useRef<{ canvas: HTMLCanvasElement; key: string } | null>(null);
  const antsPhaseRef = useRef(0);
  const fxRendererRef = useRef<FxRenderer | null>(null);
  const fxCacheRef = useRef(new Map<string, { key: string; canvas: HTMLCanvasElement | null }>());
  const fxJobsRef = useRef(new Map<string, { running: boolean; want: RasterLayer | null }>());
  const checkerRef = useRef<CanvasPattern | null>(null);
  const rafRef = useRef<number | null>(null);
  const needRef = useRef({ composite: false, display: false, overlay: false });
  const dpr = typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 1) : 1;

  const statusRef = useRef('');
  const say = useCallback((message: string) => { statusRef.current = message; setStatus(message); }, []);

  // ---------- History commit helpers ----------
  const applyDoc = useCallback((fn: (d: PhotoDoc) => PhotoDoc, label: string, opts: { coalesceKey?: string } = {}) => {
    const id = activeIdRef.current;
    if (!id) return;
    setLiveDoc(null);
    setSessions((prev) => prev.map((s) => {
      if (s.id !== id) return s;
      const cur = currentState(s.history);
      const next = fn(cur);
      if (next === cur) return s;
      return { ...s, history: commit(s.history, next, label, { coalesceKey: opts.coalesceKey }) };
    }));
  }, []);

  const dispatch = useCallback((action: DocAction, label: string, opts?: { coalesceKey?: string }) => {
    if (action.type === 'select') {
      // Selecting a layer is not a history step (like the reference editor).
      const id = activeIdRef.current;
      if (!id) return;
      setSessions((prev) => prev.map((s) => {
        if (s.id !== id) return s;
        const cur = currentState(s.history);
        const next = docReducer(cur, action);
        return next === cur ? s : { ...s, history: replaceCurrent(s.history, next) };
      }));
      return;
    }
    applyDoc((d) => docReducer(d, action), label, opts);
  }, [applyDoc]);

  const setHistory = useCallback((fn: (h: History<PhotoDoc>) => History<PhotoDoc>) => {
    const id = activeIdRef.current;
    if (!id) return;
    setLiveDoc(null);
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, history: fn(s.history) } : s)));
  }, []);

  const handleUndo = useCallback(() => setHistory(undo), [setHistory]);
  const handleRedo = useCallback(() => setHistory(redo), [setHistory]);

  // Another project closed the documents while the page is open: drop what pointed into them.
  const epochRef = useRef(epoch);
  useEffect(() => {
    if (epochRef.current === epoch) return;
    epochRef.current = epoch;
    setLiveDoc(null);
    setTextEdit(null);
    setCrop(null);
    setDialog(null);
    strokeRef.current = null;
    interRef.current = null;
    polyRef.current = null;
    cloneSourceRef.current = null;
    cloneKeptRef.current = null;
    lastPaintRef.current = null;
    edgesRef.current = null;
    fxCacheRef.current.clear();
  }, [epoch]);

  // Garbage-collect pixels no history state references; trim history over budget.
  useEffect(() => {
    photoEditor.releaseUnused();
    const layerIds = new Set(sessions.flatMap((s) => s.history.entries.flatMap((e) => e.state.layers.map((l) => l.id))));
    for (const id of [...fxCacheRef.current.keys()]) if (!layerIds.has(id)) fxCacheRef.current.delete(id);
    for (const id of [...fxJobsRef.current.keys()]) if (!layerIds.has(id) && !fxJobsRef.current.get(id)?.running) fxJobsRef.current.delete(id);
    if (store.bytes() > HISTORY_BYTE_BUDGET) {
      const trimmable = sessions.some((s) => s.history.index > 1);
      if (trimmable) {
        setSessions((prev) => prev.map((s) => (s.history.index > 1 ? { ...s, history: dropOldest(s.history, Math.ceil(s.history.index / 4)) } : s)));
        setStatus('History trimmed to fit the memory budget.');
      }
    }
  }, [sessions, store, setSessions]);

  // ---------- View ----------
  const setView = useCallback((next: View | ((v: View) => View)) => {
    const id = activeIdRef.current;
    if (!id) return;
    setViews((prev) => {
      const cur = prev[id] ?? { zoom: 1, panX: 0, panY: 0 };
      const value = typeof next === 'function' ? next(cur) : next;
      return { ...prev, [id]: value };
    });
  }, []);

  const fitToScreen = useCallback(() => {
    const d = docRef.current;
    if (!d || !vpSize.w) return;
    setView(fitView(d.width, d.height, vpSize.w, vpSize.h, 24, true));
  }, [setView, vpSize.w, vpSize.h]);

  const zoomTo = useCallback((zoom: number, anchor?: Point) => {
    const v = viewRef.current;
    if (!v) return;
    const a = anchor ?? { x: vpSize.w / 2, y: vpSize.h / 2 };
    setView(zoomAt(v, clampZoom(zoom), a));
  }, [setView, vpSize.w, vpSize.h]);

  const zoomStep = useCallback((dir: 1 | -1, anchor?: Point) => {
    const v = viewRef.current;
    if (v) zoomTo(stepZoom(v.zoom, dir), anchor);
  }, [zoomTo]);

  const zoomActual = useCallback(() => {
    const d = docRef.current;
    if (!d) return;
    setView(centerView(d.width, d.height, vpSize.w, vpSize.h, 1));
  }, [setView, vpSize.w, vpSize.h]);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setVpSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setVpSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // Fit new documents once the viewport is measured.
  useEffect(() => {
    if (!activeId || !doc || views[activeId] || !vpSize.w) return;
    setViews((prev) => ({ ...prev, [activeId]: fitView(doc.width, doc.height, vpSize.w, vpSize.h, 24) }));
  }, [activeId, doc, views, vpSize.w, vpSize.h]);

  // ---------- Smart filters (Lens & Film FX) ----------
  /** Renders an FX stack over a source canvas at full resolution (GPU, plus native OFX via the host). */
  const renderFx = useCallback(async (source: HTMLCanvasElement, stack: FxStack): Promise<HTMLCanvasElement | null> => {
    if (!hasActiveFx(stack) || !source.width || !source.height) return null;
    try {
      if (needsNativeHost(stack)) {
        const result = await renderStackAsync(source, stack, { width: source.width, height: source.height, frameIndex: 0 });
        setFxError(null);
        return result;
      }
      fxRendererRef.current ??= new FxRenderer();
      const result = fxRendererRef.current.render(source, stack, { frameIndex: 0, quality: 'full' });
      setFxError(null);
      // The renderer reuses its canvas; keep a copy at the layer size.
      const out = makeCanvas(source.width, source.height);
      ctx2d(out).drawImage(result as CanvasImageSource, 0, 0, out.width, out.height);
      return out;
    } catch (error) {
      setFxError(error instanceof Error ? error.message : String(error));
      return null;
    }
  }, []);

  useEffect(() => () => {
    fxRendererRef.current?.dispose();
    fxRendererRef.current = null;
  }, []);

  const fxKey = (layer: RasterLayer) => `${layer.pixelKey}|${JSON.stringify(layer.fx)}`;

  const requestFx = useCallback((layer: RasterLayer) => {
    let job = fxJobsRef.current.get(layer.id);
    if (!job) { job = { running: false, want: null }; fxJobsRef.current.set(layer.id, job); }
    job.want = layer;
    if (job.running) return;
    job.running = true;
    const run = async () => {
      while (job!.want) {
        const target = job!.want;
        job!.want = null;
        const source = store.get(target.pixelKey);
        const canvas = source ? await renderFx(source, target.fx) : null;
        fxCacheRef.current.set(target.id, { key: fxKey(target), canvas });
        setFxVersion((v) => v + 1);
      }
      job!.running = false;
    };
    void run();
  }, [renderFx, store]);

  const layerSourceFor = useCallback((layer: RasterLayer, allowStale: boolean) => {
    const stroke = strokeRef.current;
    if (stroke && stroke.target === 'layer' && stroke.layerId === layer.id) return stroke.working;
    const raw = store.get(layer.pixelKey);
    if (!raw || !layer.fxEnabled || !hasActiveFx(layer.fx)) return raw;
    const entry = fxCacheRef.current.get(layer.id);
    const key = fxKey(layer);
    if (entry && entry.key === key) return entry.canvas ?? raw;
    requestFx(layer);
    return allowStale ? (entry?.canvas ?? raw) : raw;
  }, [requestFx, store]);

  /** Wait until every smart filter of `d` is rendered for its current pixels (export, merge). */
  const ensureSmartFilters = useCallback(async (d: PhotoDoc) => {
    for (const layer of d.layers) {
      if (layer.kind !== 'raster' || !layer.fxEnabled || !hasActiveFx(layer.fx)) continue;
      const entry = fxCacheRef.current.get(layer.id);
      if (entry && entry.key === fxKey(layer)) continue;
      const source = store.get(layer.pixelKey);
      const canvas = source ? await renderFx(source, layer.fx) : null;
      fxCacheRef.current.set(layer.id, { key: fxKey(layer), canvas });
    }
  }, [renderFx, store]);

  /** Pixels of a layer's mask; while the mask is being painted, the stroke's working canvas. */
  const maskSourceFor = useCallback((layer: RasterLayer) => {
    const stroke = strokeRef.current;
    if (stroke && stroke.target === 'layerMask' && stroke.layerId === layer.id) return stroke.working;
    return store.get(layer.mask?.pixelKey);
  }, [store]);

  const exportEnv = useMemo<CompositeEnv>(() => ({ layerSource: (layer) => layerSourceFor(layer, false), maskSource: maskSourceFor }), [layerSourceFor, maskSourceFor]);

  // ---------- Rendering ----------
  const hiddenIds = useMemo(() => new Set(textEdit && !textEdit.isNew ? [textEdit.layerId] : []), [textEdit]);
  const hiddenRef = useRef(hiddenIds);
  hiddenRef.current = hiddenIds;
  const fxVersionRef = useRef(fxVersion);
  fxVersionRef.current = fxVersion;

  const renderComposite = useCallback(() => {
    const d = shownDocRef.current;
    const v = viewRef.current;
    if (!d || !v) return;
    compRef.current ??= makeCanvas(1, 1);
    const scale = proxyScale(v.zoom, dpr);
    compScaleRef.current = scale;
    const inter = interRef.current;
    const stroke = strokeRef.current;
    const volatileId = stroke && stroke.target !== 'mask' ? stroke.layerId : inter?.kind === 'move' ? inter.layerId : null;
    compositeDoc(compRef.current, d, { layerSource: (layer) => layerSourceFor(layer, true), maskSource: maskSourceFor, fxVersion: fxVersionRef.current, hiddenIds: hiddenRef.current }, scale, {
      cache: prefixCacheRef.current,
      volatileId,
    });
  }, [dpr, layerSourceFor, maskSourceFor]);

  const drawDisplay = useCallback(() => {
    const canvas = displayRef.current;
    if (!canvas) return;
    const w = vpSize.w;
    const h = vpSize.h;
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = ctx2d(canvas);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const d = shownDocRef.current;
    const v = viewRef.current;
    const comp = compRef.current;
    if (!d || !v || !comp) return;
    const x = v.panX;
    const y = v.panY;
    const dw = d.width * v.zoom;
    const dh = d.height * v.zoom;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x + 3, y + 3, dw, dh);
    checkerRef.current ??= ctx.createPattern(checkerTile(8), 'repeat');
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, dw, dh);
    ctx.clip();
    if (checkerRef.current) { ctx.fillStyle = checkerRef.current; ctx.fillRect(x, y, dw, dh); }
    ctx.imageSmoothingEnabled = v.zoom < 2;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(comp, x, y, dw, dh);
    if (showGrid && v.zoom >= 8) {
      ctx.strokeStyle = 'rgba(128,128,128,0.35)';
      ctx.lineWidth = 1 / dpr;
      ctx.beginPath();
      const x0 = Math.max(0, Math.floor(-x / v.zoom));
      const x1 = Math.min(d.width, Math.ceil((w - x) / v.zoom));
      const y0 = Math.max(0, Math.floor(-y / v.zoom));
      const y1 = Math.min(d.height, Math.ceil((h - y) / v.zoom));
      for (let i = x0; i <= x1; i += 1) { const sx = Math.round(x + i * v.zoom) + 0.5 / dpr; ctx.moveTo(sx, Math.max(0, y)); ctx.lineTo(sx, Math.min(h, y + dh)); }
      for (let j = y0; j <= y1; j += 1) { const sy = Math.round(y + j * v.zoom) + 0.5 / dpr; ctx.moveTo(Math.max(0, x), sy); ctx.lineTo(Math.min(w, x + dw), sy); }
      ctx.stroke();
    }
    ctx.restore();
  }, [dpr, showGrid, vpSize.w, vpSize.h]);

  const toolRef = useRef(tool);
  toolRef.current = tool;
  const brushRef = useRef(brush);
  brushRef.current = brush;
  const cropRef = useRef(crop);
  cropRef.current = crop;
  const quickMaskRef = useRef(quickMask);
  const maskEditRef = useRef(maskEditId);
  maskEditRef.current = maskEditId;
  const tintCanvasRef = useRef<HTMLCanvasElement | null>(null);
  quickMaskRef.current = quickMask;

  const tintMode = quickMask || tool === 'spot-heal' || tool === 'select-brush';

  const drawOverlay = useCallback(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const w = vpSize.w;
    const h = vpSize.h;
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = ctx2d(canvas);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const d = shownDocRef.current;
    const v = viewRef.current;
    if (!d || !v) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const toS = (p: Point) => docToScreen(v, p);
    const stroke = strokeRef.current;
    const tint = quickMaskRef.current || toolRef.current === 'spot-heal' || toolRef.current === 'select-brush';
    const maskCanvas = stroke?.target === 'mask' ? stroke.working : store.get(d.selection?.pixelKey);

    // Layer mask being painted: hidden parts of the layer in translucent red.
    const maskLayer = maskEditRef.current ? getLayer(d, maskEditRef.current) : null;
    if (maskLayer?.kind === 'raster' && maskLayer.mask && !tint) {
      const layerMask = stroke?.target === 'layerMask' && stroke.layerId === maskLayer.id ? stroke.working : store.get(maskLayer.mask.pixelKey);
      if (layerMask) {
        let tmp = tintCanvasRef.current;
        if (!tmp || tmp.width !== w || tmp.height !== h) { tmp = makeCanvas(w, h); tintCanvasRef.current = tmp; }
        const t = ctx2d(tmp);
        t.globalCompositeOperation = 'source-over';
        t.clearRect(0, 0, w, h);
        const box = { x: v.panX + maskLayer.x * v.zoom, y: v.panY + maskLayer.y * v.zoom, w: maskLayer.width * v.zoom, h: maskLayer.height * v.zoom };
        t.fillStyle = 'rgba(255, 40, 40, 0.4)';
        t.fillRect(box.x, box.y, box.w, box.h);
        t.globalCompositeOperation = 'destination-out';
        t.imageSmoothingEnabled = v.zoom < 1;
        t.drawImage(layerMask, box.x, box.y, box.w, box.h);
        ctx.drawImage(tmp, 0, 0, w, h);
      }
    }

    // Selection: red tint in mask mode, marching ants otherwise.
    if (maskCanvas && tint) {
      const tmp = makeCanvas(w, h);
      const t = ctx2d(tmp);
      t.imageSmoothingEnabled = v.zoom < 1;
      t.drawImage(maskCanvas, v.panX, v.panY, d.width * v.zoom, d.height * v.zoom);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = 'rgba(255, 40, 40, 0.5)';
      t.fillRect(0, 0, w, h);
      ctx.drawImage(tmp, 0, 0, w, h);
    } else if (edgesRef.current && d.selection && edgesRef.current.key === d.selection.pixelKey) {
      const edges = edgesRef.current.canvas;
      const tmp = makeCanvas(edges.width, edges.height);
      const t = ctx2d(tmp);
      t.drawImage(edges, 0, 0);
      t.globalCompositeOperation = 'source-in';
      const pattern = t.createPattern(antsPattern(), 'repeat');
      if (pattern) {
        pattern.setTransform(new DOMMatrix().translate(antsPhaseRef.current % 8, 0));
        t.fillStyle = pattern;
        t.fillRect(0, 0, tmp.width, tmp.height);
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, w, h);
    }

    const dashed = (trace: () => void) => {
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#000';
      trace(); ctx.stroke();
      ctx.lineDashOffset = 4;
      ctx.strokeStyle = '#fff';
      trace(); ctx.stroke();
      ctx.restore();
    };

    const inter = interRef.current;
    if (inter?.kind === 'marquee') {
      const r = rectFromDrag(inter.start, inter.end, { square: inter.shift && toolRef.current !== 'lasso', fromCenter: inter.alt });
      const a = toS({ x: r.x, y: r.y });
      dashed(() => {
        ctx.beginPath();
        if (toolRef.current === 'marquee-ellipse') ctx.ellipse(a.x + (r.width * v.zoom) / 2, a.y + (r.height * v.zoom) / 2, (r.width * v.zoom) / 2, (r.height * v.zoom) / 2, 0, 0, Math.PI * 2);
        else ctx.rect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, r.width * v.zoom, r.height * v.zoom);
      });
    }
    if (inter?.kind === 'lasso' && inter.points.length > 1) {
      dashed(() => {
        ctx.beginPath();
        inter.points.forEach((p, i) => { const s = toS(p); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
      });
    }
    if (polyRef.current?.length) {
      const pts = polyRef.current;
      const cursor = pointerRef.current;
      dashed(() => {
        ctx.beginPath();
        pts.forEach((p, i) => { const s = toS(p); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
        if (cursor) ctx.lineTo(cursor.x, cursor.y);
      });
      const first = toS(pts[0]);
      ctx.strokeStyle = '#fff';
      ctx.strokeRect(first.x - 3, first.y - 3, 6, 6);
    }
    if (inter?.kind === 'gradient') {
      const a = toS(inter.start);
      const b = toS(inter.end);
      ctx.save();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    }
    const c = cropRef.current;
    if (c && toolRef.current === 'crop') {
      const a = toS({ x: c.x, y: c.y });
      const cw = c.width * v.zoom;
      const ch = c.height * v.zoom;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(a.x, a.y, cw, ch);
      ctx.fill('evenodd');
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < 3; i += 1) {
        ctx.moveTo(a.x + (cw * i) / 3, a.y); ctx.lineTo(a.x + (cw * i) / 3, a.y + ch);
        ctx.moveTo(a.x, a.y + (ch * i) / 3); ctx.lineTo(a.x + cw, a.y + (ch * i) / 3);
      }
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.strokeRect(a.x + 0.5, a.y + 0.5, cw, ch);
      ctx.fillStyle = '#fff';
      for (const [hx, hy] of [[0, 0], [0.5, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [0.5, 1], [1, 1]]) {
        ctx.fillRect(a.x + cw * hx - 4, a.y + ch * hy - 4, 8, 8);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.font = '11px sans-serif';
      const label = `B: ${Math.round(c.width)} px  H: ${Math.round(c.height)} px`;
      const tw = ctx.measureText(label).width + 12;
      ctx.fillRect(a.x + cw + 8, a.y + ch + 8, tw, 20);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, a.x + cw + 14, a.y + ch + 22);
      ctx.restore();
    }
    // Active text layer bounds (move/text tools)
    const al = getActiveLayer(d);
    if (al?.kind === 'text' && (toolRef.current === 'move' || toolRef.current === 'text') && !textEditRef.current) {
      const b = measureTextLayer(al);
      const a = toS({ x: b.x, y: b.y });
      ctx.save();
      ctx.strokeStyle = 'rgba(var(--psx-accent-rgb), 1)';
      ctx.strokeStyle = '#4b8df8';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(a.x) + 0.5, Math.round(a.y) + 0.5, b.width * v.zoom, b.height * v.zoom);
      ctx.restore();
    }
    // Clone source marker
    if (toolRef.current === 'clone-stamp' && cloneSourceRef.current) {
      // during a stroke the marker follows the point being sampled
      const s = toS(stroke?.cloneOffset ? { x: stroke.last.x - stroke.cloneOffset.x, y: stroke.last.y - stroke.cloneOffset.y } : cloneSourceRef.current);
      ctx.save();
      ctx.strokeStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(s.x - 6, s.y); ctx.lineTo(s.x + 6, s.y); ctx.moveTo(s.x, s.y - 6); ctx.lineTo(s.x, s.y + 6); ctx.stroke();
      ctx.restore();
    }
    // Brush cursor
    const p = pointerRef.current;
    if (p && isPaintTool(toolRef.current) && !spaceRef.current) {
      const r = Math.max(1, (brushRef.current.size * v.zoom) / 2);
      ctx.save();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 0.5, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, r - 0.5), 0, Math.PI * 2); ctx.stroke();
      if (r < 4) { ctx.beginPath(); ctx.moveTo(p.x - 5, p.y); ctx.lineTo(p.x + 5, p.y); ctx.moveTo(p.x, p.y - 5); ctx.lineTo(p.x, p.y + 5); ctx.stroke(); }
      ctx.restore();
    }
  }, [dpr, store, vpSize.w, vpSize.h]);

  const spaceRef = useRef(false);
  const textEditRef = useRef(textEdit);
  textEditRef.current = textEdit;

  // The frame is drawn later: it must use the renderers of then (a returning page measures its viewport in between).
  const renderersRef = useRef({ renderComposite, drawDisplay, drawOverlay });
  renderersRef.current = { renderComposite, drawDisplay, drawOverlay };

  const schedule = useCallback((what: { composite?: boolean; display?: boolean; overlay?: boolean }) => {
    const need = needRef.current;
    if (what.composite) need.composite = true;
    if (what.display) need.display = true;
    if (what.overlay) need.overlay = true;
    if (rafRef.current !== null) return;
    // rAF, with a timer fallback for throttled/background windows.
    let timer = 0;
    const run = () => {
      if (rafRef.current === null) return;
      window.cancelAnimationFrame(rafRef.current);
      window.clearTimeout(timer);
      rafRef.current = null;
      const n = { ...needRef.current };
      needRef.current = { composite: false, display: false, overlay: false };
      const draw = renderersRef.current;
      if (n.composite) draw.renderComposite();
      if (n.composite || n.display) draw.drawDisplay();
      if (n.composite || n.display || n.overlay) draw.drawOverlay();
    };
    rafRef.current = window.requestAnimationFrame(run);
    timer = window.setTimeout(run, 60);
  }, [renderComposite, drawDisplay, drawOverlay]);

  useEffect(() => () => {
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    needRef.current = { composite: true, display: true, overlay: true };
  }, []);

  const proxy = view ? proxyScale(view.zoom, dpr) : 1;
  const hasView = Boolean(view);
  useEffect(() => { schedule({ composite: true }); }, [shownDoc, fxVersion, proxy, hiddenIds, hasView, schedule]);
  useEffect(() => { schedule({ display: true }); }, [view, vpSize.w, vpSize.h, showGrid, schedule]);
  useEffect(() => { schedule({ overlay: true }); }, [tool, crop, quickMask, textEdit, brush.size, maskEditId, schedule]);

  // Marching ants: outline in screen space, recomputed when selection or view changes.
  const selectionKey = shownDoc?.selection?.pixelKey ?? null;
  useEffect(() => {
    if (!selectionKey || !view || !vpSize.w || tintMode) { edgesRef.current = null; schedule({ overlay: true }); return; }
    const mask = store.get(selectionKey);
    if (!mask) return;
    const id = window.setTimeout(() => {
      const edges = edgesRef.current?.canvas ?? makeCanvas(vpSize.w, vpSize.h);
      edges.width = vpSize.w;
      edges.height = vpSize.h;
      renderMaskOutline(mask, edges, view);
      edgesRef.current = { canvas: edges, key: selectionKey };
      schedule({ overlay: true });
    }, 16);
    return () => window.clearTimeout(id);
  }, [selectionKey, view, vpSize.w, vpSize.h, tintMode, store, schedule]);

  useEffect(() => {
    if (!selectionKey || tintMode) return;
    const timer = window.setInterval(() => { antsPhaseRef.current += 1; schedule({ overlay: true }); }, 140);
    return () => window.clearInterval(timer);
  }, [selectionKey, tintMode, schedule]);

  // ---------- Tool switching ----------
  const setTool = useCallback((next: ToolId) => {
    setToolState(next);
    const group = groupOfTool(next);
    setLastUsed((prev) => (prev[group.id] === next ? prev : { ...prev, [group.id]: next }));
    polyRef.current = null;
  }, []);

  // Crop box appears with the crop tool.
  useEffect(() => {
    if (tool !== 'crop' || !doc) { setCrop(null); return; }
    setCrop((cur) => cur ?? fitRatioRect(doc.width, doc.height, resolveCropRatio(CROP_RATIOS.find((r) => r.id === cropRatioId)?.ratio ?? null, doc.width, doc.height)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, doc?.width, doc?.height]);

  useEffect(() => {
    if (tool !== 'crop' || !doc) return;
    const ratio = resolveCropRatio(CROP_RATIOS.find((r) => r.id === cropRatioId)?.ratio ?? null, doc.width, doc.height);
    if (ratio) setCrop(fitRatioRect(doc.width, doc.height, ratio));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cropRatioId]);

  const setBrush = useCallback((patch: Partial<BrushSettings>) => setBrushState((b) => ({ ...b, ...patch })), []);

  // ---------- Documents ----------
  const openSession = useCallback((d: PhotoDoc) => {
    const id = uid('doc');
    setSessions((prev) => [...prev, { id, history: createHistory(d, 'Open') }]);
    setActiveId(id);
    setLiveDoc(null);
    setCrop(null);
  }, []);

  const openImage = useCallback(async (url: string, name: string): Promise<boolean> => {
    try {
      setBusy('Opening image…');
      const startedIn = photoEditor.getSnapshot().epoch;
      const img = await loadImage(url);
      if (photoEditor.getSnapshot().epoch !== startedIn) return false; // the project changed meanwhile
      const { key, canvas } = store.create(img.naturalWidth || img.width, img.naturalHeight || img.height);
      ctx2d(canvas).drawImage(img, 0, 0);
      const layer = makeRasterLayer(uid('L'), 'Background', key, canvas.width, canvas.height);
      openSession(createDoc(name, canvas.width, canvas.height, [layer]));
      say(`${name} opened (${canvas.width} × ${canvas.height} px).`);
      return true;
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      setBusy(null);
    }
  }, [openSession, say, store]);

  const placeImage = useCallback(async (url: string, name: string): Promise<boolean> => {
    const d = docRef.current;
    if (!d) return openImage(url, name);
    try {
      const img = await loadImage(url);
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const scale = Math.min(1, d.width / iw, d.height / ih);
      const w = Math.max(1, Math.round(iw * scale));
      const h = Math.max(1, Math.round(ih * scale));
      const { key, canvas } = store.create(w, h);
      const c = ctx2d(canvas);
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, w, h);
      const layer = makeRasterLayer(uid('L'), name.replace(/\.[a-z0-9]+$/i, ''), key, w, h, Math.round((d.width - w) / 2), Math.round((d.height - h) / 2));
      dispatch({ type: 'add', layer }, 'Place');
      say(`${name} placed as a layer.`);
      return true;
    } catch (error) {
      say(error instanceof Error ? error.message : String(error));
      return false;
    }
  }, [dispatch, openImage, say, store]);

  const newDocument = useCallback((width: number, height: number, background: string, name = 'Untitled-1') => {
    const w = Math.max(1, Math.min(16000, Math.round(width)));
    const h = Math.max(1, Math.min(16000, Math.round(height)));
    const { key, canvas } = store.create(w, h);
    if (background !== 'transparent') {
      const c = ctx2d(canvas);
      c.fillStyle = background;
      c.fillRect(0, 0, w, h);
    }
    openSession(createDoc(name, w, h, [makeRasterLayer(uid('L'), background === 'transparent' ? 'Layer 1' : 'Background', key, w, h)]));
  }, [openSession, store]);

  const closeSession = useCallback(async (id: string) => {
    if (photoEditor.hasUnexported(id) && !(await confirmAction('This document has changes that were not saved to Media or exported. Closing it removes it from the project.', { title: 'Close the document?', confirmLabel: 'Close' }))) return;
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeIdRef.current === id) setActiveId(next.length ? next[next.length - 1].id : null);
      return next;
    });
    setViews((prev) => { const next = { ...prev }; delete next[id]; return next; });
    setTextEdit(null);
  }, []);

  useEffect(() => {
    if (!seedImageUrl) return;
    void openImage(seedImageUrl, 'Seed image.png');
    onConsumeSeed?.();
  }, [seedImageUrl, openImage, onConsumeSeed]);

  const handleFiles = (files: FileList | null | undefined, mode: 'open' | 'place') => {
    const file = files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    if (mode === 'place' && docRef.current) void placeImage(url, file.name);
    else void openImage(url, file.name);
  };

  const pickFile = (mode: 'open' | 'place') => {
    fileModeRef.current = mode;
    fileInputRef.current?.click();
  };

  // ---------- Layer operations ----------
  const requireRaster = (verb: string): RasterLayer | null => {
    const d = docRef.current;
    const layer = d ? getActiveLayer(d) : null;
    if (!layer) { say('No layer selected.'); return null; }
    if (layer.kind !== 'raster') { say(`${verb}: The active layer is not a pixel layer${layer.kind === 'text' ? ' — rasterize it first' : ''}.`); return null; }
    if (layer.locked) { say(`${verb}: The layer is locked.`); return null; }
    return layer;
  };

  const newLayer = useCallback(() => {
    const d = docRef.current;
    if (!d) return;
    const { key } = store.create(d.width, d.height);
    dispatch({ type: 'add', layer: makeRasterLayer(uid('L'), nextLayerName(d), key, d.width, d.height) }, 'New layer');
  }, [dispatch, store]);

  const duplicateLayer = useCallback(() => {
    const d = docRef.current;
    if (!d?.activeLayerId) return;
    dispatch({ type: 'duplicate', id: d.activeLayerId, newId: uid('L') }, 'Duplicate layer');
  }, [dispatch]);

  const deleteLayer = useCallback(() => {
    const d = docRef.current;
    if (!d?.activeLayerId) return;
    dispatch({ type: 'remove', id: d.activeLayerId }, 'Delete layer');
  }, [dispatch]);

  const patchLayer = useCallback((id: string, patch: Partial<Layer>, label: string, coalesceKey?: string) => {
    dispatch({ type: 'update', id, patch }, label, { coalesceKey });
  }, [dispatch]);

  /** Composite `layers` alone into a new document-sized raster layer. */
  const rasterizeLayers = useCallback(async (d: PhotoDoc, layers: Layer[], name: string, background?: string) => {
    await ensureSmartFilters(d);
    const canvas = compositeDoc(makeCanvas(d.width, d.height), d, exportEnv, 1, { layers, background: background ?? null });
    const key = store.put(canvas);
    return makeRasterLayer(uid('L'), name, key, d.width, d.height);
  }, [ensureSmartFilters, exportEnv, store]);

  const mergeDown = useCallback(async () => {
    const d = docRef.current;
    if (!d || !canMergeDown(d, d.activeLayerId)) { say('Merge Down is not available here.'); return; }
    const index = d.layers.findIndex((l) => l.id === d.activeLayerId);
    const below = d.layers[index - 1];
    const top = d.layers[index];
    const merged = await rasterizeLayers(d, [below, top], below.name);
    dispatch({ type: 'replace', ids: [below.id, top.id], layer: merged }, 'Merge down');
  }, [dispatch, rasterizeLayers, say]);

  const mergeVisible = useCallback(async () => {
    const d = docRef.current;
    if (!d) return;
    const visible = d.layers.filter((l) => l.visible);
    if (visible.length < 2) { say('At least two visible layers are required.'); return; }
    const merged = await rasterizeLayers(d, visible, visible[0].name);
    dispatch({ type: 'replace', ids: visible.map((l) => l.id), layer: merged }, 'Merge visible');
  }, [dispatch, rasterizeLayers, say]);

  const flattenImage = useCallback(async () => {
    const d = docRef.current;
    if (!d || !d.layers.length) return;
    const merged = await rasterizeLayers(d, d.layers, 'Background', '#ffffff');
    dispatch({ type: 'replace', ids: d.layers.map((l) => l.id), layer: merged }, 'Flatten to Background Layer');
  }, [dispatch, rasterizeLayers]);

  const rasterizeActive = useCallback(async () => {
    const d = docRef.current;
    const layer = d ? getActiveLayer(d) : null;
    if (!d || !layer || layer.kind === 'raster') return;
    if (layer.kind === 'adjustment') { say('Adjustment layers can be applied with Merge Down.'); return; }
    const flat = await rasterizeLayers(d, [{ ...layer, opacity: 1, blendMode: 'normal' }], layer.name);
    dispatch({ type: 'replace', ids: [layer.id], layer: { ...flat, opacity: layer.opacity, blendMode: layer.blendMode } }, 'Rasterize layer');
  }, [dispatch, rasterizeLayers, say]);

  /**
   * Edits a layer mask (Layers panel, menu, MCP photo_layer_mask). Non-destructive
   * except "apply". Throws with a message when it cannot be done.
   */
  const layerMaskAction = useCallback((action: LayerMaskAction, opts: { layerId?: string | null; amount?: number; feather?: number; select?: boolean } = {}) => {
    const d = docRef.current;
    if (!d) throw new Error('No document is open.');
    const target = opts.layerId ? getLayer(d, opts.layerId) : getActiveLayer(d);
    if (!target) throw new Error('No layer is selected.');
    if (target.kind !== 'raster') throw new Error('Only pixel layers can have a layer mask.');
    if (target.locked && action !== 'describe') throw new Error('The layer is locked.');
    const layer = target;
    const label = layerMaskLabel(action, opts.amount ?? 0);
    const current = layer.mask ? store.get(layer.mask.pixelKey) : undefined;
    const selection = store.get(d.selection?.pixelKey);
    const feather = Math.max(0, Number(opts.feather ?? 0));
    const needMask = () => {
      if (!layer.mask || !current) throw new Error(`${label}: the layer "${layer.name}" has no layer mask.`);
      return current;
    };
    const setMask = (canvas: HTMLCanvasElement, enabled = layer.mask?.enabled ?? true) => {
      const pixelKey = store.put(canvas, 'msk');
      dispatch({ type: 'update', id: layer.id, patch: { mask: { pixelKey, enabled } } }, label);
      return canvas;
    };
    if (action === 'describe') {
      // Read-only diagnosis: does revealing more of this layer change anything?
      const mask = needMask();
      const pixels = store.get(layer.pixelKey);
      if (!pixels) throw new Error('The layer pixels are no longer available.');
      const index = d.layers.findIndex((l) => l.id === layer.id);
      const below = index > 0 ? compositeDoc(makeCanvas(d.width, d.height), d, exportEnv, 1, { layers: d.layers.slice(0, index) }) : null;
      const stats = maskStats(pixels, below, layer, mask);
      return { layerId: layer.id, action, label, coverage: stats.coverage, enabled: layer.mask!.enabled, offset: { x: layer.x, y: layer.y }, selectionActive: Boolean(d.selection), ...stats };
    }
    let result: HTMLCanvasElement | null = null;
    const combine = selectionCombineFor(action);
    if (combine) {
      if (!selection || !d.selection) throw new Error(`${label}: make a selection first.`);
      result = setMask(combineLayerMask(current, selection, layer, combine, feather));
    } else {
      switch (action) {
        case 'add':
          if (layer.mask) throw new Error(`The layer "${layer.name}" already has a layer mask.`);
          result = setMask(combineLayerMask(null, selection, layer, 'replace', feather), true);
          break;
        case 'reveal_all': result = setMask(revealAllMask(layer.width, layer.height)); break;
        case 'hide_all': result = setMask(hideAllMask(layer.width, layer.height)); break;
        case 'invert': result = setMask(invertLayerMask(needMask())); break;
        case 'grow': {
          const amount = Number(opts.amount ?? 0);
          if (!amount) throw new Error('amount is missing (px; above 0 grows, below 0 shrinks).');
          let grown = growLayerMask(needMask(), amount);
          if (feather > 0) grown = featherLayerMask(grown, feather);
          result = setMask(grown);
          break;
        }
        case 'feather': {
          const radius = Number(opts.amount ?? opts.feather ?? 0);
          if (!(radius > 0)) throw new Error('feather is missing (radius in px).');
          result = setMask(featherLayerMask(needMask(), radius));
          break;
        }
        case 'enable':
        case 'disable':
        case 'toggle': {
          needMask();
          const enabled = action === 'toggle' ? !layer.mask!.enabled : action === 'enable';
          dispatch({ type: 'update', id: layer.id, patch: { mask: { ...layer.mask!, enabled } } }, enabled ? 'Enable layer mask' : 'Disable layer mask');
          break;
        }
        case 'apply': {
          const mask = needMask();
          const pixels = store.get(layer.pixelKey);
          if (!pixels) throw new Error('The layer pixels are no longer available.');
          const key = store.put(layer.mask!.enabled ? applyMaskToPixels(pixels, mask) : cloneCanvas(pixels));
          dispatch({ type: 'update', id: layer.id, patch: { pixelKey: key, mask: undefined } }, label);
          break;
        }
        case 'delete':
          needMask();
          dispatch({ type: 'update', id: layer.id, patch: { mask: undefined } }, label);
          break;
        default:
          throw new Error(`Unknown mask command ${String(action)}.`);
      }
    }
    if (action === 'apply' || action === 'delete') { if (maskEditRef.current === layer.id) setMaskEditId(null); }
    else if (opts.select && (action === 'add' || result)) setMaskEditId(layer.id);
    const coverage = result ? Math.round(maskCoverage(result) * 1000) / 1000 : null;
    say(`${label}${layer.name ? ` (${layer.name})` : ''}${coverage !== null ? ` – ${Math.round(coverage * 100)} % visible` : ''}.`);
    return { layerId: layer.id, action, label, coverage };
  }, [dispatch, exportEnv, say, store]);

  /** UI wrapper: shows the message instead of throwing. */
  const runLayerMask = useCallback((action: LayerMaskAction, layerId?: string | null) => {
    try { layerMaskAction(action, { layerId, select: action === 'add' }); } catch (e) { say(e instanceof Error ? e.message : String(e)); }
  }, [layerMaskAction, say]);

  // Mask editing ends when its layer is no longer active or lost its mask.
  useEffect(() => {
    if (!maskEditId) return;
    const layer = doc ? getActiveLayer(doc) : null;
    if (!layer || layer.id !== maskEditId || layer.kind !== 'raster' || !layer.mask) setMaskEditId(null);
  }, [doc, maskEditId]);

  const addAdjustment = useCallback((type: AdjustmentType) => {
    const d = docRef.current;
    if (!d) return;
    dispatch({ type: 'add', layer: makeAdjustmentLayer(uid('A'), nextLayerName(d, ADJUSTMENT_LABELS[type]), defaultAdjustment(type)) }, `New Adjustment Layer: ${ADJUSTMENT_LABELS[type]}`);
    setDock((cur) => ({ ...cur, showProps: true, propsTab: 'properties' }));
    setAdjMenu(null);
  }, [dispatch]);

  /** Replace the active raster layer's pixels by `fn(source)`; the result must be layer-sized. */
  const editPixels = useCallback((verb: string, fn: (source: HTMLCanvasElement, layer: RasterLayer, mask: HTMLCanvasElement | undefined) => HTMLCanvasElement | null) => {
    const layer = requireRaster(verb);
    const d = docRef.current;
    if (!layer || !d) return;
    const source = store.get(layer.pixelKey);
    if (!source) return;
    const result = fn(source, layer, store.get(d.selection?.pixelKey));
    if (!result) return;
    const key = store.put(result);
    const resized = result.width !== layer.width || result.height !== layer.height;
    const maskSrc = resized && layer.mask ? store.get(layer.mask.pixelKey) : undefined;
    const mask = maskSrc && layer.mask ? { ...layer.mask, pixelKey: store.put(cloneSized(maskSrc, result.width, result.height), 'msk') } : layer.mask;
    dispatch({ type: 'update', id: layer.id, patch: { pixelKey: key, width: result.width, height: result.height, ...(mask !== layer.mask ? { mask } : {}) } }, verb);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, store]);

  const fillSelection = useCallback((color: string) => editPixels('Fill selection', (src, layer, mask) => {
    const out = cloneCanvas(src);
    const c = ctx2d(out);
    if (mask) {
      const tmp = makeCanvas(src.width, src.height);
      const t = ctx2d(tmp);
      t.drawImage(mask, -layer.x, -layer.y);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = color;
      t.fillRect(0, 0, tmp.width, tmp.height);
      c.drawImage(tmp, 0, 0);
    } else {
      c.fillStyle = color;
      c.fillRect(0, 0, out.width, out.height);
    }
    return out;
  }), [editPixels]);

  const clearSelection = useCallback(() => editPixels('Clear', (src, layer, mask) => {
    if (!mask) return null;
    const out = cloneCanvas(src);
    const c = ctx2d(out);
    c.globalCompositeOperation = 'destination-out';
    c.drawImage(mask, -layer.x, -layer.y);
    return out;
  }), [editPixels]);

  const copySelection = useCallback((cut: boolean) => {
    const layer = requireRaster(cut ? 'Cut' : 'Copy');
    const d = docRef.current;
    if (!layer || !d) return;
    const source = store.get(layer.pixelKey);
    if (!source) return;
    const mask = store.get(d.selection?.pixelKey);
    const bounds = d.selection ? clampRect(roundOutRect(d.selection.bounds), d.width, d.height) : { x: 0, y: 0, width: d.width, height: d.height };
    if (!bounds) return;
    const clip = makeCanvas(bounds.width, bounds.height);
    const c = ctx2d(clip);
    c.drawImage(source, layer.x - bounds.x, layer.y - bounds.y);
    if (mask) {
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(mask, -bounds.x, -bounds.y);
    }
    photoEditor.clipboard = { canvas: clip, x: bounds.x, y: bounds.y };
    if (cut) clearSelection();
    say(cut ? 'Cut.' : 'Copied.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearSelection, say, store]);

  const paste = useCallback((label = 'Paste') => {
    const clip = photoEditor.clipboard;
    const d = docRef.current;
    if (!clip || !d) { say('The clipboard is empty.'); return; }
    const key = store.put(cloneCanvas(clip.canvas));
    dispatch({ type: 'add', layer: makeRasterLayer(uid('L'), nextLayerName(d), key, clip.canvas.width, clip.canvas.height, clip.x, clip.y) }, label);
  }, [dispatch, say, store]);

  const layerViaCopy = useCallback(() => {
    const d = docRef.current;
    if (!d) return;
    if (!d.selection) { duplicateLayer(); return; }
    copySelection(false);
    paste('Layer via Copy');
  }, [copySelection, duplicateLayer, paste]);

  const flipLayer = useCallback((horizontal: boolean) => editPixels(horizontal ? 'Flip horizontal' : 'Flip vertical', (src) => flipCanvas(src, horizontal)), [editPixels]);

  const gaussianBlur = useCallback((radius: number) => editPixels('Gaussian blur', (src, layer, mask) => blurCanvas(src, radius, mask, { x: -layer.x, y: -layer.y })), [editPixels]);

  // ---------- Selection ----------
  const commitSelection = useCallback((mask: HTMLCanvasElement | null, bounds: Rect | null, label: string) => {
    if (!mask || rectIsEmpty(bounds)) {
      dispatch({ type: 'selection', selection: null }, label);
      return;
    }
    const key = store.put(mask, 'sel');
    dispatch({ type: 'selection', selection: { pixelKey: key, bounds: bounds! } }, label);
  }, [dispatch, store]);

  const applyShape = useCallback((shape: MaskShape, mode: SelectionMode, label: string, featherOverride?: number) => {
    const d = docRef.current;
    if (!d) return;
    const feather = featherOverride ?? featherState;
    const prev = store.get(d.selection?.pixelKey);
    const effective = prev ? mode : 'new';
    const mask = combineMask(prev, d.width, d.height, shape, effective, feather);
    const shapeBounds = shape.kind === 'poly' ? pointsBounds(shape.points) : shape.rect;
    const bounds = effective === 'new'
      ? clampRect({ x: shapeBounds!.x - feather, y: shapeBounds!.y - feather, width: shapeBounds!.width + feather * 2, height: shapeBounds!.height + feather * 2 }, d.width, d.height)
      : scanMaskBounds(mask);
    commitSelection(mask, bounds, label);
  }, [commitSelection, featherState, store]);

  const selectAll = useCallback(() => {
    const d = docRef.current;
    if (d) commitSelection(fullMask(d.width, d.height), { x: 0, y: 0, width: d.width, height: d.height }, 'Select all');
  }, [commitSelection]);

  const deselect = useCallback(() => {
    if (docRef.current?.selection) dispatch({ type: 'selection', selection: null }, 'Deselect');
  }, [dispatch]);

  const reselect = useCallback(() => {
    const d = docRef.current;
    if (d?.lastSelection && !d.selection) dispatch({ type: 'selection', selection: d.lastSelection }, 'Reselect');
  }, [dispatch]);

  const inverseSelection = useCallback(() => {
    const d = docRef.current;
    const mask = store.get(d?.selection?.pixelKey);
    if (!d || !mask) return;
    const inv = invertMask(mask);
    commitSelection(inv, scanMaskBounds(inv), 'Inverse selection');
  }, [commitSelection, store]);

  const featherSelection = useCallback((radius: number) => {
    const d = docRef.current;
    const mask = store.get(d?.selection?.pixelKey);
    if (!d || !mask) return;
    const out = featherMask(mask, radius);
    commitSelection(out, clampRect({ x: d.selection!.bounds.x - radius * 2, y: d.selection!.bounds.y - radius * 2, width: d.selection!.bounds.width + radius * 4, height: d.selection!.bounds.height + radius * 4 }, d.width, d.height), 'Feather Selection');
  }, [commitSelection, store]);

  /** Document-sized RGBA of the active layer, or of all visible layers. */
  const samplePixels = useCallback(async (d: PhotoDoc, allLayers: boolean) => {
    await ensureSmartFilters(d);
    const layer = getActiveLayer(d);
    let canvas: HTMLCanvasElement;
    if (!allLayers && layer?.kind === 'raster') {
      canvas = makeCanvas(d.width, d.height);
      const source = layerSourceFor(layer, false);
      if (source) ctx2d(canvas, true).drawImage(source, layer.x, layer.y, layer.width, layer.height);
    } else {
      canvas = flattenDoc(d, exportEnv);
    }
    return ctx2d(canvas, true).getImageData(0, 0, d.width, d.height).data;
  }, [ensureSmartFilters, exportEnv, layerSourceFor]);

  /** Combines a computed selection with the current one and commits it. */
  const commitAlpha = useCallback((alpha: Uint8ClampedArray, mode: SelectionMode, label: string) => {
    const d = docRef.current;
    if (!d) return;
    const previous = store.get(d.selection?.pixelKey);
    const combined = combineAlpha(previous && mode !== 'new' ? alphaOfCanvas(previous, d.width, d.height) : null, alpha, mode);
    const bounds = alphaBounds(combined, d.width, d.height);
    commitSelection(bounds ? canvasFromAlpha(combined, d.width, d.height) : null, bounds, label);
  }, [commitSelection, store]);

  /** Magic wand and colour range: read pixels, compute, commit to the document they were read from. */
  const selectByColour = useCallback(async (label: string, allLayers: boolean, mode: SelectionMode, compute: (data: Uint8ClampedArray, d: PhotoDoc) => Uint8ClampedArray): Promise<boolean> => {
    const d = docRef.current;
    const target = activeIdRef.current;
    if (!d) return false;
    try {
      const alpha = compute(await samplePixels(d, allLayers), d);
      if (activeIdRef.current !== target) return false;
      if (!alphaBounds(alpha, d.width, d.height)) { say(`${label}: no pixels match.`); return false; }
      commitAlpha(alpha, mode, label);
      say(`${label} applied.`);
      return true;
    } catch (error) {
      say(`${label} failed: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }, [commitAlpha, samplePixels, say]);

  const magicWandAt = useCallback(async (point: Point, mode: SelectionMode, options: { tolerance: number; contiguous: boolean; sampleAll: boolean }): Promise<boolean> => {
    const d = docRef.current;
    if (!d) return false;
    if (point.x < 0 || point.y < 0 || point.x >= d.width || point.y >= d.height) {
      if (mode === 'new') deselect();
      say('Magic wand: click inside the image.');
      return false;
    }
    return selectByColour('Magic wand', options.sampleAll, mode, (data, doc2) => magicWand(data, doc2.width, doc2.height, point.x, point.y, options));
  }, [deselect, say, selectByColour]);

  const selectColourRange = useCallback(async (colour: string, fuzziness: number, mode: SelectionMode): Promise<boolean> => {
    const rgb = parseHexColour(colour);
    if (!rgb) { say('Color range: enter a six-digit hex color, for example # followed by FF8800.'); return false; }
    return selectByColour('Color range', true, mode, (data, d) => colourRange(data, d.width, d.height, rgb, fuzziness));
  }, [say, selectByColour]);

  /** Tonal range (shadows, midtones, highlights or custom) of the visible picture. */
  const selectTonalRange = useCallback(async (low: number, high: number, softness: number, mode: SelectionMode): Promise<boolean> =>
    selectByColour('Tonal range', true, mode, (data, d) => luminosityRange(data, d.width, d.height, low, high, softness)), [selectByColour]);

  const resizeSelection = useCallback((direction: 'grow' | 'shrink' | 'border' | 'smooth', radius: number): boolean => {
    const d = docRef.current;
    const mask = store.get(d?.selection?.pixelKey);
    if (!d || !mask) { say('There is no selection.'); return false; }
    const label = { grow: 'Grow selection', shrink: 'Shrink selection', border: 'Border selection', smooth: 'Smooth selection' }[direction];
    const change = { grow: growSelectionAlpha, shrink: shrinkSelectionAlpha, border: borderSelectionAlpha, smooth: smoothSelectionAlpha }[direction];
    const alpha = change(alphaOfCanvas(mask, d.width, d.height), d.width, d.height, radius);
    const bounds = alphaBounds(alpha, d.width, d.height);
    commitSelection(bounds ? canvasFromAlpha(alpha, d.width, d.height) : null, bounds, label);
    say(bounds ? `${label}: ${Math.round(radius)} px.` : 'Nothing is left of the selection.');
    return true;
  }, [commitSelection, say, store]);

  const flattenedPayload = useCallback(async (d: PhotoDoc, maxSide?: number) => {
    await ensureSmartFilters(d);
    let flat = flattenDoc(d, exportEnv);
    if (maxSide && Math.max(flat.width, flat.height) > maxSide) {
      const s = maxSide / Math.max(flat.width, flat.height);
      flat = scaleCanvas(flat, flat.width * s, flat.height * s);
    }
    return { canvas: flat, payload: canvasPayload(flat) };
  }, [ensureSmartFilters, exportEnv]);

  /** AI subject selection via background removal (Replicate rembg). */
  const selectSubject = useCallback(async (modeOverride?: SelectionMode): Promise<boolean> => {
    const d = docRef.current;
    if (!d) return false;
    const combine = modeOverride ?? selectionMode;
    setBusy('Selecting subject…');
    try {
      const { payload } = await flattenedPayload(d, 2048);
      if (!payload) throw new Error('The image could not be read.');
      const item = await removeBackgroundWithRembg({ base64: payload.base64, mimeType: payload.mimeType });
      const img = await loadImage(item.url);
      const subject = maskFromAlpha(img, d.width, d.height);
      const prev = store.get(docRef.current?.selection?.pixelKey);
      let mask = subject;
      if (prev && combine !== 'new') {
        mask = cloneCanvas(prev);
        const c = ctx2d(mask);
        c.globalCompositeOperation = combine === 'subtract' ? 'destination-out' : combine === 'intersect' ? 'destination-in' : 'source-over';
        c.drawImage(subject, 0, 0);
      }
      const bounds = scanMaskBounds(mask);
      if (!bounds) { say('No subject detected.'); return false; }
      commitSelection(mask, bounds, 'Select subject');
      say('Subject selected.');
      return true;
    } catch (error) {
      say(`Select Subject failed: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    } finally {
      setBusy(null);
    }
  }, [commitSelection, flattenedPayload, say, selectionMode, store]);

  // ---------- Generative fill / heal / expand ----------
  const runInpaint = useCallback(async (promptOverride: string | undefined, opts: { label: string; layerName: string; docOverride?: PhotoDoc; model?: InpaintModel } = { label: 'Generative Fill', layerName: 'Generative Fill' }): Promise<boolean> => {
    const d = opts.docOverride ?? docRef.current;
    if (!d) return false;
    const mask = store.get(d.selection?.pixelKey);
    if (!d.selection || !mask) { say('Create a selection first, or paint in mask mode.'); return false; }
    const model = opts.model ?? inpaintModel;
    const res: Resolution = opts.model ? (opts.model === 'flux-2-pro' ? 'match_input_image' : '2K') : resolution;
    // The result goes to the document the fill was started in, even if another tab is active
    // or the page was left meanwhile. Another project in between drops it.
    const targetDocId = activeIdRef.current;
    const startedIn = photoEditor.getSnapshot().epoch;
    setBusy(`${opts.label} …`);
    try {
      await ensureSmartFilters(d);
      const flat = flattenDoc(d, exportEnv);
      const fctx = ctx2d(flat);
      fctx.globalCompositeOperation = 'destination-out';
      fctx.drawImage(mask, 0, 0);
      const maskedDataUrl = flat.toDataURL('image/png');
      const prompt = promptOverride || inpaintPrompt || 'Reconstruct the masked area seamlessly.';
      const item = model === 'nano-banana-pro'
        ? await inpaintWithNanoBanana(prompt, maskedDataUrl, res as '1K' | '2K' | '4K')
        : model === 'nano-banana-2-fal'
          ? await (async () => {
            const match = maskedDataUrl.match(/^data:(.*?);base64,(.*)$/);
            const payload = match && match[1] && match[2]
              ? { mimeType: match[1], base64: match[2] }
              : { mimeType: 'image/png', base64: (maskedDataUrl.split(',')[1] || '') };
            const images = await editImageWithFalNanoBanana2(prompt, payload, { resolution: res as '1K' | '2K' | '4K' });
            if (!images.length) throw new Error('FAL Nano Banana 2 Edit returned no images.');
            return images[0];
          })()
          : model === 'flux-2-pro'
            ? await inpaintWithFlux2Pro(prompt, maskedDataUrl, res as 'match_input_image' | '0.5 MP' | '1 MP' | '2 MP' | '4 MP')
            : await inpaintWithZTurboInpaint(prompt, maskedDataUrl);
      const img = await loadImage(item.url);
      const { key, canvas } = store.create(d.width, d.height);
      const c = ctx2d(canvas);
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, d.width, d.height);
      // Non-destructive: the layer keeps the whole generated picture and the (slightly feathered) selection
      // becomes its layer mask, so more of it can be shown or hidden later without generating again.
      const maskKey = store.put(featherMask(mask, 1.5), 'msk');
      const layer: RasterLayer = { ...makeRasterLayer(uid('L'), opts.layerName, key, d.width, d.height), mask: { pixelKey: maskKey, enabled: true } };
      if (photoEditor.getSnapshot().epoch !== startedIn) return false;
      if (!targetDocId || !photoEditor.getSnapshot().sessions.some((session) => session.id === targetDocId)) {
        say(`${opts.label}: the document was closed before the result arrived.`);
        return false;
      }
      if (targetDocId === activeIdRef.current) setLiveDoc(null);
      setSessions((prev) => prev.map((session) => {
        if (session.id !== targetDocId) return session;
        const current = currentState(session.history);
        const next = docReducer(current, { type: 'add', layer });
        return next === current ? session : { ...session, history: commit(session.history, next, opts.label) };
      }));
      say(`${opts.label} complete: inserted as a new layer with a layer mask. Click the mask thumbnail and paint white or black to change it.`);
      return true;
    } catch (e) {
      say(`${opts.label} failed: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    } finally {
      setBusy(null);
    }
  }, [dispatch, ensureSmartFilters, exportEnv, inpaintModel, inpaintPrompt, resolution, say, store]);

  const handleHeal = useCallback(() => runInpaint('Reconstruct the masked area seamlessly.', { label: 'Spot Repair', layerName: 'Repair' }), [runInpaint]);

  /** Grows the canvas by `pad` on every side and selects the new border (ready for generative fill). */
  const expandCanvas = useCallback((pad: number): PhotoDoc | null => {
    const d = docRef.current;
    if (!d) { say('Open an image first.'); return null; }
    const p = Math.max(0, Math.round(pad));
    if (p <= 0) { say('The padding must be greater than 0.'); return null; }
    const expanded = docReducer(d, { type: 'expand', left: p, top: p, right: p, bottom: p });
    const mask = fullMask(expanded.width, expanded.height);
    ctx2d(mask).clearRect(p, p, d.width, d.height);
    const key = store.put(mask, 'sel');
    const next = docReducer(expanded, { type: 'selection', selection: { pixelKey: key, bounds: { x: 0, y: 0, width: expanded.width, height: expanded.height } } });
    applyDoc(() => next, 'Expand canvas');
    setViews((prev) => { const copy = { ...prev }; if (activeIdRef.current) delete copy[activeIdRef.current]; return copy; });
    say('Canvas expanded — the new border is selected.');
    return next;
  }, [applyDoc, say, store]);

  const expandAndFill = useCallback(async () => {
    if (busy) return;
    const next = expandCanvas(expandPadding);
    if (next) await runInpaint(expandPrompt || 'Extend the scene naturally.', { label: 'Generative Expand', layerName: 'Expansion', docOverride: next });
  }, [busy, expandCanvas, expandPadding, expandPrompt, runInpaint]);

  // ---------- Neural looks ----------
  const handleNeuralReferenceSelect = async (file: File) => {
    const base64 = await fileToBase64(file);
    const url = URL.createObjectURL(file);
    setNeuralReference({ file, url, base64, mimeType: file.type || 'image/png' });
    say('Harmonize reference loaded.');
  };

  const applyNeuralPreset = async (preset: NeuralPreset) => {
    const d = docRef.current;
    if (!d) { say('Open an image first.'); return; }
    if (preset.requiresReference && !neuralReference) { say('Load a reference image for Harmonize.'); return; }
    setBusy(`${preset.label} …`);
    try {
      let look = null as ReturnType<typeof lookFromAiFilters> | null;
      if (preset.fallback) {
        look = lookFromAiFilters(preset.fallback);
      } else {
        const { payload } = await flattenedPayload(d, 2048);
        if (!payload) throw new Error('The image could not be read.');
        if (preset.id === 'harmonize' && neuralReference) {
          const result = await matchReferenceGrade(payload.base64, payload.mimeType, neuralReference.base64, neuralReference.mimeType);
          look = lookFromAiFilters(result.filters);
        } else {
          const prompt = preset.id === 'custom_prompt' ? (neuralPrompt.trim() || preset.description) : preset.aiPrompt!;
          const result = await gradeImageFromPrompt(payload.base64, payload.mimeType, prompt);
          look = lookFromAiFilters(result.filters);
        }
      }
      if (!look) { say('No corrections were generated.'); return; }
      const layer = { ...makeAdjustmentLayer(uid('A'), `Neural: ${preset.label}`, look), opacity: Math.max(0, Math.min(100, neuralIntensity)) / 100 };
      dispatch({ type: 'add', layer }, `Neural filter: ${preset.label}`);
      say(`${preset.label} created as an adjustment layer (opacity controls intensity).`);
    } catch (error) {
      say(`Neural filter failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(null);
    }
  };

  // ---------- Smart filter bake ----------
  /** Bakes the active layer's FX stack into its pixels (like "Apply" for adjustments). */
  const applyFx = async (layerOverride?: RasterLayer): Promise<boolean> => {
    const layer = layerOverride ?? requireRaster('Apply effects');
    if (!layer || !hasActiveFx(layer.fx)) return false;
    const source = store.get(layer.pixelKey);
    if (!source) return false;
    const result = await renderFx(source, layer.fx);
    if (!result) return false;
    const sized = result.width === source.width && result.height === source.height ? result : scaleCanvas(result, source.width, source.height);
    const key = store.put(sized);
    dispatch({ type: 'update', id: layer.id, patch: { pixelKey: key, fx: [] } }, 'Apply smart filters');
    say('Effects applied to the image.');
    return true;
  };

  // ---------- Crop & image size ----------
  const commitCrop = useCallback(() => {
    const c = cropRef.current;
    const d = docRef.current;
    if (!c || !d) return;
    const r = { x: Math.round(c.x), y: Math.round(c.y), width: Math.max(1, Math.round(c.width)), height: Math.max(1, Math.round(c.height)) };
    if (r.x === 0 && r.y === 0 && r.width === d.width && r.height === d.height) { setCrop(null); setTool('move'); return; }
    dispatch({ type: 'crop', rect: r }, 'Crop');
    setCrop(null);
    setViews((prev) => { const copy = { ...prev }; if (activeIdRef.current) delete copy[activeIdRef.current]; return copy; });
    setTool('move');
  }, [dispatch, setTool]);

  const cancelCrop = useCallback(() => {
    const d = docRef.current;
    if (d) setCrop(fitRatioRect(d.width, d.height, null));
  }, []);

  const cropToSelection = useCallback(() => {
    const d = docRef.current;
    if (!d?.selection) return;
    const r = clampRect(roundOutRect(d.selection.bounds), d.width, d.height);
    if (!r) return;
    dispatch({ type: 'crop', rect: r }, 'Crop');
    setViews((prev) => { const copy = { ...prev }; if (activeIdRef.current) delete copy[activeIdRef.current]; return copy; });
  }, [dispatch]);

  const resizeImage = useCallback((width: number, height: number) => {
    const d = docRef.current;
    if (!d) return;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const sx = w / d.width;
    const sy = h / d.height;
    const layers = d.layers.map((layer): Layer => {
      if (layer.kind === 'raster') {
        const src = store.get(layer.pixelKey);
        const nw = Math.max(1, Math.round(layer.width * sx));
        const nh = Math.max(1, Math.round(layer.height * sy));
        const key = src ? store.put(scaleCanvas(src, nw, nh)) : layer.pixelKey;
        const maskSrc = layer.mask ? store.get(layer.mask.pixelKey) : undefined;
        const mask = layer.mask && maskSrc ? { ...layer.mask, pixelKey: store.put(scaleCanvas(maskSrc, nw, nh), 'msk') } : layer.mask;
        return { ...layer, pixelKey: key, width: nw, height: nh, x: Math.round(layer.x * sx), y: Math.round(layer.y * sy), mask };
      }
      if (layer.kind === 'text') return { ...layer, x: layer.x * sx, y: layer.y * sy, fontSize: Math.max(1, layer.fontSize * Math.min(sx, sy)) };
      return layer;
    });
    applyDoc((cur) => ({ ...cur, width: w, height: h, layers, selection: null, lastSelection: null }), 'Image size');
    setViews((prev) => { const copy = { ...prev }; if (activeIdRef.current) delete copy[activeIdRef.current]; return copy; });
  }, [applyDoc, store]);

  // ---------- Export ----------
  const exportFlattened = useCallback(async () => {
    const d = docRef.current;
    if (!d) return null;
    await ensureSmartFilters(d);
    return flattenDoc(d, exportEnv);
  }, [ensureSmartFilters, exportEnv]);

  const exportToMedia = async (fileName?: string): Promise<MediaItem | null> => {
    const output = await exportFlattened();
    if (!output) return null;
    let url: string;
    try {
      url = output.toDataURL('image/png');
    } catch {
      say('Export failed: the image contains pixels from a cross-origin source (CORS).');
      return null;
    }
    const item: MediaItem = {
      id: `photo-${Date.now()}`,
      name: fileName ? (/\.png$/i.test(fileName) ? fileName : `${fileName}.png`) : `photo_edit_${Date.now()}.png`,
      type: 'image',
      url,
      source: 'generated',
      generatedBy: 'Photo Editor',
    };
    if (onAddGeneratedMedia) onAddGeneratedMedia(item);
    photoEditor.markKept(activeIdRef.current);
    say('Saved to Media Bin.');
    return item;
  };

  const downloadPng = async () => {
    const output = await exportFlattened();
    const d = docRef.current;
    if (!output || !d) return;
    output.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${d.name.replace(/\.[a-z0-9]+$/i, '')}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  };

  // ---------- Text editing ----------
  const startTextEdit = useCallback((layer: TextLayer | null, at?: Point) => {
    if (layer) {
      setTextEdit({ layerId: layer.id, isNew: false, draft: layer.text, x: layer.x, y: layer.y, style: { fontFamily: layer.fontFamily, fontSize: layer.fontSize, color: layer.color, bold: layer.bold, italic: layer.italic, align: layer.align } });
      dispatch({ type: 'select', id: layer.id }, 'Select layer');
      return;
    }
    if (!at) return;
    setTextEdit({ layerId: uid('T'), isNew: true, draft: '', x: Math.round(at.x), y: Math.round(at.y - textStyle.fontSize * 0.6), style: { ...textStyle } });
  }, [dispatch, textStyle]);

  const finishTextEdit = useCallback(() => {
    const edit = textEditRef.current;
    if (!edit) return;
    setTextEdit(null);
    const text = edit.draft.replace(/\s+$/, '');
    const name = text.split('\n')[0].slice(0, 40) || 'Text';
    if (edit.isNew) {
      if (!text.trim()) return;
      dispatch({ type: 'add', layer: makeTextLayer(edit.layerId, edit.x, edit.y, { ...edit.style, text, name }) }, 'Create text layer');
      return;
    }
    if (!text.trim()) { dispatch({ type: 'remove', id: edit.layerId }, 'Delete layer'); return; }
    dispatch({ type: 'update', id: edit.layerId, patch: { text, name, ...edit.style } }, 'Edit text');
  }, [dispatch]);

  const onTextStyle = useCallback((patch: Partial<TextStyle>, field: string) => {
    setTextStyle((s) => ({ ...s, ...patch }));
    if (textEditRef.current) { setTextEdit((e) => (e ? { ...e, style: { ...e.style, ...patch } } : e)); return; }
    const d = docRef.current;
    const layer = d ? getActiveLayer(d) : null;
    if (layer?.kind === 'text' && !layer.locked) dispatch({ type: 'update', id: layer.id, patch }, 'Change character', { coalesceKey: `char:${layer.id}:${field}` });
  }, [dispatch]);

  useEffect(() => { if (tool !== 'text' && textEditRef.current) finishTextEdit(); }, [tool, finishTextEdit]);

  // ---------- Painting ----------
  const recompose = (st: PaintStroke, rect: Rect) => recomposeStroke(st, rect);

  const stampDabs = (st: PaintStroke, points: Point[]) => {
    if (!points.length) return;
    const local = points.map((p) => ({ x: p.x - st.offset.x, y: p.y - st.offset.y }));
    const b = ctx2d(st.buffer);
    const d = st.dab.width;
    const r = d / 2;
    b.save();
    b.globalAlpha = st.flow;
    for (const q of local) {
      const from = st.sample ?? st.base;
      if (st.cloneOffset && from) {
        // the composite is in document pixels, the layer's own pixels in layer pixels
        const shift = st.sample ? st.offset : { x: 0, y: 0 };
        const tmp = makeCanvas(d, d);
        const t = ctx2d(tmp);
        t.drawImage(from, q.x + shift.x - st.cloneOffset.x - r, q.y + shift.y - st.cloneOffset.y - r, d, d, 0, 0, d, d);
        t.globalCompositeOperation = 'destination-in';
        t.drawImage(st.dab, 0, 0);
        b.drawImage(tmp, q.x - r, q.y - r);
      } else {
        b.drawImage(st.dab, q.x - r, q.y - r);
      }
    }
    b.restore();
    const dirty = dabsBounds(local, st.size);
    if (dirty) recompose(st, dirty);
    const docDirty = dabsBounds(points, st.size);
    st.bounds = unionRect(st.bounds, docDirty);
    schedule(st.target === 'mask' ? { overlay: true } : st.target === 'layerMask' ? { composite: true, overlay: true } : { composite: true });
  };

  const beginPaint = (p: Point, e: React.PointerEvent): boolean => {
    const d = docRef.current;
    if (!d) return false;
    const t = toolRef.current;
    const b = brushRef.current;
    const maskTarget = quickMaskRef.current || t === 'spot-heal' || t === 'select-brush';
    let st: PaintStroke;
    if (maskTarget) {
      if (!['brush', 'eraser', 'spot-heal', 'select-brush'].includes(t)) { say('In mask mode, the Brush and Eraser paint the selection.'); return false; }
      const prevKey = d.selection?.pixelKey;
      const base = store.get(prevKey);
      const { key, canvas } = base ? store.copy(prevKey!, 'sel') : store.create(d.width, d.height, 'sel');
      st = {
        tool: t, target: 'mask', mode: t === 'eraser' || (t === 'select-brush' && e.altKey) ? 'erase' : 'add', layerId: null, key, base, working: canvas,
        buffer: makeCanvas(canvas.width, canvas.height), offset: { x: 0, y: 0 }, dab: makeDab(b.size, b.hardness, '#ffffff'),
        size: b.size, flow: t === 'spot-heal' || t === 'select-brush' ? 1 : b.flow, opacity: t === 'spot-heal' || t === 'select-brush' ? 1 : b.opacity, clip: undefined, last: p, carry: 0, cloneOffset: null, sample: null, bounds: d.selection?.bounds ?? null,
      };
    } else if (maskEditRef.current && getActiveLayer(d)?.id === maskEditRef.current && (getActiveLayer(d) as RasterLayer | null)?.mask) {
      // Painting the layer mask: light colour reveals, dark hides (eraser the other way round).
      if (t !== 'brush' && t !== 'eraser') { say('On a layer mask only the Brush (white shows, black hides) and the Eraser paint.'); return false; }
      const layer = requireRaster('Paint layer mask');
      if (!layer?.mask) return false;
      const base = store.get(layer.mask.pixelKey);
      if (!base) { say('The layer mask is no longer available.'); return false; }
      const { key, canvas: working } = store.copy(layer.mask.pixelKey, 'msk');
      st = {
        tool: t, target: 'layerMask', mode: maskPaintMode(fg, t === 'eraser'), layerId: layer.id, key, base, working,
        buffer: makeCanvas(working.width, working.height), offset: { x: layer.x, y: layer.y }, dab: makeDab(b.size, b.hardness, MASK_PAINT),
        // No selection clip: after a generative fill the selection usually still equals the
        // revealed area, so clipping made showing more a no-op outside it (only hiding worked).
        size: b.size, flow: b.flow, opacity: b.opacity, clip: undefined, last: p, carry: 0, cloneOffset: null, sample: null, bounds: null,
      };
    } else {
      const layer = requireRaster(TOOL_INFO[t].label);
      if (!layer) return false;
      let cloneOffset: Point | null = null;
      let sample: HTMLCanvasElement | null = null;
      if (t === 'clone-stamp') {
        if (e.altKey) { cloneSourceRef.current = p; cloneKeptRef.current = null; say('Clone source set.'); schedule({ overlay: true }); return false; }
        if (!cloneSourceRef.current) { say('Alt-click to set the clone source.'); return false; }
        const picked = cloneStrokeOffset(cloneSourceRef.current, p, clone.aligned, cloneKeptRef.current);
        cloneOffset = picked.offset;
        cloneKeptRef.current = picked.keep;
        if (clone.sampleAll) sample = compositeDoc(makeCanvas(d.width, d.height), d, { layerSource: (l) => layerSourceFor(l, true) }, 1, { layers: cloneSampleLayers(d.layers, layer.id) });
      }
      const base = store.get(layer.pixelKey);
      const { key, canvas } = store.copy(layer.pixelKey);
      const color = t === 'brush' ? (agentColorRef.current || fg) : t === 'burn' ? '#000000' : '#ffffff';
      st = {
        tool: t, target: 'layer', mode: t === 'eraser' ? 'erase' : t === 'dodge' || t === 'burn' ? 'dodge' : 'add', layerId: layer.id, key, base, working: canvas,
        buffer: makeCanvas(canvas.width, canvas.height), offset: { x: layer.x, y: layer.y }, dab: makeDab(b.size, b.hardness, color),
        size: b.size, flow: t === 'dodge' || t === 'burn' ? 1 : b.flow, opacity: t === 'dodge' || t === 'burn' ? b.opacity * 0.6 : b.opacity,
        clip: store.get(d.selection?.pixelKey), last: p, carry: 0, cloneOffset, sample, bounds: null,
      };
    }
    photoEditor.pinned.add(st.key);
    strokeRef.current = st;
    const from = e.shiftKey && lastPaintRef.current ? lastPaintRef.current : null;
    if (from) {
      st.last = from;
      paintTo(p);
    } else {
      stampDabs(st, [p]);
    }
    return true;
  };

  const paintTo = (p: Point) => {
    const st = strokeRef.current;
    if (!st) return;
    const { points, carry } = interpolateDabs(st.last, p, dabSpacing(st.size), st.carry);
    st.last = p;
    st.carry = carry;
    stampDabs(st, points);
  };

  const endPaint = () => {
    const st = strokeRef.current;
    if (!st) return;
    strokeRef.current = null;
    lastPaintRef.current = st.last;
    if (st.target === 'layer' && st.layerId) {
      dispatch({ type: 'update', id: st.layerId, patch: { pixelKey: st.key } }, TOOL_INFO[st.tool].label.replace(/ tool$| Brush \(AI\)$/, ''));
    } else if (st.target === 'layerMask' && st.layerId) {
      const layer = docRef.current ? getLayer(docRef.current, st.layerId) : null;
      if (layer?.kind === 'raster') {
        dispatch({ type: 'update', id: st.layerId, patch: { mask: { pixelKey: st.key, enabled: layer.mask?.enabled ?? true } } }, st.mode === 'erase' ? 'Layer mask: hide' : 'Layer mask: show');
      }
    } else {
      const bounds = st.mode === 'erase' ? scanMaskBounds(st.working) : clampRect(st.bounds ?? { x: 0, y: 0, width: 0, height: 0 }, st.working.width, st.working.height);
      if (!bounds) dispatch({ type: 'selection', selection: null }, 'Masking Mode');
      else dispatch({ type: 'selection', selection: { pixelKey: st.key, bounds } }, st.tool === 'spot-heal' ? 'Spot Healing Brush' : st.tool === 'select-brush' ? 'Selection Brush' : 'Masking Mode');
    }
    window.setTimeout(() => photoEditor.pinned.delete(st.key), 0);
  };

  const applyGradient = (from: Point, to: Point) => {
    editPixels('Gradient', (src, layer, mask) => {
      const tmp = makeCanvas(src.width, src.height);
      const t = ctx2d(tmp);
      drawLinearGradient(t, { x: from.x - layer.x, y: from.y - layer.y }, { x: to.x - layer.x, y: to.y - layer.y }, fg, bg, tmp.width, tmp.height);
      if (mask) { t.globalCompositeOperation = 'destination-in'; t.drawImage(mask, -layer.x, -layer.y); }
      const out = cloneCanvas(src);
      const o = ctx2d(out);
      o.globalAlpha = brushRef.current.opacity;
      o.drawImage(tmp, 0, 0);
      return out;
    });
  };

  // ---------- Pointer input ----------
  const localPoint = (e: { clientX: number; clientY: number }): Point => {
    const rect = viewportRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const hitLayer = (d: PhotoDoc, p: Point): Layer | null => {
    for (let i = d.layers.length - 1; i >= 0; i -= 1) {
      const layer = d.layers[i];
      if (!layer.visible) continue;
      if (layer.kind === 'text') {
        const b = measureTextLayer(layer);
        if (p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height) return layer;
      } else if (layer.kind === 'raster') {
        const lx = Math.floor(p.x - layer.x);
        const ly = Math.floor(p.y - layer.y);
        if (lx < 0 || ly < 0 || lx >= layer.width || ly >= layer.height) continue;
        const src = store.get(layer.pixelKey);
        if (!src) continue;
        const probe = makeCanvas(1, 1);
        const c = ctx2d(probe, true);
        c.drawImage(src, lx, ly, 1, 1, 0, 0, 1, 1);
        if (c.getImageData(0, 0, 1, 1).data[3] > 10) return layer;
      }
    }
    return null;
  };

  const cropHandleAt = (s: Point): CropHandle | null => {
    const c = cropRef.current;
    const v = viewRef.current;
    if (!c || !v) return null;
    const a = docToScreen(v, { x: c.x, y: c.y });
    const b = docToScreen(v, { x: c.x + c.width, y: c.y + c.height });
    const tol = 8;
    const nearX = (x: number) => Math.abs(s.x - x) <= tol;
    const nearY = (y: number) => Math.abs(s.y - y) <= tol;
    const inX = s.x > a.x - tol && s.x < b.x + tol;
    const inY = s.y > a.y - tol && s.y < b.y + tol;
    const n = nearY(a.y) && inX; const so = nearY(b.y) && inX; const w = nearX(a.x) && inY; const e = nearX(b.x) && inY;
    if (n && w) return 'nw'; if (n && e) return 'ne'; if (so && w) return 'sw'; if (so && e) return 'se';
    if (n) return 'n'; if (so) return 's'; if (w) return 'w'; if (e) return 'e';
    if (s.x > a.x && s.x < b.x && s.y > a.y && s.y < b.y) return 'move';
    return null;
  };

  const closePolygon = () => {
    const pts = polyRef.current;
    polyRef.current = null;
    if (pts && pts.length >= 3) applyShape({ kind: 'poly', points: pts }, polyModeRef.current, 'Polygonal lasso');
    schedule({ overlay: true });
  };
  const polyModeRef = useRef<SelectionMode>('new');

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = docRef.current;
    const v = viewRef.current;
    if (!d || !v) return;
    if (e.button === 2) return;
    viewportRef.current?.focus({ preventScroll: true });
    const s = localPoint(e);
    const p = screenToDoc(v, s);
    const t = tool;
    if (e.button === 1 || spaceRef.current || t === 'hand') {
      interRef.current = { kind: 'pan', start: s, view: v };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (textEditRef.current) { finishTextEdit(); return; }
    const hasSel = Boolean(d.selection);
    const mode = selectionModeFromModifiers(selectionMode, e.shiftKey, e.altKey, hasSel);
    switch (t) {
      case 'zoom':
        zoomStep(e.altKey ? -1 : 1, s);
        return;
      case 'eyedropper': {
        const comp = compRef.current;
        if (!comp) return;
        const scale = compScaleRef.current;
        const px = ctx2d(comp).getImageData(Math.floor(p.x * scale), Math.floor(p.y * scale), 1, 1).data;
        const hex = rgbToHex(px[0], px[1], px[2]);
        if (e.altKey) setBg(hex); else setFg(hex);
        say(`Color sampled: ${hex}`);
        return;
      }
      case 'marquee-rect':
      case 'marquee-ellipse':
        interRef.current = { kind: 'marquee', start: p, end: p, startScreen: s, mode, alt: false, shift: false };
        break;
      case 'lasso':
        interRef.current = { kind: 'lasso', points: [p], mode };
        break;
      case 'lasso-poly': {
        if (!polyRef.current) { polyRef.current = [p]; polyModeRef.current = mode; schedule({ overlay: true }); return; }
        const first = docToScreen(v, polyRef.current[0]);
        if (polyRef.current.length >= 3 && Math.hypot(first.x - s.x, first.y - s.y) < 8) { closePolygon(); return; }
        polyRef.current.push(p);
        schedule({ overlay: true });
        return;
      }
      case 'object-select':
        void selectSubject();
        return;
      case 'magic-wand':
        void magicWandAt(p, mode, wand);
        return;
      case 'move': {
        let layer = getActiveLayer(d);
        if (autoSelect || e.metaKey || e.ctrlKey) {
          const hit = hitLayer(d, p);
          if (hit) { layer = hit; if (hit.id !== d.activeLayerId) dispatch({ type: 'select', id: hit.id }, 'Select layer'); }
        }
        if (!layer || layer.kind === 'adjustment') return;
        if (layer.locked) { say('The layer is locked.'); return; }
        const base = docReducer(d, { type: 'select', id: layer.id });
        interRef.current = { kind: 'move', start: p, layerId: layer.id, origin: { x: layer.x, y: layer.y }, base };
        break;
      }
      case 'crop': {
        const handle = cropHandleAt(s);
        const c = cropRef.current ?? { x: 0, y: 0, width: d.width, height: d.height };
        interRef.current = handle ? { kind: 'crop', handle, start: p, rect: c } : { kind: 'crop', handle: 'new', start: p, rect: c };
        break;
      }
      case 'gradient':
        if (!requireRaster('Gradient')) return;
        interRef.current = { kind: 'gradient', start: p, end: p };
        break;
      case 'text': {
        const hit = hitLayer(d, p);
        if (hit?.kind === 'text') {
          if (hit.locked) { say('The layer is locked.'); return; }
          startTextEdit(hit);
        } else {
          startTextEdit(null, p);
        }
        return;
      }
      default:
        if (isPaintTool(t)) {
          if (!beginPaint(p, e)) return;
          interRef.current = { kind: 'paint' };
        }
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    schedule({ overlay: true });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const v = viewRef.current;
    if (!v) return;
    const s = localPoint(e);
    pointerRef.current = s;
    const inter = interRef.current;
    if (!inter) { if (isPaintTool(tool) || polyRef.current) schedule({ overlay: true }); return; }
    const p = screenToDoc(v, s);
    switch (inter.kind) {
      case 'pan':
        setView({ ...inter.view, panX: inter.view.panX + (s.x - inter.start.x), panY: inter.view.panY + (s.y - inter.start.y) });
        return;
      case 'marquee':
        inter.end = p; inter.alt = e.altKey; inter.shift = e.shiftKey;
        break;
      case 'lasso':
        inter.points.push(p);
        break;
      case 'move': {
        let dx = p.x - inter.start.x;
        let dy = p.y - inter.start.y;
        if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
        setLiveDoc(docReducer(inter.base, { type: 'update', id: inter.layerId, patch: { x: Math.round(inter.origin.x + dx), y: Math.round(inter.origin.y + dy) } }));
        return;
      }
      case 'crop': {
        const d = docRef.current;
        if (!d) return;
        const ratio = resolveCropRatio(CROP_RATIOS.find((r) => r.id === cropRatioId)?.ratio ?? null, d.width, d.height);
        const next = inter.handle === 'new'
          ? rectFromDrag(inter.start, p, { ratio: ratio ?? (e.shiftKey ? 1 : null) })
          : dragCropHandle(inter.rect, inter.handle, p.x - inter.start.x, p.y - inter.start.y, ratio ?? (e.shiftKey && inter.handle.length === 2 ? inter.rect.width / Math.max(1, inter.rect.height) : null));
        if (next.width >= 1 && next.height >= 1) setCrop(next);
        return;
      }
      case 'gradient':
        inter.end = e.shiftKey ? (Math.abs(p.x - inter.start.x) > Math.abs(p.y - inter.start.y) ? { x: p.x, y: inter.start.y } : { x: inter.start.x, y: p.y }) : p;
        break;
      case 'paint':
        paintTo(p);
        break;
      default:
        break;
    }
    schedule({ overlay: true });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const inter = interRef.current;
    interRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!inter) return;
    const d = docRef.current;
    switch (inter.kind) {
      case 'marquee': {
        const v = viewRef.current!;
        const end = docToScreen(v, inter.end);
        if (Math.hypot(end.x - inter.startScreen.x, end.y - inter.startScreen.y) < 3) {
          if (inter.mode === 'new') deselect();
          break;
        }
        const rect = rectFromDrag(inter.start, inter.end, { square: inter.shift && !(inter.mode === 'add'), fromCenter: inter.alt && inter.mode !== 'subtract' });
        const shape: MaskShape = { kind: tool === 'marquee-ellipse' ? 'ellipse' : 'rect', rect };
        applyShape(shape, inter.mode, tool === 'marquee-ellipse' ? 'Elliptical selection' : 'Rectangular selection');
        break;
      }
      case 'lasso':
        if (inter.points.length >= 3) applyShape({ kind: 'poly', points: inter.points }, inter.mode, 'Lasso');
        else if (inter.mode === 'new') deselect();
        break;
      case 'move': {
        const live = shownDocRef.current;
        if (live && d && live !== d) {
          const layer = live.layers.find((l) => l.id === inter.layerId);
          if (layer && layer.kind !== 'adjustment' && (layer.x !== inter.origin.x || layer.y !== inter.origin.y)) {
            applyDoc(() => live, 'Move');
          } else setLiveDoc(null);
        }
        break;
      }
      case 'gradient':
        if (Math.hypot(inter.end.x - inter.start.x, inter.end.y - inter.start.y) > 1) applyGradient(inter.start, inter.end);
        break;
      case 'paint':
        endPaint();
        break;
      default:
        break;
    }
    schedule({ overlay: true, composite: inter.kind === 'move' || inter.kind === 'paint' });
  };

  // Wheel: Alt/pinch zooms around the cursor, otherwise scrolls.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const v = viewRef.current;
      if (!v) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (e.altKey || e.ctrlKey || e.metaKey) {
        setView(zoomAt(v, v.zoom * wheelZoomFactor(e.deltaY * (e.ctrlKey ? 4 : 1)), anchor));
      } else {
        const dx = e.shiftKey ? e.deltaY : e.deltaX;
        const dy = e.shiftKey ? 0 : e.deltaY;
        setView({ ...v, panX: v.panX - dx, panY: v.panY - dy });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [setView]);

  // ---------- Dialog launchers ----------
  const openNewDialog = () => setDialog({
    id: 'new',
    title: 'New document',
    fields: [
      { kind: 'text', id: 'name', label: 'Name', value: 'Untitled-1' },
      { kind: 'number', id: 'width', label: 'Width', value: 1920, min: 1, max: 16000, unit: 'px' },
      { kind: 'number', id: 'height', label: 'Height', value: 1080, min: 1, max: 16000, unit: 'px' },
      { kind: 'select', id: 'background', label: 'Background contents', value: '#ffffff', options: [{ value: '#ffffff', label: 'White' }, { value: '#000000', label: 'Black' }, { value: 'transparent', label: 'Transparent' }] },
    ],
    presets: [
      { label: 'HD 1920 × 1080', values: { width: 1920, height: 1080 } },
      { label: 'UHD 3840 × 2160', values: { width: 3840, height: 2160 } },
      { label: 'Portrait 1080 × 1920', values: { width: 1080, height: 1920 } },
      { label: 'Square 2048', values: { width: 2048, height: 2048 } },
    ],
    okLabel: 'Create',
    onOk: (vals) => newDocument(Number(vals.width), Number(vals.height), String(vals.background), String(vals.name || 'Untitled-1')),
  });

  const openImageSizeDialog = () => {
    const d = docRef.current;
    if (!d) return;
    setDialog({
      id: 'image-size',
      title: 'Image size',
      fields: [
        { kind: 'number', id: 'width', label: 'Width', value: d.width, min: 1, max: 16000, unit: 'px' },
        { kind: 'number', id: 'height', label: 'Height', value: d.height, min: 1, max: 16000, unit: 'px' },
      ],
      linked: ['width', 'height'],
      onOk: (vals) => resizeImage(Number(vals.width), Number(vals.height)),
    });
  };

  const openCanvasSizeDialog = () => setDialog({
    id: 'canvas-size',
    title: 'Expand canvas',
    fields: [{ kind: 'number', id: 'pad', label: 'Padding per side', value: expandPadding, min: 1, max: 4000, unit: 'px' }],
    onOk: (vals) => { setExpandPadding(Number(vals.pad)); expandCanvas(Number(vals.pad)); },
  });

  const openBlurDialog = () => {
    if (!requireRaster('Gaussian blur')) return;
    setDialog({ id: 'gaussian-blur', title: 'Gaussian blur', fields: [{ kind: 'number', id: 'radius', label: 'Radius', value: 4, min: 0.1, max: 250, step: 0.1, unit: 'pixels' }], onOk: (vals) => gaussianBlur(Number(vals.radius)) });
  };

  const openFeatherDialog = () => {
    if (!docRef.current?.selection) return;
    setDialog({ id: 'feather', title: 'Refine Selection Edge: Feather', fields: [{ kind: 'number', id: 'radius', label: 'Radius', value: 8, min: 0.5, max: 250, step: 0.5, unit: 'px' }], onOk: (vals) => featherSelection(Number(vals.radius)) });
  };

  const openColourRangeDialog = () => {
    if (!docRef.current) return;
    setDialog({
      id: 'color-range',
      title: 'Select by color range',
      fields: [
        { kind: 'text', id: 'color', label: 'Color (starts as the foreground)', value: fg },
        { kind: 'number', id: 'fuzziness', label: 'Fuzziness', value: 40, min: 0, max: 255 },
        { kind: 'select', id: 'mode', label: 'Selection', value: 'new', options: SELECTION_MODES.map((m) => ({ value: m.id, label: m.label })) },
      ],
      onOk: (vals) => { void selectColourRange(String(vals.color), Number(vals.fuzziness), vals.mode as SelectionMode); },
    });
  };

  const openResizeSelectionDialog = (direction: 'grow' | 'shrink' | 'border' | 'smooth') => {
    if (!docRef.current?.selection) return;
    const title = { grow: 'Grow selection', shrink: 'Shrink selection', border: 'Border selection', smooth: 'Smooth selection' }[direction];
    const label = direction === 'border' ? 'Width' : direction === 'smooth' ? 'Radius' : 'By';
    setDialog({ id: `${direction}-selection`, title, fields: [{ kind: 'number', id: 'radius', label, value: direction === 'border' ? 8 : 4, min: 1, max: 500, unit: 'px' }], onOk: (vals) => { resizeSelection(direction, Number(vals.radius)); } });
  };

  const openTonalRangeDialog = () => {
    if (!docRef.current) return;
    setDialog({
      id: 'tonal-range',
      title: 'Select by tonal range',
      fields: [
        { kind: 'select', id: 'range', label: 'Range', value: 'highlights', options: [{ value: 'shadows', label: 'Shadows' }, { value: 'midtones', label: 'Midtones' }, { value: 'highlights', label: 'Highlights' }, { value: 'custom', label: 'Custom (use the two values below)' }] },
        { kind: 'number', id: 'low', label: 'Custom: darkest', value: 0, min: 0, max: 255 },
        { kind: 'number', id: 'high', label: 'Custom: brightest', value: 255, min: 0, max: 255 },
        { kind: 'number', id: 'softness', label: 'Softness', value: 20, min: 0, max: 255 },
        { kind: 'select', id: 'mode', label: 'Selection', value: 'new', options: SELECTION_MODES.map((m) => ({ value: m.id, label: m.label })) },
      ],
      onOk: (vals) => {
        const range = String(vals.range);
        const [low, high] = range === 'custom' ? [Number(vals.low), Number(vals.high)] : TONAL_RANGES[range as keyof typeof TONAL_RANGES];
        void selectTonalRange(low, high, Number(vals.softness), vals.mode as SelectionMode);
      },
    });
  };

  const openFly = (fly: FlyPanel) => setDock((cur) => ({ ...cur, fly: cur.fly === fly ? null : fly }));

  const openFxPanel = (layerId?: string) => {
    const d = docRef.current;
    const layer = d ? (layerId ? d.layers.find((l) => l.id === layerId) : getActiveLayer(d)) : null;
    if (layerId && layerId !== d?.activeLayerId) dispatch({ type: 'select', id: layerId }, 'Select layer');
    if (layer && layer.kind !== 'raster') say('Lens & Film FX work as smart filters on pixel layers.');
    setDock((cur) => ({ ...cur, fly: 'fx' }));
  };

  // ---------- Keyboard ----------
  const keyHandlerRef = useRef<(e: KeyboardEvent) => boolean>(() => false);
  keyHandlerRef.current = (e: KeyboardEvent): boolean => {
    if (dialog) return false;
    // Space and Enter press a focused button; the page takes them only elsewhere (audit F-0250).
    if ((e.key === ' ' || e.key === 'Enter') && isControl(e.target)) return false;
    const typing = isTypingTarget(e.target);
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key;
    const lower = key.toLowerCase();
    const d = docRef.current;
    if (typing) return false;
    if (mod) {
      if (lower === 'z' && (e.shiftKey)) { handleRedo(); return true; }
      if (lower === 'z') { handleUndo(); return true; }
      if (lower === 'y' && !e.shiftKey) { handleRedo(); return true; }
      if (key === '0') { fitToScreen(); return true; }
      if (key === '1') { zoomActual(); return true; }
      if (key === '+' || key === '=') { zoomStep(1); return true; }
      if (key === '-') { zoomStep(-1); return true; }
      if (lower === 'o') { pickFile('open'); return true; }
      if (lower === 'n' && e.shiftKey) { newLayer(); return true; }
      if (lower === 'n') { openNewDialog(); return true; }
      if (!d) return false;
      if (lower === 's') { void exportToMedia(); return true; }
      if (lower === 'w') { if (activeIdRef.current) void closeSession(activeIdRef.current); return true; }
      if (lower === 'a') { selectAll(); return true; }
      if (lower === 'd' && e.shiftKey) { reselect(); return true; }
      if (lower === 'd') { deselect(); return true; }
      if (lower === 'i' && e.shiftKey) { inverseSelection(); return true; }
      if (lower === 'j') { layerViaCopy(); return true; }
      if (lower === 'e' && e.shiftKey) { void mergeVisible(); return true; }
      if (lower === 'e') { void mergeDown(); return true; }
      if (lower === 'c') { copySelection(false); return true; }
      if (lower === 'x') { copySelection(true); return true; }
      if (lower === 'v') { paste(); return true; }
      if (key === ']' && d.activeLayerId) { dispatch({ type: 'step', id: d.activeLayerId, delta: 1 }, 'Reorder'); return true; }
      if (key === '[' && d.activeLayerId) { dispatch({ type: 'step', id: d.activeLayerId, delta: -1 }, 'Reorder'); return true; }
      if (lower === "'" ) { setShowGrid((g) => !g); return true; }
      return false;
    }
    if (key === ' ') {
      if (!spaceRef.current) { spaceRef.current = true; setSpaceHeld(true); }
      return true;
    }
    if (key === 'Escape') {
      if (polyRef.current) { polyRef.current = null; schedule({ overlay: true }); return true; }
      if (tool === 'crop' && crop) { cancelCrop(); return true; }
      return false;
    }
    if (key === 'Enter') {
      if (polyRef.current) { closePolygon(); return true; }
      if (tool === 'crop' && crop) { commitCrop(); return true; }
      return true;
    }
    if (key === 'Backspace' || key === 'Delete') {
      if (!d) return true;
      if (d.selection) clearSelection(); else deleteLayer();
      return true;
    }
    if (key === '[' || key === ']') {
      if (e.shiftKey) setBrush({ hardness: Math.max(0, Math.min(1, brush.hardness + (key === ']' ? 0.25 : -0.25))) });
      else setBrush({ size: stepBrushSize(brush.size, key === ']' ? 1 : -1) });
      schedule({ overlay: true });
      return true;
    }
    if (key === '{' || key === '}') { setBrush({ hardness: Math.max(0, Math.min(1, brush.hardness + (key === '}' ? 0.25 : -0.25))) }); return true; }
    if (/^[0-9]$/.test(key)) {
      const value = key === '0' ? 1 : Number(key) / 10;
      if (isPaintTool(tool) || tool === 'gradient') setBrush({ opacity: value });
      else if (d?.activeLayerId) patchLayer(d.activeLayerId, { opacity: value }, 'Change opacity');
      return true;
    }
    if (key.startsWith('Arrow') && d && tool === 'move') {
      const layer = getActiveLayer(d);
      if (layer && layer.kind !== 'adjustment' && !layer.locked) {
        const step = e.shiftKey ? 10 : 1;
        const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
        const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
        dispatch({ type: 'update', id: layer.id, patch: { x: layer.x + dx, y: layer.y + dy } }, 'Move', { coalesceKey: `nudge:${layer.id}` });
      }
      return true;
    }
    if (lower === 'd') { setFg('#000000'); setBg('#ffffff'); return true; }
    if (lower === 'x') { setFg(bg); setBg(fg); return true; }
    if (lower === 'q') { setQuickMask((q) => !q); return true; }
    if (key === 'F5' && e.shiftKey) { fillSelection(fg); return true; }
    if (key.length === 1 && /[a-z]/i.test(key)) {
      const next = toolForShortcut(key, e.shiftKey, tool, lastUsed);
      if (next) setTool(next);
      return true; // swallow other letters so global editor shortcuts don't fire here
    }
    return false;
  };

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (keyHandlerRef.current(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === ' ' && spaceRef.current) {
        spaceRef.current = false;
        setSpaceHeld(false);
        if (!isTypingTarget(e.target)) { e.preventDefault(); e.stopPropagation(); }
      }
    };
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    return () => { window.removeEventListener('keydown', onDown, true); window.removeEventListener('keyup', onUp, true); };
  }, []);

  // Leaving the page: the documents stay, so finish what is half done.
  const leaveRef = useRef<() => void>(() => undefined);
  leaveRef.current = () => { if (strokeRef.current) endPaint(); finishTextEdit(); };
  useEffect(() => () => leaveRef.current(), []);

  // ---------- MCP live commands (src/mcp/modules/photoTools.ts) ----------
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const settleWaitersRef = useRef<Array<() => void>>([]);
  useEffect(() => {
    const waiters = settleWaitersRef.current;
    settleWaitersRef.current = [];
    waiters.forEach((resolve) => resolve());
  }, [sessions, activeId]);
  /** Resolves after React committed the pending document change. */
  const settle = () => new Promise<void>((resolve) => {
    settleWaitersRef.current.push(resolve);
    window.setTimeout(resolve, 200);
  });
  const requireDoc = () => {
    const d = docRef.current;
    if (!d) throw new Error('No document is open (photo_open or photo_new_document).');
    return d;
  };
  const fail = (fallback: string): never => { throw new Error(statusRef.current || fallback); };
  const layersResult = () => {
    const d = requireDoc();
    return { document: describeDoc(d), layers: describeLayers(d) };
  };
  const selectFor = async (layerId: unknown) => {
    const d = requireDoc();
    const layer = resolveLayer(d, layerId);
    if (layer.id !== d.activeLayerId) { dispatch({ type: 'select', id: layer.id }, 'Select layer'); await settle(); }
    return layer;
  };

  /** Paints strokes the way the user's brush does (one history step each), visibly when there are few points. */
  const paintAgentStrokes = async (toolId: ToolId, strokes: AgentStroke[], options: { erase?: boolean; animate: boolean }) => {
    if (agentPaintingRef.current || strokeRef.current) throw new Error('Painting is already in progress. Try again when it has finished.');
    requireDoc();
    const startDoc = activeIdRef.current;
    const userTool = toolRef.current;
    const userBrush = brushRef.current;
    const animate = options.animate && strokes.reduce((n, s) => n + s.points.length, 0) <= MAX_ANIMATED_POINTS;
    agentPaintingRef.current = true;
    let painted = 0;
    try {
      setTool(toolId);
      for (const stroke of strokes) {
        if (activeIdRef.current !== startDoc) throw new Error(`Another document was opened; stopped after ${painted} stroke(s).`);
        toolRef.current = toolId;
        brushRef.current = { ...userBrush, size: stroke.size, hardness: stroke.hardness, opacity: stroke.opacity, flow: stroke.flow };
        agentColorRef.current = stroke.color;
        const [first, ...rest] = stroke.points;
        if (!beginPaint(first, { altKey: options.erase === true, shiftKey: false } as React.PointerEvent)) fail('Painting could not start (is a raster layer active?).');
        let last = first;
        if (!rest.length) paintTo({ x: first.x + 0.01, y: first.y });
        for (const point of rest) {
          for (const step of strokeSteps(last, point, stroke.size)) {
            paintTo(step);
            if (animate) await new Promise<void>((resolve) => window.setTimeout(resolve, 12));
          }
          last = point;
        }
        endPaint();
        painted += 1;
        await settle();
      }
    } finally {
      if (strokeRef.current) endPaint();
      brushRef.current = userBrush;
      agentColorRef.current = null;
      agentPaintingRef.current = false;
      setTool(userTool);
    }
    return painted;
  };
  const combineOf = (value: unknown) => (['new', 'add', 'subtract', 'intersect'].includes(String(value)) ? String(value) : 'new') as SelectionMode;
  const selectionResult = async () => {
    await settle();
    return { selection: describeDoc(requireDoc()).selection };
  };

  const liveRef = useRef<Record<string, (args: Record<string, any>) => unknown>>({});
  liveRef.current = {
    [PHOTO_LIVE.state]: () => {
      const d = docRef.current;
      const h = session?.history;
      return {
        documents: sessionsRef.current.map((s) => { const sd = currentState(s.history); return { id: s.id, name: sd.name, width: sd.width, height: sd.height, active: s.id === activeIdRef.current }; }),
        active: d ? { ...describeDoc(d), layers: describeLayers(d) } : null,
        history: h ? { index: h.index, entries: h.entries.map((e, i) => ({ index: i, label: e.label })) } : null,
        tool,
        toolLabel: TOOL_INFO[tool].label,
        quickMask,
        busy,
        status: statusRef.current,
      };
    },
    [PHOTO_LIVE.open]: async (args) => {
      const ok = args.asLayer && docRef.current ? await placeImage(String(args.url), String(args.name)) : await openImage(String(args.url), String(args.name));
      if (!ok) fail('The image could not be opened.');
      await settle();
      return layersResult();
    },
    [PHOTO_LIVE.newDocument]: async (args) => {
      newDocument(Number(args.width), Number(args.height), String(args.background || '#ffffff'), String(args.name || 'Untitled-1'));
      await settle();
      return layersResult();
    },
    [PHOTO_LIVE.layersList]: () => layersResult(),
    [PHOTO_LIVE.layerAdd]: async (args) => {
      const d = requireDoc();
      let layer: Layer;
      if (args.kind === 'text') {
        layer = makeTextLayer(uid('T'), Number(args.x ?? Math.round(d.width * 0.1)), Number(args.y ?? Math.round(d.height * 0.1)), {
          ...textStyle,
          text: String(args.text),
          name: String(args.name || String(args.text).split('\n')[0].slice(0, 40)),
          ...(args.fontSize !== undefined ? { fontSize: Math.max(1, Number(args.fontSize)) } : {}),
          ...(typeof args.fontFamily === 'string' ? { fontFamily: args.fontFamily } : {}),
          ...(typeof args.color === 'string' ? { color: args.color } : {}),
          ...(typeof args.bold === 'boolean' ? { bold: args.bold } : {}),
          ...(typeof args.italic === 'boolean' ? { italic: args.italic } : {}),
          ...(['left', 'center', 'right'].includes(args.align) ? { align: args.align } : {}),
        });
      } else if (args.kind === 'adjustment') {
        layer = makeAdjustmentLayer(uid('A'), String(args.name || nextLayerName(d, ADJUSTMENT_LABELS[args.adjustment.type as AdjustmentType])), args.adjustment);
      } else {
        const { key } = store.create(d.width, d.height);
        layer = makeRasterLayer(uid('L'), String(args.name || nextLayerName(d)), key, d.width, d.height);
      }
      if (args.opacity !== undefined) layer = { ...layer, opacity: Number(args.opacity) };
      if (args.blendMode) layer = { ...layer, blendMode: args.blendMode };
      dispatch({ type: 'add', layer }, args.kind === 'text' ? 'Create text layer' : args.kind === 'adjustment' ? 'New adjustment layer' : 'New layer');
      await settle();
      return { layerId: layer.id, ...layersResult() };
    },
    [PHOTO_LIVE.layerRemove]: async (args) => {
      const layer = resolveLayer(requireDoc(), args.layerId);
      if (layer.locked) throw new Error(`Layer ${layer.id} is locked.`);
      dispatch({ type: 'remove', id: layer.id }, 'Delete layer');
      await settle();
      return { removed: layer.id, ...layersResult() };
    },
    [PHOTO_LIVE.layerReorder]: async (args) => {
      const layer = resolveLayer(requireDoc(), args.layerId);
      if (args.index !== undefined) dispatch({ type: 'reorder', id: layer.id, toIndex: Math.round(Number(args.index)) }, 'Move layer');
      else dispatch({ type: 'step', id: layer.id, delta: Math.round(Number(args.delta)) }, 'Reorder');
      await settle();
      return layersResult();
    },
    [PHOTO_LIVE.layerSet]: async (args) => {
      const d = requireDoc();
      const layer = resolveLayer(d, args.layerId);
      const patch = layerPatchFromArgs(layer, args);
      if (Object.keys(patch).length) dispatch({ type: 'update', id: layer.id, patch }, 'Layer Properties');
      if (args.select) dispatch({ type: 'select', id: layer.id }, 'Select layer');
      await settle();
      const next = resolveLayer(requireDoc(), layer.id);
      return { layer: describeLayer(next, requireDoc().layers.indexOf(next)) };
    },
    [PHOTO_LIVE.adjustmentAdd]: async (args) => {
      const d = requireDoc();
      const type = args.adjustment.type as AdjustmentType;
      let layer: Layer = makeAdjustmentLayer(uid('A'), String(args.name || nextLayerName(d, ADJUSTMENT_LABELS[type])), args.adjustment);
      if (args.opacity !== undefined) layer = { ...layer, opacity: Number(args.opacity) };
      if (args.blendMode) layer = { ...layer, blendMode: args.blendMode };
      dispatch({ type: 'add', layer }, `New Adjustment Layer: ${ADJUSTMENT_LABELS[type]}`);
      await settle();
      return { layerId: layer.id, ...layersResult() };
    },
    [PHOTO_LIVE.smartFilterAdd]: async (args) => {
      const layer = resolveLayer(requireDoc(), args.layerId);
      if (layer.kind !== 'raster') throw new Error(`Layer ${layer.id} is not a pixel layer (smart filters work only on pixel layers).`);
      if (layer.locked) throw new Error(`Layer ${layer.id} is locked.`);
      dispatch({ type: 'update', id: layer.id, patch: { fx: [...layer.fx, args.instance] } }, `Smart Filter: ${String(args.effectName ?? args.instance.effectId)}`);
      await settle();
      return { layerId: layer.id, instanceId: args.instance.id };
    },
    [PHOTO_LIVE.smartFilterRemove]: async (args) => {
      const layer = resolveLayer(requireDoc(), args.layerId);
      if (layer.kind !== 'raster' || !layer.fx.some((fx) => fx.id === args.instanceId)) throw new Error(`Smart filter ${String(args.instanceId)} was not found on layer ${layer.id}.`);
      dispatch({ type: 'update', id: layer.id, patch: { fx: layer.fx.filter((fx) => fx.id !== args.instanceId) } }, 'Remove smart filter');
      await settle();
      return { layerId: layer.id, removed: args.instanceId };
    },
    [PHOTO_LIVE.smartFilterApply]: async (args) => {
      const layer = resolveLayer(requireDoc(), args.layerId);
      if (layer.kind !== 'raster' || !hasActiveFx(layer.fx)) throw new Error('The layer has no active smart filters.');
      if (!(await applyFx(layer))) fail('Smart filters could not be applied.');
      await settle();
      return { layerId: layer.id, ...layersResult() };
    },
    [PHOTO_LIVE.selectionSet]: async (args) => {
      const d = requireDoc();
      const combine = (['new', 'add', 'subtract', 'intersect'].includes(args.combine) ? args.combine : 'new') as SelectionMode;
      switch (args.mode) {
        case 'all': selectAll(); break;
        case 'none': dispatch({ type: 'selection', selection: null }, 'Deselect'); break;
        case 'invert': if (!d.selection) throw new Error('There is no selection to invert.'); inverseSelection(); break;
        case 'reselect': if (!d.lastSelection) throw new Error('There is no previous selection.'); reselect(); break;
        case 'rect':
        case 'ellipse': {
          const r = { x: Number(args.rect.x), y: Number(args.rect.y), width: Number(args.rect.width), height: Number(args.rect.height) };
          if (![r.x, r.y, r.width, r.height].every(Number.isFinite) || r.width <= 0 || r.height <= 0) throw new Error('rect needs x, y, width > 0, height > 0.');
          applyShape({ kind: args.mode, rect: r }, combine, args.mode === 'rect' ? 'Rectangular selection' : 'Elliptical selection', Math.max(0, Number(args.feather ?? 0)));
          break;
        }
        case 'subject':
          if (!(await selectSubject(combine))) fail('Select Subject failed.');
          break;
        case 'magic-wand': {
          const options = { tolerance: Number(args.tolerance ?? wand.tolerance), contiguous: args.contiguous !== false, sampleAll: args.sampleAllLayers === true };
          if (!(await magicWandAt({ x: Number(args.x), y: Number(args.y) }, combine, options))) fail('Magic wand failed.');
          break;
        }
        case 'color-range':
          if (!(await selectColourRange(String(args.color), Number(args.fuzziness ?? 40), combine))) fail('Color range failed.');
          break;
        case 'grow':
        case 'shrink':
        case 'border':
        case 'smooth':
          if (!resizeSelection(args.mode, Number(args.pixels))) fail('The selection could not be changed.');
          break;
        case 'tonal-range': {
          const named = TONAL_RANGES[args.range as keyof typeof TONAL_RANGES];
          const low = named ? named[0] : Number(args.low ?? 0);
          const high = named ? named[1] : Number(args.high ?? 255);
          if (!(await selectTonalRange(low, high, Number(args.softness ?? 20), combine))) fail('Tonal range failed.');
          break;
        }
        default:
          throw new Error(`Unknown selection mode ${String(args.mode)}.`);
      }
      await settle();
      return { selection: describeDoc(requireDoc()).selection };
    },
    [PHOTO_LIVE.view]: async (args) => {
      const d = requireDoc();
      const max = Math.max(256, Math.min(2048, Number(args.maxSize) || 1024));
      const { canvas } = await flattenedPayload(d, max);
      const flat = makeCanvas(canvas.width, canvas.height);
      const c = ctx2d(flat);
      c.fillStyle = VIEW_BACKGROUND;
      c.fillRect(0, 0, flat.width, flat.height);
      c.drawImage(canvas, 0, 0);
      const jpeg = canvasPayload(flat, 'image/jpeg');
      if (!jpeg) fail('The preview could not be made.');
      return { base64: jpeg!.base64, mimeType: jpeg!.mimeType, width: d.width, height: d.height, previewWidth: flat.width, previewHeight: flat.height };
    },
    [PHOTO_LIVE.fill]: async (args) => {
      requireDoc();
      const color = parseColour(args.color) || fg;
      const layer = await selectFor(args.layerId);
      if (layer.kind !== 'raster' || layer.locked) throw new Error(`"${layer.name}" cannot be filled: it is ${layer.locked ? 'locked' : 'not a raster layer'}.`);
      fillSelection(color);
      await settle();
      return layersResult();
    },
    [PHOTO_LIVE.paint]: async (args) => {
      const toolId = parsePaintTool(args.tool);
      if (quickMaskRef.current) throw new Error('Quick mask is on; turn it off first (photo_selection_paint paints a selection).');
      if (maskEditRef.current) throw new Error('A layer mask is being edited; finish that first.');
      const strokes = parseStrokes(args, requireDoc(), toolId);
      if (toolId === 'clone-stamp') {
        const source = parsePoint(args.source, requireDoc(), args.units === 'pixels');
        if (!source) throw new Error('clone-stamp needs source: [x, y].');
        cloneSourceRef.current = source;
        cloneKeptRef.current = null;
      }
      if (args.newLayer === true) {
        await liveRef.current[PHOTO_LIVE.layerAdd]({ kind: 'raster', name: typeof args.layerName === 'string' && args.layerName ? args.layerName : 'Painted' });
        await settle();
      } else if (args.layerId !== undefined) {
        await selectFor(args.layerId);
      }
      const painted = await paintAgentStrokes(toolId, strokes, { animate: args.animate !== false });
      return { painted, tool: toolId, ...layersResult() };
    },
    [PHOTO_LIVE.selectionPolygon]: async (args) => {
      const d = requireDoc();
      const points = parsePoints(args.points, d, args.units === 'pixels', 3);
      applyShape({ kind: 'poly', points }, combineOf(args.combine), 'Polygon lasso', Math.max(0, Number(args.feather ?? 1) || 0));
      return selectionResult();
    },
    [PHOTO_LIVE.selectionColor]: async (args) => {
      const d = requireDoc();
      const point = parsePoint(args.point, d, args.units === 'pixels');
      if (!point) throw new Error('point is required: [x, y].');
      const options = { tolerance: Math.max(0, Math.min(255, Number(args.tolerance ?? 32) || 0)), contiguous: args.contiguous !== false, sampleAll: true };
      if (!(await magicWandAt(point, combineOf(args.combine), options))) fail('Selecting by colour failed.');
      return selectionResult();
    },
    [PHOTO_LIVE.selectionModify]: async (args) => {
      if (!requireDoc().selection) throw new Error('There is no selection to change.');
      const px = Math.round(Number(args.grow ?? 0) || 0);
      const feather = Math.max(0, Number(args.feather ?? 0) || 0);
      if (!px && !feather && args.invert !== true) throw new Error('Give grow (px, negative shrinks), feather (px) or invert: true.');
      if (px) {
        if (!resizeSelection(px > 0 ? 'grow' : 'shrink', Math.min(500, Math.abs(px)))) fail('The selection could not be changed.');
        await settle();
      }
      if (feather) {
        featherSelection(Math.min(500, feather));
        await settle();
      }
      if (args.invert === true) inverseSelection();
      return selectionResult();
    },
    [PHOTO_LIVE.selectionPaint]: async (args) => {
      const d = requireDoc();
      const pixels = args.units === 'pixels';
      const raw = Array.isArray(args.strokes) ? args.strokes : [];
      const strokes = parseStrokes({ ...args, color: undefined, strokes: raw.map((points) => ({ points })), size: brushPixels(args.size, d, pixels, 0.05), hardness: args.hardness ?? 0.8, units: args.units }, d, 'select-brush');
      const painted = await paintAgentStrokes('select-brush', strokes, { erase: args.erase === true, animate: args.animate !== false });
      return { painted, ...(await selectionResult()) };
    },
    /** Edit a layer mask (no new generation). */
    [PHOTO_LIVE.layerMask]: async (args) => {
      requireDoc();
      const parsed = parseLayerMaskArgs(args);
      const result = layerMaskAction(parsed.action, { layerId: parsed.layerId, amount: parsed.amount, feather: parsed.feather });
      await settle();
      const d = requireDoc();
      const layer = getLayer(d, result.layerId);
      return {
        ...result,
        layer: layer ? describeLayer(layer, d.layers.indexOf(layer)) : null,
        layers: describeLayers(d),
      };
    },
    [PHOTO_LIVE.generativeFill]: async (args) => {
      requireDoc();
      const model = ['nano-banana-pro', 'nano-banana-2-fal', 'flux-2-pro', 'z-turbo-inpaint'].includes(args.model) ? args.model as InpaintModel : undefined;
      let ok: boolean;
      if (Number(args.expandPadding) > 0) {
        const next = expandCanvas(Number(args.expandPadding));
        if (!next) fail('The canvas could not be expanded.');
        ok = await runInpaint(args.prompt || 'Extend the scene naturally.', { label: 'Generative Expand', layerName: 'Expansion', docOverride: next!, model });
      } else if (args.heal) {
        ok = await runInpaint('Reconstruct the masked area seamlessly.', { label: 'Spot Repair', layerName: 'Repair', model });
      } else {
        ok = await runInpaint(typeof args.prompt === 'string' && args.prompt ? args.prompt : undefined, { label: 'Generative Fill', layerName: 'Generative Fill', model });
      }
      if (!ok) fail('Generative Fill failed.');
      await settle();
      return layersResult();
    },
    [PHOTO_LIVE.crop]: async (args) => {
      const d = requireDoc();
      if (args.toSelection) {
        if (!d.selection) throw new Error('No selection.');
        cropToSelection();
      } else {
        const r = { x: Math.round(Number(args.rect.x)), y: Math.round(Number(args.rect.y)), width: Math.round(Number(args.rect.width)), height: Math.round(Number(args.rect.height)) };
        if (!(r.width > 0 && r.height > 0)) throw new Error('rect requires width > 0 and height > 0.');
        dispatch({ type: 'crop', rect: r }, 'Crop');
        setViews((prev) => { const copy = { ...prev }; if (activeIdRef.current) delete copy[activeIdRef.current]; return copy; });
      }
      await settle();
      return { document: describeDoc(requireDoc()) };
    },
    [PHOTO_LIVE.mergeDown]: async (args) => {
      await selectFor(args.layerId);
      const d = requireDoc();
      if (!canMergeDown(d, d.activeLayerId)) throw new Error('Merge Down is not available here (bottom or locked layer).');
      await mergeDown();
      await settle();
      return layersResult();
    },
    [PHOTO_LIVE.flatten]: async (args) => {
      requireDoc();
      if (args.visibleOnly) await mergeVisible(); else await flattenImage();
      await settle();
      return layersResult();
    },
    [PHOTO_LIVE.historyUndo]: async (args) => {
      requireDoc();
      const steps = Math.max(1, Math.round(Number(args.steps ?? 1)));
      setHistory((h) => { let next = h; for (let i = 0; i < steps; i += 1) next = undo(next); return next; });
      await settle();
      return liveRef.current[PHOTO_LIVE.state]({});
    },
    [PHOTO_LIVE.historyRedo]: async (args) => {
      requireDoc();
      const steps = Math.max(1, Math.round(Number(args.steps ?? 1)));
      setHistory((h) => { let next = h; for (let i = 0; i < steps; i += 1) next = redo(next); return next; });
      await settle();
      return liveRef.current[PHOTO_LIVE.state]({});
    },
    [PHOTO_LIVE.historyJump]: async (args) => {
      requireDoc();
      setHistory((h) => jumpTo(h, Number(args.index)));
      await settle();
      return liveRef.current[PHOTO_LIVE.state]({});
    },
    [PHOTO_LIVE.exportToMedia]: async (args) => {
      requireDoc();
      const item = await exportToMedia(typeof args.name === 'string' && args.name ? args.name : undefined);
      if (!item) fail('Export failed.');
      return { mediaId: item!.id, name: item!.name };
    },
  };

  useEffect(() => registerLiveCommands(Object.fromEntries(
    Object.values(PHOTO_LIVE).map((name) => [name, (args: Record<string, unknown>) => liveRef.current[name](args)]),
  )), []);

  usePhotoAiLiveCommands({
    inpaintPrompt, setInpaintPrompt, inpaintModel, setInpaintModel, resolution, setResolution,
    expandPadding, setExpandPadding, expandPrompt, setExpandPrompt,
    neuralIntensity, setNeuralIntensity, neuralPrompt, setNeuralPrompt, neuralReference, setNeuralReference,
    neuralPresets: NEURAL_PRESETS, busy, statusRef, docRef,
    runInpaint, handleHeal, expandCanvas, expandAndFill, applyNeuralPreset, resizeImage, exportFlattened,
  });

  // Shot-Matcher (Image > Shot-Matcher, MCP photo_shot_match). A plain object,
  // not a hook: the panel keeps its own state and reads the latest host per call.
  const shotMatchHost: ShotMatchHost = {
    doc,
    otherDocs: sessions.filter((s) => s.id !== activeId).map((s) => { const sd = currentState(s.history); return { id: s.id, name: sd.name, doc: sd }; }),
    flatten: async (d, maxSide) => (await flattenedPayload(d, maxSide)).canvas,
    commit: (next, label) => dispatch({ type: 'set', doc: next }, label),
    say,
    newId: uid,
  };

  // ---------- Menus ----------
  const hasDoc = Boolean(doc);
  const hasSel = Boolean(doc?.selection);
  const isRaster = activeLayer?.kind === 'raster' && !activeLayer.locked;
  const activeMask = activeLayer?.kind === 'raster' && !activeLayer.locked ? activeLayer.mask ?? null : null;
  const history = session?.history ?? null;
  const item = (id: string, label: string, action: (() => void) | undefined, opts: { shortcut?: string; disabled?: boolean; checked?: boolean; submenu?: MenuItem[] } = {}): MenuItem => ({
    id, label, action, shortcut: opts.shortcut ? sc(opts.shortcut) : undefined, disabled: opts.disabled, checked: opts.checked, submenu: opts.submenu,
  });
  const sep: MenuItem = { kind: 'sep' };
  const adjustmentSubmenu: MenuItem[] = (Object.keys(ADJUSTMENT_LABELS) as AdjustmentType[])
    .filter((type) => type !== 'look')
    .map((type) => item(type, `${ADJUSTMENT_LABELS[type]} …`, () => addAdjustment(type), { disabled: !hasDoc }));

  const menus: MenuDef[] = [
    {
      id: 'file',
      label: 'File',
      items: [
        item('new', 'New …', openNewDialog, { shortcut: 'Mod+N' }),
        item('open', 'Open …', () => pickFile('open'), { shortcut: 'Mod+O' }),
        item('place', 'Place Embedded …', () => pickFile('place'), { disabled: !hasDoc }),
        sep,
        item('close', 'Close', () => activeId && void closeSession(activeId), { shortcut: 'Mod+W', disabled: !hasDoc }),
        sep,
        item('save-media', 'Save to Media Bin', () => void exportToMedia(), { shortcut: 'Mod+S', disabled: !hasDoc }),
        item('export', 'Export', undefined, { disabled: !hasDoc, submenu: [item('png', 'Quick Export as PNG', () => void downloadPng(), { disabled: !hasDoc })] }),
        sep,
        item('print', 'Print …', undefined, { disabled: true }),
      ],
    },
    {
      id: 'edit',
      label: 'Edit',
      items: [
        item('undo', history && canUndo(history) ? `Undo: ${history.entries[history.index].label}` : 'Undo', handleUndo, { shortcut: 'Mod+Z', disabled: !history || !canUndo(history) }),
        item('redo', history && canRedo(history) ? `Redo: ${history.entries[history.index + 1].label}` : 'Redo', handleRedo, { shortcut: 'Shift+Mod+Z', disabled: !history || !canRedo(history) }),
        sep,
        item('cut', 'Cut', () => copySelection(true), { shortcut: 'Mod+X', disabled: !isRaster }),
        item('copy', 'Copy', () => copySelection(false), { shortcut: 'Mod+C', disabled: !isRaster }),
        item('paste', 'Paste', () => paste(), { shortcut: 'Mod+V', disabled: !hasDoc }),
        item('clear', 'Delete', clearSelection, { shortcut: '⌫', disabled: !isRaster || !hasSel }),
        sep,
        item('generative-fill', 'Generative Fill …', () => openFly('generative'), { disabled: !hasDoc }),
        item('fill', 'Fill (Foreground Color)', () => fillSelection(fg), { shortcut: 'Shift+F5', disabled: !isRaster }),
        sep,
        item('transform', 'Transform', undefined, {
          disabled: !isRaster,
          submenu: [
            item('flip-h', 'Flip Horizontal', () => flipLayer(true), { disabled: !isRaster }),
            item('flip-v', 'Flip Vertical', () => flipLayer(false), { disabled: !isRaster }),
            item('free', 'Free Transform', undefined, { disabled: true }),
          ],
        }),
        sep,
        item('prefs', 'Preferences …', undefined, { disabled: true }),
      ],
    },
    {
      id: 'image',
      label: 'Image',
      items: [
        item('adjustments', 'Adjustments', undefined, { disabled: !hasDoc, submenu: adjustmentSubmenu }),
        item('shot-match', 'Shot-Matcher …', openShotMatchPanel, { disabled: !hasDoc }),
        sep,
        item('image-size', 'Image Size …', openImageSizeDialog, { disabled: !hasDoc }),
        item('canvas-size', 'Canvas Size …', openCanvasSizeDialog, { disabled: !hasDoc }),
        item('rotate', 'Image Rotation', undefined, { disabled: true }),
        item('crop', 'Crop', cropToSelection, { disabled: !hasSel }),
        sep,
        item('crop-tool', 'Crop Tool', () => setTool('crop'), { shortcut: 'C', disabled: !hasDoc }),
      ],
    },
    {
      id: 'layer',
      label: 'Layer',
      items: [
        item('new', 'New', undefined, {
          disabled: !hasDoc,
          submenu: [
            item('layer', 'Layer …', newLayer, { shortcut: 'Shift+Mod+N', disabled: !hasDoc }),
            item('via-copy', 'Layer via Copy', layerViaCopy, { shortcut: 'Mod+J', disabled: !activeLayer }),
          ],
        }),
        item('duplicate', 'Duplicate Layer …', duplicateLayer, { disabled: !activeLayer }),
        item('delete', 'Delete', deleteLayer, { disabled: !activeLayer || activeLayer.locked }),
        sep,
        item('adjustment', 'New Adjustment Layer', undefined, { disabled: !hasDoc, submenu: adjustmentSubmenu }),
        sep,
        item('layer-mask', 'Layer Mask', undefined, {
          disabled: !isRaster,
          submenu: [
            item('mask-reveal-selection', 'Show selection (new mask)', () => runLayerMask(activeMask ? 'from_selection' : 'add'), { disabled: !hasSel }),
            item('mask-reveal-all', 'Show all', () => runLayerMask(activeMask ? 'reveal_all' : 'add'), { disabled: !isRaster || (!activeMask && hasSel) }),
            item('mask-hide-all', 'Hide all', () => runLayerMask('hide_all'), { disabled: !isRaster }),
            sep,
            item('mask-add-selection', 'Add selection to mask', () => runLayerMask('add_selection'), { disabled: !hasSel }),
            item('mask-subtract-selection', 'Subtract selection from mask', () => runLayerMask('subtract_selection'), { disabled: !hasSel || !activeMask }),
            item('mask-intersect-selection', 'Intersect with selection', () => runLayerMask('intersect_selection'), { disabled: !hasSel || !activeMask }),
            sep,
            item('mask-invert', 'Invert mask', () => runLayerMask('invert'), { disabled: !activeMask }),
            item('mask-toggle', activeMask?.enabled === false ? 'Enable mask' : 'Disable mask', () => runLayerMask('toggle'), { disabled: !activeMask }),
            item('mask-edit', 'Paint mask', () => { if (activeLayer) { setMaskEditId((cur) => (cur === activeLayer.id ? null : activeLayer.id)); if (tool !== 'brush' && tool !== 'eraser') setTool('brush'); } }, { disabled: !activeMask, checked: Boolean(activeLayer && maskEditId === activeLayer.id) }),
            sep,
            item('mask-apply', 'Apply', () => runLayerMask('apply'), { disabled: !activeMask }),
            item('mask-delete', 'Delete', () => runLayerMask('delete'), { disabled: !activeMask }),
          ],
        }),
        item('smart-filter', 'Smart Filter (Lens & Film FX) …', () => openFxPanel(), { disabled: activeLayer?.kind !== 'raster' }),
        item('rasterize', 'Rasterize', () => void rasterizeActive(), { disabled: activeLayer?.kind !== 'text' }),
        sep,
        item('arrange', 'Arrange', undefined, {
          disabled: !activeLayer,
          submenu: [
            item('front', 'Bring to Front', () => doc && activeLayer && dispatch({ type: 'reorder', id: activeLayer.id, toIndex: doc.layers.length - 1 }, 'Arrange'), { shortcut: 'Shift+Mod+]' }),
            item('forward', 'Bring Forward', () => activeLayer && dispatch({ type: 'step', id: activeLayer.id, delta: 1 }, 'Arrange'), { shortcut: 'Mod+]' }),
            item('backward', 'Send Backward', () => activeLayer && dispatch({ type: 'step', id: activeLayer.id, delta: -1 }, 'Arrange'), { shortcut: 'Mod+[' }),
            item('back', 'Send to Back', () => activeLayer && dispatch({ type: 'reorder', id: activeLayer.id, toIndex: 0 }, 'Arrange'), { shortcut: 'Shift+Mod+[' }),
          ],
        }),
        sep,
        item('merge-down', 'Merge Down', () => void mergeDown(), { shortcut: 'Mod+E', disabled: !doc || !canMergeDown(doc, doc.activeLayerId) }),
        item('merge-visible', 'Merge Visible', () => void mergeVisible(), { shortcut: 'Shift+Mod+E', disabled: !doc || doc.layers.filter((l) => l.visible).length < 2 }),
        item('flatten', 'Flatten Image', () => void flattenImage(), { disabled: !hasDoc }),
      ],
    },
    {
      id: 'select',
      label: 'Select',
      items: [
        item('all', 'All', selectAll, { shortcut: 'Mod+A', disabled: !hasDoc }),
        item('deselect', 'Deselect', deselect, { shortcut: 'Mod+D', disabled: !hasSel }),
        item('reselect', 'Reselect', reselect, { shortcut: 'Shift+Mod+D', disabled: !doc?.lastSelection || hasSel }),
        item('inverse', 'Inverse', inverseSelection, { shortcut: 'Shift+Mod+I', disabled: !hasSel }),
        sep,
        item('subject', 'Subject (AI)', () => void selectSubject(), { disabled: !hasDoc || Boolean(busy) }),
        item('color-range', 'Color Range …', openColourRangeDialog, { disabled: !hasDoc }),
        item('tonal-range', 'Tonal Range …', openTonalRangeDialog, { disabled: !hasDoc }),
        sep,
        item('feather', 'Feather …', openFeatherDialog, { disabled: !hasSel }),
        item('modify', 'Modify', undefined, {
          disabled: !hasSel,
          submenu: [
            item('grow', 'Grow …', () => openResizeSelectionDialog('grow'), { disabled: !hasSel }),
            item('shrink', 'Shrink …', () => openResizeSelectionDialog('shrink'), { disabled: !hasSel }),
            item('border', 'Border …', () => openResizeSelectionDialog('border'), { disabled: !hasSel }),
            item('smooth', 'Smooth …', () => openResizeSelectionDialog('smooth'), { disabled: !hasSel }),
          ],
        }),
        sep,
        item('quick-mask', 'Edit in Quick Mask mode', () => setQuickMask((q) => !q), { shortcut: 'Q', checked: quickMask, disabled: !hasDoc }),
      ],
    },
    {
      id: 'filter',
      label: 'Filter',
      items: [
        item('lens-fx', 'Lens & Film FX (Smart Filter) …', () => openFxPanel(), { disabled: activeLayer?.kind !== 'raster' }),
        item('neural', 'Neural Filters …', () => openFly('neural'), { disabled: !hasDoc }),
        sep,
        item('blur', 'Blur', undefined, { disabled: !isRaster, submenu: [item('gaussian', 'Gaussian Blur …', openBlurDialog, { disabled: !isRaster })] }),
        item('sharpen', 'Sharpen', undefined, { disabled: true }),
        item('apply-fx', 'Apply Smart Filters', () => void applyFx(), { disabled: !(activeLayer?.kind === 'raster' && hasActiveFx(activeLayer.fx)) }),
      ],
    },
    {
      id: 'view',
      label: 'View',
      items: [
        item('zoom-in', 'Zoom In', () => zoomStep(1), { shortcut: 'Mod++', disabled: !hasDoc }),
        item('zoom-out', 'Zoom Out', () => zoomStep(-1), { shortcut: 'Mod+-', disabled: !hasDoc }),
        item('fit', 'Fit on Screen', fitToScreen, { shortcut: 'Mod+0', disabled: !hasDoc }),
        item('actual', '100 %', zoomActual, { shortcut: 'Mod+1', disabled: !hasDoc }),
        sep,
        item('pixel-grid', 'Pixel Grid', () => setShowGrid((g) => !g), { checked: showGrid }),
        item('rulers', 'Rulers', undefined, { disabled: true }),
        item('guides', 'Guides', undefined, { disabled: true }),
      ],
    },
    {
      id: 'window',
      label: 'Window',
      items: [
        item('color', 'Color', () => setDock((c) => ({ ...c, showColor: !(c.showColor && c.colorTab === 'color') || c.colorTab !== 'color', colorTab: 'color' })), { checked: dock.showColor && dock.colorTab === 'color' }),
        item('swatches', 'Swatches', () => setDock((c) => ({ ...c, showColor: !(c.showColor && c.colorTab === 'swatches') || c.colorTab !== 'swatches', colorTab: 'swatches' })), { checked: dock.showColor && dock.colorTab === 'swatches' }),
        item('properties', 'Properties', () => setDock((c) => ({ ...c, showProps: !(c.showProps && c.propsTab === 'properties') || c.propsTab !== 'properties', propsTab: 'properties' })), { checked: dock.showProps && dock.propsTab === 'properties' }),
        item('adjustments', 'Adjustments', () => setDock((c) => ({ ...c, showProps: !(c.showProps && c.propsTab === 'adjustments') || c.propsTab !== 'adjustments', propsTab: 'adjustments' })), { checked: dock.showProps && dock.propsTab === 'adjustments' }),
        item('layers', 'Layers', () => setDock((c) => ({ ...c, showLayers: !c.showLayers })), { checked: dock.showLayers }),
        sep,
        item('history', 'History', () => openFly('history'), { checked: dock.fly === 'history' }),
        item('fx', 'Lens & Film FX', () => openFly('fx'), { checked: dock.fly === 'fx' }),
        item('generative', 'Generative (AI)', () => openFly('generative'), { checked: dock.fly === 'generative' }),
        item('neural', 'Neural Filters', () => openFly('neural'), { checked: dock.fly === 'neural' }),
        sep,
        item('reset', 'Reset Workspace', () => setDock(DEFAULT_DOCK)),
      ],
    },
  ];

  // ---------- Derived UI ----------
  const cursor = (() => {
    if (spaceHeld || tool === 'hand') return interRef.current?.kind === 'pan' ? 'grabbing' : 'grab';
    if (tool === 'zoom') return 'zoom-in';
    return TOOL_INFO[tool].cursor;
  })();

  const rasterActive = activeLayer?.kind === 'raster' ? activeLayer : null;
  const docTitle = doc && view ? `${doc.name} at ${formatZoom(view.zoom)} (${activeLayer?.name ?? '–'}, RGB/8)${history && history.index > 0 ? '*' : ''}` : '';
  const rasterCount = doc ? doc.layers.filter((l) => l.kind === 'raster').length : 0;
  const [zoomText, setZoomText] = useState('');
  useEffect(() => { setZoomText(view ? formatZoom(view.zoom) : ''); }, [view?.zoom]);

  const textEditorStyle = (() => {
    if (!textEdit || !view) return null;
    const probe = makeTextLayer(textEdit.layerId, textEdit.x, textEdit.y, { ...textEdit.style, text: textEdit.draft || ' ' });
    const b = measureTextLayer(probe);
    const a = docToScreen(view, { x: b.x, y: b.y });
    return {
      left: a.x,
      top: a.y,
      width: Math.max(40, b.width * view.zoom + textEdit.style.fontSize * view.zoom * 0.6),
      height: Math.max(20, b.height * view.zoom + 4),
      font: `${textEdit.style.italic ? 'italic ' : ''}${textEdit.style.bold ? '700 ' : '400 '}${textEdit.style.fontSize * view.zoom}px ${textEdit.style.fontFamily}`,
      lineHeight: `${textEdit.style.fontSize * TEXT_LINE_HEIGHT * view.zoom}px`,
      color: textEdit.style.color,
      textAlign: textEdit.style.align,
    } as React.CSSProperties;
  })();

  const showTaskbar = hasDoc && !busy && !textEdit && tool !== 'crop';

  const flyTitle: Record<Exclude<FlyPanel, null>, string> = { history: 'History', fx: 'Lens & Film FX', generative: 'Generative (AI)', neural: 'Neural Filters' };

  // ---------- Render ----------
  return (
    <div className="psx-root photo-workspace" data-automation-id="photo.workspace">
      <MenuBar menus={menus} />
      <OptionsBar
        tool={tool}
        hasDoc={hasDoc}
        brush={brush}
        onBrush={setBrush}
        selectionMode={selectionMode}
        onSelectionMode={setSelectionMode}
        wand={wand}
        onWand={(patch) => setWand((cur) => ({ ...cur, ...patch }))}
        clone={clone}
        onClone={(patch) => { if (patch.aligned === false) cloneKeptRef.current = null; setClone((cur) => ({ ...cur, ...patch })); }}
        feather={feather}
        onFeather={setFeather}
        cropRatioId={cropRatioId}
        onCropRatio={setCropRatioId}
        cropActive={Boolean(crop)}
        onCropCommit={commitCrop}
        onCropCancel={cancelCrop}
        textStyle={textEdit?.style ?? (activeLayer?.kind === 'text' ? activeLayer : textStyle)}
        onTextStyle={onTextStyle}
        autoSelect={autoSelect}
        onAutoSelect={setAutoSelect}
        onZoomStep={(dir) => zoomStep(dir)}
        onZoomFit={fitToScreen}
        onZoomActual={zoomActual}
        onSelectSubject={() => void selectSubject()}
        onHeal={() => void handleHeal()}
        canHeal={hasSel}
        busy={Boolean(busy)}
        fg={fg}
        bg={bg}
        onOpen={() => pickFile('open')}
        onSave={() => void exportToMedia()}
      />
      <input
        type="file"
        accept="image/*"
        ref={fileInputRef}
        style={{ display: 'none' }}
        data-automation-id="photo.file-input"
        onChange={(e) => { handleFiles(e.target.files, fileModeRef.current); e.currentTarget.value = ''; }}
      />
      <div className="psx-body">
        <ToolsPanel
          tool={tool}
          lastUsed={lastUsed}
          onSelect={setTool}
          fg={fg}
          bg={bg}
          onFg={setFg}
          onBg={setBg}
          onSwap={() => { setFg(bg); setBg(fg); }}
          onReset={() => { setFg('#000000'); setBg('#ffffff'); }}
          quickMask={quickMask}
          onToggleQuickMask={() => setQuickMask((q) => !q)}
        />
        <div className="psx-docarea">
          <div className="psx-tabs" role="tablist" aria-label="Documents">
            {sessions.map((s) => {
              const d = currentState(s.history);
              const v = views[s.id];
              const selected = s.id === activeId;
              return (
                <div key={s.id} className="psx-tab" role="tab" aria-selected={selected} data-automation-id={`photo.doc-tab.${s.id}`} onMouseDown={() => { if (!selected) { finishTextEdit(); setActiveId(s.id); setLiveDoc(null); } }}>
                  <span className="psx-tab__name" title={selected ? docTitle : d.name}>{selected ? docTitle : `${d.name}${v ? ` at ${formatZoom(v.zoom)}` : ''}`}</span>
                  <button type="button" className="psx-tab__close" title="Close" onMouseDown={(e) => e.stopPropagation()} onClick={() => void closeSession(s.id)} data-automation-id={`photo.doc-tab.${s.id}.close`}><X size={11} /></button>
                </div>
              );
            })}
          </div>
          <div
            ref={viewportRef}
            className="psx-viewport"
            tabIndex={0}
            style={{ cursor }}
            data-automation-id="photo.canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={() => { pointerRef.current = null; schedule({ overlay: true }); }}
            onDoubleClick={() => { if (polyRef.current) closePolygon(); }}
            onContextMenu={(e) => e.preventDefault()}
            onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
            onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files, docRef.current ? 'place' : 'open'); }}
          >
            <canvas ref={displayRef} data-automation-id="photo.fx-preview" />
            <canvas ref={overlayRef} className="psx-viewport__overlay" />
            {textEdit && textEditorStyle && (
              <textarea aria-label="Text layer content"
                className="psx-text-editor"
                autoFocus
                spellCheck={false}
                value={textEdit.draft}
                style={textEditorStyle}
                data-automation-id="photo.text-editor"
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => setTextEdit((cur) => (cur ? { ...cur, draft: e.target.value } : cur))}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); finishTextEdit(); }
                  e.stopPropagation();
                }}
                onBlur={finishTextEdit}
              />
            )}
            {!hasDoc && (
              <div className="psx-start" data-automation-id="photo.start">
                <div className="psx-start__title">Edit a photo</div>
                <div className="psx-start__row">
                  <button type="button" className="psx-start__card" onClick={() => pickFile('open')} data-automation-id="photo.start.open"><FolderOpen size={22} /> Open …</button>
                  <button type="button" className="psx-start__card" onClick={openNewDialog} data-automation-id="photo.start.new"><FilePlus size={22} /> New file …</button>
                </div>
                <p className="psx-hint">Drag an image here or send one to Photo from the Media Bin.</p>
              </div>
            )}
            {busy && <div className="psx-busy" data-automation-id="photo.busy"><span className="psx-spinner" /> {busy}</div>}
            <ShotMatchPanel host={shotMatchHost} />
            {showTaskbar && (
              <div className="psx-taskbar" onPointerDown={(e) => e.stopPropagation()} data-automation-id="photo.taskbar">
                {hasSel ? (
                  <>
                    {tool === 'spot-heal' ? (
                      <button type="button" className="psx-btn psx-btn--primary" onClick={() => void handleHeal()} data-automation-id="photo.taskbar.heal">Heal (AI)</button>
                    ) : (
                      <>
                        <input
                          className="psx-input"
                          placeholder="Generative Fill: describe the result (optional)…"
                          value={taskPrompt}
                          onChange={(e) => setTaskPrompt(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') void runInpaint(taskPrompt || undefined); }}
                          data-automation-id="photo.taskbar.prompt"
                        />
                        <button type="button" className="psx-btn psx-btn--primary" onClick={() => void runInpaint(taskPrompt || undefined)} data-automation-id="photo.taskbar.generate"><Sparkles size={12} /> Generate</button>
                      </>
                    )}
                    <button type="button" className="psx-btn" onClick={inverseSelection} data-automation-id="photo.taskbar.inverse">Invert</button>
                    <button type="button" className="psx-btn" onClick={deselect} data-automation-id="photo.taskbar.deselect">Deselect</button>
                  </>
                ) : (
                  <>
                    <button type="button" className="psx-btn" onClick={() => void selectSubject()} data-automation-id="photo.taskbar.subject"><WandSparkles size={12} /> Select subject</button>
                    <button type="button" className="psx-btn" onClick={() => setDock((c) => ({ ...c, showProps: true, propsTab: 'adjustments' }))} data-automation-id="photo.taskbar.adjust"><SlidersHorizontal size={12} /> Adjust</button>
                    <button type="button" className="psx-btn" onClick={() => openFxPanel()} disabled={activeLayer?.kind !== 'raster'} data-automation-id="photo.taskbar.fx"><Sparkles size={12} /> Lens FX</button>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="psx-status" data-automation-id="photo.status">
            {doc && view ? (
              <>
                <input aria-label="Zoom"
                  className="psx-input"
                  value={zoomText}
                  onChange={(e) => setZoomText(e.target.value)}
                  onBlur={() => { const z = parseZoom(zoomText); if (z) zoomTo(z); else setZoomText(formatZoom(view.zoom)); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                  data-automation-id="photo.status.zoom"
                />
                <span>Dok: {formatDocSize(doc.width, doc.height)}/{formatDocSize(doc.width, doc.height, rasterCount)}</span>
                <span>{doc.width} × {doc.height} px</span>
                <span>{TOOL_INFO[tool].label}</span>
              </>
            ) : <span>No document</span>}
            <span className="psx-status__msg" title={status}>{fxError ? `FX error: ${fxError}` : status || TOOL_INFO[tool].hint}</span>
          </div>
        </div>
        <div className="psx-dock">
          {dock.fly && (
            <div className="psx-flypanel" data-automation-id={`photo.fly.${dock.fly}`}>
              <div className="psx-panel__tabs">
                <span className="psx-panel__tab" aria-selected="true" style={{ display: 'flex', alignItems: 'center' }}>{flyTitle[dock.fly]}</span>
                <span className="psx-panel__tabs-spacer" />
                <button type="button" className="psx-icon-btn" title="Close" onClick={() => setDock((c) => ({ ...c, fly: null }))}><X size={12} /></button>
              </div>
              {dock.fly === 'history' && (
                <HistoryPanel history={history as History<unknown> | null} docName={doc?.name ?? ''} onJump={(i) => setHistory((h) => jumpTo(h, i))} onUndo={handleUndo} onRedo={handleRedo} />
              )}
              {dock.fly === 'fx' && (
                <div className="psx-panel__body" data-automation-id="photo.fx-panel">
                  {rasterActive ? (
                    <>
                      <p className="psx-hint" style={{ marginBottom: 6 }}>Smart filters for “{rasterActive.name}” — nondestructive and live on the GPU.</p>
                      <FxStackPanel
                        stack={rasterActive.fx}
                        onChange={(fx) => patchLayer(rasterActive.id, { fx }, 'Change smart filters', `fx:${rasterActive.id}`)}
                        emptyHint="Lens and film character (including Buckswood Post Plugins Optics Lab). Rendered when saved to the Media Bin."
                      />
                      {fxError && <p className="psx-error" style={{ marginTop: 6 }}>FX error: {fxError}</p>}
                      {hasActiveFx(rasterActive.fx) && (
                        <button type="button" onClick={() => void applyFx()} className="psx-btn psx-btn--block" style={{ marginTop: 10 }} data-automation-id="photo.fx-apply">
                          Apply effects to image
                        </button>
                      )}
                    </>
                  ) : (
                    <p className="psx-hint">Select a pixel layer. Rasterize text layers first; adjustment layers do not have smart filters.</p>
                  )}
                </div>
              )}
              {dock.fly === 'generative' && (
                <div className="psx-panel__body" data-automation-id="photo.generative-panel">
                  <div className="psx-section-title" id="photo-inpaint">Generative Fill (selection)</div>
                  <textarea className="psx-textarea" rows={3} value={inpaintPrompt} onChange={(e) => setInpaintPrompt(e.target.value)} placeholder="Describe what should be created …" data-automation-id="photo.gen.prompt" />
                  <div className="psx-row" style={{ marginTop: 6 }}>
                    <label>Model</label>
                    <select aria-label="Model" className="psx-select" style={{ flex: 1 }} value={inpaintModel} onChange={(e) => setInpaintModel(e.target.value as InpaintModel)} data-automation-id="photo.gen.model">
                      <option value="nano-banana-pro">Nano Banana Pro</option>
                      <option value="nano-banana-2-fal">Nano Banana 2 Edit (FAL)</option>
                      <option value="flux-2-pro">Flux 2 Pro</option>
                      <option value="z-turbo-inpaint">Z-Turbo Inpaint</option>
                    </select>
                  </div>
                  <div className="psx-row">
                    <label>Resolution</label>
                    {inpaintModel === 'z-turbo-inpaint' ? <span>Automatic</span> : (
                      <select aria-label="Resolution" className="psx-select" style={{ flex: 1 }} value={resolution} onChange={(e) => setResolution(e.target.value as Resolution)} data-automation-id="photo.gen.resolution">
                        {inpaintModel === 'nano-banana-pro' || inpaintModel === 'nano-banana-2-fal'
                          ? ['1K', '2K', '4K'].map((r) => <option key={r} value={r}>{r}</option>)
                          : [['match_input_image', 'Same as input'], ['0.5 MP', '0,5 MP'], ['1 MP', '1 MP'], ['2 MP', '2 MP'], ['4 MP', '4 MP']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    )}
                  </div>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <button type="button" className="psx-btn psx-btn--primary psx-btn--block" disabled={Boolean(busy) || !hasSel} onClick={() => void runInpaint(undefined)} data-automation-id="photo.gen.inpaint">Generative Fill</button>
                    <button type="button" className="psx-btn psx-btn--block" disabled={Boolean(busy) || !hasSel} onClick={() => void handleHeal()} data-automation-id="photo.gen.heal">Repair selection</button>
                  </div>
                  <p className="psx-hint" style={{ marginTop: 6 }}>Create a selection with the selection tools, Select Subject, or by painting in mask mode (Q). The result is added as a new layer clipped to the selection.</p>
                  <div className="psx-section-title" id="photo-expand" style={{ marginTop: 14 }}>Generative Expand</div>
                  <div className="psx-row">
                    <label>Rand (px)</label>
                    <input aria-label="Rand (px)" className="psx-input" type="number" min={1} value={expandPadding} onChange={(e) => setExpandPadding(Number(e.target.value))} data-automation-id="photo.gen.padding" />
                  </div>
                  <textarea className="psx-textarea" rows={2} value={expandPrompt} onChange={(e) => setExpandPrompt(e.target.value)} placeholder="Describe how the scene should continue…" data-automation-id="photo.gen.expand-prompt" />
                  <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
                    <button type="button" className="psx-btn psx-btn--block" disabled={Boolean(busy) || !hasDoc} onClick={() => expandCanvas(expandPadding)} data-automation-id="photo.gen.expand">Expand canvas</button>
                    <button type="button" className="psx-btn psx-btn--primary psx-btn--block" disabled={Boolean(busy) || !hasDoc} onClick={() => void expandAndFill()} data-automation-id="photo.gen.expand-fill">Expand + Fill</button>
                  </div>
                </div>
              )}
              {dock.fly === 'neural' && (
                <div className="psx-panel__body" data-automation-id="photo.neural-panel">
                  <div className="psx-field">
                    <span className="psx-field__label">Intensity (opacity)</span>
                    <span>{neuralIntensity} %</span>
                    <input aria-label="Intensity (opacity)" className="psx-range" type="range" min={0} max={100} value={neuralIntensity} onChange={(e) => setNeuralIntensity(Number(e.target.value))} data-automation-id="photo.neural.intensity" />
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    ref={neuralRefInputRef}
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void handleNeuralReferenceSelect(file);
                      e.currentTarget.value = '';
                    }}
                  />
                  <div style={{ display: 'grid', gap: 4 }}>
                    {NEURAL_PRESETS.filter((preset) => preset.id !== 'custom_prompt').map((preset) => (
                      <button key={preset.id} type="button" className="psx-btn psx-btn--block" style={{ height: 'auto', padding: '5px 8px', justifyContent: 'flex-start', flexDirection: 'column', alignItems: 'flex-start' }} disabled={Boolean(busy)} onClick={() => void applyNeuralPreset(preset)} data-automation-id={`photo.neural.${preset.id}`}>
                        <span style={{ fontWeight: 600 }}>{preset.label}{preset.requiresReference ? ' · Reference' : ''}</span>
                        <span className="psx-hint">{preset.description}</span>
                      </button>
                    ))}
                  </div>
                  <div className="psx-section-title" style={{ marginTop: 10 }}>Harmonize reference</div>
                  <div className="psx-row">
                    <button type="button" className="psx-btn" onClick={() => neuralRefInputRef.current?.click()} data-automation-id="photo.neural.reference">{neuralReference ? 'Change' : 'Load'}</button>
                    {neuralReference && (
                      <>
                        <img src={neuralReference.url} alt="Reference" style={{ width: 36, height: 36, objectFit: 'cover', border: '1px solid #444' }} />
                        <span className="psx-hint" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{neuralReference.file.name}</span>
                        <button type="button" className="psx-icon-btn" title="Remove" onClick={() => setNeuralReference(null)}><X size={12} /></button>
                      </>
                    )}
                  </div>
                  <div className="psx-section-title" style={{ marginTop: 10 }}>Custom AI Look</div>
                  <textarea className="psx-textarea" rows={2} value={neuralPrompt} onChange={(e) => setNeuralPrompt(e.target.value)} placeholder="For example: match daylight, remove green cast, preserve skin detail." data-automation-id="photo.neural.prompt" />
                  <button type="button" className="psx-btn psx-btn--primary psx-btn--block" style={{ marginTop: 6 }} disabled={Boolean(busy) || !neuralPrompt.trim()} onClick={() => void applyNeuralPreset(NEURAL_PRESETS.find((p) => p.id === 'custom_prompt')!)} data-automation-id="photo.neural.custom">Apply custom look</button>
                  <p className="psx-hint" style={{ marginTop: 6 }}>Looks are created as an editable Neural adjustment layer.</p>
                </div>
              )}
            </div>
          )}
          <div className="psx-dock__strip" role="toolbar" aria-label="Panels">
            <button type="button" aria-pressed={dock.fly === 'history'} title="History" onClick={() => openFly('history')} data-automation-id="photo.dock.history"><HistoryIcon size={16} /></button>
            <button type="button" aria-pressed={dock.fly === 'fx'} title="Lens & Film FX (Smart Filter)" onClick={() => openFly('fx')} data-automation-id="photo.dock.fx"><Sparkles size={16} /></button>
            <button type="button" aria-pressed={dock.fly === 'generative'} title="Generative (AI)" onClick={() => openFly('generative')} data-automation-id="photo.dock.generative"><WandSparkles size={16} /></button>
            <button type="button" aria-pressed={dock.fly === 'neural'} title="Neural Filters" onClick={() => openFly('neural')} data-automation-id="photo.dock.neural"><Palette size={16} /></button>
          </div>
          <div className="psx-dock__col">
            {dock.showColor && (
              <div className="psx-panel">
                <div className="psx-panel__tabs" role="tablist">
                  {([['color', 'Color'], ['swatches', 'Swatches']] as const).map(([id, label]) => (
                    <button key={id} type="button" role="tab" className="psx-panel__tab" aria-selected={dock.colorTab === id} onClick={() => setDock((c) => ({ ...c, colorTab: id }))} data-automation-id={`photo.panel-tab.${id}`}>{label}</button>
                  ))}
                </div>
                <div className="psx-panel__body" style={{ flex: 'none' }}>
                  {dock.colorTab === 'color'
                    ? <ColorPanel fg={fg} bg={bg} onFg={setFg} onBg={setBg} />
                    : <SwatchesPanel onPick={(c, background) => (background ? setBg(c) : setFg(c))} />}
                </div>
              </div>
            )}
            {dock.showProps && (
              <div className="psx-panel" style={{ maxHeight: '45%' }}>
                <div className="psx-panel__tabs" role="tablist">
                  {([['properties', 'Properties'], ['adjustments', 'Adjustments']] as const).map(([id, label]) => (
                    <button key={id} type="button" role="tab" className="psx-panel__tab" aria-selected={dock.propsTab === id} onClick={() => setDock((c) => ({ ...c, propsTab: id }))} data-automation-id={`photo.panel-tab.${id}`}>{label}</button>
                  ))}
                </div>
                <div className="psx-panel__body">
                  {dock.propsTab === 'properties' ? (
                    <PropertiesPanel
                      doc={shownDoc}
                      layer={activeLayer}
                      busy={Boolean(busy)}
                      onPatch={(patch, label, coalesceKey) => activeLayer && patchLayer(activeLayer.id, patch, label, coalesceKey)}
                      onOpenFx={() => openFxPanel()}
                      onSelectSubject={() => void selectSubject()}
                      onRasterize={() => void rasterizeActive()}
                    />
                  ) : (
                    <AdjustmentsPanel disabled={!hasDoc} onAdd={addAdjustment} />
                  )}
                </div>
              </div>
            )}
            {dock.showLayers && (
              <div className="psx-panel psx-panel--grow">
                <div className="psx-panel__tabs" role="tablist">
                  <button type="button" role="tab" className="psx-panel__tab" aria-selected="true">Layers</button>
                </div>
                {shownDoc ? (
                  <LayersPanel
                    doc={shownDoc}
                    store={store}
                    onSelect={(id) => dispatch({ type: 'select', id }, 'Select layer')}
                    onPatch={patchLayer}
                    onReorder={(id, toIndex) => dispatch({ type: 'reorder', id, toIndex }, 'Move layer')}
                    onNewLayer={newLayer}
                    onDuplicate={duplicateLayer}
                    onDelete={deleteLayer}
                    onMergeDown={() => void mergeDown()}
                    onAdjustmentMenu={(anchor) => { const r = anchor.getBoundingClientRect(); setAdjMenu({ x: r.left - 180, y: r.top - 150 }); }}
                    onOpenFx={(id) => openFxPanel(id)}
                    maskEditId={maskEditId}
                    onPaintTarget={(id, target) => {
                      setMaskEditId(target === 'mask' ? id : null);
                      if (target === 'mask') {
                        if (quickMask) setQuickMask(false);
                        if (tool !== 'brush' && tool !== 'eraser') setTool('brush');
                        say('Painting the layer mask: white shows, black hides (X swaps the colours).');
                      }
                    }}
                    onMaskAction={(action, id) => runLayerMask(action, id)}
                  />
                ) : <p className="psx-hint" style={{ padding: 10 }}>No document open.</p>}
              </div>
            )}
          </div>
        </div>
      </div>
      {adjMenu && (
        <div className="psx-dialog-backdrop" style={{ background: 'transparent' }} onMouseDown={() => setAdjMenu(null)}>
          <div className="psx-menu" style={{ left: Math.max(8, adjMenu.x), top: Math.max(8, adjMenu.y), position: 'fixed' }} onMouseDown={(e) => e.stopPropagation()} role="menu">
            {(Object.keys(ADJUSTMENT_LABELS) as AdjustmentType[]).filter((t) => t !== 'look').map((type) => (
              <button key={type} type="button" className="psx-menu__item" role="menuitem" onClick={() => addAdjustment(type)} data-automation-id={`photo.adjmenu.${type}`}>
                <span className="psx-menu__label">{ADJUSTMENT_LABELS[type]} …</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {dialog && <Dialog spec={dialog} onClose={() => setDialog(null)} />}
    </div>
  );
};

export default PhotoWorkspace;
