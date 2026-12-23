import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState, SetupChips } from './calm/CalmParts';
import type {
  WorldbuildingCustomLook,
  WorldbuildingEnvironment,
  WorldbuildingFaction,
  WorldbuildingGlossaryCategory,
  WorldbuildingGlossaryEntry,
  WorldbuildingMapRegion,
  WorldbuildingMapRegionKind,
  WorldbuildingState,
} from '../types';
import {
  createDefaultWorldbuildingState,
  createWorldbuildingEnvironment,
  createWorldbuildingFaction,
  createWorldbuildingGlossaryEntry,
  createWorldbuildingRegion,
  WORLD_ENVIRONMENT_CONTAINER_OPTIONS,
  WORLD_REGION_KIND_OPTIONS,
} from '../data/worldbuildingTypes';
import {
  WORLD_ENVIRONMENT_PRESETS,
  WORLD_FACTION_PRESETS,
  WORLD_GLOSSARY_PACKS,
  WORLD_REGION_PRESETS,
  WORLD_TEMPLATES,
  WORLD_TEMPLATE_CATEGORIES,
  buildWorldFromTemplate,
  environmentFromPreset,
  factionFromPreset,
  glossaryFromPack,
  isWorldEmpty,
  regionFromPreset,
  type WorldTemplate,
} from '../data/worldbuildingPresets';
import { STYLE_GROUPS, STYLE_PRESETS } from '../data/styleData';
import { lookFromStyle, lookIdOfStyle, searchStyles, variationLooksOf, type LibraryLook } from '../scriptgen/styleLooks';
import { loadLibraryLookSource } from '../services/libraryStylePresets';
import type { StyleVariation, VisualStyle } from '../scriptgen/types';
import { confirmAction } from '../services/appDialogs';
import {
  CUSTOM_LOOK_PREFIX,
  LORE_CATEGORIES,
  getLoreCategoryGuide,
  isCoveredByBuiltIn,
  loadLookLibrary,
  syncLookLibraryWithFile,
  loreEntryGaps,
  saveLookLibrary,
  type LoreSuggestion,
} from '../data/loreGuide';
import { WorldChipPicker } from './WorldChipPicker';
import { FACTION_GROUPS, PLACE_GROUPS } from '../data/worldPresetsExtra';
import { unknownLookIds } from '../services/styleLock';
import {
  emptyCustomChipStore,
  loadCustomChipStore,
  saveCustomChipStore,
  toggleListValue,
  type CustomChipStore,
  type WorldChipRowId,
} from '../data/worldChipLists';
import {
  AddIcon,
  BoxIcon,
  BrainIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EditIcon,
  LandscapeIcon,
  ListIcon,
  MapIcon,
  PaletteIcon,
  SearchIcon,
  SparklesIcon,
  TrashIcon,
  UserCircleIcon,
  XIcon,
} from './icons';
import LookCompare from './LookCompare';
import type { LookOption } from '../services/lookCompare';
import type { PriceAsk } from '../services/priceLine';

/** Comparing looks and reading one out of a picture. Drawing and reading cost provider credits. */
export type LookTools = {
  scene: string;
  price: PriceAsk;
  /** The project's own Visual Style text, which goes ahead of the World look. */
  visualStyle: string;
  render: (scene: string, look: LookOption) => Promise<string>;
  /** Saves the picture of the chosen look as the project's style frame. */
  keepPicture: (url: string, label: string) => Promise<void>;
  read: (picture: { base64: string; mimeType: string }) => Promise<{ label: string; prompt: string; avoid?: string }>;
};

type ProjectWorldbuildingPanelProps = {
  value?: WorldbuildingState;
  onChange: (next: WorldbuildingState) => void;
  onBack: () => void;
  backLabel: string;
  onNext: () => void;
  nextLabel: string;
  onOpenConcept: () => void;
  conceptLabel: string;
  scriptReady: boolean;
  conceptCount: number;
  /** Asks the project's text model for lore the script implies. Costs provider credits. */
  onSuggestLore?: () => Promise<LoreSuggestion[]>;
  lookTools?: LookTools;
};

type LoreSuggestState = { status: 'idle' | 'loading' | 'ready' | 'error'; items: LoreSuggestion[]; picked: number[]; message?: string };

