import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flatEnabled, groupOptions, pushRecent, stepIndex, type SearchOption } from './searchSelectModel';

type Props = {
  value: string;
  options: readonly SearchOption[];
  onChange: (id: string) => void;
  ariaLabel: string;
  /** Shown when `value` is not in the list. */
  placeholder?: string;
  /** Remembers the last few choices under this name (browser store) and lists them first. Leave out for no memory. */
  recentKey?: string;
  className?: string;
  disabled?: boolean;
  /** Test and audit hook, put on the button. */
  automationId?: string;
};

const RECENT_PREFIX = 'search_select_recent_v1:';

const readRecent = (key: string | undefined): string[] => {
  if (!key) return [];
  try {
    const raw = window.localStorage.getItem(RECENT_PREFIX + key);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((entry): entry is string => typeof entry === 'string') : [];
  } catch { return []; }
};

/**
 * A dropdown with a search box and a scrolling list, for long lists (20 to 30 models and more). Type to narrow it, arrow keys and
 * Enter to choose, Escape to close; the last few choices are listed first. Options can be disabled with a reason (a size the model
 * cannot make), and stay visible so the person sees why.
 */
export const SearchSelect: React.FC<Props> = ({ value, options, onChange, ariaLabel, placeholder = 'Choose...', recentKey, className, disabled, automationId }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [recent, setRecent] = useState<string[]>(() => readRecent(recentKey));

  const groups = useMemo(() => groupOptions(options, query, recent), [options, query, recent]);
  const flat = useMemo(() => flatEnabled(groups), [groups]);
  const current = options.find((option) => option.id === value);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  useEffect(() => { if (open) { setQuery(''); setRecent(readRecent(recentKey)); setActive(-1); window.setTimeout(() => inputRef.current?.focus(), 0); } }, [open, recentKey]);
  useEffect(() => { setActive(query.trim() ? (flat.length > 0 ? 0 : -1) : -1); }, [query, flat.length]);
  useEffect(() => {
    if (active < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-option-id="${CSS.escape(flat[active]?.id || '')}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, flat]);

  const choose = (option: SearchOption) => {
    if (option.disabled) return;
    if (recentKey) {
      const next = pushRecent(readRecent(recentKey), option.id);
      try { window.localStorage.setItem(RECENT_PREFIX + recentKey, JSON.stringify(next)); } catch { /* not saved */ }
    }
    onChange(option.id);
    setOpen(false);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); setOpen(false); return; }
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((index) => stepIndex(index, 1, flat.length)); return; }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive((index) => stepIndex(index < 0 ? 0 : index, -1, flat.length)); return; }
    if (event.key === 'Enter' && active >= 0 && flat[active]) { event.preventDefault(); choose(flat[active]); }
  };

  return (
    <div ref={rootRef} className={`relative ${className || 'min-w-[220px]'}`} onKeyDown={open ? onKeyDown : undefined}>
      <button
        type="button"
        className="app-input w-full flex items-center justify-between gap-2 text-left bg-panel border-line hover:border-accent/50 py-1.5 px-2 rounded"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        data-automation-id={automationId}
        onClick={() => setOpen((was) => !was)}
      >
        <span className={`text-xs font-bold truncate ${current ? 'text-fg' : 'text-fg-muted'}`}>{current ? current.label : (value || placeholder)}</span>
        <span className="text-fg-subtle text-[10px] shrink-0" aria-hidden="true">▼</span>
      </button>
      {open && (
        <div className="absolute top-full left-0 z-50 mt-1 w-full min-w-[280px] bg-panel border border-accent/30 rounded shadow-2xl" role="listbox" aria-label={ariaLabel}>
          <div className="p-2">
            <input
              ref={inputRef}
              type="text"
              className="app-input text-xs"
              placeholder="Search..."
              aria-label={`Search ${ariaLabel}`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div ref={listRef} className="max-h-[260px] overflow-y-auto border-t border-line/80">
            {groups.length === 0 && <div className="p-3 text-xs text-fg-muted">Nothing matches "{query}".</div>}
            {groups.map((group) => (
              <div key={group.heading || '_'}>
                {group.heading && <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-fg-muted bg-card sticky top-0">{group.heading}</div>}
                {group.options.map((option) => {
                  const isActive = flat[active]?.id === option.id;
                  return (
                    <div
                      key={`${group.heading}:${option.id}`}
                      role="option"
                      aria-selected={option.id === value}
                      aria-disabled={option.disabled || undefined}
                      data-option-id={option.id}
                      title={option.disabled ? option.disabledReason : undefined}
                      className={`px-2 py-1.5 border-b border-line/60 last:border-0 flex items-start justify-between gap-2 ${option.disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-accent/40'} ${option.id === value ? 'bg-accent-fill/40' : ''} ${isActive ? 'bg-accent/30' : ''}`}
                      onClick={() => choose(option)}
                      onMouseEnter={() => { const index = flat.findIndex((entry) => entry.id === option.id); if (index >= 0) setActive(index); }}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className={`text-[11px] font-bold ${option.disabled ? 'text-fg-muted opacity-60' : option.id === value ? 'text-accent' : 'text-fg'}`}>{option.label}</span>
                        {(option.disabled ? option.disabledReason : option.hint) && <span className="text-[10px] leading-snug text-fg-muted">{option.disabled ? option.disabledReason : option.hint}</span>}
                      </div>
                      {option.badge && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-line text-fg-muted shrink-0">{option.badge}</span>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
