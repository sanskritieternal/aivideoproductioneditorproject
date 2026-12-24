/**
 * Shared page parts of the new look (plan 96 stage 2). Thin wrappers over the `ck-*` classes at the
 * end of index.css. Buttons stay the shared `app-button` classes; a bar carries one `app-primary`.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ApertureIcon, AudioIcon, CameraIcon, CreditCardIcon, ImageIcon, MaximizeIcon, MusicNoteIcon, SparklesIcon, TransformIcon, VideoIcon } from '../icons';

type Children = { children?: React.ReactNode };

/** Small pill for a button that spends credits. Put it inside the button. */
export const CreditsMark: React.FC<{ label?: string }> = ({ label = 'credits' }) => (
  <span className="ck-credits">{label}</span>
);

/**
 * Sticky bar at the top of a page: title and hint on the left, actions on the right (one filled main button).
 * The title is a real heading: h1 for a page-level bar (a page has one), `as="h2"` where the page already has an h1.
 */
export const ActionBar: React.FC<Children & { title: string; hint?: string; as?: 'h1' | 'h2'; hideTitle?: boolean }> = ({ title, hint, as: Heading = 'h1', hideTitle, children }) => (
  <div className="ck-bar" role="toolbar" aria-label={title}>
    <div>
      {/* Where the page already shows this name above the bar, it is not said twice (plan 106, G9). */}
      {hideTitle ? null : <Heading className="ck-bar__title">{title}</Heading>}
      {hint ? <div className="ck-bar__hint">{hint}</div> : null}
    </div>
    <div className="ck-bar__end">{children}</div>
  </div>
);

export interface SetupChip { id: string; label: string; value: string; on?: boolean; title?: string }

const CHIP_ICONS: Record<string, React.FC<{ className?: string }>> = {
  aspect: TransformIcon, format: TransformIcon, frame: TransformIcon, model: SparklesIcon, size: MaximizeIcon, resolution: MaximizeIcon,
  cost: CreditCardIcon, camera: CameraIcon, lens: ApertureIcon, video: VideoIcon, image: ImageIcon, voice: AudioIcon, sound: AudioIcon, music: MusicNoteIcon,
};
const SetupChipIcon: React.FC<{ id: string }> = ({ id }) => {
  const Icon = CHIP_ICONS[id];
  return Icon ? <Icon className="w-3.5 h-3.5 shrink-0 text-accent" /> : null;
};

/** Row of setup chips with a folded drawer for the rest of the settings. */
export const SetupChips: React.FC<Children & {
  chips: SetupChip[];
  onChip?: (id: string) => void;
  drawerTitle?: string;
  drawerSummary?: string;
}> = ({ chips, onChip, drawerTitle = 'More settings', drawerSummary, children }) => (
  <div className="ck-setup">
    <div className="ck-setup__chips">
      {chips.map((chip) => (
        <button key={chip.id} type="button" title={chip.title} className={`ck-setup__chip${chip.on ? ' ck-setup__chip--on' : ''}`} onClick={() => onChip?.(chip.id)}>
          <SetupChipIcon id={chip.id} /><span>{chip.label}</span>{chip.value}
        </button>
      ))}
    </div>
    {children ? (
      <details className="ck-setup__drawer">
        <summary>{drawerTitle}{drawerSummary ? <small>{drawerSummary}</small> : null}</summary>
        <div className="ck-setup__body">{children}</div>
      </details>
    ) : null}
  </div>
);

/** A sideways strip with a soft edge and arrow buttons when there is more to see (plan 106, S7). */
export const ScrollStrip: React.FC<Children & { className: string; label: string }> = ({ className, label, children }) => {
  const ref = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const measure = () => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setMore((was) => (was.left === left && was.right === right ? was : { left, right }));
  };
  useEffect(measure);
  useEffect(() => {
    if (!ref.current || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const move = (direction: number) => ref.current?.scrollBy({ left: direction * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <div className="scroll-strip">
      {more.left && <button type="button" className="scroll-strip__arrow" aria-label="Scroll left" onClick={() => move(-1)}>‹</button>}
      <nav ref={ref} className={`${className}${more.left ? ' scroll-strip--left' : ''}${more.right ? ' scroll-strip--right' : ''}`} aria-label={label} onScroll={measure}>{children}</nav>
      {more.right && <button type="button" className="scroll-strip__arrow" aria-label="Scroll right" onClick={() => move(1)}>›</button>}
    </div>
  );
};

/** Main area plus a sticky inspector panel on the right. */
export const SplitWithInspector: React.FC<Children & { inspector: React.ReactNode; inspectorTitle: string }> = ({ inspector, inspectorTitle, children }) => (
  <div className="ck-split">
    <div className="ck-split__main">{children}</div>
    <aside className="ck-insp" aria-label={inspectorTitle}>
      <div className="ck-insp__title">{inspectorTitle}</div>
      {inspector}
    </aside>
  </div>
);

/** A group of tools: each row is a name, a one-line reason and its button. */
export const ToolGroup: React.FC<Children & { title: string; count?: string }> = ({ title, count, children }) => (
  <section className="ck-group">
    <div className="ck-group__head">
      <h3 className="ck-group__title">{title}</h3>
      {count ? <span className="ck-group__count">{count}</span> : null}
    </div>
    {children}
  </section>
);

export const ToolRow: React.FC<Children & { name: string; why: string }> = ({ name, why, children }) => (
  <div className="ck-tool">
    <div className="ck-tool__text">
      <span className="ck-tool__name">{name}</span>
      <span className="ck-tool__why">{why}</span>
    </div>
    {children}
  </div>
);

/** Empty state: says what to do next. */
export const EmptyState: React.FC<Children & { title: string; text: string }> = ({ title, text, children }) => (
  <div className="ck-empty">
    <div className="ck-empty__title">{title}</div>
    <p className="ck-empty__text">{text}</p>
    {children}
  </div>
);

/** Look of the confirm dialog. The dialog host decides when it shows. */
export const ConfirmDialog: React.FC<Children & { title: string; text: string }> = ({ title, text, children }) => (
  <div className="ck-confirm-bg">
    <div className="ck-confirm" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="ck-confirm__title">{title}</div>
      <p className="ck-confirm__text">{text}</p>
      <div className="ck-confirm__actions">{children}</div>
    </div>
  </div>
);
