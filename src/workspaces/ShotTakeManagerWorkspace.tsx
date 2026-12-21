import React, { useMemo, useState } from 'react';
import type { ShotPrompt } from '../types.ts';
import { archiveTake, reorderTakes, restoreTake, selectTake, takeCount, type TakeKind } from '../takeManager/takeManagerService.ts';
import { ActionBar } from '../components/calm/CalmParts';

interface ShotTakeManagerWorkspaceProps {
  shotPrompts: ShotPrompt[];
  setShotPrompts: (next: ShotPrompt[]) => void;
}

const kindLabel: Record<TakeKind, string> = { image: 'Pictures', video: 'Clips' };

const shotDisplayLabel = (shot: ShotPrompt): string => {
  if (shot.shotLabel) return shot.shotLabel;
  const scene = shot.sceneNumber ? `Scene ${shot.sceneNumber}, ` : '';
  return `${scene}Shot ${shot.shot}`;
};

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

/** One take thumbnail (picture or clip) inside a shot's take strip. */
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
      ) : (
        <video src={url} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      )}
      <span
        style={{
          position: 'absolute', top: '0.25rem', left: '0.25rem', fontSize: '0.65rem', fontWeight: 700,
          padding: '0.1rem 0.35rem', borderRadius: 'var(--radius-sm)', background: 'rgb(0 0 0 / 0.55)', color: '#fff',
        }}
      >
        v{index + 1}
      </span>
      {isSelected && (
        <span
          title="Currently selected"
          style={{
            position: 'absolute', top: '0.25rem', right: '0.25rem', fontSize: '0.7rem', fontWeight: 700,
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

/** One shot's picture or clip strip, with drag-to-reorder and an archived drawer. */
const TakeStrip: React.FC<{
  shot: ShotPrompt;
  kind: TakeKind;
  onChange: (next: ShotPrompt) => void;
}> = ({ shot, kind, onChange }) => {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);

  const liveKey = kind === 'image' ? 'imageVersions' : 'videoVersions';
  const archiveKey = kind === 'image' ? 'archivedImageVersions' : 'archivedVideoVersions';
  const selectedKey = kind === 'image' ? 'selectedVersionIndex' : 'selectedVideoIndex';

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
                  ) : (
                    <video src={url} muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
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

/** One shot's card: label, picture strip and clip strip. */
const ShotTakeCard: React.FC<{ shot: ShotPrompt; onChange: (next: ShotPrompt) => void }> = ({ shot, onChange }) => (
  <article className="app-card" style={{ padding: '1rem' }}>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
      <h3 style={{ margin: 0, fontSize: 'var(--fs-md)', fontWeight: 650 }}>{shotDisplayLabel(shot)}</h3>
      {shot.sceneShotNumber ? <span className="text-xs" style={{ opacity: 0.6 }}>Shot {shot.sceneShotNumber} of its scene</span> : null}
    </div>
    <TakeStrip shot={shot} kind="image" onChange={onChange} />
    <TakeStrip shot={shot} kind="video" onChange={onChange} />
  </article>
);

/**
 * Shot & Take Manager (plan 101): a by-shot grid for browsing and managing
 * picture and clip takes, independent from the Library/Asset Library page.
 */
const ShotTakeManagerWorkspace: React.FC<ShotTakeManagerWorkspaceProps> = ({ shotPrompts, setShotPrompts }) => {
  const [search, setSearch] = useState('');
  const [onlyMultiTake, setOnlyMultiTake] = useState(false);

  const updateShot = (target: ShotPrompt, updated: ShotPrompt) => {
    if (target.shotId) {
      setShotPrompts(shotPrompts.map((s) => (s.shotId === target.shotId ? updated : s)));
      return;
    }
    const index = shotPrompts.indexOf(target);
    if (index === -1) return;
    setShotPrompts(shotPrompts.map((s, i) => (i === index ? updated : s)));
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return shotPrompts.filter((shot) => {
      if (onlyMultiTake) {
        const total = takeCount(shot, 'image') + takeCount(shot, 'video');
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
        <ActionBar title="Shot & Take Manager" hint="Browse, reorder, select and archive every picture and clip take, by shot.">
          <input
            className="app-page__search"
            type="search"
            placeholder="Search by shot label or number"
            aria-label="Search shots"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </ActionBar>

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
            <ShotTakeCard key={shot.shotId ?? `shot-${shot.shot}`} shot={shot} onChange={(updated) => updateShot(shot, updated)} />
          ))
        )}
      </section>
    </div>
  );
};

export default ShotTakeManagerWorkspace;
