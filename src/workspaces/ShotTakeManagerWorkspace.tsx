import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { ShotPrompt } from '../types.ts';
import { archiveTake, reorderTakes, restoreTake, selectTake, takeCount, type TakeKind } from '../takeManager/takeManagerService.ts';
import { searchShots, type ShotSearchResult } from '../takeManager/shotManagerSearch.ts';
import { planShotExport, buildExportMarkdownReport, buildShotOrderClipboardText, type ShotExportOptions } from '../takeManager/shotManagerExport.ts';
import { ActionBar } from '../components/calm/CalmParts';

interface ShotTakeManagerWorkspaceProps {
  shotPrompts: ShotPrompt[];
  setShotPrompts: (next: ShotPrompt[]) => void;
}

const kindLabel: Record<TakeKind, string> = { image: 'Pictures', video: 'Clips', audio: 'Voice' };

const shotDisplayLabel = (shot: ShotPrompt): string => {
  if (shot.shotLabel) return shot.shotLabel;
  const scene = shot.sceneNumber ? `Scene ${shot.sceneNumber}, ` : '';
  return `${scene}Shot ${shot.shot}`;
};

const shotKey = (shot: ShotPrompt): string => shot.shotId ?? `shot-${shot.shot}`;

const fileNameFromUrl = (url: string, index: number): string => {
  try {
    const clean = url.split('?')[0].split('#')[0];
    const parts = clean.split('/');
    const last = parts[parts.length - 1];
    return last || `Take ${index + 1}`;
  } catch {
    return `Take ${index + 1}`;
  }
};

/** Keys into ShotPrompt for a given take kind (image/video/audio), shared by the strip and the archived-filter check. */
const takeFieldsFor = (kind: TakeKind): { liveKey: 'imageVersions' | 'videoVersions' | 'voiceoverVersions'; archiveKey: 'archivedImageVersions' | 'archivedVideoVersions' | 'archivedVoiceoverVersions'; selectedKey: 'selectedVersionIndex' | 'selectedVideoIndex' | 'selectedVoiceoverIndex' } => {
  if (kind === 'image') return { liveKey: 'imageVersions', archiveKey: 'archivedImageVersions', selectedKey: 'selectedVersionIndex' };
  if (kind === 'video') return { liveKey: 'videoVersions', archiveKey: 'archivedVideoVersions', selectedKey: 'selectedVideoIndex' };
  return { liveKey: 'voiceoverVersions', archiveKey: 'archivedVoiceoverVersions', selectedKey: 'selectedVoiceoverIndex' };
};

/** All three take kinds, in the order their strips appear on a shot card. */
const ALL_TAKE_KINDS: TakeKind[] = ['image', 'video', 'audio'];

/**
 * True when every take this shot has, across pictures, clips and voice, is archived and none is
 * live (a shot with no takes at all counts as active, not archived).
 */
const isShotFullyArchived = (shot: ShotPrompt): boolean => {
  let liveTotal = 0;
  let archivedTotal = 0;
  for (const kind of ALL_TAKE_KINDS) {
    liveTotal += takeCount(shot, kind);
    const { archiveKey } = takeFieldsFor(kind);
    const archived = shot[archiveKey] as string[] | undefined;
    archivedTotal += Array.isArray(archived) ? archived.length : 0;
  }
  return liveTotal === 0 && archivedTotal > 0;
};

