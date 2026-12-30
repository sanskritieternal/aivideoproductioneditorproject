import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../hooks/useDialogFocus';

export type TakeViewerProps = {
  /** Shown in the header, for example "Shot 3". */
  title: string;
  kind: 'image' | 'video';
  takes: string[];
  /** The take that is in use now. */
  currentIndex: number;
  /** Open one take large, or two side by side. */
  compare?: boolean;
  onUse?: (url: string, index: number) => void;
  onClose: () => void;
};

const clamp = (index: number, length: number) => Math.max(0, Math.min(index, length - 1));

/** The one window for looking at a shot's takes: one large, or two side by side (audit WP-42). */
export const TakeViewer: React.FC<TakeViewerProps> = ({ title, kind, takes, currentIndex, compare: startCompare = false, onUse, onClose }) => {
  const current = clamp(currentIndex, takes.length);
  const [compare, setCompare] = useState(startCompare && takes.length > 1);
  const [left, setLeft] = useState(current);
  const [right, setRight] = useState(current === takes.length - 1 ? Math.max(0, current - 1) : current + 1);
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, true, onClose);
  const word = kind === 'video' ? 'Clip' : 'Picture';

  const pane = (index: number, choose: (next: number) => void, side: string) => {
    const at = clamp(index, takes.length);
    const url = takes[at];
    const label = `${word} ${at + 1} of ${takes.length}`;
    return (
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
          <button type="button" className="app-button app-secondary text-xs" aria-label={`Previous take${side}`} disabled={at === 0} onClick={() => choose(at - 1)}>‹</button>
          <select className="app-select" style={{ width: 'auto' }} aria-label={`Take${side}`} value={at} onChange={(event) => choose(Number(event.target.value))}>
            {takes.map((_, i) => <option key={i} value={i}>{word} {i + 1}{i === current ? ' (in use)' : ''}</option>)}
          </select>
          <button type="button" className="app-button app-secondary text-xs" aria-label={`Next take${side}`} disabled={at === takes.length - 1} onClick={() => choose(at + 1)}>›</button>
          <span style={{ flex: 1 }} />
          {onUse && <button type="button" className="app-button app-secondary text-xs" disabled={at === current} onClick={() => onUse(url, at)}>{at === current ? 'In use' : 'Use this one'}</button>}
        </div>
        <div style={{ background: '#000', borderRadius: 8, display: 'grid', placeItems: 'center' }}>
          {kind === 'video'
            ? <video key={url} src={url} controls playsInline aria-label={label} style={{ maxWidth: '100%', maxHeight: compare ? '60vh' : '72vh' }} />
            : <img src={url} alt={`${title}, ${label}`} style={{ maxWidth: '100%', maxHeight: compare ? '60vh' : '72vh', objectFit: 'contain' }} />}
        </div>
      </div>
    );
  };

  const playBoth = () => ref.current?.querySelectorAll('video').forEach((video) => { video.currentTime = 0; void video.play().catch(() => undefined); });

  if (!takes.length) return null;
  return createPortal(
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} className="app-confirm" role="dialog" aria-modal="true" aria-label={`${title}: ${compare ? 'compare takes' : 'large view'}`} data-testid="take-viewer" style={{ width: 'min(1400px, 96vw)', maxWidth: '96vw', maxHeight: '94vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
          <h3 className="app-confirm__title" style={{ margin: 0 }}>{title}</h3>
          <span style={{ flex: 1 }} />
          {compare && kind === 'video' && <button type="button" className="app-button app-secondary text-xs" onClick={playBoth}>Play both</button>}
          {takes.length > 1 && <button type="button" className="app-button app-secondary text-xs" onClick={() => setCompare((value) => !value)}>{compare ? 'Show one large' : 'Compare two'}</button>}
          {compare && <button type="button" className="app-button app-secondary text-xs" onClick={() => { setLeft(right); setRight(left); }}>Swap</button>}
          <button type="button" className="app-button app-secondary text-xs" onClick={onClose}>Close</button>
        </div>
        {compare
          ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12 }}>{pane(left, setLeft, ' on the left')}{pane(right, setRight, ' on the right')}</div>
          : pane(left, setLeft, '')}
      </div>
    </div>,
    document.body,
  );
};
