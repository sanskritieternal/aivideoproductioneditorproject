import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AddIcon } from '../../components/icons';

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode; wide?: boolean }> = ({ label, hint, children, wide }) => (
  <label className={`sg-field ${wide ? 'sg-field--wide' : ''}`}>
    <span className="sg-field__label">{label}</span>
    {children}
    {hint && <span className="sg-hint">{hint}</span>}
  </label>
);

export const cleanLines = (text: string): string[] => text.split('\n').map((line) => line.trim()).filter(Boolean);
export const cleanCommas = (text: string): string[] => text.split(',').map((part) => part.trim()).filter(Boolean);
export const linesText = (list: string[]): string => list.join('\n');
export const commasText = (list: string[]): string => list.join(', ');

/** A text box that holds one item per line. The text is kept while typing; the parent gets the cleaned list. With `addLabel` a button starts a new line and puts the cursor on it. */
export const LinesBox: React.FC<{ label: string; hint?: string; value: string[]; onChange: (next: string[]) => void; rows?: number; addLabel?: string }> = ({ label, hint, value, onChange, rows = 4, addLabel }) => {
  const [text, setText] = useState(() => value.join('\n'));
  const box = useRef<HTMLTextAreaElement | null>(null);
  const addLine = () => {
    setText((current) => (current === '' || current.endsWith('\n') ? current : `${current}\n`));
    window.setTimeout(() => { const element = box.current; if (element) { element.focus(); element.setSelectionRange(element.value.length, element.value.length); } }, 0);
  };
  useEffect(() => {
    // Keep the typed text unless the list was changed from outside (another item opened, or a reset).
    setText((current) => (cleanLines(current).join('\n') === value.join('\n') ? current : value.join('\n')));
  }, [value]);
  return (
    <Field label={label} hint={hint} wide>
      <textarea
        ref={box}
        className="sg-input sg-textarea"
        rows={Math.max(rows, Math.min(14, text.split('\n').length + 1))}
        value={text}
        onChange={(event) => { setText(event.target.value); onChange(cleanLines(event.target.value)); }}
        onBlur={() => setText((current) => cleanLines(current).join('\n'))}
      />
      {addLabel && <button type="button" className="app-button app-secondary sg-add-rule" onClick={addLine}>+ {addLabel}</button>}
    </Field>
  );
};

export type ListEntry = { id: string; label: string; sub?: string; group?: string; thumb?: string };

/** A list on the left (with a search box and a New button) and the editor of the chosen item on the right. */
export const MasterDetail: React.FC<{
  title: string;
  entries: ListEntry[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onNew?: () => void;
  newLabel?: string;
  empty: string;
  children: React.ReactNode;
  listFooter?: React.ReactNode;
  /** Filters or other controls shown under the search box. */
  listHeader?: React.ReactNode;
}> = ({ title, entries, selectedId, onSelect, onNew, newLabel = 'New', empty, children, listFooter, listHeader }) => {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? entries.filter((entry) => `${entry.label} ${entry.sub || ''} ${entry.group || ''}`.toLowerCase().includes(needle)) : entries;
  }, [entries, query]);
  const grouped = useMemo(() => {
    const map = new Map<string, ListEntry[]>();
    for (const entry of shown) map.set(entry.group || '', [...(map.get(entry.group || '') || []), entry]);
    return [...map.entries()];
  }, [shown]);
  return (
    <div className="sg-master">
      <aside className="sg-list" aria-label={title}>
        <div className="sg-list__head">
          <strong>{title} <span className="sg-hint">({entries.length})</span></strong>
          {onNew && <button type="button" className="app-button app-primary" onClick={onNew}><AddIcon className="w-4 h-4" /> {newLabel}</button>}
        </div>
        <input className="sg-input" type="search" placeholder="Search" aria-label={`Search ${title}`} value={query} onChange={(event) => setQuery(event.target.value)} />
        {listHeader}
        {entries.length === 0 && <p className="sg-hint">{empty}</p>}
        <div className="sg-list__scroll">
          {grouped.map(([group, items]) => (
            <div key={group || 'all'} className="sg-list__group">
              {group && <div className="sg-list__group-name">{group}</div>}
              <ul>
                {items.map((entry) => (
                  <li key={entry.id}>
                    <button type="button" className={`sg-list__item ${entry.id === selectedId ? 'is-selected' : ''}`} aria-current={entry.id === selectedId} onClick={() => onSelect(entry.id)}>
                      {entry.thumb && <img className="sg-list__thumb" src={entry.thumb} alt="" loading="lazy" />}
                      <span className="sg-list__label">{entry.label}</span>
                      {entry.sub && <em>{entry.sub}</em>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {listFooter}
      </aside>
      <section className="sg-editor">{children}</section>
    </div>
  );
};

/** Origin tag shown under an item's name. */
export const OriginNote: React.FC<{ origin: 'import' | 'user'; edited: boolean; sourceName?: string }> = ({ origin, edited, sourceName }) => (
  <p className="sg-hint">
    {origin === 'user' ? 'Made in the app.' : `Imported from ${sourceName || 'the old folder'}${edited ? ' and edited in the app. A later import leaves it alone.' : '.'}`}
  </p>
);

/** Keeps a local copy of an item to edit, reset whenever another item (or a newer save) arrives. */
export const useDraft = <T extends { id: string; updatedAt: string }>(item: T | null): [T | null, (patch: Partial<T>) => void, boolean, () => void] => {
  const [draft, setDraft] = useState<T | null>(item);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { setDraft(item); setDirty(false); }, [item?.id, item?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return [
    draft,
    (patch) => { setDraft((current) => (current ? { ...current, ...patch } : current)); setDirty(true); },
    dirty,
    () => { setDraft(item); setDirty(false); },
  ];
};

/** Offers a text as a file download (works in the browser and in the desktop app's window). */
export const downloadText = (name: string, text: string): void => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** "Used by runs": the runs that use a Library item, each a link that opens the run. */
export const UsedByRuns: React.FC<{ uses: Array<{ id: string; name: string }>; onOpen: (runId: string) => void }> = ({ uses, onOpen }) => (
  <p className="sg-hint" data-testid="used-by-runs">
    <strong>Used by runs:</strong>{' '}
    {uses.length === 0 ? 'no run yet.' : uses.map((use, index) => (
      <React.Fragment key={use.id}>{index > 0 && ', '}<button type="button" className="sg-link" onClick={() => onOpen(use.id)}>{use.name}</button></React.Fragment>
    ))}
  </p>
);
