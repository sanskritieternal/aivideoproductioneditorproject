import React, { useState } from 'react';
import { TREND_SOURCES, readTrendChoices, readTrendKey, saveTrendChoices, saveTrendKey, testTrendSource } from '../services/trendRuntime';
import { isSourceOn, isSourceReady, type TrendSource } from '../services/trendSources';

const SourceCard: React.FC<{ source: TrendSource; onChanged: () => void }> = ({ source, onChanged }) => {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(source.keys.map((key) => [key.field, ''])));
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const choices = readTrendChoices();
  const on = isSourceOn(source, choices);
  const ready = isSourceReady(source, { key: readTrendKey });
  const saved = (field: string) => Boolean(readTrendKey(field));

  const save = () => {
    for (const key of source.keys) if (values[key.field]?.trim()) saveTrendKey(key.field, values[key.field]);
    setValues(Object.fromEntries(source.keys.map((key) => [key.field, ''])));
    setNote({ ok: true, text: 'Saved on this computer.' });
    onChanged();
  };
  const remove = () => { for (const key of source.keys) saveTrendKey(key.field, ''); setNote(null); onChanged(); };
  const toggle = (next: boolean) => { saveTrendChoices({ ...readTrendChoices(), [source.id]: next }); onChanged(); };
  const test = async () => {
    setBusy(true); setNote(null);
    try { setNote(await testTrendSource(source)); } catch (error) { setNote({ ok: false, text: error instanceof Error ? error.message : String(error) }); } finally { setBusy(false); }
  };

  return (
    <div className="pk-card" data-trend-source={source.id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-fg">{source.label}</h4>
          <p className="text-xs text-fg-muted">{source.about}</p>
        </div>
        <label className="text-xs text-fg-subtle flex items-center gap-2">
          <input type="checkbox" checked={on} onChange={(event) => toggle(event.target.checked)} aria-label={`Use ${source.label}`} /> {on ? (ready ? 'On' : 'On, needs a key') : 'Off'}
        </label>
      </div>
      <p className="text-xs text-fg-subtle" style={{ marginTop: 6 }}>{source.note} <a href={source.href} target="_blank" rel="noreferrer">{source.keys.length ? 'Get a key' : 'About it'}</a></p>
      {source.keys.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 8 }}>
          {source.keys.map((key) => (
            <input
              key={key.field}
              type={key.secret ? 'password' : 'text'}
              className="app-input"
              aria-label={`${source.label} ${key.label.toLowerCase()}`}
              placeholder={saved(key.field) ? `${key.label} saved (paste a new one to replace it)` : `${key.label}, for example ${key.placeholder}`}
              value={values[key.field] ?? ''}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setValues({ ...values, [key.field]: event.target.value })}
            />
          ))}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2" style={{ marginTop: 8 }}>
          <button type="button" className="app-button app-secondary" disabled={!source.keys.some((key) => values[key.field]?.trim())} onClick={save}>Save</button>
          {source.keys.some((key) => saved(key.field)) && <button type="button" className="app-button app-secondary" onClick={remove}>Remove key</button>}
        <button type="button" className="app-button app-secondary" disabled={busy || !ready} title={ready ? 'Run one short search to see that it works' : 'Add its key first'} onClick={() => { void test(); }}>{busy ? 'Testing…' : 'Test'}</button>
      </div>
      {note && <div className={`pk-alert ${note.ok ? '' : 'pk-alert--danger'}`} role={note.ok ? 'status' : 'alert'} style={{ marginTop: 8 }}>{note.text}</div>}
    </div>
  );
};

/** Settings → Trend sources: the places "Find trending" and "Find upcoming" on the Topics page search. Keys stay on this computer. */
export const TrendSourcesSection: React.FC = () => {
  const [, setTick] = useState(0);
  return (
    <div className="pk-stack" data-trend-sources>
      <div className="settings__head">
        <h3>Trend sources</h3>
        <p className="pk-hint">The Topics page searches every source that is on and ready, and turns the pages it finds into topics that link back to them. GDELT needs no key. The others are ready once their key is saved. Keys stay on this computer.</p>
      </div>
      {TREND_SOURCES.map((source) => <SourceCard key={source.id} source={source} onChanged={() => setTick((n) => n + 1)} />)}
    </div>
  );
};

export default TrendSourcesSection;
