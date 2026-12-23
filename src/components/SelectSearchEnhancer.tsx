import React, { useEffect, useMemo, useRef, useState } from 'react';
import { choicesFor, shouldSearch, startIndex, stepRow, type SelectChoice } from './selectSearchModel';

/**
 * Gives every long dropdown of the app a search box, without touching the page that owns it. It is mounted once (App.tsx), watches for a
 * click (or Enter / Space) on a plain <select> with eight choices or more, and shows a list with a search box in its place. The pick is
 * written back to the real <select> and a normal change event is sent, so the page reacts exactly as it does to the browser's own list.
 * A select can opt out with data-native-select; shorter lists, multi-selects and list boxes are left alone.
 */

const factsOf = (select: HTMLSelectElement) => ({
  multiple: select.multiple,
  size: select.size,
  disabled: select.disabled,
  optionCount: select.options.length,
  optOut: select.hasAttribute('data-native-select'),
});

const readChoices = (select: HTMLSelectElement): SelectChoice[] =>
  Array.from(select.options).map((option, index) => {
    const parent = option.parentElement;
    const group = parent instanceof HTMLOptGroupElement ? parent.label : undefined;
    return { index, value: option.value, label: (option.label || option.textContent || '').trim() || option.value, group, disabled: option.disabled || (parent instanceof HTMLOptGroupElement && parent.disabled) };
  });

const nameOf = (select: HTMLSelectElement): string =>
  select.getAttribute('aria-label') || select.title || (select.id ? document.querySelector(`label[for="${CSS.escape(select.id)}"]`)?.textContent?.trim() : '') || select.closest('label')?.textContent?.trim().slice(0, 40) || 'this list';

type Place = { left: number; width: number; top?: number; bottom?: number; maxHeight: number };

const placeFor = (select: HTMLSelectElement): Place => {
  const rect = select.getBoundingClientRect();
  const below = window.innerHeight - rect.bottom - 12;
  const above = rect.top - 12;
  const width = Math.min(Math.max(rect.width, 280), window.innerWidth - 16);
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  const wantsAbove = below < 300 && above > below;
  return wantsAbove
    ? { left, width, bottom: window.innerHeight - rect.top + 4, maxHeight: Math.max(160, Math.min(420, above)) }
    : { left, width, top: rect.bottom + 4, maxHeight: Math.max(160, Math.min(420, below)) };
};

const setSelected = (select: HTMLSelectElement, index: number) => {
  if (select.selectedIndex === index) return;
  select.selectedIndex = index;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
};

export const SelectSearchEnhancer: React.FC = () => {
  const [select, setSelect] = useState<HTMLSelectElement | null>(null);
  const [choices, setChoices] = useState<SelectChoice[]>([]);
  const [place, setPlace] = useState<Place | null>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const open = (target: HTMLSelectElement) => {
    const list = readChoices(target);
    setChoices(list);
    setPlace(placeFor(target));
    setQuery('');
    setSelect(target);
    const at = list.findIndex((choice) => choice.index === target.selectedIndex && !choice.disabled);
    setActive(at);
  };
  const close = (giveFocusBack = true) => {
    setSelect((current) => { if (current && giveFocusBack && current.isConnected) current.focus({ preventScroll: true }); return null; });
  };

  // Open on a click or key on a long select.
  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 0) return;
      const target = (event.target as Element | null)?.closest?.('select');
      if (!target || !shouldSearch(factsOf(target))) return;
      if (panelRef.current?.contains(target)) return;
      event.preventDefault();
      event.stopPropagation();
      target.focus({ preventScroll: true });
      open(target);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLSelectElement ? event.target : null;
      if (!target || !shouldSearch(factsOf(target))) return;
      const opens = event.key === 'Enter' || event.key === ' ' || event.key === 'F4' || (event.altKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp'));
      if (!opens || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      open(target);
    };
    document.addEventListener('mousedown', onMouseDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => { document.removeEventListener('mousedown', onMouseDown, true); document.removeEventListener('keydown', onKeyDown, true); };
  }, []);

  // While open: close on an outside click, a scroll elsewhere, a resize, or when the select leaves the page.
  useEffect(() => {
    if (!select) return;
    const onDown = (event: MouseEvent) => { if (!panelRef.current?.contains(event.target as Node)) close(false); };
    const onScroll = (event: Event) => { if (!panelRef.current?.contains(event.target as Node)) close(false); };
    const onResize = () => close(false);
    const watch = window.setInterval(() => { if (!select.isConnected || select.disabled) close(false); }, 400);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => { document.removeEventListener('mousedown', onDown, true); document.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onResize); window.clearInterval(watch); };
  }, [select]);

  const shown = useMemo(() => choicesFor(choices, query), [choices, query]);
  useEffect(() => { if (select) setActive(startIndex(shown, select.value, query)); }, [shown, query, select]);
  useEffect(() => {
    if (active < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-choice="${shown[active]?.index}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, shown]);

  if (!select || !place) return null;

  const choose = (choice: SelectChoice) => {
    if (choice.disabled) return;
    setSelected(select, choice.index);
    close(true);
  };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
    if (event.key === 'Tab') { close(true); return; }
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((at) => stepRow(shown, at, 1)); return; }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive((at) => stepRow(shown, at < 0 ? 0 : at, -1)); return; }
    if (event.key === 'Home') { event.preventDefault(); setActive(shown.findIndex((choice) => !choice.disabled)); return; }
    if (event.key === 'End') { event.preventDefault(); for (let at = shown.length - 1; at >= 0; at -= 1) if (!shown[at].disabled) { setActive(at); break; } return; }
    if (event.key === 'Enter' && active >= 0 && shown[active]) { event.preventDefault(); choose(shown[active]); }
  };

  const label = nameOf(select);
  let lastGroup: string | undefined;
  return (
    <div
      ref={panelRef}
      className="fixed z-[100000] bg-panel border border-accent/30 rounded shadow-2xl flex flex-col"
      style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight }}
      role="dialog"
      aria-label={`Choose: ${label}`}
      data-automation-id="select-search-panel"
      onKeyDown={onKeyDown}
    >
      <input
        ref={inputRef}
        type="text"
        className="app-input w-[calc(100%-1rem)] m-2 text-xs shrink-0"
        placeholder={`Search ${choices.length} choices...`}
        aria-label={`Search ${label}`}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div ref={listRef} className="overflow-y-auto border-t border-line/80 min-h-0" role="listbox" aria-label={label}>
        {shown.length === 0 && <div className="p-3 text-xs text-fg-muted">Nothing matches "{query}".</div>}
        {shown.map((choice, row) => {
          const heading = choice.group && choice.group !== lastGroup ? choice.group : undefined;
          lastGroup = choice.group;
          const isCurrent = choice.index === select.selectedIndex;
          return (
            <React.Fragment key={choice.index}>
              {heading && <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-fg-muted bg-card sticky top-0">{heading}</div>}
              <div
                role="option"
                aria-selected={isCurrent}
                aria-disabled={choice.disabled || undefined}
                data-choice={choice.index}
                className={`px-2 py-1.5 text-[11px] border-b border-line/60 last:border-0 ${choice.disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${row === active ? 'bg-accent/15' : ''} ${isCurrent ? 'font-bold text-accent' : 'text-fg'}`}
                onClick={() => choose(choice)}
                onMouseEnter={() => { if (!choice.disabled) setActive(row); }}
              >
                {choice.label}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
