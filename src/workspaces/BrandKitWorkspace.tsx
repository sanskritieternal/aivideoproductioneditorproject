import React, { useEffect, useMemo, useState } from 'react';
import { NumberBox } from '../components/DraftBoxes';
import {
  BRAND_CORNERS, BRAND_CORNER_LABELS, BRAND_LOGO_DEFAULTS, BRAND_LOGO_LIMITS,
  BRAND_CLIP_LABELS, createBrandKit, findBrandKit, removeBrandLogo, setBrandClip, setBrandLogo, updateBrandLogo,
  type BrandClipSlot, type BrandCorner, type BrandKit,
} from '../services/brandKits';
import { importBrandAsset, loadBrandKits, saveBrandKits, useBrandKits } from '../services/brandKitStore';
import { confirmAction, notify } from '../services/appDialogs';
import { BrandLogoOverlay } from '../components/BrandLogoOverlay';
import { AddIcon, TagIcon, TrashIcon, UploadIcon } from '../components/icons';
import { ActionBar, EmptyState } from '../components/calm/CalmParts';
import { setBrandIdentity } from '../services/brandKits';
import { BrandIdentityPanel } from '../brand/BrandIdentityPanel';
import { CampaignPanel } from '../brand/CampaignPanel';
import type { DesignCanvasState, MediaItem } from '../types';
import './calmPages.css';

/**
 * Brand Kit: one kit per channel. A kit holds the logos that are stamped on a finished video;
 * a project chooses a kit in Concept → Brand Kit. Kits are saved for the whole app, so the page
 * works with no project open.
 */

type Props = {
  /** The kit the open project uses, if any. */
  projectKitId?: string | null;
  projectName?: string;
  onUseInProject?: (kitId: string | null) => void;
  /** The brand campaigns saved with the project. */
  campaigns?: unknown;
  onCampaignsChange?: (change: (saved: unknown) => unknown) => void;
  mediaItems?: MediaItem[];
  onAddGeneratedMedia?: (item: MediaItem) => void;
  onExportDesign?: (dataUrl: string, name: string) => void | Promise<void>;
  onOpenDesign?: (design: DesignCanvasState) => void;
};

const TABS = [['logos', 'Logos and clips'], ['brand', 'Colours and voice'], ['campaign', 'Campaign']] as const;

const FRAMES: Array<{ id: string; label: string; width: number; height: number }> = [
  { id: '16:9', label: '16:9', width: 1920, height: 1080 },
  { id: '9:16', label: '9:16', width: 1080, height: 1920 },
  { id: '1:1', label: '1:1', width: 1080, height: 1080 },
];

const NumberField: React.FC<{ boxKey: string; label: string; unit: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void }> = ({ boxKey, label, unit, value, min, max, step = 1, onChange }) => (
  <label className="brand-kit__field">
    <span>{label}</span>
    <span className="brand-kit__field-input">
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} aria-label={label} />
      <NumberBox key={boxKey} min={min} max={max} step={step} value={value} onChange={(next) => { if (next !== undefined) onChange(next); }} aria-label={`${label} (${unit})`} />
      <em>{unit}</em>
    </span>
  </label>
);