const newCustomLookId = () => `${CUSTOM_LOOK_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Shrinks a picked image to a small JPEG data URL so a tile thumbnail stays light inside the project file. */
const readThumbnail = (file: File, maxWidth = 480): Promise<string> => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    const scale = Math.min(1, maxWidth / (image.naturalWidth || maxWidth));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    URL.revokeObjectURL(url);
    if (!context) { reject(new Error('Could not read the image.')); return; }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    resolve(canvas.toDataURL('image/jpeg', 0.82));
  };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not an image the app can read.')); };
  image.src = url;
});

type SectionId = 'overview' | 'map' | 'factions' | 'places' | 'lore' | 'look';
type SheetId = 'templates' | 'regions' | 'factions' | 'places' | 'lore' | null;

const SECTION_KEY = 'project_world_section_v1';
const MAX_LOOK_STYLES = 4;

const SECTIONS: Array<{ id: SectionId; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'overview', label: 'Universe', icon: BrainIcon },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'factions', label: 'Factions', icon: UserCircleIcon },
  { id: 'places', label: 'Places', icon: BoxIcon },
  { id: 'lore', label: 'Lore', icon: ListIcon },
  { id: 'look', label: 'Look', icon: PaletteIcon },
];

const clampPercent = (value: number) => Math.max(4, Math.min(96, Math.round(value)));

const kindLabel = (kind: WorldbuildingMapRegionKind) =>
  WORLD_REGION_KIND_OPTIONS.find((option) => option.value === kind)?.label || kind;

const containerLabel = (type: WorldbuildingEnvironment['containerType']) =>
  WORLD_ENVIRONMENT_CONTAINER_OPTIONS.find((option) => option.value === type)?.label || type;

/* ─── Small building blocks ─── */

const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode; className?: string }> = ({ label, hint, children, className }) => (
  <label className={`wb-field ${className || ''}`}>
    <span className="wb-field__label">
      {label}
      {hint && <small>{hint}</small>}
    </span>
    {children}
  </label>
);

type ListRow = { id: string; name: string; meta?: string; color?: string };

const MasterList: React.FC<{
  title: string;
  rows: ListRow[];
  selectedId: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onBrowse: () => void;
  addLabel?: string;
  emptyHint: string;
  addMenu?: React.ReactNode;
}> = ({ title, rows, selectedId, onSelect, onAdd, onBrowse, addLabel = 'New', emptyHint, addMenu }) => (
  <aside className="wb-list">
    <div className="wb-list__head">
      <span className="wb-list__title">{title} <small>{rows.length}</small></span>
      <div className="wb-list__actions">
        {addMenu || (
          <button type="button" className="wb-icon-btn" onClick={onAdd} title={`${addLabel} ${title.toLowerCase().replace(/s$/, '')}`}>
            <AddIcon className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
    <div className="wb-list__rows">
      {rows.length === 0 && <p className="wb-list__empty">{emptyHint}</p>}
      {rows.map((row) => (
        <button key={row.id} type="button" className={`wb-row ${row.id === selectedId ? 'wb-row--active' : ''}`} onClick={() => onSelect(row.id)}>
          <span className="wb-row__dot" style={{ background: row.color || 'var(--app-accent)' }} />
          <span className="wb-row__text">
            <span className="wb-row__name">{row.name || 'Untitled'}</span>
            {row.meta && <span className="wb-row__meta">{row.meta}</span>}
          </span>
        </button>
      ))}
    </div>
    <button type="button" className="wb-list__browse" onClick={onBrowse}>
      <SparklesIcon className="w-3.5 h-3.5" />
      Browse presets
    </button>
  </aside>
);

const DetailHeader: React.FC<{ name: string; placeholder: string; onName: (value: string) => void; onDelete: () => void; badge?: string; color?: string; onColor?: (value: string) => void }> = ({ name, placeholder, onName, onDelete, badge, color, onColor }) => (
  <div className="wb-detail__head">
    {onColor && (
      <label className="wb-swatch" title="Colour" style={{ background: color || 'var(--app-accent)' }}>
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(color || '') ? color : '#7c8cff'} onChange={(event) => onColor(event.target.value)} />
      </label>
    )}
    <input className="wb-detail__name" value={name} onChange={(event) => onName(event.target.value)} placeholder={placeholder} />
    {badge && <span className="wb-badge">{badge}</span>}
    <button type="button" className="wb-icon-btn wb-icon-btn--danger" onClick={onDelete} title="Delete">
      <TrashIcon className="w-4 h-4" />
    </button>
  </div>
);

const EmptyDetail: React.FC<{ title: string; hint: string; action?: React.ReactNode }> = ({ title, hint, action }) => (
  <EmptyState title={title} text={hint}>{action}</EmptyState>
);

type SheetItem = { id: string; name: string; subtitle: string; meta?: string; color?: string; gradient?: string; tags?: string[]; group?: string; added?: boolean };

const REGION_GROUP_ORDER = ['City', 'Kingdom', 'Wildlands', 'Sea', 'Landmark', 'Route', 'Continent'];

const PresetSheet: React.FC<{
  title: string;
  description: string;
  items: SheetItem[];
  onPick: (id: string) => void;
  onClose: () => void;
  pickLabel?: string;
  large?: boolean;
  /** Order of the group tabs; groups not listed follow in the order they appear. */
  groupOrder?: readonly string[];
}> = ({ title, description, items, onPick, onClose, pickLabel = 'Add', large = false, groupOrder = [] }) => {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    const handler = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);
  const normalized = query.trim().toLowerCase();
  const present = new Set(items.map((item) => item.group).filter((value): value is string => Boolean(value)));
  const groups = [...groupOrder.filter((value) => present.has(value)), ...Array.from(present).filter((value) => !groupOrder.includes(value))];
  const inGroup = group ? items.filter((item) => item.group === group) : items;
  const filtered = normalized
    ? inGroup.filter((item) => [item.name, item.subtitle, item.meta, ...(item.tags || [])].filter(Boolean).join(' ').toLowerCase().includes(normalized))
    : inGroup;
  return (
    <div className="wb-overlay" onClick={onClose}>
      <div className="wb-sheet-modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={title}>
        <div className="wb-sheet-modal__head">
          <div>
            <h3>{title}</h3>
            <p>{description}</p>
          </div>
          <button type="button" className="wb-icon-btn" onClick={onClose} title="Close (Esc)"><XIcon className="w-4 h-4" /></button>
        </div>
        <div className="wb-search">
          <SearchIcon className="w-4 h-4" />
          <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search presets" />
        </div>
        {groups.length > 1 && (
          <div className="wb-picker__tabs wb-preset-tabs" role="tablist" aria-label="Groups">
            <button type="button" role="tab" aria-selected={group === ''} className={`wb-picker__tab ${group === '' ? 'wb-picker__tab--on' : ''}`} onClick={() => setGroup('')}>{`All ${items.length}`}</button>
            {groups.map((name) => (
              <button key={name} type="button" role="tab" aria-selected={group === name} className={`wb-picker__tab ${group === name ? 'wb-picker__tab--on' : ''}`} onClick={() => setGroup(name)}>
                {name}<small>{items.filter((item) => item.group === name).length}</small>
              </button>
            ))}
          </div>
        )}
        <div className={`wb-preset-grid ${large ? 'wb-preset-grid--large' : ''}`}>
          {filtered.length === 0 && <p className="wb-list__empty">Nothing matches that search.</p>}
          {filtered.map((item) => (
            <button key={item.id} type="button" className="wb-preset" onClick={() => onPick(item.id)}>
              {item.gradient ? (
                <span className="wb-preset__art" style={{ background: item.gradient }} />
              ) : (
                <span className="wb-preset__dot" style={{ background: item.color || 'var(--app-accent)' }} />
              )}
              <span className="wb-preset__text">
                <span className="wb-preset__name">{item.name}</span>
                <span className="wb-preset__sub">{item.subtitle}</span>
                {item.meta && <span className="wb-preset__meta">{item.meta}</span>}
              </span>
              {item.added && <span className="wb-preset__added">Added</span>}
              <span className="wb-preset__cta">{pickLabel}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

const TemplateCard: React.FC<{ template: WorldTemplate; onPick: () => void; active?: boolean }> = ({ template, onPick, active }) => (
  <button type="button" className={`wb-template ${active ? 'wb-template--active' : ''}`} onClick={onPick}>
    <span className="wb-template__art" style={{ background: template.gradient }} />
    <span className="wb-template__body">
      <span className="wb-template__name">{template.name}</span>
      <span className="wb-template__tag">{template.tagline}</span>
      <span className="wb-template__meta">{template.regions.length} regions · {template.factions.length} factions · {template.environments.length} places</span>
    </span>
  </button>
);

/* ─── Main panel ─── */

export const ProjectWorldbuildingPanel: React.FC<ProjectWorldbuildingPanelProps> = ({
  value,
  onChange,
  onBack,
  backLabel,
  onNext,
  nextLabel,
  onOpenConcept,
  conceptLabel,
  scriptReady,
  conceptCount,
  onSuggestLore,
  lookTools,
}) => {
  const world = useMemo(() => value ?? createDefaultWorldbuildingState(), [value]);
  // The world as of the latest render, for handlers that wait on a question before they write.
  const worldRef = useRef(world);
  worldRef.current = world;
  const [section, setSectionState] = useState<SectionId>(() => {
    if (typeof window === 'undefined') return 'overview';
    const saved = window.localStorage?.getItem(SECTION_KEY) as SectionId | null;
    return saved && SECTIONS.some((entry) => entry.id === saved) ? saved : 'overview';
  });
  const setSection = (id: SectionId) => {
    setSectionState(id);
    try { window.localStorage?.setItem(SECTION_KEY, id); } catch { /* ignore */ }
  };
  const [sheet, setSheet] = useState<SheetId>(null);
  const [selectedRegionId, setSelectedRegionId] = useState('');
  const [selectedFactionId, setSelectedFactionId] = useState('');
  const [selectedEnvironmentId, setSelectedEnvironmentId] = useState('');
  const [draggingRegionId, setDraggingRegionId] = useState<string | null>(null);
  const [openTermIds, setOpenTermIds] = useState<string[]>([]);
  const [guideCategory, setGuideCategory] = useState<WorldbuildingGlossaryCategory>('title');
  const [loreSuggest, setLoreSuggest] = useState<LoreSuggestState>({ status: 'idle', items: [], picked: [] });
  const [lookDraft, setLookDraft] = useState<WorldbuildingCustomLook | null>(null);
  const [lookKeep, setLookKeep] = useState(false);
  const [lookConfirmDelete, setLookConfirmDelete] = useState(false);
  const [lookNotice, setLookNotice] = useState('');
  const [lookLibrary, setLookLibrary] = useState<WorldbuildingCustomLook[]>(() => (typeof window === 'undefined' ? [] : loadLookLibrary()));
  const mapRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [heroCategory, setHeroCategory] = useState('');
  const [lookGroup, setLookGroup] = useState('');
  const [lookQuery, setLookQuery] = useState('');
  const [customChips, setCustomChips] = useState<CustomChipStore>(() => (typeof window === 'undefined' ? emptyCustomChipStore() : loadCustomChipStore()));
  const changeCustomChips = (row: WorldChipRowId, next: string[]) => {
    setCustomChips((prev) => { const store = { ...prev, [row]: next }; saveCustomChipStore(store); return store; });
  };
  // Desktop app: line the browser copy of the Library up with its file once.
  useEffect(() => {
    let cancelled = false;
    void syncLookLibraryWithFile(loadLookLibrary()).then((restored) => { if (restored && !cancelled) setLookLibrary(restored); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (selectedRegionId && world.mapRegions.some((item) => item.id === selectedRegionId)) return;
    setSelectedRegionId(world.mapRegions[0]?.id || '');
  }, [selectedRegionId, world.mapRegions]);
  useEffect(() => {
    if (selectedFactionId && world.factions.some((item) => item.id === selectedFactionId)) return;
    setSelectedFactionId(world.factions[0]?.id || '');
  }, [selectedFactionId, world.factions]);
  useEffect(() => {
    if (selectedEnvironmentId && world.environments.some((item) => item.id === selectedEnvironmentId)) return;
    setSelectedEnvironmentId(world.environments[0]?.id || '');
  }, [selectedEnvironmentId, world.environments]);

  const updateWorld = (updates: Partial<WorldbuildingState>) => onChange({ ...world, ...updates });
  const updateRegion = (id: string, updates: Partial<WorldbuildingMapRegion>) =>
    updateWorld({ mapRegions: world.mapRegions.map((item) => (item.id === id ? { ...item, ...updates } : item)) });
  const updateFaction = (id: string, updates: Partial<WorldbuildingFaction>) =>
    updateWorld({ factions: world.factions.map((item) => (item.id === id ? { ...item, ...updates } : item)) });
  const updateEnvironment = (id: string, updates: Partial<WorldbuildingEnvironment>) =>
    updateWorld({ environments: world.environments.map((item) => (item.id === id ? { ...item, ...updates } : item)) });
  const updateGlossary = (id: string, updates: Partial<WorldbuildingGlossaryEntry>) =>
    updateWorld({ glossary: world.glossary.map((item) => (item.id === id ? { ...item, ...updates } : item)) });

  const selectedRegion = world.mapRegions.find((item) => item.id === selectedRegionId) || null;
  const selectedFaction = world.factions.find((item) => item.id === selectedFactionId) || null;
  const selectedEnvironment = world.environments.find((item) => item.id === selectedEnvironmentId) || null;
  const regionName = (id?: string) => world.mapRegions.find((item) => item.id === id)?.name || '';
  const activeTemplate = WORLD_TEMPLATES.find((template) => template.id === world.templateId) || null;
  const customLooks = world.customLooks || [];
  // Selected looks in the order they were picked: built-in presets and the project's own looks.
  const lookStyles = (world.lookStyleIds || []).flatMap((id) => {
    const own = customLooks.find((look) => look.id === id);
    if (own) return [{ id, label: own.label, prompt: own.prompt, image: own.imageUrl || '', custom: true }];
    const preset = STYLE_PRESETS.find((style) => style.id === id);
    return preset ? [{ id, label: preset.label, prompt: preset.prompt, image: preset.image, custom: false }] : [];
  });
  // Looks the project lists that this version does not have (for example from a newer version of the editor): they are skipped when images are made.
  const missingLookIds = unknownLookIds(world.lookStyleIds, [...customLooks.map((look) => look.id), ...STYLE_PRESETS.map((style) => style.id)]);
  const worldEmpty = isWorldEmpty(world);

  const readiness = [
    { id: 'overview' as SectionId, label: 'Universe core', detail: world.universeName || world.coreConflict ? (world.universeName || 'Conflict defined') : 'Name the world or its conflict', ready: Boolean(world.universeName.trim() || world.coreConflict.trim()) },
    { id: 'map' as SectionId, label: 'Map regions', detail: world.mapRegions.length ? `${world.mapRegions.length} placed` : 'Add at least one region', ready: world.mapRegions.length > 0 },
    { id: 'factions' as SectionId, label: 'Factions', detail: world.factions.length ? `${world.factions.length} defined` : 'Who wants what', ready: world.factions.length > 0 },
    { id: 'places' as SectionId, label: 'Places', detail: world.environments.length ? `${world.environments.length} ready` : 'Reusable locations for scenes', ready: world.environments.length > 0 },
  ];
  const readyCount = readiness.filter((item) => item.ready).length;

  /* ── add / remove ── */
  const addRegion = (kind?: WorldbuildingMapRegionKind) => {
    const next = createWorldbuildingRegion();
    if (kind) { next.kind = kind; next.name = `New ${kindLabel(kind)}`; }
    next.x = clampPercent(20 + Math.random() * 60);
    next.y = clampPercent(20 + Math.random() * 60);
    updateWorld({ mapRegions: [...world.mapRegions, next] });
    setSelectedRegionId(next.id);
  };
  const removeRegion = async (region: WorldbuildingMapRegion) => {
    if (!(await confirmAction(`Delete "${region.name}"?`, { confirmLabel: 'Delete region', danger: true }))) return;
    const latest = worldRef.current;
    onChange({
      ...latest,
      mapRegions: latest.mapRegions.filter((item) => item.id !== region.id),
      factions: latest.factions.map((item) => ({ ...item, baseRegionId: item.baseRegionId === region.id ? '' : item.baseRegionId })),
      environments: latest.environments.map((item) => ({ ...item, linkedRegionId: item.linkedRegionId === region.id ? '' : item.linkedRegionId })),
    });
  };
  const addFaction = () => {
    const next = createWorldbuildingFaction();
    updateWorld({ factions: [...world.factions, next] });
    setSelectedFactionId(next.id);
  };
  const removeFaction = async (faction: WorldbuildingFaction) => {
    if (!(await confirmAction(`Delete "${faction.name}"?`, { confirmLabel: 'Delete faction', danger: true }))) return;
    const latest = worldRef.current;
    onChange({
      ...latest,
      factions: latest.factions.filter((item) => item.id !== faction.id),
      mapRegions: latest.mapRegions.map((item) => ({ ...item, factionIds: item.factionIds.filter((id) => id !== faction.id) })),
    });
  };
  const addEnvironment = () => {
    const next = createWorldbuildingEnvironment();
    updateWorld({ environments: [...world.environments, next] });
    setSelectedEnvironmentId(next.id);
  };
  const removeEnvironment = async (environment: WorldbuildingEnvironment) => {
    if (!(await confirmAction(`Delete "${environment.name}"?`, { confirmLabel: 'Delete place', danger: true }))) return;
    const latest = worldRef.current;
    onChange({ ...latest, environments: latest.environments.filter((item) => item.id !== environment.id) });
  };
  const addGlossary = (seed?: LoreSuggestion) => {
    const next: WorldbuildingGlossaryEntry = { ...createWorldbuildingGlossaryEntry(), term: '', ...(seed || {}) };
    if (!seed) next.category = guideCategory;
    updateWorld({ glossary: [...world.glossary, next] });
    setOpenTermIds((prev) => [...prev, next.id]);
  };
  const toggleTerm = (id: string) => setOpenTermIds((prev) => (prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id]));

  const runLoreSuggest = async () => {
    if (!onSuggestLore || loreSuggest.status === 'loading') return;
    setLoreSuggest({ status: 'loading', items: [], picked: [] });
    try {
      const known = new Set(world.glossary.map((entry) => entry.term.trim().toLowerCase()));
      const items = (await onSuggestLore()).filter((item) => !known.has(item.term.trim().toLowerCase()));
      setLoreSuggest(items.length
        ? { status: 'ready', items, picked: items.map((_, index) => index) }
        : { status: 'error', items: [], picked: [], message: 'The model found no new terms in the script.' });
    } catch (error) {
      setLoreSuggest({ status: 'error', items: [], picked: [], message: error instanceof Error ? error.message : String(error) });
    }
  };
  const addSuggestedLore = () => {
    const known = new Set(world.glossary.map((entry) => entry.term.trim().toLowerCase()));
    const fresh = loreSuggest.items
      .filter((item, index) => loreSuggest.picked.includes(index) && !known.has(item.term.trim().toLowerCase()))
      .map((item) => ({ ...createWorldbuildingGlossaryEntry(), ...item }));
    if (fresh.length) updateWorld({ glossary: [...world.glossary, ...fresh] });
    setLoreSuggest({ status: 'idle', items: [], picked: [] });
  };

  /* ── custom looks ── */
  const openLookEditor = (look: WorldbuildingCustomLook) => {
    setLookDraft(look);
    setLookKeep(lookLibrary.some((entry) => entry.id === look.id));
    setLookConfirmDelete(false);
    setLookNotice('');
  };
  const saveLookDraft = () => {
    if (!lookDraft) return;
    const label = lookDraft.label.trim();
    const prompt = lookDraft.prompt.trim();
    if (!label || !prompt) { setLookNotice('A look needs a name and style text.'); return; }
    if (customLooks.some((look) => look.id !== lookDraft.id && look.label.trim().toLowerCase() === label.toLowerCase())) { setLookNotice('This project already has a look with that name.'); return; }
    const look: WorldbuildingCustomLook = { id: lookDraft.id, label, prompt };
    if (lookDraft.avoid?.trim()) look.avoid = lookDraft.avoid.trim();
    if (lookDraft.imageUrl) look.imageUrl = lookDraft.imageUrl;
    const isNew = !customLooks.some((entry) => entry.id === look.id);
    const selected = world.lookStyleIds || [];
    updateWorld({
      customLooks: isNew ? [...customLooks, look] : customLooks.map((entry) => (entry.id === look.id ? look : entry)),
      // A new look is selected straight away when there is room.
      lookStyleIds: isNew && selected.length < MAX_LOOK_STYLES ? [...selected, look.id] : selected,
    });
    const inLibrary = lookLibrary.some((entry) => entry.id === look.id);
    if (lookKeep || inLibrary) {
      const nextLibrary = lookKeep
        ? (inLibrary ? lookLibrary.map((entry) => (entry.id === look.id ? look : entry)) : [...lookLibrary, look])
        : lookLibrary.filter((entry) => entry.id !== look.id);
      if (saveLookLibrary(nextLibrary)) setLookLibrary(nextLibrary);
      else { setLookNotice('Saved in this project, but the Library is full on this device. Remove a look you added or use a smaller thumbnail.'); setLookDraft(look); return; }
    }
    setLookDraft(null);
    setLookNotice('');
  };
  const [comparing, setComparing] = useState(false);
  const [reading, setReading] = useState(false);
  const [lookToolNotice, setLookToolNotice] = useState('');
  /** The look of a picture opens as a draft: the user reads it, changes it and saves it. */
  const readLook = async (file?: File) => {
    if (!file || !lookTools || reading) return;
    setReading(true);
    setLookToolNotice('');
    try {
      const picture = await readThumbnail(file, 1024);
      const [head, base64] = picture.split(',');
      const look = await lookTools.read({ base64, mimeType: /^data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg' });
      openLookEditor({ id: newCustomLookId(), ...look, imageUrl: await readThumbnail(file) });
    } catch (error) {
      setLookToolNotice(`The look could not be read: ${error instanceof Error ? error.message : String(error)}`);
    } finally { setReading(false); }
  };
  const lockLook = async (look: LookOption, url: string) => {
    updateWorld({ lookStyleIds: [look.id] });
    setComparing(false);
    try {
      await lookTools?.keepPicture(url, look.label);
      setLookToolNotice(`${look.label} is now the look of this project, and its picture is the style frame.`);
    } catch (error) {
      setLookToolNotice(`${look.label} is now the look of this project, but its picture could not be saved: ${error instanceof Error ? error.message : String(error)}`);
    }
  };
  const deleteLook = (id: string) => {
    updateWorld({
      customLooks: customLooks.filter((look) => look.id !== id),
      lookStyleIds: (world.lookStyleIds || []).filter((entry) => entry !== id),
    });
    setLookDraft(null);
    setLookConfirmDelete(false);
  };
  const addLibraryLook = (look: WorldbuildingCustomLook) => {
    if (customLooks.some((entry) => entry.id === look.id)) return;
    const selected = world.lookStyleIds || [];
    updateWorld({ customLooks: [...customLooks, look], lookStyleIds: selected.length < MAX_LOOK_STYLES ? [...selected, look.id] : selected });
  };
  const removeLibraryLook = (id: string) => {
    const nextLibrary = lookLibrary.filter((entry) => entry.id !== id);
    if (saveLookLibrary(nextLibrary)) setLookLibrary(nextLibrary);
  };
  const pickLookImage = async (file: File | undefined) => {
    if (!file || !lookDraft) return;
    try {
      const imageUrl = await readThumbnail(file);
      setLookDraft((prev) => (prev ? { ...prev, imageUrl } : prev));
      setLookNotice('');
    } catch (error) {
      setLookNotice(error instanceof Error ? error.message : String(error));
    }
  };

  const applyTemplate = async (template: WorldTemplate) => {
    if (!worldEmpty && !(await confirmAction(`Replace the current world with "${template.name}"? Existing regions, factions and places will be removed.`, { confirmLabel: 'Replace world', danger: true }))) return;
    onChange(buildWorldFromTemplate(template));
    setSheet(null);
    setSection('overview');
  };
  const clearWorld = async () => {
    if (!(await confirmAction('Clear the whole world? This removes every region, faction, place and term.', { confirmLabel: 'Clear world', danger: true }))) return;
    onChange(createDefaultWorldbuildingState());
  };

  const pickPreset = (id: string) => {
    if (sheet === 'regions') {
      const preset = WORLD_REGION_PRESETS.find((item) => item.id === id);
      if (preset) { const next = regionFromPreset(preset); updateWorld({ mapRegions: [...world.mapRegions, next] }); setSelectedRegionId(next.id); }
    } else if (sheet === 'factions') {
      const preset = WORLD_FACTION_PRESETS.find((item) => item.id === id);
      if (preset) { const next = factionFromPreset(preset); updateWorld({ factions: [...world.factions, next] }); setSelectedFactionId(next.id); }
    } else if (sheet === 'places') {
      const preset = WORLD_ENVIRONMENT_PRESETS.find((item) => item.id === id);
      if (preset) { const next = environmentFromPreset(preset); updateWorld({ environments: [...world.environments, next] }); setSelectedEnvironmentId(next.id); }
    } else if (sheet === 'lore') {
      const pack = WORLD_GLOSSARY_PACKS.find((item) => item.id === id);
      if (pack) {
        const existing = new Set(world.glossary.map((entry) => entry.term.toLowerCase()));
        const fresh = glossaryFromPack(pack).filter((entry) => !existing.has(entry.term.toLowerCase()));
        updateWorld({ glossary: [...world.glossary, ...fresh] });
      }
    } else if (sheet === 'templates') {
      const template = WORLD_TEMPLATES.find((item) => item.id === id);
      if (template) void applyTemplate(template);
      return;
    }
    setSheet(null);
  };

  // The styles of the Script Generator's Library, offered on the Look page as one more group (APP-246). They are read when the page opens.
  const [libraryStyles, setLibraryStyles] = useState<VisualStyle[]>([]);
  const [styleVariations, setStyleVariations] = useState<StyleVariation[]>([]);
  /** The Library style whose variations are shown under the group (its Library id), '' for none. */
  const [variationsOf, setVariationsOf] = useState('');
  useEffect(() => {
    let on = true;
    void loadLibraryLookSource().then((source) => {
      if (!on) return;
      setLibraryStyles(source.styles);
      setStyleVariations(source.variations);
    });
    return () => { on = false; };
  }, []);
  /** Picking a Library style or one of its variations copies it into the project as a look of its own; picking it again selects or clears the copy. */
  const pickLibraryStyle = (style: VisualStyle) => pickLibraryLook(lookFromStyle(style));
  const pickLibraryLook = (look: LibraryLook) => {
    const selected = world.lookStyleIds || [];
    if (customLooks.some((entry) => entry.id === look.id)) { toggleLookStyle(look.id); return; }
    if (selected.length >= MAX_LOOK_STYLES) return;
    updateWorld({ customLooks: [...customLooks, look], lookStyleIds: [...selected, look.id] });
  };

  const toggleLookStyle = (id: string) => {
    const current = world.lookStyleIds || [];
    if (current.includes(id)) { updateWorld({ lookStyleIds: current.filter((entry) => entry !== id) }); return; }
    if (current.length >= MAX_LOOK_STYLES) return;
    updateWorld({ lookStyleIds: [...current, id] });
  };

  /* ── map interaction ── */
  const positionFromPointer = (event: React.PointerEvent | React.MouseEvent) => {
    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return null;
    return { x: clampPercent(((event.clientX - rect.left) / rect.width) * 100), y: clampPercent(((event.clientY - rect.top) / rect.height) * 100) };
  };
  const handleMapPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRegionId) return;
    const position = positionFromPointer(event);
    if (position) updateRegion(draggingRegionId, position);
  };
  const handleMapDoubleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const position = positionFromPointer(event);
    if (!position) return;
    const next = createWorldbuildingRegion();
    next.x = position.x; next.y = position.y;
    updateWorld({ mapRegions: [...world.mapRegions, next] });
    setSelectedRegionId(next.id);
  };

  const sheetItems: SheetItem[] = sheet === 'templates'
    ? WORLD_TEMPLATES.map((template) => ({ id: template.id, name: template.name, subtitle: template.tagline, meta: `${template.regions.length} regions · ${template.factions.length} factions · ${template.environments.length} places`, gradient: template.gradient, tags: [template.core.genre, template.core.tone], group: template.category, added: world.templateId === template.id }))
    : sheet === 'regions'
      ? WORLD_REGION_PRESETS.map((preset) => ({ id: preset.id, name: preset.name, subtitle: preset.summary, meta: `${kindLabel(preset.kind)} · ${preset.climate}`, color: preset.color, tags: preset.tags, group: kindLabel(preset.kind), added: world.mapRegions.some((region) => region.name.trim().toLowerCase() === preset.name.toLowerCase()) }))
      : sheet === 'factions'
        ? WORLD_FACTION_PRESETS.map((preset) => ({ id: preset.id, name: preset.name, subtitle: preset.agenda, meta: `${preset.archetype} · ${preset.influence}`, color: preset.color, tags: preset.tags, group: preset.group, added: world.factions.some((faction) => faction.name.trim().toLowerCase() === preset.name.toLowerCase()) }))
        : sheet === 'places'
          ? WORLD_ENVIRONMENT_PRESETS.map((preset) => ({ id: preset.id, name: preset.name, subtitle: preset.description, meta: `${containerLabel(preset.containerType)} · ${preset.mood}`, tags: preset.tags, group: preset.group, added: world.environments.some((environment) => environment.name.trim().toLowerCase() === preset.name.toLowerCase()) }))
          : sheet === 'lore'
            ? WORLD_GLOSSARY_PACKS.map((pack) => ({ id: pack.id, name: pack.name, subtitle: pack.description, meta: `${pack.entries.length} terms · ${pack.entries.map((entry) => entry.term).join(', ')}` }))
            : [];
  const sheetMeta: Record<Exclude<SheetId, null>, { title: string; description: string; pickLabel: string }> = {
    templates: { title: 'World templates', description: 'Start from a complete universe with regions, factions, places and lore. You can change everything afterwards.', pickLabel: 'Use' },
    regions: { title: 'Region presets', description: 'Drop a ready-made region onto the map, then rename and move it.', pickLabel: 'Add' },
    factions: { title: 'Faction archetypes', description: 'Power blocks with an agenda and a belief. Rename them to fit your story.', pickLabel: 'Add' },
    places: { title: 'Place presets', description: 'Reusable locations for scenes and set design.', pickLabel: 'Add' },
    lore: { title: 'Lore starter packs', description: 'Add a handful of terms at once. Terms you already have are skipped.', pickLabel: 'Add pack' },
  };

  const regionAddMenu = (
    <details className="wb-menu">
      <summary className="wb-icon-btn" title="Add region"><AddIcon className="w-4 h-4" /></summary>
      <div className="wb-menu__panel">
        {WORLD_REGION_KIND_OPTIONS.map((option) => (
          <button key={option.value} type="button" className="wb-menu__item" onClick={(event) => { (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); addRegion(option.value); }}>
            {option.label}
          </button>
        ))}
        <div className="wb-menu__sep" />
        <button type="button" className="wb-menu__item" onClick={(event) => { (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); setSheet('regions'); }}>
          From preset…
        </button>
      </div>
    </details>
  );

  /* ── sections ── */

  const renderOverview = () => (
    <>
      {worldEmpty && (
        <section className="wb-hero">
          <div className="wb-hero__text">
            <h3>Start with a world</h3>
            <p>Pick a template to get a universe, a map, factions, places and lore in one step, or begin with a blank universe below. Everything stays editable.</p>
          </div>
          <div className="wb-picker__tabs wb-preset-tabs" role="tablist" aria-label="Template categories">
            <button type="button" role="tab" aria-selected={heroCategory === ''} className={`wb-picker__tab ${heroCategory === '' ? 'wb-picker__tab--on' : ''}`} onClick={() => setHeroCategory('')}>{`All ${WORLD_TEMPLATES.length}`}</button>
            {WORLD_TEMPLATE_CATEGORIES.map((category) => (
              <button key={category} type="button" role="tab" aria-selected={heroCategory === category} className={`wb-picker__tab ${heroCategory === category ? 'wb-picker__tab--on' : ''}`} onClick={() => setHeroCategory(category)}>
                {category}<small>{WORLD_TEMPLATES.filter((template) => template.category === category).length}</small>
              </button>
            ))}
          </div>
          <div className="wb-template-grid">
            <button type="button" className="wb-template wb-template--blank" onClick={() => { nameInputRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); nameInputRef.current?.focus(); }}>
              <span className="wb-template__body">
                <span className="wb-template__name">Blank world</span>
                <span className="wb-template__tag">Start empty and fill in the universe yourself</span>
                <span className="wb-template__meta">0 regions · 0 factions · 0 places</span>
              </span>
            </button>
            {WORLD_TEMPLATES.filter((template) => !heroCategory || template.category === heroCategory).map((template) => (
              <TemplateCard key={template.id} template={template} onPick={() => { void applyTemplate(template); }} />
            ))}
          </div>
        </section>
      )}
      <div className="wb-grid wb-grid--overview">
        <section className="wb-sheet">
          <div className="wb-sheet__head">
            <h3>Universe</h3>
            <p>The facts every other page refers to.</p>
          </div>
          <Field label="Name">
            <input ref={nameInputRef} className="wb-input wb-input--large" value={world.universeName} onChange={(event) => updateWorld({ universeName: event.target.value })} placeholder="Name your world" />
          </Field>
          <div className="wb-two">
            <Field label="Genre">
              <input className="wb-input" value={world.genre} onChange={(event) => updateWorld({ genre: event.target.value })} placeholder="Dark fantasy, mythic adventure" />
              <WorldChipPicker row="genre" value={world.genre || ''} onToggle={(chip) => updateWorld({ genre: toggleListValue(world.genre || '', chip) })} custom={customChips.genre} onCustomChange={(next) => changeCustomChips('genre', next)} />
            </Field>
            <Field label="Tone">
              <input className="wb-input" value={world.tone} onChange={(event) => updateWorld({ tone: event.target.value })} placeholder="Melancholic, epic, dangerous" />
              <WorldChipPicker row="tone" value={world.tone || ''} onToggle={(chip) => updateWorld({ tone: toggleListValue(world.tone || '', chip) })} custom={customChips.tone} onCustomChange={(next) => changeCustomChips('tone', next)} />
            </Field>
          </div>
          <Field label="Story blend" hint="How the story is built">
            <input className="wb-input" value={world.subGenre || ''} onChange={(event) => updateWorld({ subGenre: event.target.value })} placeholder="Political intrigue, slow-burn mystery" />
            <WorldChipPicker row="blend" value={world.subGenre || ''} onToggle={(chip) => updateWorld({ subGenre: toggleListValue(world.subGenre || '', chip) })} custom={customChips.blend} onCustomChange={(next) => changeCustomChips('blend', next)} />
          </Field>
          <div className="wb-two">
            <Field label="Era">
              <input className="wb-input" value={world.era} onChange={(event) => updateWorld({ era: event.target.value })} placeholder="Fifth age after the eclipse war" />
              <WorldChipPicker row="era" value={world.era || ''} onToggle={(chip) => updateWorld({ era: toggleListValue(world.era || '', chip) })} custom={customChips.era} onCustomChange={(next) => changeCustomChips('era', next)} />
            </Field>
            <Field label="Technology">
              <input className="wb-input" value={world.technologyLevel} onChange={(event) => updateWorld({ technologyLevel: event.target.value })} placeholder="Pre-industrial, arcane machinery…" />
              <WorldChipPicker row="technology" value={world.technologyLevel || ''} onToggle={(chip) => updateWorld({ technologyLevel: toggleListValue(world.technologyLevel || '', chip) })} custom={customChips.technology} onCustomChange={(next) => changeCustomChips('technology', next)} />
            </Field>
          </div>
          <Field label="Core conflict" hint="The power struggle or threat the story turns on">
            <textarea className="wb-textarea" value={world.coreConflict} onChange={(event) => updateWorld({ coreConflict: event.target.value })} placeholder="What is the major power struggle or existential threat?" />
          </Field>
          <details className="wb-more" open={Boolean(world.magicSystem || world.rules || world.history)}>
            <summary>World rules, magic and history</summary>
            <div className="wb-more__body">
              <Field label="Magic or power logic" hint="Costs, limits, taboos">
                <textarea className="wb-textarea wb-textarea--short" value={world.magicSystem} onChange={(event) => updateWorld({ magicSystem: event.target.value })} placeholder="Costs, limits, rituals, forbidden usage…" />
                <WorldChipPicker row="magic" value={world.magicSystem || ''} onToggle={(chip) => updateWorld({ magicSystem: toggleListValue(world.magicSystem || '', chip) })} custom={customChips.magic} onCustomChange={(next) => changeCustomChips('magic', next)} />
              </Field>
              <div className="wb-two">
                <Field label="Rules of the world">
                  <textarea className="wb-textarea wb-textarea--short" value={world.rules} onChange={(event) => updateWorld({ rules: event.target.value })} placeholder="Social rules, taboos, travel limits…" />
                </Field>
                <Field label="History snapshot">
                  <textarea className="wb-textarea wb-textarea--short" value={world.history} onChange={(event) => updateWorld({ history: event.target.value })} placeholder="Key wars, cataclysms, dynasties…" />
                </Field>
              </div>
            </div>
          </details>
        </section>

        <aside className="wb-stack">
          <section className="wb-sheet wb-sheet--tight">
            <div className="wb-sheet__head wb-sheet__head--row">
              <h3>Readiness</h3>
              <span className={`wb-pill ${readyCount === readiness.length ? 'wb-pill--ready' : ''}`}>{readyCount} of {readiness.length}</span>
            </div>
            <ul className="wb-checklist">
              {readiness.map((item) => (
                <li key={item.id}>
                  <button type="button" className={`wb-check ${item.ready ? 'wb-check--done' : ''}`} onClick={() => setSection(item.id)}>
                    <CheckCircleIcon className="w-4 h-4" />
                    <span className="wb-check__text">
                      <span className="wb-check__label">{item.label}</span>
                      <span className="wb-check__detail">{item.detail}</span>
                    </span>
                    <ChevronRightIcon className="w-3.5 h-3.5 wb-check__arrow" />
                  </button>
                </li>
              ))}
            </ul>
            <p className="wb-note">{scriptReady ? 'Script context is available for the concept phase.' : 'No script yet. The world still works on its own; add a script later for grounded prompts.'}</p>
          </section>

          <section className="wb-sheet wb-sheet--tight">
            <div className="wb-sheet__head wb-sheet__head--row">
              <h3>Template</h3>
              {activeTemplate && <span className="wb-badge">{activeTemplate.name}</span>}
            </div>
            <p className="wb-note">{activeTemplate ? 'Seeded from a template. Everything above has been yours to change since.' : 'Not using a template. You can still pull one in and keep editing.'}</p>
            <div className="wb-actions">
              <button type="button" className="wb-btn" onClick={() => setSheet('templates')}><SparklesIcon className="w-4 h-4" />Browse templates</button>
              {!worldEmpty && <button type="button" className="wb-btn wb-btn--quiet" onClick={() => { void clearWorld(); }}>Clear world</button>}
            </div>
          </section>

          <section className="wb-sheet wb-sheet--tight">
            <div className="wb-sheet__head"><h3>At a glance</h3></div>
            <dl className="wb-stats">
              <div><dt>Regions</dt><dd>{world.mapRegions.length}</dd></div>
              <div><dt>Factions</dt><dd>{world.factions.length}</dd></div>
              <div><dt>Places</dt><dd>{world.environments.length}</dd></div>
              <div><dt>Terms</dt><dd>{world.glossary.length}</dd></div>
              <div><dt>Look refs</dt><dd>{lookStyles.length}</dd></div>
              <div><dt>Concept refs</dt><dd>{conceptCount}</dd></div>
            </dl>
          </section>
        </aside>
      </div>
    </>
  );

  const renderMap = () => (
    <div className="wb-grid wb-grid--map">
      <MasterList
        title="Regions"
        rows={world.mapRegions.map((region) => ({ id: region.id, name: region.name, meta: kindLabel(region.kind), color: region.color }))}
        selectedId={selectedRegionId}
        onSelect={setSelectedRegionId}
        onAdd={() => addRegion()}
        onBrowse={() => setSheet('regions')}
        emptyHint="No regions yet. Add one, double-click the map, or browse presets."
        addMenu={regionAddMenu}
      />
      <div className="wb-map-column">
        <div
          ref={mapRef}
          className={`wb-map ${draggingRegionId ? 'wb-map--dragging' : ''}`}
          onPointerMove={handleMapPointerMove}
          onPointerUp={() => setDraggingRegionId(null)}
          onPointerLeave={() => setDraggingRegionId(null)}
          onDoubleClick={handleMapDoubleClick}
          onClick={(event) => { if (event.target === event.currentTarget) setSelectedRegionId(''); }}
        >
          {world.mapRegions.length === 0 && (
            <div className="wb-map__empty">
              <strong>An empty map</strong>
              <span>Double-click anywhere to place a region, or add one from the list.</span>
            </div>
          )}
          {world.mapRegions.map((region) => {
            const active = region.id === selectedRegionId;
            const owners = world.factions.filter((faction) => region.factionIds.includes(faction.id));
            return (
              <button
                key={region.id}
                type="button"
                className={`wb-marker wb-marker--${region.kind} ${active ? 'wb-marker--active' : ''}`}
                style={{ left: `${region.x}%`, top: `${region.y}%`, ['--marker-color' as string]: region.color || '#a78bfa' }}
                onPointerDown={(event) => { event.stopPropagation(); event.currentTarget.setPointerCapture?.(event.pointerId); setSelectedRegionId(region.id); setDraggingRegionId(region.id); }}
                onPointerUp={(event) => { event.currentTarget.releasePointerCapture?.(event.pointerId); setDraggingRegionId(null); }}
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
                title={`${region.name} · ${kindLabel(region.kind)}${owners.length ? ` · ${owners.map((faction) => faction.name).join(', ')}` : ''}`}
              >
                <span className="wb-marker__dot" />
                <span className="wb-marker__label">{region.name || 'Untitled'}</span>
                {owners.length > 0 && (
                  <span className="wb-marker__owners">
                    {owners.slice(0, 3).map((faction) => <i key={faction.id} style={{ background: faction.color }} />)}
                  </span>
                )}
              </button>
            );
          })}
          <div className="wb-map__hint">Drag markers to place them · double-click to add</div>
        </div>
        <details className="wb-more" open={Boolean(world.mapLegend)}>
          <summary>Map legend and travel rules</summary>
          <div className="wb-more__body">
            <textarea className="wb-textarea wb-textarea--short" value={world.mapLegend} onChange={(event) => updateWorld({ mapLegend: event.target.value })} placeholder="Roads, forbidden zones, portal routes, borders…" />
          </div>
        </details>
      </div>
      {selectedRegion ? (
        <div className="wb-detail">
          <DetailHeader name={selectedRegion.name} placeholder="Region name" onName={(name) => updateRegion(selectedRegion.id, { name })} onDelete={() => { void removeRegion(selectedRegion); }} color={selectedRegion.color} onColor={(color) => updateRegion(selectedRegion.id, { color })} />
          <div className="wb-two">
            <Field label="Kind">
              <select className="wb-select" value={selectedRegion.kind} onChange={(event) => updateRegion(selectedRegion.id, { kind: event.target.value as WorldbuildingMapRegionKind })}>
                {WORLD_REGION_KIND_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </Field>
            <Field label="Climate">
              <input className="wb-input" value={selectedRegion.climate} onChange={(event) => updateRegion(selectedRegion.id, { climate: event.target.value })} placeholder="Temperate, arid…" />
            </Field>
          </div>
          <Field label="Terrain">
            <input className="wb-input" value={selectedRegion.terrain} onChange={(event) => updateRegion(selectedRegion.id, { terrain: event.target.value })} placeholder="River delta, stone walls…" />
          </Field>
          <Field label="Why it matters">
            <textarea className="wb-textarea wb-textarea--short" value={selectedRegion.summary} onChange={(event) => updateRegion(selectedRegion.id, { summary: event.target.value })} placeholder="What makes this place important?" />
          </Field>
          <Field label="Controlled by">
            {world.factions.length === 0 ? (
              <button type="button" className="wb-link" onClick={() => setSection('factions')}>Add a faction to assign control</button>
            ) : (
              <div className="wb-chips">
                {world.factions.map((faction) => {
                  const active = selectedRegion.factionIds.includes(faction.id);
                  return (
                    <button key={faction.id} type="button" className={`wb-chip ${active ? 'wb-chip--on' : ''}`} style={active ? { ['--chip-color' as string]: faction.color } : undefined}
                      onClick={() => updateRegion(selectedRegion.id, { factionIds: active ? selectedRegion.factionIds.filter((id) => id !== faction.id) : [...selectedRegion.factionIds, faction.id] })}>
                      {faction.name}
                    </button>
                  );
                })}
              </div>
            )}
          </Field>
          <Field label="Notes">
            <textarea className="wb-textarea wb-textarea--short" value={selectedRegion.notes} onChange={(event) => updateRegion(selectedRegion.id, { notes: event.target.value })} placeholder="Legends, travel restrictions, visual motifs…" />
          </Field>
          <div className="wb-position">
            <span>Position</span>
            <label>X<input type="range" min={4} max={96} value={selectedRegion.x} onChange={(event) => updateRegion(selectedRegion.id, { x: clampPercent(Number(event.target.value)) })} /></label>
            <label>Y<input type="range" min={4} max={96} value={selectedRegion.y} onChange={(event) => updateRegion(selectedRegion.id, { y: clampPercent(Number(event.target.value)) })} /></label>
          </div>
        </div>
      ) : (
        <EmptyDetail title="No region selected" hint="Select a marker on the map or a row in the list to edit its lore and placement." action={<button type="button" className="wb-btn" onClick={() => setSheet('regions')}><SparklesIcon className="w-4 h-4" />Browse region presets</button>} />
      )}
    </div>
  );

  const renderFactions = () => (
    <div className="wb-grid wb-grid--split">
      <MasterList
        title="Factions"
        rows={world.factions.map((faction) => ({ id: faction.id, name: faction.name, meta: [faction.archetype, regionName(faction.baseRegionId)].filter(Boolean).join(' · '), color: faction.color }))}
        selectedId={selectedFactionId}
        onSelect={setSelectedFactionId}
        onAdd={addFaction}
        onBrowse={() => setSheet('factions')}
        emptyHint="No factions yet. Who holds power, and who wants it?"
      />
      {selectedFaction ? (
        <div className="wb-detail">
          <DetailHeader name={selectedFaction.name} placeholder="Faction name" onName={(name) => updateFaction(selectedFaction.id, { name })} onDelete={() => { void removeFaction(selectedFaction); }} color={selectedFaction.color} onColor={(color) => updateFaction(selectedFaction.id, { color })} />
          <div className="wb-two">
            <Field label="Archetype">
                <input className="wb-input" value={selectedFaction.archetype} onChange={(event) => updateFaction(selectedFaction.id, { archetype: event.target.value })} placeholder="Empire, cult, guild…" />
                <WorldChipPicker row="archetype" value={selectedFaction.archetype} onToggle={(chip) => updateFaction(selectedFaction.id, { archetype: selectedFaction.archetype.trim().toLowerCase() === chip.toLowerCase() ? '' : chip })} custom={customChips.archetype} onCustomChange={(next) => changeCustomChips('archetype', next)} />
              </Field>
            <Field label="Influence"><input className="wb-input" value={selectedFaction.influence} onChange={(event) => updateFaction(selectedFaction.id, { influence: event.target.value })} placeholder="Military, trade, occult…" /></Field>
          </div>
          <div className="wb-two">
            <Field label="Leader"><input className="wb-input" value={selectedFaction.leader} onChange={(event) => updateFaction(selectedFaction.id, { leader: event.target.value })} placeholder="Who speaks for them" /></Field>
            <Field label="Base region">
              <select className="wb-select" value={selectedFaction.baseRegionId || ''} onChange={(event) => updateFaction(selectedFaction.id, { baseRegionId: event.target.value })}>
                <option value="">No base region</option>
                {world.mapRegions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Agenda" hint="What they want right now"><textarea className="wb-textarea wb-textarea--short" value={selectedFaction.agenda} onChange={(event) => updateFaction(selectedFaction.id, { agenda: event.target.value })} placeholder="Strategic agenda and current objective…" /></Field>
          <Field label="Beliefs"><textarea className="wb-textarea wb-textarea--short" value={selectedFaction.beliefs} onChange={(event) => updateFaction(selectedFaction.id, { beliefs: event.target.value })} placeholder="Ideology, propaganda, what they tell their children…" /></Field>
          <div className="wb-two">
            <Field label="Allies"><input className="wb-input" value={selectedFaction.allies} onChange={(event) => updateFaction(selectedFaction.id, { allies: event.target.value })} placeholder="Allies and deals" /></Field>
            <Field label="Rivals"><input className="wb-input" value={selectedFaction.rivals} onChange={(event) => updateFaction(selectedFaction.id, { rivals: event.target.value })} placeholder="Rivals and enemies" /></Field>
          </div>
          <Field label="Visual identity" hint="Uniforms, sigils, rituals"><textarea className="wb-textarea wb-textarea--short" value={selectedFaction.notes} onChange={(event) => updateFaction(selectedFaction.id, { notes: event.target.value })} placeholder="Colours, uniforms, rituals, how they are recognised on screen…" /></Field>
        </div>
      ) : (
        <EmptyDetail title="No faction selected" hint="Add a faction or start from an archetype like an empire, a guild or a cult." action={<button type="button" className="wb-btn" onClick={() => setSheet('factions')}><SparklesIcon className="w-4 h-4" />Browse archetypes</button>} />
      )}
      <section className="wb-sheet wb-sheet--tight wb-grid__wide">
        <div className="wb-sheet__head"><h3>Balance of power</h3><p>One paragraph on who is winning and who is about to lose.</p></div>
        <textarea className="wb-textarea wb-textarea--short" value={world.factionsSummary} onChange={(event) => updateWorld({ factionsSummary: event.target.value })} placeholder="High-level balance of power across the universe…" />
      </section>
    </div>
  );

  const renderPlaces = () => (
    <div className="wb-grid wb-grid--split">
      <MasterList
        title="Places"
        rows={world.environments.map((environment) => ({ id: environment.id, name: environment.name, meta: [containerLabel(environment.containerType), regionName(environment.linkedRegionId)].filter(Boolean).join(' · '), color: world.mapRegions.find((region) => region.id === environment.linkedRegionId)?.color || 'var(--app-muted)' }))}
        selectedId={selectedEnvironmentId}
        onSelect={setSelectedEnvironmentId}
        onAdd={addEnvironment}
        onBrowse={() => setSheet('places')}
        emptyHint="No places yet. Reusable locations keep scenes and set design consistent."
      />
      {selectedEnvironment ? (
        <div className="wb-detail">
          <DetailHeader name={selectedEnvironment.name} placeholder="Place name" onName={(name) => updateEnvironment(selectedEnvironment.id, { name })} onDelete={() => { void removeEnvironment(selectedEnvironment); }} badge={containerLabel(selectedEnvironment.containerType)} />
          <div className="wb-two">
            <Field label="Type">
              <select className="wb-select" value={selectedEnvironment.containerType} onChange={(event) => updateEnvironment(selectedEnvironment.id, { containerType: event.target.value as WorldbuildingEnvironment['containerType'] })}>
                {WORLD_ENVIRONMENT_CONTAINER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </Field>
            <Field label="Region">
              <select className="wb-select" value={selectedEnvironment.linkedRegionId || ''} onChange={(event) => updateEnvironment(selectedEnvironment.id, { linkedRegionId: event.target.value })}>
                <option value="">Not on the map</option>
                {world.mapRegions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="wb-three">
            <Field label="Biome"><input className="wb-input" value={selectedEnvironment.biome} onChange={(event) => updateEnvironment(selectedEnvironment.id, { biome: event.target.value })} placeholder="Interior, coastal…" /></Field>
            <Field label="Mood"><input className="wb-input" value={selectedEnvironment.mood} onChange={(event) => updateEnvironment(selectedEnvironment.id, { mood: event.target.value })} placeholder="Hushed, electric…" /></Field>
            <Field label="Used for"><input className="wb-input" value={selectedEnvironment.purpose} onChange={(event) => updateEnvironment(selectedEnvironment.id, { purpose: event.target.value })} placeholder="Chases, deals, the climax" /></Field>
          </div>
          <Field label="What it feels like"><textarea className="wb-textarea wb-textarea--short" value={selectedEnvironment.description} onChange={(event) => updateEnvironment(selectedEnvironment.id, { description: event.target.value })} placeholder="Light, sound, smell, the first thing a character notices…" /></Field>
          <div className="wb-two">
            <Field label="Hazards"><textarea className="wb-textarea wb-textarea--short" value={selectedEnvironment.hazards} onChange={(event) => updateEnvironment(selectedEnvironment.id, { hazards: event.target.value })} placeholder="Enemies, instability, rules…" /></Field>
            <Field label="Resources"><textarea className="wb-textarea wb-textarea--short" value={selectedEnvironment.resources} onChange={(event) => updateEnvironment(selectedEnvironment.id, { resources: event.target.value })} placeholder="Relics, value, why people come here…" /></Field>
          </div>
          <Field label="Set design notes" hint="Recurring props, creatures, dressing"><textarea className="wb-textarea wb-textarea--short" value={selectedEnvironment.notes} onChange={(event) => updateEnvironment(selectedEnvironment.id, { notes: event.target.value })} placeholder="Props, creatures, colours, what must stay consistent between shots…" /></Field>
        </div>
      ) : (
        <EmptyDetail title="No place selected" hint="Add a place or pick a preset such as a throne hall, a night bazaar or an underground lab." action={<button type="button" className="wb-btn" onClick={() => setSheet('places')}><SparklesIcon className="w-4 h-4" />Browse place presets</button>} />
      )}
    </div>
  );

  const guide = getLoreCategoryGuide(guideCategory) || LORE_CATEGORIES[0];

  const renderLore = () => (
    <div className="wb-grid wb-grid--lore">
      <section className="wb-sheet">
        <div className="wb-sheet__head wb-sheet__head--row">
          <div>
            <h3>Lore terms <small>{world.glossary.length}</small></h3>
            <p>Every name the crew needs explained: ranks, places, relics, powers, customs, sayings. Pick a type, then open a term to add details and how it looks on screen.</p>
          </div>
          <div className="wb-actions">
            <button type="button" className="wb-btn wb-btn--quiet" onClick={() => setSheet('lore')}><SparklesIcon className="w-4 h-4" />Starter packs</button>
            <button type="button" className="wb-btn" onClick={() => addGlossary()}><AddIcon className="w-4 h-4" />Add term</button>
          </div>
        </div>
        {world.glossary.length === 0 ? (
          <p className="wb-list__empty">No terms yet. Add one and follow the guide on the right, or pull in a starter pack for ranks, magic, tech jargon, faith, travel or creatures.</p>
        ) : (
          <div className="wb-terms">
            {world.glossary.map((entry) => {
              const open = openTermIds.includes(entry.id);
              const gaps = loreEntryGaps(entry);
              const entryGuide = getLoreCategoryGuide(entry.category);
              const focusGuide = () => { if (entry.category) setGuideCategory(entry.category); };
              return (
                <div key={entry.id} className={`wb-term-card ${open ? 'wb-term-card--open' : ''}`}>
                  <div className="wb-term">
                    <input className="wb-input wb-term__name" value={entry.term} onFocus={focusGuide} onChange={(event) => updateGlossary(entry.id, { term: event.target.value })} placeholder="Term" aria-label="Term" />
                    <select
                      className="wb-select wb-term__type"
                      value={entry.category || ''}
                      aria-label="Type"
                      onFocus={focusGuide}
                      onChange={(event) => {
                        const category = (event.target.value || undefined) as WorldbuildingGlossaryCategory | undefined;
                        updateGlossary(entry.id, { category });
                        if (category) setGuideCategory(category);
                      }}
                    >
                      <option value="">Type…</option>
                      {LORE_CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                    </select>
                    <input className="wb-input wb-term__meaning" value={entry.meaning} onFocus={focusGuide} onChange={(event) => updateGlossary(entry.id, { meaning: event.target.value })} placeholder="Meaning in one short sentence" aria-label="Meaning" />
                    <button type="button" className="wb-icon-btn wb-term__toggle" onClick={() => { toggleTerm(entry.id); focusGuide(); }} aria-expanded={open} title={open ? 'Hide details' : 'Add details'}><ChevronRightIcon className="w-4 h-4" /></button>
                    <button type="button" className="wb-icon-btn wb-icon-btn--danger" onClick={() => updateWorld({ glossary: world.glossary.filter((item) => item.id !== entry.id) })} title="Remove term"><XIcon className="w-4 h-4" /></button>
                  </div>
                  {open ? (
                    <div className="wb-term__more">
                      <Field label="Details" hint="origin, who uses it, why it matters" className="wb-term__wide">
                        <textarea className="wb-textarea wb-textarea--short" value={entry.details || ''} onFocus={focusGuide} onChange={(event) => updateGlossary(entry.id, { details: event.target.value })} placeholder={entryGuide?.detailsHint || 'Where it comes from, who uses it, what it means for the story.'} />
                      </Field>
                      <Field label="On-screen look" hint="used when it appears in a shot">
                        <input className="wb-input" value={entry.visualCue || ''} onFocus={focusGuide} onChange={(event) => updateGlossary(entry.id, { visualCue: event.target.value })} placeholder={entryGuide?.visualHint || 'What the camera sees.'} />
                      </Field>
                      <Field label="Example line" hint="optional">
                        <input className="wb-input" value={entry.usage || ''} onFocus={focusGuide} onChange={(event) => updateGlossary(entry.id, { usage: event.target.value })} placeholder="A line of dialogue or narration that uses the term." />
                      </Field>
                    </div>
                  ) : gaps.length > 0 && (
                    <button type="button" className="wb-term__gaps" onClick={() => { toggleTerm(entry.id); focusGuide(); }}>Still to add: {gaps.join(', ')}</button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      <aside className="wb-stack">
        <section className="wb-sheet wb-sheet--tight">
          <div className="wb-sheet__head"><h3>What to add</h3><p>Pick a type to see what a complete entry answers.</p></div>
          <select className="wb-select" value={guide.id} aria-label="Guide type" onChange={(event) => setGuideCategory(event.target.value as WorldbuildingGlossaryCategory)}>
            {LORE_CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
          </select>
          <p className="wb-note">{guide.summary}</p>
          <ul className="wb-guide__list">
            {guide.questions.map((question) => <li key={question}>{question}</li>)}
          </ul>
          <div className="wb-guide__example">
            <span className="wb-guide__tag">Example</span>
            <strong>{guide.example.term}</strong>
            <span>{guide.example.meaning}</span>
            <span className="wb-guide__muted">{guide.example.details}</span>
            <span className="wb-guide__muted">On screen: {guide.example.visualCue}</span>
            <span className="wb-guide__muted">{guide.example.usage}</span>
          </div>
          <button
            type="button"
            className="wb-btn wb-btn--quiet"
            disabled={world.glossary.some((entry) => entry.term.trim().toLowerCase() === guide.example.term.toLowerCase())}
            onClick={() => addGlossary({ ...guide.example, category: guide.id })}
          >
            <AddIcon className="w-4 h-4" />Add this example to edit
          </button>
        </section>
        {onSuggestLore && (
          <section className="wb-sheet wb-sheet--tight">
            <div className="wb-sheet__head"><h3>Suggest from script</h3><p>Reads your script and proposes terms it uses but the world does not explain yet. Uses your text model, so it may cost credits. Nothing is added until you choose.</p></div>
            {loreSuggest.status === 'ready' ? (
              <>
                <div className="wb-suggest">
                  {loreSuggest.items.map((item, index) => (
                    <label key={item.term} className="wb-suggest__item">
                      <input
                        type="checkbox"
                        checked={loreSuggest.picked.includes(index)}
                        onChange={() => setLoreSuggest((prev) => ({ ...prev, picked: prev.picked.includes(index) ? prev.picked.filter((entry) => entry !== index) : [...prev.picked, index] }))}
                      />
                      <span>
                        <strong>{item.term}</strong>
                        {item.category && <small> · {getLoreCategoryGuide(item.category)?.label}</small>}
                        <span className="wb-guide__muted">{item.meaning}</span>
                      </span>
                    </label>
                  ))}
                </div>
                <div className="wb-actions">
                  <button type="button" className="wb-btn wb-btn--primary" disabled={loreSuggest.picked.length === 0} onClick={addSuggestedLore}>Add {loreSuggest.picked.length} {loreSuggest.picked.length === 1 ? 'term' : 'terms'}</button>
                  <button type="button" className="wb-btn wb-btn--quiet" onClick={() => setLoreSuggest({ status: 'idle', items: [], picked: [] })}>Discard</button>
                </div>
              </>
            ) : (
              <>
                <button type="button" className="wb-btn" disabled={!scriptReady || loreSuggest.status === 'loading'} onClick={() => { void runLoreSuggest(); }}>
                  <SparklesIcon className="w-4 h-4" />{loreSuggest.status === 'loading' ? 'Reading the script…' : 'Suggest terms'}
                </button>
                {!scriptReady && <p className="wb-note">Write or import a script first.</p>}
                {loreSuggest.status === 'error' && <p className="wb-note wb-note--warn">{loreSuggest.message}</p>}
              </>
            )}
          </section>
        )}
        <section className="wb-sheet wb-sheet--tight">
          <div className="wb-sheet__head"><h3>Starter packs</h3><p>Add a themed set in one click.</p></div>
          <div className="wb-packs">
            {WORLD_GLOSSARY_PACKS.map((pack) => (
              <button key={pack.id} type="button" className="wb-pack" onClick={() => { setSheet('lore'); }} title={pack.entries.map((entry) => entry.term).join(', ')}>
                <span className="wb-pack__name">{pack.name}</span>
                <span className="wb-pack__meta">{pack.entries.length} terms · {pack.description}</span>
              </button>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );

  const renderLook = () => {
    const selectedIds = world.lookStyleIds || [];
    const full = selectedIds.length >= MAX_LOOK_STYLES;
    // A look of the user's that has since become built in is shown once, as the built-in tile.
    const libraryToAdd = lookLibrary.filter((look) => !customLooks.some((entry) => entry.id === look.id) && !isCoveredByBuiltIn(look, STYLE_PRESETS));
    const draftExists = Boolean(lookDraft && customLooks.some((look) => look.id === lookDraft.id));
    const lookNeedle = lookQuery.trim().toLowerCase();
    const visibleStyles = STYLE_PRESETS.filter((style) => (!lookGroup || style.group === lookGroup) && (!lookNeedle || `${style.label} ${style.prompt}`.toLowerCase().includes(lookNeedle)));
    return (
      <div className="wb-grid wb-grid--look">
        <section className="wb-sheet">
          <div className="wb-sheet__head wb-sheet__head--row">
            <div>
              <h3>Visual look <small>{selectedIds.length}/{MAX_LOOK_STYLES}</small></h3>
              <p>Pick up to {MAX_LOOK_STYLES} looks that define how this world should be rendered: your own or from the library. They are added to every image prompt, after the project's Visual Style.</p>
            </div>
            <div className="wb-actions">
              {lookTools && !comparing && <button type="button" className="wb-btn" onClick={() => setComparing(true)}>Compare looks</button>}
              {lookTools && (
                <label className={`wb-btn ${reading ? 'opacity-60' : ''}`} title="A vision model describes the colours, light and texture. The result opens as a new look that you can change. It may cost credits.">
                  {reading ? 'Reading…' : 'Look from a picture'}
                  <input type="file" accept="image/*" className="sr-only" disabled={reading} aria-label="Picture to read the look from" onChange={(event) => { void readLook(event.target.files?.[0]); event.target.value = ''; }} />
                </label>
              )}
              {selectedIds.length > 0 && <button type="button" className="wb-btn wb-btn--quiet" onClick={() => updateWorld({ lookStyleIds: [] })}>Clear</button>}
            </div>
          </div>
          {lookToolNotice && <p className="wb-hint" role="status">{lookToolNotice}</p>}
          {lookTools && comparing && (
            <LookCompare
              looks={[...customLooks, ...STYLE_PRESETS].map(({ id, label, prompt, ...rest }) => ({ id, label, prompt, avoid: 'avoid' in rest ? rest.avoid as string | undefined : undefined }))}
              startWith={selectedIds.filter((id) => !missingLookIds.includes(id))}
              scene={lookTools.scene}
              price={lookTools.price}
              visualStyle={lookTools.visualStyle}
              onRender={lookTools.render}
              onLock={(look, url) => { void lockLook(look, url); }}
              onClose={() => setComparing(false)}
            />
          )}
          <div className="wb-look-group">
            <h4>Your looks <small>{customLooks.length}</small></h4>
            <div className="wb-style-grid">
              <button type="button" className="wb-style wb-style--new" onClick={() => openLookEditor({ id: newCustomLookId(), label: '', prompt: '' })}>
                <AddIcon className="w-5 h-5" />
                <span>New look</span>
              </button>
              {customLooks.map((look) => {
                const active = selectedIds.includes(look.id);
                return (
                  <div key={look.id} className="wb-style-wrap">
                    <button type="button" className={`wb-style ${look.imageUrl ? '' : 'wb-style--plain'} ${active ? 'wb-style--active' : ''}`} disabled={!active && full} onClick={() => toggleLookStyle(look.id)} title={`${look.label}: ${look.prompt}`}>
                      {look.imageUrl && <img src={look.imageUrl} alt="" loading="lazy" />}
                      <span className="wb-style__name">{look.label}</span>
                      {active && <span className="wb-style__check"><CheckCircleIcon className="w-4 h-4" /></span>}
                    </button>
                    <button type="button" className="wb-style__edit" onClick={() => openLookEditor(look)} title={`Edit ${look.label}`} aria-label={`Edit ${look.label}`}><EditIcon className="w-3.5 h-3.5" /></button>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="wb-look-group">
            <h4>Library <small>{STYLE_PRESETS.length + libraryToAdd.length}</small></h4>
            <div className="wb-look-filter">
              <div className="wb-picker__bar">
                <input type="search" className="wb-picker__search" value={lookQuery} onChange={(event) => setLookQuery(event.target.value)} placeholder="Search looks" aria-label="Search looks" />
                <span className="wb-picker__count" aria-live="polite">{visibleStyles.length} shown</span>
              </div>
              <div className="wb-picker__tabs" role="tablist" aria-label="Look groups">
                <button type="button" role="tab" aria-selected={lookGroup === ''} className={`wb-picker__tab ${lookGroup === '' ? 'wb-picker__tab--on' : ''}`} onClick={() => setLookGroup('')}>{`All ${STYLE_PRESETS.length}`}</button>
                {STYLE_GROUPS.map((name) => (
                  <button key={name} type="button" role="tab" aria-selected={lookGroup === name} className={`wb-picker__tab ${lookGroup === name ? 'wb-picker__tab--on' : ''}`} onClick={() => setLookGroup(name)}>
                    {name}<small>{STYLE_PRESETS.filter((style) => style.group === name).length}</small>
                  </button>
                ))}
              </div>
            </div>
            <div className="wb-style-grid">
              {/* Looks the user added to the Library on this device; picking one copies it into the project. */}
              {libraryToAdd.map((look) => (
                <div key={look.id} className="wb-style-wrap">
                  <button type="button" className={`wb-style ${look.imageUrl ? '' : 'wb-style--plain'}`} onClick={() => addLibraryLook(look)} title={`${look.label}: ${look.prompt}`}>
                    {look.imageUrl && <img src={look.imageUrl} alt="" loading="lazy" />}
                    <span className="wb-style__name">{look.label}</span>
                    <span className="wb-style__badge">Yours</span>
                  </button>
                  <button type="button" className="wb-style__edit wb-style__edit--danger" onClick={() => removeLibraryLook(look.id)} title={`Remove ${look.label} from the Library`} aria-label={`Remove ${look.label} from the Library`}><XIcon className="w-3.5 h-3.5" /></button>
                </div>
              ))}
              {visibleStyles.length === 0 && <p className="wb-list__empty">No look matches that search.</p>}
              {visibleStyles.map((style) => {
                const active = selectedIds.includes(style.id);
                const disabled = !active && full;
                return (
                  <button key={style.id} type="button" className={`wb-style ${active ? 'wb-style--active' : ''}`} disabled={disabled} onClick={() => toggleLookStyle(style.id)} title={style.prompt}>
                    <img src={style.image} alt="" loading="lazy" />
                    <span className="wb-style__name">{style.label}</span>
                    {active && <span className="wb-style__check"><CheckCircleIcon className="w-4 h-4" /></span>}
                  </button>
                );
              })}
            </div>
          </div>
          {libraryStyles.length > 0 && (() => {
            const shownLibrary = searchStyles(libraryStyles, lookQuery);
            return (
              <div className="wb-look-group">
                <h4>Script Generator styles <small>{libraryStyles.length}</small></h4>
                <p className="wb-hint">The styles of the Script Generator Library (edited under Script Generator, Library, Visual styles). Picking one copies it into this project as a look of its own, with its look line and its "keep out of the picture" line; the search box above filters this group too.</p>
                <div className="wb-style-grid">
                  {shownLibrary.length === 0 && <p className="wb-list__empty">No Script Generator style matches that search.</p>}
                  {shownLibrary.map((style) => {
                    const look = lookFromStyle(style);
                    const active = selectedIds.includes(lookIdOfStyle(style.id));
                    return (
                      <button key={style.id} type="button" className={`wb-style ${look.imageUrl ? '' : 'wb-style--plain'} ${active ? 'wb-style--active' : ''}`} disabled={!active && full} onClick={() => pickLibraryStyle(style)} title={`${style.group}: ${style.line}`}>
                        {look.imageUrl && <img src={look.imageUrl} alt="" loading="lazy" />}
                        <span className="wb-style__name">{style.name}</span>
                        {active && <span className="wb-style__check"><CheckCircleIcon className="w-4 h-4" /></span>}
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const offered = searchStyles(libraryStyles, '').filter((style) => style.variationIds.length > 0);
                  const chosen = offered.find((style) => style.id === variationsOf) ?? null;
                  const looks = chosen ? variationLooksOf(chosen, styleVariations) : [];
                  if (offered.length === 0 || styleVariations.length === 0) return null;
                  return (
                    <div className="wb-look-variations">
                      <p className="wb-hint">Each style also has variations (the same style at dawn, at dusk, ornate, sparse ...). Choose a style to see them; picking one copies it into this project as a look of its own, with the style's "keep out of the picture" line.</p>
                      <select className="wb-select" aria-label="Variations of a Script Generator style" value={chosen?.id ?? ''} onChange={(event) => setVariationsOf(event.target.value)}>
                        <option value="">Variations of ... (choose a style)</option>
                        {offered.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}
                      </select>
                      {looks.length > 0 && (
                        <div className="wb-chips">
                          {looks.map((look) => {
                            const active = selectedIds.includes(look.id);
                            return (
                              <button key={look.id} type="button" className={`wb-chip ${active ? 'wb-chip--on' : ''}`} disabled={!active && full} title={look.prompt}
                                onClick={() => pickLibraryLook({ id: look.id, label: look.label, prompt: look.prompt, ...(look.avoid ? { avoid: look.avoid } : {}), ...(look.imageUrl ? { imageUrl: look.imageUrl } : {}) })}>
                                {look.variationName}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })()}
        </section>
        <aside className="wb-stack">
          {lookDraft && (
            <section className="wb-sheet wb-sheet--tight wb-look-editor">
              <div className="wb-sheet__head"><h3>{draftExists ? 'Edit look' : 'New look'}</h3><p>Describe the look the way you would brief an artist. The text is added to every image prompt while the look is selected.</p></div>
              <Field label="Name">
                <input className="wb-input" value={lookDraft.label} onChange={(event) => setLookDraft({ ...lookDraft, label: event.target.value })} placeholder="Dust and brass" autoFocus />
              </Field>
              <Field label="Style text" hint="medium, palette, light, texture">
                <textarea className="wb-textarea wb-textarea--short" value={lookDraft.prompt} onChange={(event) => setLookDraft({ ...lookDraft, prompt: event.target.value })} placeholder="sun-bleached desert palette, tarnished brass, hard noon light, long shadows, 35mm film grain" />
              </Field>
              <Field label="Never show" hint="optional, comma-separated">
                <input className="wb-input" value={lookDraft.avoid || ''} onChange={(event) => setLookDraft({ ...lookDraft, avoid: event.target.value })} placeholder="chrome, neon signs, plastic" />
              </Field>
              <div className="wb-look-thumb">
                {lookDraft.imageUrl ? <img src={lookDraft.imageUrl} alt="" /> : <span className="wb-look-thumb__empty">No thumbnail</span>}
                <div className="wb-actions">
                  <label className="wb-btn wb-btn--quiet">
                    {lookDraft.imageUrl ? 'Replace image' : 'Add thumbnail'}
                    <input type="file" accept="image/*" hidden onChange={(event) => { void pickLookImage(event.target.files?.[0]); event.target.value = ''; }} />
                  </label>
                  {lookDraft.imageUrl && <button type="button" className="wb-btn wb-btn--quiet" onClick={() => setLookDraft({ ...lookDraft, imageUrl: undefined })}>Remove</button>}
                </div>
              </div>
              <p className="wb-note">The thumbnail only identifies the tile. It is not sent to the image model.</p>
              <label className="wb-tick">
                <input type="checkbox" checked={lookKeep} onChange={(event) => setLookKeep(event.target.checked)} />
                <span>Add to my Library: kept on this computer and available in every project</span>
              </label>
              {lookNotice && <p className="wb-note wb-note--warn">{lookNotice}</p>}
              <div className="wb-actions">
                <button type="button" className="wb-btn wb-btn--primary" onClick={saveLookDraft}>Save look</button>
                <button type="button" className="wb-btn wb-btn--quiet" onClick={() => { setLookDraft(null); setLookNotice(''); }}>Cancel</button>
                {draftExists && (lookConfirmDelete
                  ? <button type="button" className="wb-btn wb-btn--danger" onClick={() => deleteLook(lookDraft.id)}>Confirm delete</button>
                  : <button type="button" className="wb-btn wb-btn--quiet" onClick={() => setLookConfirmDelete(true)}><TrashIcon className="w-4 h-4" />Delete</button>)}
              </div>
            </section>
          )}
          <section className="wb-sheet wb-sheet--tight">
            <div className="wb-sheet__head"><h3>Selected looks</h3></div>
            {missingLookIds.length > 0 && (
              <div className="wb-look-missing" role="alert">
                <p>
                  <strong>{missingLookIds.length === 1 ? '1 look is' : `${missingLookIds.length} looks are`} not in this version of the editor:</strong>{' '}
                  {missingLookIds.map((id) => id.replace(/^custom:/, '').replace(/-/g, ' ')).join(', ')}. {missingLookIds.length === 1 ? 'It is' : 'They are'} left out when images are made. Update the editor, or remove {missingLookIds.length === 1 ? 'it' : 'them'}.
                </p>
                <button type="button" className="wb-btn wb-btn--quiet" onClick={() => updateWorld({ lookStyleIds: (world.lookStyleIds || []).filter((id) => !missingLookIds.includes(id)) })}>Remove</button>
              </div>
            )}
            {lookStyles.length === 0 ? (
              <p className="wb-note">{missingLookIds.length > 0 ? 'No look this version can use is selected.' : 'Nothing selected yet. Templates come with a suggested look.'}</p>
            ) : (
              <div className="wb-look-list">
                {lookStyles.map((style) => (
                  <div key={style.id} className="wb-look-item">
                    {style.image ? <img src={style.image} alt="" /> : <span className="wb-look-item__blank" aria-hidden="true" />}
                    <span className="wb-look-item__text">
                      <span className="wb-look-item__name">{style.label}{style.custom && <small> · yours</small>}</span>
                      <span className="wb-look-item__prompt">{style.prompt}</span>
                    </span>
                    <span className="wb-look-item__actions">
                      {!style.custom && <button type="button" className="wb-icon-btn" onClick={() => openLookEditor({ id: newCustomLookId(), label: `${style.label} (mine)`, prompt: style.prompt })} title="Make my own version"><EditIcon className="w-4 h-4" /></button>}
                      <button type="button" className="wb-icon-btn" onClick={() => toggleLookStyle(style.id)} title="Remove"><XIcon className="w-4 h-4" /></button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="wb-sheet wb-sheet--tight">
            <div className="wb-sheet__head"><h3>Art direction notes</h3></div>
            <textarea className="wb-textarea" value={world.lookNotes || ''} onChange={(event) => updateWorld({ lookNotes: event.target.value })} placeholder="Palette, lenses, materials, what must never appear…" />
            <p className="wb-note">Added to every image prompt. A sentence that starts with “Never shown:”, “Avoid” or “No” becomes a list of things to keep out of the image.</p>
          </section>
        </aside>
      </div>
    );
  };

  const counts: Record<SectionId, number | null> = {
    overview: null,
    map: world.mapRegions.length,
    factions: world.factions.length,
    places: world.environments.length,
    lore: world.glossary.length,
    look: (world.lookStyleIds || []).length,
  };

  return (
    <div className="wb">
      <div className="wb-bar">
        <nav className="wb-seg" aria-label="World sections">
          {SECTIONS.map((entry) => {
            const Icon = entry.icon;
            const count = counts[entry.id];
            return (
              <button key={entry.id} type="button" className={`wb-seg__item ${section === entry.id ? 'wb-seg__item--active' : ''}`} onClick={() => setSection(entry.id)} aria-pressed={section === entry.id}>
                <Icon className="w-4 h-4" />
                <span>{entry.label}</span>
                {count !== null && count > 0 && <span className="wb-seg__count">{count}</span>}
              </button>
            );
          })}
        </nav>
        <div className="wb-bar__right">
          <span className={`wb-pill ${readyCount === readiness.length ? 'wb-pill--ready' : ''}`} title="Universe, map, factions and places">{readyCount}/{readiness.length} ready</span>
          <button type="button" className="wb-btn wb-btn--quiet" onClick={onBack} title={`Back to ${backLabel}`}><ChevronLeftIcon className="w-4 h-4" />{backLabel}</button>
          {conceptLabel !== nextLabel && <button type="button" className="wb-btn" onClick={onOpenConcept} title={`Open ${conceptLabel} with world context`}><SparklesIcon className="w-4 h-4" />{conceptLabel}</button>}
          <button type="button" className="wb-btn wb-btn--primary" onClick={onNext}>Next: {nextLabel}<ChevronRightIcon className="w-4 h-4" /></button>
        </div>
      </div>

      <SetupChips chips={[
        { id: 'template', label: 'Template', value: activeTemplate ? activeTemplate.name : 'Not using a template' },
        { id: 'look', label: 'Looks', value: `${(world.lookStyleIds || []).length} chosen` },
        { id: 'script', label: 'Script', value: scriptReady ? 'loaded' : 'none yet' },
      ]} onChip={(id) => setSection(id === 'look' ? 'look' : 'overview')} />

      {section === 'overview' && renderOverview()}
      {section === 'map' && renderMap()}
      {section === 'factions' && renderFactions()}
      {section === 'places' && renderPlaces()}
      {section === 'lore' && renderLore()}
      {section === 'look' && renderLook()}

      {sheet && (
        <PresetSheet
          key={sheet}
          title={sheetMeta[sheet].title}
          description={sheetMeta[sheet].description}
          pickLabel={sheetMeta[sheet].pickLabel}
          items={sheetItems}
          onPick={pickPreset}
          onClose={() => setSheet(null)}
          large={sheet === 'templates'}
          groupOrder={sheet === 'templates' ? WORLD_TEMPLATE_CATEGORIES : sheet === 'regions' ? REGION_GROUP_ORDER : sheet === 'factions' ? FACTION_GROUPS : sheet === 'places' ? PLACE_GROUPS : []}
        />
      )}
    </div>
  );
};

export default ProjectWorldbuildingPanel;
