import React, { useEffect, useMemo, useState } from 'react';
import { describeFilmLook, type FilmLookSettings } from '../services/filmLook';
import { cleanLook, deleteNamedLook, describeLook, isLookEmpty, listNamedLooks, listRecentLooks, lookKey, recordRecentLook, saveNamedLook, type Look } from '../services/savedLooks';

type Props = {
  visualStyle: string;
  filmLook: FilmLookSettings | undefined;
  /** True when the project's film look is locked: a picked look then changes the art style only. */
  filmLookLocked: boolean;
  onApply: (look: Look) => void;
};

/** How long a look must stay as it is before it counts as "used" and goes into Recent looks. */
const SETTLE_MS = 4000;

/**
 * Saved looks (APP-1103): keep the art style and film look of this project under a name, pick one again in any project, and see the last
 * five looks used. Sits above the Art style and Film look tabs of the script page.
 */
export const SavedLooksBar: React.FC<Props> = ({ visualStyle, filmLook, filmLookLocked, onApply }) => {
  const [version, setVersion] = useState(0);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const refresh = () => setVersion((current) => current + 1);
  const named = useMemo(() => listNamedLooks(), [version]);
  const recent = useMemo(() => listRecentLooks(), [version]);
  const current = { visualStyle, filmLook };
  const currentKey = lookKey(current);
  const currentEmpty = isLookEmpty(current);

  useEffect(() => {
    if (currentEmpty) return undefined;
    const timer = setTimeout(() => { recordRecentLook(current); refresh(); }, SETTLE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey]);

  const use = (look: Look, label: string) => {
    onApply(cleanLook(look));
    setNote(filmLookLocked && !isLookEmpty({ visualStyle: '', filmLook: look.filmLook })
      ? `Used "${label}": the art style changed; the film look is locked, so it stayed as it was.`
      : `Used "${label}".`);
  };
  const save = () => {
    const result = saveNamedLook(name, current);
    if ('reason' in result) { setNote(result.reason); return; }
    setName('');
    setNote(result.replaced ? `Updated "${result.entry.name}".` : `Saved "${result.entry.name}".`);
    refresh();
  };
  const line = (look: Look) => describeLook(look, describeFilmLook);

  return (
    <div className="saved-looks" data-testid="saved-looks">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm text-fg-muted" htmlFor="saved-looks-select">Saved looks</label>
        <select
          id="saved-looks-select"
          className="app-select"
          aria-label="Saved looks"
          value=""
          onChange={(event) => { const entry = named.find((item) => item.id === event.target.value); if (entry) use(entry.look, entry.name); }}
        >
          <option value="">{named.length ? 'Use a saved look…' : 'No saved looks yet'}</option>
          {named.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}: {line(entry.look)}</option>)}
        </select>
        <input
          className="app-input"
          style={{ width: '11rem' }}
          aria-label="Name for this look"
          placeholder="Name this look"
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') save(); }}
        />
        <button type="button" className="edit-text-btn edit-text-btn--outline" disabled={currentEmpty || !name.trim()} onClick={save} data-testid="saved-looks-save">Save this look</button>
      </div>
      {named.length > 0 && (
        <details className="mt-1">
          <summary className="text-sm text-fg-muted cursor-pointer">Delete a saved look</summary>
          <ul className="mt-1 space-y-1">
            {named.map((entry) => (
              <li key={entry.id} className="flex items-center gap-2 text-sm">
                <span>{entry.name}</span>
                <button type="button" className="edit-text-btn edit-text-btn--outline" aria-label={`Delete saved look ${entry.name}`} onClick={() => { deleteNamedLook(entry.id); refresh(); }}>Delete</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {recent.length > 0 && (
        <div className="mt-1 flex flex-wrap items-center gap-2" data-testid="recent-looks">
          <span className="text-sm text-fg-muted">Recent looks</span>
          {recent.map((entry) => (
            <button key={entry.usedAt + lookKey(entry.look)} type="button" className="edit-text-btn edit-text-btn--outline" title={line(entry.look)} onClick={() => use(entry.look, line(entry.look))} disabled={lookKey(entry.look) === currentKey}>
              {line(entry.look).slice(0, 36)}
            </button>
          ))}
        </div>
      )}
      {note && <p className="pk-hint" role="status">{note}</p>}
    </div>
  );
};

export default SavedLooksBar;