const BrandKitWorkspace: React.FC<Props> = ({ projectKitId, projectName, onUseInProject, campaigns, onCampaignsChange, mediaItems = [], onAddGeneratedMedia, onExportDesign, onOpenDesign }) => {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('logos');
  const { kits, loaded, available } = useBrandKits();
  const [selectedId, setSelectedId] = useState<string | null>(projectKitId || null);
  const [frameId, setFrameId] = useState('16:9');
  const [busyCorner, setBusyCorner] = useState<BrandCorner | null>(null);
  const [busyClip, setBusyClip] = useState<BrandClipSlot | null>(null);

  useEffect(() => { void loadBrandKits(); }, []);
  useEffect(() => {
    if (!loaded) return;
    if (!findBrandKit(kits, selectedId)) setSelectedId(findBrandKit(kits, projectKitId)?.id || kits[0]?.id || null);
  }, [loaded, kits, selectedId, projectKitId]);

  const kit = findBrandKit(kits, selectedId);
  const frame = FRAMES.find((entry) => entry.id === frameId) || FRAMES[0];
  const logoAt = useMemo(() => new Map((kit?.logos || []).map((logo) => [logo.corner, logo])), [kit]);

  const save = async (next: BrandKit[]) => {
    const result = await saveBrandKits(next);
    if (!result.ok) notify(result.error || 'The brand kits could not be saved.', { tone: 'error' });
    return result.ok;
  };
  const replaceKit = (next: BrandKit) => save(kits.map((entry) => (entry.id === next.id ? next : entry)));

  const addKit = async () => {
    const created = createBrandKit('New brand kit', kits);
    if (await save([...kits, created])) setSelectedId(created.id);
  };
  const deleteKit = async (target: BrandKit) => {
    const agreed = await confirmAction(
      `Delete the brand kit "${target.name}"? Its logos are removed from the app. Projects that use it will have no brand kit. This cannot be undone.`,
      { title: 'Delete brand kit', confirmLabel: 'Delete', danger: true },
    );
    if (!agreed) return;
    if (await save(kits.filter((entry) => entry.id !== target.id)) && projectKitId === target.id) onUseInProject?.(null);
  };
  const chooseLogo = async (corner: BrandCorner) => {
    if (!kit) return;
    setBusyCorner(corner);
    try {
      const asset = await importBrandAsset(kit.id, `logo-${corner}`);
      if (!asset) return;
      const current = logoAt.get(corner);
      await replaceKit(setBrandLogo(kit, {
        ...asset, corner,
        sizePercent: current?.sizePercent ?? BRAND_LOGO_DEFAULTS.sizePercent,
        marginPx: current?.marginPx ?? BRAND_LOGO_DEFAULTS.marginPx,
        opacity: current?.opacity ?? BRAND_LOGO_DEFAULTS.opacity,
      }));
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { tone: 'error' });
    } finally {
      setBusyCorner(null);
    }
  };

  const chooseClip = async (slot: BrandClipSlot) => {
    if (!kit) return;
    setBusyClip(slot);
    try {
      const asset = await importBrandAsset(kit.id, slot);
      if (asset) await replaceKit(setBrandClip(kit, slot, asset));
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { tone: 'error' });
    } finally {
      setBusyClip(null);
    }
  };

  if (!available) {
    return (
      <div className="brand-kit brand-kit--empty">
        <TagIcon className="w-8 h-8" />
        <h1>Brand Kit</h1>
        <p>Brand kits keep their files on this computer, so they are available in the desktop app only.</p>
      </div>
    );
  }

  return (
    <div className="brand-kit">
      <aside className="brand-kit__list" aria-label="Brand kits">
        <div className="brand-kit__list-head">
          {/* the page bar of a selected kit carries the h1; without a kit this is the page's h1 */}
          {kit ? <h2>Brand Kit</h2> : <h1>Brand Kit</h1>}
          <button type="button" className="app-button app-primary" onClick={() => { void addKit(); }}><AddIcon className="w-4 h-4" /> New kit</button>
        </div>
        <p className="brand-kit__hint">One kit per channel or brand: logos, opening and closing clips, colours, fonts and words. A project chooses its kit in Concept → Brand Kit.</p>
        {loaded && kits.length === 0 && <p className="brand-kit__hint">No kits yet. Press "New kit" to make the first one.</p>}
        <ul>
          {kits.map((entry) => (
            <li key={entry.id}>
              <button type="button" className={`brand-kit__item ${entry.id === selectedId ? 'is-selected' : ''}`} onClick={() => setSelectedId(entry.id)} aria-current={entry.id === selectedId}>
                <span className="brand-kit__item-thumbs">
                  {entry.logos.slice(0, 2).map((logo) => <img key={logo.corner} src={logo.url} alt="" />)}
                  {entry.logos.length === 0 && <TagIcon className="w-4 h-4" />}
                </span>
                <span className="brand-kit__item-text">
                  <strong>{entry.name}</strong>
                  <em>{entry.logos.length} of 4 logos{entry.intro || entry.outro ? ` · ${[entry.intro && 'opening', entry.outro && 'closing'].filter(Boolean).join(' and ')} clip${entry.intro && entry.outro ? 's' : ''}` : ''}{entry.id === projectKitId ? ' · used by this project' : ''}</em>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {kit ? (
        <section className="brand-kit__editor" aria-label={`Brand kit ${kit.name}`}>
          <ActionBar title={kit.name} hint="Logos and clips for the finished video, the brand's colours and words, and campaigns made from them.">
              {onUseInProject && (projectKitId === kit.id
                ? <button type="button" className="app-button app-secondary" onClick={() => onUseInProject(null)}>Stop using in {projectName || 'this project'}</button>
                : <button type="button" className="app-button app-primary" onClick={() => onUseInProject(kit.id)}>Use in {projectName || 'this project'}</button>)}
              <button type="button" className="app-button app-secondary" onClick={() => { void deleteKit(kit); }}><TrashIcon className="w-4 h-4" /> Delete kit</button>
          </ActionBar>
          <div className="brand-kit__editor-head">
            <label className="brand-kit__name">
              <span>Kit name</span>
              <input
                type="text" defaultValue={kit.name} key={kit.id} maxLength={80} placeholder="Channel name"
                onBlur={(event) => { const name = event.target.value.trim(); if (name && name !== kit.name) void replaceKit({ ...kit, name, updatedAt: new Date().toISOString() }); }}
                onKeyDown={(event) => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); }}
              />
            </label>
          </div>

          <div role="tablist" aria-label="Parts of the kit" className="flex flex-wrap gap-1">
            {TABS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`app-button ${tab === id ? 'app-primary' : 'app-secondary'}`} onClick={() => setTab(id)}>{label}</button>)}
          </div>
          {tab === 'brand' && <BrandIdentityPanel key={kit.id} name={kit.name} identity={kit.identity} onChange={(patch) => { void replaceKit(setBrandIdentity(kit, patch)); }} />}
          {tab === 'campaign' && (onCampaignsChange && onAddGeneratedMedia && onExportDesign && onOpenDesign
            ? <CampaignPanel kit={kit} saved={campaigns} onChange={onCampaignsChange} mediaItems={mediaItems} onAddGeneratedMedia={onAddGeneratedMedia} onExportDesign={onExportDesign} onOpenDesign={onOpenDesign} />
            : <p className="brand-kit__hint">Open a project to make a campaign.</p>)}
          {tab === 'logos' && <>
          <div className="brand-kit__body">
            <div className="brand-kit__preview">
              <div className="brand-kit__preview-head">
                <h3>Preview</h3>
                <div className="brand-kit__frames" role="group" aria-label="Frame shape">
                  {FRAMES.map((entry) => (
                    <button key={entry.id} type="button" className={`app-button ${entry.id === frameId ? 'app-primary' : 'app-secondary'}`} onClick={() => setFrameId(entry.id)} aria-pressed={entry.id === frameId}>{entry.label}</button>
                  ))}
                </div>
              </div>
              <div className="brand-kit__stage">
                <div className="brand-kit__stage-frame" style={{ aspectRatio: `${frame.width} / ${frame.height}`, width: `min(100cqw, calc(100cqh * ${frame.width / frame.height}))` }}>
                  <span className="brand-kit__stage-label">Your video</span>
                  <BrandLogoOverlay logos={kit.logos} frameWidth={frame.width} frameHeight={frame.height} />
                </div>
              </div>
              <p className="brand-kit__hint">This is where the logos sit on the exported video. Size is a share of the frame width. Margin is measured on a 1080-pixel-high frame and scales with the export, so it looks the same at 4K.</p>
            </div>

            <div className="brand-kit__corners">
              <h3>Logos</h3>
              <p className="brand-kit__hint">One per corner. PNG files with a clear background work best.</p>
              {BRAND_CORNERS.map((corner) => {
                const logo = logoAt.get(corner);
                return (
                  <div key={corner} className="brand-kit__corner">
                    <div className="brand-kit__corner-head">
                      <strong>{BRAND_CORNER_LABELS[corner]}</strong>
                      <span className="brand-kit__corner-actions">
                        <button type="button" className="app-button app-secondary" disabled={busyCorner === corner} onClick={() => { void chooseLogo(corner); }}>
                          <UploadIcon className="w-4 h-4" /> {logo ? 'Replace' : 'Choose image'}
                        </button>
                        {logo && <button type="button" className="app-button app-secondary" onClick={() => { void replaceKit(removeBrandLogo(kit, corner)); }} aria-label={`Remove the ${BRAND_CORNER_LABELS[corner].toLowerCase()} logo`}><TrashIcon className="w-4 h-4" /></button>}
                      </span>
                    </div>
                    {logo ? (
                      <div className="brand-kit__corner-body">
                        <span className="brand-kit__thumb"><img src={logo.url} alt={`${BRAND_CORNER_LABELS[corner]} logo`} /></span>
                        <div className="brand-kit__fields">
                          <span className="brand-kit__file" title={logo.name}>{logo.name}</span>
                          <NumberField boxKey={`${kit.id}-${corner}`} label="Size" unit="% of width" value={logo.sizePercent} min={BRAND_LOGO_LIMITS.sizePercent[0]} max={BRAND_LOGO_LIMITS.sizePercent[1]} onChange={(sizePercent) => { void replaceKit(updateBrandLogo(kit, corner, { sizePercent })); }} />
                          <NumberField boxKey={`${kit.id}-${corner}`} label="Margin" unit="px at 1080p" value={logo.marginPx} min={BRAND_LOGO_LIMITS.marginPx[0]} max={BRAND_LOGO_LIMITS.marginPx[1]} onChange={(marginPx) => { void replaceKit(updateBrandLogo(kit, corner, { marginPx })); }} />
                          <NumberField boxKey={`${kit.id}-${corner}`} label="Opacity" unit="%" value={Math.round(logo.opacity * 100)} min={5} max={100} onChange={(value) => { void replaceKit(updateBrandLogo(kit, corner, { opacity: value / 100 })); }} />
                        </div>
                      </div>
                    ) : <p className="brand-kit__hint">Empty.</p>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="brand-kit__clips">
            <h3>Opening and closing clips</h3>
            <p className="brand-kit__hint">
              Your channel's animated logo or end card. On export the opening clip is joined before the film and the closing clip after it, each with its own sound.
              A clip with a different shape is fitted inside the frame with black bars. The corner logos do not show over these clips.
            </p>
            <div className="brand-kit__clip-grid">
              {(['intro', 'outro'] as BrandClipSlot[]).map((slot) => {
                const clip = kit[slot];
                return (
                  <div key={slot} className="brand-kit__corner">
                    <div className="brand-kit__corner-head">
                      <strong>{BRAND_CLIP_LABELS[slot]}</strong>
                      <span className="brand-kit__corner-actions">
                        <button type="button" className="app-button app-secondary" disabled={busyClip === slot} onClick={() => { void chooseClip(slot); }}>
                          <UploadIcon className="w-4 h-4" /> {busyClip === slot ? 'Copying…' : clip ? 'Replace' : 'Choose video'}
                        </button>
                        {clip && <button type="button" className="app-button app-secondary" onClick={() => { void replaceKit(setBrandClip(kit, slot, null)); }} aria-label={`Remove the ${BRAND_CLIP_LABELS[slot].toLowerCase()}`}><TrashIcon className="w-4 h-4" /></button>}
                      </span>
                    </div>
                    {clip ? (
                      <>
                        <video key={clip.url} className="brand-kit__clip-video" src={clip.url} controls preload="metadata" />
                        <span className="brand-kit__file" title={clip.name}>{clip.name}</span>
                      </>
                    ) : <p className="brand-kit__hint">None. The film {slot === 'intro' ? 'starts' : 'ends'} without one.</p>}
                  </div>
                );
              })}
            </div>
          </div>
          </>}
        </section>
      ) : (
        <section className="brand-kit__editor brand-kit--empty">
          <EmptyState title={loaded ? 'No kit selected' : 'Loading'} text={loaded ? 'Make a kit for a channel or brand, then add its logos and colours.' : 'Loading brand kits…'} />
        </section>
      )}
    </div>
  );
};

export default BrandKitWorkspace;
