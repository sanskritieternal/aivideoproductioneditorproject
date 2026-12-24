import React, { useEffect, useMemo, useRef, useState } from 'react';
import { groupImageModels, type ImageModelOptionLike } from './imageGenModelUtils.ts';

export type ImageModelPickerOption = ImageModelOptionLike & { icon?: string };

type Props<T extends ImageModelPickerOption> = {
  options: T[];
  value: string;
  onChange: (id: T['id']) => void;
  referenceLimits: Record<string, number | undefined>;
  /** Number of reference images currently attached; models that ignore them get flagged. */
  referenceCount: number;
  /** Short price hint per model, e.g. "~$0.04" or "local". */
  priceHint?: (id: string) => string | null;
  /** Optional status line per model (for example the verification state). */
  statusText?: (id: string) => string | null;
};

const ModelIcon: React.FC<{ option: ImageModelPickerOption; size: 'sm' | 'md' }> = ({ option, size }) => {
  const cls = size === 'sm' ? 'w-5 h-5 rounded' : 'w-8 h-8 rounded-md';
  return option.icon ? (
    <img src={option.icon} className={`${cls} object-contain bg-inset flex-shrink-0`} alt="" />
  ) : (
    <div className={`${cls} bg-card border border-line flex items-center justify-center flex-shrink-0`}>
      <span className="text-[10px] uppercase font-bold text-fg-muted">{option.provider[0]}</span>
    </div>
  );
};

/** Searchable, grouped model picker for the Images page. */
export function ImageModelPicker<T extends ImageModelPickerOption>({ options, value, onChange, referenceLimits, referenceCount, priceHint, statusText }: Props<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const selected = options.find((option) => option.id === value);

  const groups = useMemo(() => groupImageModels(options, query), [options, query]);
  const flat = useMemo(() => groups.flatMap((group) => group.models), [groups]);

  useEffect(() => {
    if (!open) return;
    setHighlight(Math.max(0, flat.findIndex((option) => option.id === value)));
    const handle = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handle);
    requestAnimationFrame(() => searchRef.current?.focus());
    return () => document.removeEventListener('mousedown', handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => { setHighlight(0); }, [query]);

  const choose = (option: T) => {
    onChange(option.id);
    setOpen(false);
    setQuery('');
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setHighlight((h) => Math.min(flat.length - 1, h + 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setHighlight((h) => Math.max(0, h - 1)); }
    else if (event.key === 'Enter') { event.preventDefault(); if (flat[highlight]) choose(flat[highlight]); }
    else if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
  };

  const referenceBadge = (id: string) => {
    const limit = referenceLimits[id] ?? 0;
    if (limit <= 0) {
      return (
        <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${referenceCount > 0 ? 'border-warn/40 text-warn' : 'border-line text-fg-subtle'}`}>
          text only
        </span>
      );
    }
    return <span className="text-[10px] px-1.5 py-0.5 rounded-full border border-success/30 text-success">Up to {limit} references</span>;
  };

  return (
    <div ref={rootRef} className="relative" data-automation-id="image-gen.model-picker">
      <button
        type="button"
        className="app-input w-full flex items-center justify-between gap-3 text-left hover:border-accent/50"
        onClick={() => setOpen((prev) => !prev)}
        data-automation-id="image-gen.model-picker.toggle"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex items-center gap-3 min-w-0">
          {selected && <ModelIcon option={selected} size="sm" />}
          <span className="text-fg text-sm font-medium truncate">{selected?.label ?? value}</span>
        </span>
        <span className="flex items-center gap-2 flex-shrink-0">
          {referenceBadge(value)}
          <span className="text-fg-subtle text-xs">▼</span>
        </span>
      </button>
      {open && (
        <div className="absolute top-full left-0 right-0 mt-2 z-30 app-menu border border-accent/20 rounded-2xl shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-line">
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={`Search ${options.length} models… (e.g. "seedream edit", "flux", "local")`}
              className="app-input w-full"
              data-automation-id="image-gen.model-picker.search"
            />
          </div>
          <div className="max-h-[420px] overflow-y-auto" role="listbox">
            {groups.length === 0 && <div className="p-4 text-sm text-fg-subtle">No model matches “{query}”.</div>}
            {groups.map((group) => (
              <div key={group.id}>
                <div className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-[0.18em] text-fg-subtle">{group.label}</div>
                {group.models.map((option) => {
                  const index = flat.indexOf(option);
                  const isSelected = option.id === value;
                  const price = priceHint?.(option.id);
                  return (
                    <div
                      key={option.id}
                      role="option"
                      aria-selected={isSelected}
                      className={`px-3 py-2 cursor-pointer flex items-start gap-3 transition-colors ${index === highlight ? 'bg-accent/12' : ''} ${isSelected ? 'text-accent' : 'text-fg'}`}
                      onMouseEnter={() => setHighlight(index)}
                      onClick={() => choose(option)}
                      data-automation-id={`image-gen.model-picker.option.${option.id}`}
                    >
                      <ModelIcon option={option} size="md" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-medium">{option.label}</span>
                          {referenceBadge(option.id)}
                          {price && <span className="text-[10px] text-fg-subtle">{price}</span>}
                          {isSelected && <span className="text-[10px] text-accent">✓</span>}
                        </div>
                        {option.goodFor && <div className="text-[11px] text-fg-muted leading-snug line-clamp-2">{option.goodFor}</div>}
                        {statusText?.(option.id) && <span className="model-capability-status mt-1 inline-block">{statusText(option.id)}</span>}
                      </div>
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
}
