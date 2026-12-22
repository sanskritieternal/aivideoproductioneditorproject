import React, { useMemo, useState } from 'react';
import { FILM_LOOK_BY_ID, FILM_LOOK_TYPES, FILM_LOOKS, type FilmLookType } from '../data/filmLookData';
import {
  buildFilmLookPrompt, chooseFilmLook, chooseSecondaryFilmLook, clearFilmLook, describeFilmLook, filmLookBand, filmLookIntensity,
  filmLookLockStatus, filmLookWarnings, MAX_SECONDARY_SHARE, MIN_SECONDARY_SHARE, normalizeFilmLook, refreshLockedFilmLook, setFilmLookIntensity, setFilmLookLocked, setFilmLookSecondaryShare, type FilmLookSettings,
} from '../services/filmLook';

type Props = {
  settings: FilmLookSettings | undefined;
  onChange: (next: FilmLookSettings) => void;
  /** True when the art style is painted, drawn or animated rather than a photograph (a style lock is on). */
  artStyleIsNotPhotographic?: boolean;
};

export const FilmLookPanel: React.FC<Props> = ({ settings, onChange, artStyleIsNotPhotographic }) => {
  const clean = useMemo(() => normalizeFilmLook(settings), [settings]);
  const [typeFilter, setTypeFilter] = useState<FilmLookType | 'all'>('complete');
  const [query, setQuery] = useState('');
  const locked = Boolean(clean.locked);
  const intensity = filmLookIntensity(clean);
  const band = filmLookBand(intensity);
  const prompt = buildFilmLookPrompt(clean);
  const warnings = filmLookWarnings(clean, { artStyleIsNotPhotographic });
  const shown = useMemo(() => {
    const lower = query.trim().toLowerCase();
    return FILM_LOOKS.filter((look) => (typeFilter === 'all' || look.type === typeFilter) && (!lower || look.label.toLowerCase().includes(lower) || look.prompt.toLowerCase().includes(lower)));
  }, [typeFilter, query]);
  const typeNote = typeFilter === 'all' ? 'Pick a complete look as the primary. The other types layer on top, one per type (up to three optical effects).' : FILM_LOOK_TYPES.find((type) => type.id === typeFilter)?.note;
  const selectedIds = new Set([clean.primaryId, clean.secondaryId, ...(clean.layerIds || [])].filter(Boolean) as string[]);

  const chips = [
    clean.primaryId ? { id: clean.primaryId, role: 'Primary' } : null,
    clean.secondaryId ? { id: clean.secondaryId, role: 'Secondary' } : null,
    ...(clean.layerIds || []).map((id) => ({ id, role: 'Layer' })),
  ].filter(Boolean) as Array<{ id: string; role: string }>;

  return (
    <div className="space-y-3" data-testid="film-look-panel">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-xs text-fg-muted max-w-xl">
          The art style says what the picture is made of. The film look says how it is rendered: colour, tone, texture, air and lens.
          It is added to every picture and video prompt of this project.
        </p>
        <label className="flex items-center gap-2 text-xs font-semibold text-fg">
          <input type="checkbox" checked={locked} onChange={(event) => onChange(setFilmLookLocked(clean, event.target.checked))} />
          Lock film look
        </label>
      </div>
      <label className="flex items-center gap-2 text-xs font-semibold text-fg" title="Adds one sentence to each shot's film look for its kind of scene: night, dusk or day, inside or outside. The kind comes from the shot's scene heading (INT. KITCHEN - NIGHT), its lighting preset, or plain words in its prompt. Not frozen by the lock.">
        <input type="checkbox" checked={Boolean(clean.sceneAdapt)} onChange={(event) => onChange({ ...clean, sceneAdapt: event.target.checked ? true : undefined })} />
        Adapt the film look to each scene (night, day, inside, outside)
      </label>
      {locked && <p className="text-xs text-fg-muted">Locked: the film look stays the same for every shot, even if a later version of the editor changes the wording of a look. Unlock it to change it. The art style is not affected by this lock.</p>}
      {locked && filmLookLockStatus(clean) === 'changed' && (
        <p className="text-xs text-fg-muted flex flex-wrap items-center gap-2" role="status">
          The look library has changed since you locked this film look. Your project still uses the text it had when you locked it.
          <button type="button" onClick={() => onChange(refreshLockedFilmLook(clean))} className="text-xs text-accent hover:underline">Refresh from library</button>
        </p>
      )}

      {clean.secondaryId && (
        <label className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
          <span className="uppercase tracking-wider font-bold">Blend</span>
          <input
            type="range" min={MIN_SECONDARY_SHARE} max={MAX_SECONDARY_SHARE} step={5} value={clean.secondaryShare ?? 25} disabled={locked}
            aria-label="Share of the secondary look"
            onChange={(event) => onChange(setFilmLookSecondaryShare(clean, Number(event.target.value)))}
            className="w-40"
          />
          <span className="whitespace-nowrap text-fg font-semibold">{clean.secondaryShare ? `${100 - clean.secondaryShare}% primary, ${clean.secondaryShare}% secondary` : 'Primary with a lighter touch of the secondary'}</span>
          {clean.secondaryShare && !locked && <button type="button" onClick={() => onChange(setFilmLookSecondaryShare(clean, null))} className="text-xs text-accent hover:underline">Back to a lighter touch</button>}
        </label>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
          <span className="uppercase tracking-wider font-bold">Strength</span>
          <input
            type="range" min={0} max={100} step={5} value={intensity} disabled={locked}
            aria-label="Film look strength"
            onChange={(event) => onChange(setFilmLookIntensity(clean, Number(event.target.value)))}
            className="w-40"
          />
          <span className="whitespace-nowrap text-fg font-semibold">{intensity}% · {band.label}</span>
        </label>
        <button type="button" disabled={locked || (!clean.primaryId && !(clean.layerIds && clean.layerIds.length))} onClick={() => onChange(clearFilmLook(clean))} className="text-xs text-accent hover:text-fg disabled:opacity-40">Clear film look</button>
      </div>

      <div className="flex flex-wrap items-center gap-2 min-h-[1.75rem]">
        {chips.length === 0 && <span className="text-xs text-fg-subtle">No film look chosen.</span>}
        {chips.map((chip) => (
          <span key={chip.id} className="inline-flex items-center gap-1 rounded-full border border-line bg-card px-2 py-0.5 text-[11px] text-fg">
            <span className="text-fg-subtle">{chip.role}</span>
            <strong>{FILM_LOOK_BY_ID.get(chip.id)?.label}</strong>
            {!locked && (
              <button
                type="button" aria-label={`Remove ${FILM_LOOK_BY_ID.get(chip.id)?.label}`} className="text-fg-subtle hover:text-fg"
                onClick={() => onChange(chip.role === 'Secondary' ? chooseSecondaryFilmLook(clean, null).settings : chooseFilmLook(clean, chip.id).settings)}
              >×</button>
            )}
          </span>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([{ id: 'complete', label: 'Complete looks' }, ...FILM_LOOK_TYPES.filter((type) => type.id !== 'complete'), { id: 'all', label: 'All' }] as Array<{ id: FilmLookType | 'all'; label: string }>).map((type) => (
          <button
            key={type.id} type="button" aria-pressed={typeFilter === type.id} onClick={() => setTypeFilter(type.id)}
            className={`px-2 py-1 rounded text-[11px] font-semibold border ${typeFilter === type.id ? 'bg-action text-white border-accent' : 'bg-card text-fg-muted border-line hover:border-accent'}`}
          >{type.label}</button>
        ))}
        <input
          type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search film looks" aria-label="Search film looks"
          className="ml-auto bg-panel border border-line rounded px-2 py-1 text-xs text-fg"
        />
      </div>
      <p className="text-[11px] text-fg-subtle">{typeNote}</p>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[340px] overflow-y-auto pr-1">
        {shown.map((look) => {
          const isPrimary = clean.primaryId === look.id;
          const isSecondary = clean.secondaryId === look.id;
          const isLayer = (clean.layerIds || []).includes(look.id);
          const selected = isPrimary || isSecondary || isLayer;
          return (
            <div key={look.id} className={`relative rounded-lg overflow-hidden border ${selected ? 'border-accent ring-2 ring-accent/40' : 'border-line'} ${locked ? 'opacity-70' : ''}`}>
              <button
                type="button" disabled={locked} aria-pressed={selected} title={look.prompt}
                onClick={() => onChange(chooseFilmLook(clean, look.id).settings)}
                className="block w-full text-left"
              >
                <div className="h-14" style={{ backgroundImage: `linear-gradient(135deg, ${look.tint[0]}, ${look.tint[1]})` }} />
                <div className="bg-panel px-2 py-1">
                  <div className="text-[11px] font-bold text-fg leading-tight truncate" title={look.label}>{look.label}</div>
                  <div className="text-[10px] text-fg-subtle">{isPrimary ? 'Primary' : isSecondary ? 'Secondary' : isLayer ? 'Layer' : typeFilter === 'all' ? FILM_LOOK_TYPES.find((type) => type.id === look.type)?.label : ' '}</div>
                </div>
              </button>
              {look.type === 'complete' && clean.primaryId && !isPrimary && !locked && (
                <button
                  type="button" onClick={() => onChange(chooseSecondaryFilmLook(clean, look.id).settings)}
                  className="absolute top-1 right-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-black/80"
                >{isSecondary ? 'Not 2nd' : '2nd'}</button>
              )}
            </div>
          );
        })}
        {shown.length === 0 && <p className="col-span-full text-xs text-fg-subtle">No film look matches.</p>}
      </div>

      {warnings.length > 0 && (
        <div className="rounded-lg border border-line bg-panel p-2 text-xs text-warn space-y-1" role="status">
          {warnings.map((warning) => <p key={warning}>{warning}</p>)}
          <p className="text-fg-subtle">These are advice only. You can keep the combination if it is what you want.</p>
        </div>
      )}

      <details className="text-xs text-fg-muted">
        <summary className="cursor-pointer">Prompt preview · {describeFilmLook(clean)}</summary>
        <p className="mt-1 whitespace-pre-wrap break-words">{prompt || 'Nothing is added to the prompts.'}</p>
      </details>
    </div>
  );
};