/** One take thumbnail (picture, clip or voice take) inside a shot's take strip. */
const TakeThumb: React.FC<{
  url: string;
  index: number;
  kind: TakeKind;
  isSelected: boolean;
  onUse: () => void;
  onArchive: () => void;
  draggable: boolean;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: () => void;
}> = ({ url, index, kind, isSelected, onUse, onArchive, draggable, onDragStart, onDragOver, onDrop }) => (
  <div
    className="app-card"
    style={{
      position: 'relative',
      width: '7.5rem',
      flex: '0 0 auto',
      padding: '0.4rem',
      border: isSelected ? '2px solid var(--app-action-bg, #3b82f6)' : '1px solid var(--app-border)',
      cursor: draggable ? 'grab' : 'default',
    }}
    draggable={draggable}
    onDragStart={onDragStart}
    onDragOver={onDragOver}
    onDrop={onDrop}
    data-testid={`take-${kind}-${index}`}
  >
    <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: 'var(--radius-md)', background: 'var(--app-inset)' }}>
      {kind === 'image' ? (
        <img src={url} alt={`Take v${index + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : kind === 'video' ? (
        <video src={url} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0.3rem' }}>
          <audio src={url} controls style={{ width: '100%' }} />
        </div>
      )}
      <span
        style={{
          position: 'absolute', top: '0.25rem', left: '0.25rem', fontSize: 'var(--fs-2xs)', fontWeight: 700,
          padding: '0.1rem 0.35rem', borderRadius: 'var(--radius-sm)', background: 'rgb(0 0 0 / 0.55)', color: '#fff',
        }}
      >
        v{index + 1}
      </span>
      {isSelected && (
        <span
          title="Currently selected"
          style={{
            position: 'absolute', top: '0.25rem', right: '0.25rem', fontSize: 'var(--fs-2xs)', fontWeight: 700,
            padding: '0.05rem 0.3rem', borderRadius: '999px', background: 'var(--app-action-bg, #3b82f6)', color: '#fff',
          }}
        >
          &#10003;
        </span>
      )}
    </div>
    <div className="text-xs" style={{ marginTop: '0.3rem', opacity: 0.7, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={fileNameFromUrl(url, index)}>
      {fileNameFromUrl(url, index)}
    </div>
    <div style={{ display: 'flex', gap: '0.3rem', marginTop: '0.3rem' }}>
      <button type="button" className="app-button app-secondary text-xs" style={{ flex: 1 }} onClick={onUse} disabled={isSelected}>
        {isSelected ? 'In use' : 'Use this one'}
      </button>
      <button type="button" className="app-button text-xs" onClick={onArchive} title="Archive this take">
        Archive
      </button>
    </div>
  </div>
);

/** One shot's picture, clip or voice strip, with drag-to-reorder and an archived drawer. */
const TakeStrip: React.FC<{
  shot: ShotPrompt;
  kind: TakeKind;
  onChange: (next: ShotPrompt) => void;
}> = ({ shot, kind, onChange }) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);

  const { liveKey, archiveKey, selectedKey } = takeFieldsFor(kind);

  const live = (shot[liveKey] as string[] | undefined) ?? [];
  const archived = (shot[archiveKey] as string[] | undefined) ?? [];
  const selectedIndex = shot[selectedKey] as number | undefined;

  const count = takeCount(shot, kind);

  return (
    <div style={{ marginTop: '0.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
        <span className="text-xs" style={{ fontWeight: 700, textTransform: 'uppercase', opacity: 0.7 }}>
          {kindLabel[kind]} ({count})
        </span>
      </div>

      {count === 0 ? (
        <div className="ck-empty" style={{ padding: '0.75rem' }}>
          <span className="ck-empty__text">No {kindLabel[kind].toLowerCase()} yet for this shot.</span>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.3rem' }}>
          {live.map((url, index) => (
            <TakeThumb
              key={`${url}-${index}`}
              url={url}
              index={index}
              kind={kind}
              isSelected={selectedIndex === index}
              onUse={() => onChange(selectTake(shot, kind, index))}
              onArchive={() => onChange(archiveTake(shot, kind, index))}
              draggable={live.length > 1}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== index) {
                  onChange(reorderTakes(shot, kind, dragIndex, index));
                }
                setDragIndex(null);
              }}
            />
          ))}
        </div>
      )}

      <button
        type="button"
        className="app-button text-xs"
        style={{ marginTop: '0.4rem' }}
        onClick={() => setArchivedOpen((v) => !v)}
      >
        {archivedOpen ? 'Hide' : 'Show'} archived ({archived.length})
      </button>

      {archivedOpen && (
        <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', marginTop: '0.4rem', paddingBottom: '0.3rem' }}>
          {archived.length === 0 ? (
            <span className="text-xs" style={{ opacity: 0.6 }}>Nothing archived for this shot.</span>
          ) : (
            archived.map((url, index) => (
              <div key={`${url}-${index}`} className="app-card" style={{ width: '7.5rem', flex: '0 0 auto', padding: '0.4rem', opacity: 0.85 }}>
                <div style={{ width: '100%', aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: 'var(--radius-md)', background: 'var(--app-inset)' }}>
                  {kind === 'image' ? (
                    <img src={url} alt={`Archived take ${index + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : kind === 'video' ? (
                    <video src={url} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0.3rem' }}>
                      <audio src={url} controls style={{ width: '100%' }} />
                    </div>
                  )}
                </div>
                <div className="text-xs" style={{ marginTop: '0.3rem', opacity: 0.7, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={fileNameFromUrl(url, index)}>
                  {fileNameFromUrl(url, index)}
                </div>
                <button
                  type="button"
                  className="app-button app-secondary text-xs"
                  style={{ marginTop: '0.3rem', width: '100%' }}
                  onClick={() => onChange(restoreTake(shot, kind, index))}
                >
                  Restore
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

/** A plain textarea that grows to fit its content (no dedicated auto-resize component exists elsewhere in this codebase). */
const AutoResizeTextarea: React.FC<{
  value: string;
  placeholder?: string;
  onChange: (next: string) => void;
  ariaLabel: string;
}> = ({ value, placeholder, onChange, ariaLabel }) => {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      aria-label={ariaLabel}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      rows={1}
      style={{
        width: '100%',
        resize: 'none',
        overflow: 'hidden',
        minHeight: '2.2rem',
        padding: '0.4rem 0.5rem',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--app-border)',
        background: 'var(--app-inset)',
        font: 'inherit',
        color: 'inherit',
      }}
    />
  );
};

/** Whether a shot has anything to show: a picture, clip, voice, caption or note. */
const hasShotWork = (shot: ShotPrompt): boolean => Boolean(shot.imageUrl || shot.videoUrl || shot.voiceoverUrl || shot.shotManagerCaption || shot.shotManagerNote);

/** One shot's card: label, notes/caption editors, and the picture/clip/voice strips. */
const ShotTakeCard: React.FC<{
  shot: ShotPrompt;
  onChange: (next: ShotPrompt) => void;
  cardRef?: (el: HTMLElement | null) => void;
}> = ({ shot, onChange, cardRef }) => (
  <article className="app-card shot-take-card" style={{ padding: '1rem' }} ref={cardRef}>
    <details open={hasShotWork(shot) || undefined}>
    <summary style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', cursor: 'pointer' }}>
      <h3 style={{ margin: 0, fontSize: 'var(--fs-md)', fontWeight: 650 }}>{shotDisplayLabel(shot)}</h3>
      {shot.sceneShotNumber ? <span className="text-xs" style={{ opacity: 0.6 }}>Shot {shot.sceneShotNumber} of its scene</span> : null}
      {!hasShotWork(shot) && <span className="text-xs" style={{ color: 'var(--app-muted)' }}>Nothing yet</span>}
    </summary>

    <div style={{ marginTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <label className="text-xs" style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', fontWeight: 700, opacity: 0.7 }}>
        Caption
        <input
          type="text"
          value={shot.shotManagerCaption ?? ''}
          placeholder="Caption shown with the in-use picture or clip"
          onChange={(e) => onChange({ ...shot, shotManagerCaption: e.target.value })}
          style={{
            width: '100%',
            padding: '0.35rem 0.5rem',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--app-border)',
            background: 'var(--app-inset)',
            font: 'inherit',
            color: 'inherit',
            fontWeight: 400,
            textTransform: 'none',
          }}
        />
      </label>
      <label className="text-xs" style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', fontWeight: 700, opacity: 0.7 }}>
        Note
        <span style={{ fontWeight: 400, textTransform: 'none' }}>
          <AutoResizeTextarea
            ariaLabel={`Note for ${shotDisplayLabel(shot)}`}
            value={shot.shotManagerNote ?? ''}
            placeholder="Notes for this shot"
            onChange={(value) => onChange({ ...shot, shotManagerNote: value })}
          />
        </span>
      </label>
    </div>

    <TakeStrip shot={shot} kind="image" onChange={onChange} />
    <TakeStrip shot={shot} kind="video" onChange={onChange} />
    <TakeStrip shot={shot} kind="audio" onChange={onChange} />
    </details>
  </article>
);

/** Collapsible Table-of-Contents side panel: jump to any shot, filtered by Active/Archived. */
const TocPanel: React.FC<{
  shotPrompts: ShotPrompt[];
  onJump: (shot: ShotPrompt) => void;
}> = ({ shotPrompts, onJump }) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'archived'>('all');

  const rows = useMemo(() => {
    if (filter === 'all') return shotPrompts;
    return shotPrompts.filter((shot) => (filter === 'archived' ? isShotFullyArchived(shot) : !isShotFullyArchived(shot)));
  }, [shotPrompts, filter]);

  return (
    <aside className="app-card" style={{ padding: '0.75rem', width: '16rem', flex: '0 0 auto' }} aria-label="Shot contents">
      <div className="text-xs" style={{ fontWeight: 700, textTransform: 'uppercase', opacity: 0.7, marginBottom: '0.4rem' }}>
        Shots
      </div>
      <div role="group" aria-label="Filter the shot list" style={{ display: 'flex', gap: '0.3rem', marginBottom: '0.5rem' }}>
        {(['all', 'active', 'archived'] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={`app-button app-secondary text-xs${filter === value ? ' is-active' : ''}`}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            style={{ flex: 1, fontWeight: filter === value ? 700 : 400 }}
          >
            {value === 'all' ? 'All' : value === 'active' ? 'Active' : 'Archived'}
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', maxHeight: '70vh', overflowY: 'auto' }}>
        {rows.length === 0 ? (
          <span className="text-xs" style={{ opacity: 0.6 }}>No shots match this filter.</span>
        ) : (
          rows.map((shot) => (
            <button
              key={shotKey(shot)}
              type="button"
              className="app-button app-secondary text-xs"
              style={{ textAlign: 'left', justifyContent: 'flex-start' }}
              onClick={() => onJump(shot)}
            >
              {shot.shot}. {shotDisplayLabel(shot)}
            </button>
          ))
        )}
      </div>
    </aside>
  );
};

/** Modal overlay opened by Ctrl+Shift+F: live full-text search across every shot. */
const SearchPanel: React.FC<{
  shotPrompts: ShotPrompt[];
  onClose: () => void;
  onJump: (shot: ShotPrompt) => void;
}> = ({ shotPrompts, onClose, onJump }) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const results: ShotSearchResult[] = useMemo(() => searchShots(shotPrompts, query), [shotPrompts, query]);

  return (
    <div
      className="ck-confirm-bg"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ck-confirm" role="dialog" aria-modal="true" aria-label="Search all shots" style={{ width: '32rem', maxWidth: '90vw' }}>
        <div className="ck-confirm__title">Search all shots</div>
        <input
          ref={inputRef}
          type="search"
          aria-label="Search all shots by label, number, prompt, note or caption"
          placeholder="Search label, number, prompt, note or caption"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ width: '100%', marginTop: '0.5rem', padding: '0.4rem 0.6rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--app-border)', background: 'var(--app-inset)' }}
        />
        <div style={{ marginTop: '0.6rem', maxHeight: '50vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {query.trim().length === 0 ? (
            <span className="text-xs" style={{ opacity: 0.6 }}>Type to search every shot's label, number, prompt, note and caption.</span>
          ) : results.length === 0 ? (
            <span className="text-xs" style={{ opacity: 0.6 }}>No shots match "{query}".</span>
          ) : (
            results.map((result) => (
              <button
                key={shotKey(result.shot)}
                type="button"
                className="app-card"
                style={{ textAlign: 'left', padding: '0.5rem', cursor: 'pointer' }}
                onClick={() => { onClose(); onJump(result.shot); }}
              >
                <div style={{ fontWeight: 700 }}>{result.shot.shot}. {shotDisplayLabel(result.shot)}</div>
                {result.matches.map((match, index) => (
                  <div key={`${match.field}-${index}`} className="text-xs" style={{ opacity: 0.7, marginTop: '0.15rem' }}>
                    <span style={{ fontWeight: 700, textTransform: 'uppercase' }}>{match.field}:</span> {match.snippet}
                  </div>
                ))}
              </button>
            ))
          )}
        </div>
        <div className="ck-confirm__actions" style={{ marginTop: '0.6rem' }}>
          <button type="button" className="app-button" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};

/** One card in the Visual Reorder grid: a thumbnail of the shot's in-use picture, clip, or a placeholder. */
const ReorderCard: React.FC<{
  shot: ShotPrompt;
  index: number;
  draggable: boolean;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: () => void;
  cardRef: (el: HTMLButtonElement | null) => void;
}> = ({ shot, index, draggable, onDragStart, onDragOver, onDrop, cardRef }) => (
  <button
    type="button"
    ref={cardRef}
    className="app-card"
    draggable={draggable}
    onDragStart={onDragStart}
    onDragOver={onDragOver}
    onDrop={onDrop}
    style={{ padding: '0.5rem', cursor: 'grab', textAlign: 'left' }}
    data-testid={`reorder-card-${index}`}
  >
    <div style={{ width: '100%', aspectRatio: '16 / 9', overflow: 'hidden', borderRadius: 'var(--radius-md)', background: 'var(--app-inset)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {shot.imageUrl ? (
        <img src={shot.imageUrl} alt={shotDisplayLabel(shot)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : shot.videoUrl ? (
        <video src={shot.videoUrl} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      ) : (
        <span style={{ fontSize: 'var(--fs-lg)', fontWeight: 700, opacity: 0.5 }}>{shot.shot}</span>
      )}
    </div>
    <div className="text-xs" style={{ marginTop: '0.3rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
      {shot.shot}. {shotDisplayLabel(shot)}
    </div>
  </button>
);

/** Modal for reordering the overall shot array by dragging cards in a grid. */
const ReorderModal: React.FC<{
  shotPrompts: ShotPrompt[];
  setShotPrompts: (next: ShotPrompt[]) => void;
  onClose: () => void;
}> = ({ shotPrompts, setShotPrompts, onClose }) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const cardRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const moveShot = (from: number, to: number) => {
    if (from === to) return;
    const next = shotPrompts.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setShotPrompts(next);
  };

  const onGridKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.min(shotPrompts.length - 1, focusIndex + 1);
      setFocusIndex(next);
      cardRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = Math.max(0, focusIndex - 1);
      setFocusIndex(prev);
      cardRefs.current[prev]?.focus();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div
      className="ck-confirm-bg"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ck-confirm" role="dialog" aria-modal="true" aria-label="Reorder shots visually" style={{ width: '60rem', maxWidth: '95vw' }}>
        <div className="ck-confirm__title">Reorder visually</div>
        <p className="ck-confirm__text">Drag a card to move that shot. Arrow keys move focus between cards.</p>
        <div
          role="grid"
          aria-label="Shots in order"
          onKeyDown={onGridKeyDown}
          style={{
            marginTop: '0.5rem',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(8.5rem, 1fr))',
            gap: '0.6rem',
            maxHeight: '65vh',
            overflowY: 'auto',
            paddingRight: '0.2rem',
          }}
        >
          {shotPrompts.map((shot, index) => (
            <ReorderCard
              key={shotKey(shot)}
              shot={shot}
              index={index}
              draggable
              cardRef={(el) => { cardRefs.current[index] = el; }}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== index) moveShot(dragIndex, index);
                setDragIndex(null);
              }}
            />
          ))}
        </div>
        <div className="ck-confirm__actions" style={{ marginTop: '0.6rem' }}>
          <button type="button" className="app-button" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};

const DEFAULT_EXPORT_OPTIONS: ShotExportOptions = {
  includeImages: true,
  includeVideos: true,
  includeAudio: true,
  includeDisplayNamesInFilenames: true,
  includeMarkdownReport: true,
};

/** Browser-download one file: creates a temporary `<a download>` and clicks it, same technique the Export page uses. */
const triggerDownload = (href: string, filename: string) => {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/** Browser-download a piece of text (the markdown report) as its own file. */
const downloadText = (text: string, filename: string) => {
  const blob = new Blob([text], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};

/** Modal for exporting shot assets: per-kind checkboxes, filename style, a markdown report, and Copy Shot Order. */
const ExportDialog: React.FC<{
  shotPrompts: ShotPrompt[];
  onClose: () => void;
  onMessage: (text: string) => void;
}> = ({ shotPrompts, onClose, onMessage }) => {
  const [options, setOptions] = useState<ShotExportOptions>(DEFAULT_EXPORT_OPTIONS);

  const toggle = (key: keyof ShotExportOptions) => setOptions((prev) => ({ ...prev, [key]: !prev[key] }));

  const runExport = () => {
    const planItems = planShotExport(shotPrompts, options);
    for (const item of planItems) {
      triggerDownload(item.sourceUrl, item.exportFileName);
    }
    if (options.includeMarkdownReport) {
      const report = buildExportMarkdownReport(shotPrompts, options, planItems);
      downloadText(report, 'shot-export-report.md');
    }
    onMessage(`Downloaded ${planItems.length} file${planItems.length === 1 ? '' : 's'}${options.includeMarkdownReport ? ' plus a report' : ''}.`);
    onClose();
  };

  const copyShotOrder = async () => {
    try {
      await navigator.clipboard.writeText(buildShotOrderClipboardText(shotPrompts));
      onMessage('Copied the shot order to the clipboard.');
    } catch {
      onMessage('Could not copy the shot order to the clipboard.');
    }
  };

  const checkboxRow = (key: keyof ShotExportOptions, label: string) => (
    <label className="text-xs" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
      <input type="checkbox" checked={Boolean(options[key])} onChange={() => toggle(key)} />
      {label}
    </label>
  );

  return (
    <div
      className="ck-confirm-bg"
      role="presentation"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="ck-confirm" role="dialog" aria-modal="true" aria-label="Export shots" style={{ width: '26rem', maxWidth: '90vw' }}>
        <div className="ck-confirm__title">Export</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.6rem' }}>
          {checkboxRow('includeImages', 'Include pictures')}
          {checkboxRow('includeVideos', 'Include clips')}
          {checkboxRow('includeAudio', 'Include voice takes')}
          {checkboxRow('includeDisplayNamesInFilenames', 'Use shot display names in file names')}
          {checkboxRow('includeMarkdownReport', 'Include a Markdown report')}
        </div>
        <div className="ck-confirm__actions" style={{ marginTop: '0.75rem', flexWrap: 'wrap', gap: '0.4rem' }}>
          <button type="button" className="app-button app-secondary" onClick={() => { void copyShotOrder(); }}>Copy Shot Order</button>
          <button type="button" className="app-button" onClick={onClose}>Cancel</button>
          <button type="button" className="app-button app-primary" onClick={runExport}>Export</button>
        </div>
      </div>
    </div>
  );
};

/**
 * Shot & Take Manager (plan 101, extended toward shotbase parity in plan 102): a by-shot grid
 * for browsing and managing picture, clip and voice takes, independent from the Library/Asset
 * Library page. Adds per-shot notes/captions, a Table-of-Contents side panel, a Ctrl+Shift+F
 * search overlay, a visual whole-project reorder modal, and an export dialog.
 */
const ShotTakeManagerWorkspace: React.FC<ShotTakeManagerWorkspaceProps> = ({ shotPrompts, setShotPrompts }) => {
  const [search, setSearch] = useState('');
  const [onlyMultiTake, setOnlyMultiTake] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [searchPanelOpen, setSearchPanelOpen] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());

  const updateShot = (target: ShotPrompt, updated: ShotPrompt) => {
    if (target.shotId) {
      setShotPrompts(shotPrompts.map((s) => (s.shotId === target.shotId ? updated : s)));
      return;
    }
    const index = shotPrompts.indexOf(target);
    if (index === -1) return;
    setShotPrompts(shotPrompts.map((s, i) => (i === index ? updated : s)));
  };

  const scrollToShot = (shot: ShotPrompt) => {
    const el = cardRefs.current.get(shotKey(shot));
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Ctrl+Shift+F opens the richer search overlay; Escape closes it. This is in addition to the
  // plain search box below, which keeps filtering the visible list as it always has.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchPanelOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return shotPrompts.filter((shot) => {
      if (onlyMultiTake) {
        const total = takeCount(shot, 'image') + takeCount(shot, 'video') + takeCount(shot, 'audio');
        if (total <= 1) return false;
      }
      if (!query) return true;
      const label = shotDisplayLabel(shot).toLowerCase();
      const shotNumber = String(shot.shot);
      return label.includes(query) || shotNumber.includes(query);
    });
  }, [shotPrompts, search, onlyMultiTake]);

  return (
    <div className="app-page-scroll">
      <section className="app-page">
        <ActionBar title="Shot & Take Manager" hint="Browse, reorder, select and archive every picture, clip and voice take, by shot.">
          <input
            className="app-page__search"
            type="search"
            placeholder="Search by shot label or number"
            aria-label="Search shots"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="app-button app-secondary" onClick={() => setTocOpen((v) => !v)} aria-pressed={tocOpen}>
            {tocOpen ? 'Hide' : 'Show'} contents
          </button>
          <button type="button" className="app-button app-secondary" onClick={() => setReorderOpen(true)} disabled={shotPrompts.length === 0}>
            Reorder visually
          </button>
          <button type="button" className="app-button app-secondary" onClick={() => setExportOpen(true)} disabled={shotPrompts.length === 0}>
            Export...
          </button>
        </ActionBar>

        {message && (
          <div className="text-xs app-card" style={{ padding: '0.5rem 0.75rem', marginBottom: '0.5rem' }}>
            {message}
          </div>
        )}

        <div className="app-filter-row" role="group" aria-label="Filter shots">
          <button
            type="button"
            className={`app-filter${onlyMultiTake ? ' is-active' : ''}`}
            aria-pressed={onlyMultiTake}
            onClick={() => setOnlyMultiTake((v) => !v)}
          >
            Only shots with more than one take
          </button>
        </div>

        <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
          {tocOpen && <TocPanel shotPrompts={shotPrompts} onJump={scrollToShot} />}

          <div style={{ flex: 1, minWidth: 0 }}>
            {shotPrompts.length === 0 ? (
              <div className="ck-empty">
                <div className="ck-empty__title">No shots yet</div>
                <p className="ck-empty__text">Add shots to your project's storyboard, then come back here to manage their takes.</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="ck-empty">
                <div className="ck-empty__title">No shots match</div>
                <p className="ck-empty__text">Try a different search, or turn off the "more than one take" filter.</p>
              </div>
            ) : (
              filtered.map((shot) => (
                <ShotTakeCard
                  key={shotKey(shot)}
                  shot={shot}
                  onChange={(updated) => updateShot(shot, updated)}
                  cardRef={(el) => {
                    if (el) cardRefs.current.set(shotKey(shot), el);
                    else cardRefs.current.delete(shotKey(shot));
                  }}
                />
              ))
            )}
          </div>
        </div>
      </section>

      {searchPanelOpen && (
        <SearchPanel
          shotPrompts={shotPrompts}
          onClose={() => setSearchPanelOpen(false)}
          onJump={(shot) => scrollToShot(shot)}
        />
      )}

      {reorderOpen && (
        <ReorderModal
          shotPrompts={shotPrompts}
          setShotPrompts={setShotPrompts}
          onClose={() => setReorderOpen(false)}
        />
      )}

      {exportOpen && (
        <ExportDialog
          shotPrompts={shotPrompts}
          onClose={() => setExportOpen(false)}
          onMessage={(text) => setMessage(text)}
        />
      )}
    </div>
  );
};

export default ShotTakeManagerWorkspace;
