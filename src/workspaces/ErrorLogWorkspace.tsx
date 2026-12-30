import { formatDayTime } from '../utils/formatDay';
import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { clearErrorLog, getErrorLog, subscribeErrorLog, type ErrorLogEntry } from '../services/errorLog';
import { chargeNote, explainFailure } from '../services/providerErrorText';
import { ActionBar } from '../components/calm/CalmParts';

const PAGE = 30;

const where = (entry: ErrorLogEntry) => [
  entry.source,
  entry.shot ? `shot ${entry.shot.replace(/^shot\s*/i, '')}` : '',
  entry.model || '',
  entry.project ? entry.project.split(/[\\/]/).filter(Boolean).pop() : '',
].filter(Boolean).join(' · ');

const asText = (entry: ErrorLogEntry) => `${formatDayTime(entry.time)} | ${where(entry)} | ${entry.reason}`;

/** Every failed generation saved on this computer, newest first, with what to do about it. */
const ErrorLogWorkspace: React.FC = () => {
  const entries = useSyncExternalStore(subscribeErrorLog, getErrorLog);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('All');
  const [shown, setShown] = useState(PAGE);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copied, setCopied] = useState('');

  const rows = useMemo(() => entries.map((entry) => ({ entry, advice: explainFailure(entry.reason) })), [entries]);
  const kinds = ['All', ...Array.from(new Set(rows.map((row) => row.advice.title)))];
  const activeKind = kinds.includes(kind) ? kind : 'All';
  const words = query.trim().toLowerCase();
  const found = rows.filter((row) => (activeKind === 'All' || row.advice.title === activeKind)
    && (!words || `${where(row.entry)} ${row.entry.reason}`.toLowerCase().includes(words)));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(found.map((row) => asText(row.entry)).join('\n'));
      setCopied(`Copied ${found.length}.`);
    } catch {
      setCopied('Could not copy.');
    }
  };

  return (
    <div className="app-page-scroll">
      <section className="app-page">
        <ActionBar title="Error log" hint={`Failed generations saved on this computer, newest first. ${entries.length} recorded.`}>
          <input
            className="app-page__search"
            type="search"
            placeholder="Search (for example shot 8, video, 429)"
            aria-label="Search the error log"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setShown(PAGE); setCopied(''); }}
          />
          <button type="button" className="app-button app-secondary" disabled={!found.length} onClick={() => { void copy(); }}>Copy shown</button>
          <button
            type="button"
            className="app-button app-secondary"
            disabled={!entries.length}
            onBlur={() => setConfirmClear(false)}
            onClick={() => { if (confirmClear) { clearErrorLog(); setConfirmClear(false); } else setConfirmClear(true); }}
          >
            {confirmClear ? 'Click again to clear all' : 'Clear log'}
          </button>
        </ActionBar>
        {copied && <p className="app-page__note" role="status">{copied}</p>}
        <div className="app-filter-row" role="group" aria-label="Kind of problem">
          {kinds.map((option) => (
            <button
              key={option}
              type="button"
              className={`app-filter${activeKind === option ? ' is-active' : ''}`}
              aria-pressed={activeKind === option}
              onClick={() => { setKind(option); setShown(PAGE); setCopied(''); }}
            >
              {option}
            </button>
          ))}
        </div>
        {entries.length === 0 && <p className="app-page__note">Nothing has failed since the log was started.</p>}
        {entries.length > 0 && found.length === 0 && <p className="app-page__note">No entry matches. Try fewer words.</p>}
        {found.slice(0, shown).map(({ entry, advice }) => (
          <article key={entry.id} className="app-card p-4 guide-doc">
            <h3>{advice.title} <span className="app-page__note">{formatDayTime(entry.time)}</span></h3>
            <p className="app-page__note">{where(entry)}</p>
            <p>{advice.summary}</p>
            <p><strong>Cost:</strong> {chargeNote(entry.reason)}</p>
            <p><strong>What to do:</strong> {advice.nextStep}</p>
            <p className="app-page__note break-words">The app received: {entry.reason}</p>
          </article>
        ))}
        {shown < found.length && (
          <button type="button" className="app-button app-secondary self-start" onClick={() => setShown(shown + PAGE)}>
            Show older entries ({found.length - shown} more)
          </button>
        )}
      </section>
    </div>
  );
};

export default ErrorLogWorkspace;
