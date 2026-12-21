import React, { useEffect, useMemo, useState } from 'react';
import { confirmAction, notify } from '../../services/appDialogs';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import { PRODUCTION_FORMATS, ASPECT_RATIOS, NARRATOR_VOICES, type RunLibrary } from '../../scriptgen/brief.ts';
import { RESEARCH_MODE_LABELS } from '../../scriptgen/research.ts';
import {
  LENGTH_PRESETS, LOW_TOPICS, MAX_EPISODES, addTopic, addType, askForFound, askForIdeas, defaultNicheSetup, editTopic, findTopics, isRunningLow, nicheSetupOf, removeTopic, removeType, renameType, resetNicheTopics, runsFromTopic,
  setTopicDetails, topicState, topicTypesOf, typesForNiche, unusedCount,
  type LengthPreset, type NicheSetup, type TopicDetails, type TopicRow, type TopicState, type TopicType,
} from '../../scriptgen/topics.ts';
import type { ResearchMode } from '../../scriptgen/research.ts';
import { setCurrentRunId } from './currentRun';
import { getScriptGenStore, notifyLibraryChanged, useLibrary } from './useLibrary';
import { StatusLine } from './StatusLine';
import { ActionBar } from '../../components/calm/CalmParts';
import '../generatorsCalm.css';
import '../calmBodiesH.css';

type Props = { onOpenWizard: () => void };

const STATE_LABEL: Record<TopicState, string> = { unused: 'Unused', progress: 'In progress', done: 'Done' };
/** The types the page has already refilled by itself in this window, so a failed or empty answer is not asked for again and again. */
const refilled = new Set<string>();

const SETUP_CHOICES: Array<{ key: keyof NicheSetup; label: string; kind: 'text' | 'number' | 'select' | 'long'; options?: string[] }> = [
  { key: 'lengthSeconds', label: 'Length (seconds)', kind: 'number' },
  { key: 'secondsPerShot', label: 'Seconds per shot', kind: 'number' },
  { key: 'productionFormat', label: 'Format', kind: 'select', options: PRODUCTION_FORMATS },
  { key: 'aspectRatio', label: 'Aspect ratio', kind: 'select', options: ASPECT_RATIOS },
  { key: 'onScreenText', label: 'On-screen text', kind: 'select', options: ['none', 'key terms', 'full quotes'] },
  { key: 'narratorSetup', label: 'Narrator setup', kind: 'select', options: ['one narrator', 'narrator plus speaking characters', 'characters only'] },
  { key: 'narratorVoice', label: 'Narrator voice', kind: 'select', options: NARRATOR_VOICES },
  { key: 'tone', label: 'Tone', kind: 'text' },
  { key: 'audience', label: 'Audience', kind: 'long' },
];

const ScriptGeneratorTopicsWorkspace: React.FC<Props> = ({ onOpenWizard }) => {
  const library = useLibrary();
  const [niche, setNiche] = useState('Cartoon');
  const [typeId, setTypeId] = useState('all');
  const [query, setQuery] = useState('');
  const [allNiches, setAllNiches] = useState(false);
  const [stateFilter, setStateFilter] = useState<TopicState | 'all'>('all');
  const [draftDetails, setDraftDetails] = useState<TopicDetails>({});
  const [picked, setPicked] = useState<TopicRow | null>(null);
  const [rules, setRules] = useState<'follow' | 'skip'>('follow');
  const [research, setResearch] = useState<ResearchMode | ''>('');
  const [approval, setApproval] = useState<'run-all' | 'step-by-step'>('run-all');
  const [newType, setNewType] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newTopicType, setNewTopicType] = useState('');
  const [editing, setEditing] = useState<{ typeId: string; topic: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const list = useMemo(() => topicTypesOf(library.settings), [library.settings]);
  const nicheTypes = useMemo(() => typesForNiche(list, niche), [list, niche]);
  const found = useMemo(() => findTopics(list, { niche: allNiches ? 'all' : niche, typeId: allNiches ? 'all' : typeId, query }), [list, niche, typeId, query, allNiches]);
  const states = useMemo(() => new Map(found.map((row) => [`${row.typeId}|${row.topic}`, topicState(row.topic, row.details, library.runs)])), [found, library.runs]);
  const rows = useMemo(() => found.filter((row) => stateFilter === 'all' || states.get(`${row.typeId}|${row.topic}`)?.state === stateFilter), [found, states, stateFilter]);
  const lowTypes = useMemo(() => nicheTypes.filter((type) => isRunningLow(type, library.runs)), [nicheTypes, library.runs]);
  const autoRefill = library.settings.topicAutoRefill !== false;
  const setup = useMemo(() => nicheSetupOf(library.settings, niche), [library.settings, niche]);
  const nicheName = (id: string) => library.niches.find((entry) => entry.id.toLowerCase() === id.toLowerCase())?.name ?? id;
  const runLibrary: RunLibrary = { niches: library.niches, structures: library.structures, styles: library.styles, frameRules: library.settings.frameRules };

  const saveList = async (next: TopicType[]) => {
    await getScriptGenStore().saveSettings({ ...library.settings, topicTypes: next });
    notifyLibraryChanged();
  };
  const saveSetup = async (next: NicheSetup | null) => {
    const setups = { ...(library.settings.nicheSetups ?? {}) };
    if (next) setups[niche] = next as unknown as Record<string, string>; else delete setups[niche];
    await getScriptGenStore().saveSettings({ ...library.settings, nicheSetups: setups });
    notifyLibraryChanged();
  };

  const chooseNiche = (id: string) => { setNiche(id); setTypeId('all'); setPicked(null); setNewTopicType(''); };
  const pick = (row: TopicRow) => {
    setPicked(row); setMessage(null);
    setResearch('');
    setDraftDetails({ ...row.details });
  };
  const effectiveResearch: ResearchMode = research || nicheSetupOf(library.settings, picked?.niche ?? niche).researchMode;

  const start = async () => {
    if (!picked) return;
    const made = runsFromTopic(picked.topic, picked.type, picked.niche, nicheSetupOf(library.settings, picked.niche), { rules, researchMode: effectiveResearch, approvalMode: approval }, runLibrary, draftDetails);
    for (const run of made) await getScriptGenStore().runs.put(run);
    setCurrentRunId(made[0].id);
    notifyLibraryChanged();
    if (made.length > 1) notify(`Made ${made.length} runs, one for each episode. Episode 1 is open; the others are on the Runs page.`, { tone: 'info' });
    onOpenWizard();
  };

  /** Asks the model, or the model with a web search, for new topics in one type, and saves them. */
  const addMore = async (type: TopicType, how: 'ideas' | 'trending' | 'upcoming', quiet = false) => {
    setBusy(true); if (!quiet) setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/geminiService');
      let next = list;
      let count = 0;
      let searchedNote = '';
      if (how === 'ideas') {
        const ideas = await askForIdeas(askStructuredJson, nicheName(type.niche), type.name, type.topics);
        for (const topic of ideas) { next = addTopic(next, type.id, topic); count += 1; }
      } else {
        const { searchTrends } = await import('../../services/trendRuntime');
        let searched = '';
        const topics = await askForFound(askStructuredJson, async (query, kind) => {
          try {
            const merged = await searchTrends(query, kind);
            searched = merged.report.map((line) => (line.ok ? `${line.label} ${line.count}` : `${line.label} failed`)).join(', ');
            return { ok: true, hits: merged.hits.map((hit) => ({ url: hit.url, title: hit.title, snippet: hit.snippet, from: merged.report.find((line) => line.id === hit.source)?.label })) };
          } catch (error) { return { ok: false, hits: [], error: error instanceof Error ? error.message : String(error) }; }
        }, nicheName(type.niche), type.name, how, type.topics);
        for (const entry of topics) { next = addTopic(next, type.id, entry.topic, { kind: how, source: entry.source, note: entry.note }); count += 1; }
        if (searched) searchedNote = ` Searched: ${searched}.`;
      }
      await saveList(next);
      setMessage({ tone: 'info', text: `Added ${count} ${how === 'ideas' ? '' : `${how} `}topic${count === 1 ? '' : 's'} to "${type.name}".${searchedNote}` });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(false); }
  };
  const chosenType = typeId !== 'all' ? nicheTypes.find((entry) => entry.id === typeId) : nicheTypes[0];
  const askAbout = (how: 'ideas' | 'trending' | 'upcoming') => {
    if (!chosenType) { setMessage({ tone: 'error', text: 'Choose a type first, or add one.' }); return; }
    void addMore(chosenType, how);
  };

  const availability = getPipelineTextAvailability();
  const defaults = defaultNicheSetup(niche);
  const customised = Boolean(library.settings.nicheSetups?.[niche]);

  // A type that runs low is refilled by itself, once for each type in this window, when the page is on and a model is ready.
  useEffect(() => {
    if (!library.loaded || !autoRefill || !availability.available || busy) return;
    const target = lowTypes.find((type) => !refilled.has(type.id));
    if (!target) return;
    refilled.add(target.id);
    void addMore(target, 'ideas', true);
  }, [library.loaded, autoRefill, availability.available, lowTypes, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="sg-page">
      <ActionBar title="Topics" hint="Pick a niche, a type and a topic, then start a film. The niche's default setup is applied and the brief opens for you to review.">
        <button type="button" className="app-button app-secondary" disabled={busy || !availability.available} title={availability.available ? 'Ask the model for new topics in this type' : availability.reason} onClick={() => askAbout('ideas')}>{busy ? 'Asking…' : 'Ideas from AI'}</button>
        <button type="button" className="app-button app-secondary" disabled={busy || !availability.available} title="Search the trend sources you switched on (Settings, Trend sources) for what is trending in this type and turn the results into topics" onClick={() => askAbout('trending')}>Find trending</button>
        <button type="button" className="app-button app-secondary" disabled={busy || !availability.available} title="Search the trend sources for events, festivals and releases coming up in this type and turn the results into topics" onClick={() => askAbout('upcoming')}>Find upcoming</button>
      </ActionBar>
      {message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      <section className="sg-card" aria-label="Find a topic">
        <div className="sg-grid sg-grid--brief">
          <label className="sg-field"><span className="sg-field__label">Niche</span>
            <select className="sg-input" aria-label="Niche" value={niche} onChange={(event) => chooseNiche(event.target.value)}>
              {library.niches.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <label className="sg-field"><span className="sg-field__label">Type</span>
            <select className="sg-input" aria-label="Type" disabled={allNiches} value={typeId} onChange={(event) => setTypeId(event.target.value)}>
              <option value="all">All types</option>
              {nicheTypes.map((type) => <option key={type.id} value={type.id}>{type.name} ({unusedCount(type, library.runs)} unused of {type.topics.length})</option>)}
            </select>
          </label>
          <label className="sg-field"><span className="sg-field__label">Search</span>
            <input className="sg-input" aria-label="Search topics" placeholder="Words in a topic" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <label className="sg-field"><span className="sg-field__label">Film made</span>
            <select className="sg-input" aria-label="Film made" value={stateFilter} onChange={(event) => setStateFilter(event.target.value as TopicState | 'all')}>
              <option value="all">All topics</option><option value="unused">Unused</option><option value="progress">In progress</option><option value="done">Done</option>
            </select>
          </label>
        </div>
        <label className="sg-chip"><input type="checkbox" checked={allNiches} onChange={(event) => setAllNiches(event.target.checked)} /> Search every niche</label>
        <label className="sg-chip"><input type="checkbox" checked={autoRefill} onChange={(event) => { void getScriptGenStore().saveSettings({ ...library.settings, topicAutoRefill: event.target.checked }).then(notifyLibraryChanged); }} /> Add topics by itself when a type has fewer than {LOW_TOPICS} unused (uses your text model)</label>
        {!allNiches && lowTypes.length > 0 && (
          <div className="sg-notice" role="status">
            Running low: {lowTypes.map((type) => `${type.name} (${unusedCount(type, library.runs)} unused)`).join(', ')}.
            <span className="sg-actions">{lowTypes.slice(0, 4).map((type) => <button key={type.id} type="button" className="app-button app-secondary" disabled={busy || !availability.available} onClick={() => { void addMore(type, 'ideas'); }}>Add ideas to {type.name}</button>)}</span>
          </div>
        )}
        <p className="sg-hint">{rows.length} topic{rows.length === 1 ? '' : 's'}. {library.settings.topicTypes ? 'Your own list.' : 'The built-in list; the first change you make saves it as your own.'}</p>
      </section>

      {picked && (
        <section className="sg-card" aria-label="Start a film">
          <div className="sg-editor__head"><h2>Start this film</h2><button type="button" className="app-button app-secondary" onClick={() => setPicked(null)}>Close</button></div>
          <p><strong>{picked.topic}</strong><br /><span className="sg-hint">{nicheName(picked.niche)} · {picked.type}</span></p>
          <div className="sg-grid sg-grid--brief">
            <fieldset className="sg-field"><legend className="sg-field__label">Rules</legend>
              <label className="sg-chip"><input type="radio" name="topic-rules" checked={rules === 'follow'} onChange={() => setRules('follow')} /> Follow the niche's default rules</label>
              <label className="sg-chip"><input type="radio" name="topic-rules" checked={rules === 'skip'} onChange={() => setRules('skip')} /> Skip the niche rules</label>
            </fieldset>
            <label className="sg-field"><span className="sg-field__label">Research</span>
              <select className="sg-input" aria-label="Research for this film" value={effectiveResearch} onChange={(event) => setResearch(event.target.value as ResearchMode)}>
                {(['full', 'light', 'none'] as ResearchMode[]).map((mode) => <option key={mode} value={mode}>{RESEARCH_MODE_LABELS[mode]}</option>)}
              </select>
            </label>
            <fieldset className="sg-field"><legend className="sg-field__label">After the brief</legend>
              <label className="sg-chip"><input type="radio" name="topic-approval" checked={approval === 'run-all'} onChange={() => setApproval('run-all')} /> Run all (the model goes through the steps)</label>
              <label className="sg-chip"><input type="radio" name="topic-approval" checked={approval === 'step-by-step'} onChange={() => setApproval('step-by-step')} /> Stop after each step</label>
            </fieldset>
          </div>
          <h3>Details for this topic</h3>
          <div className="sg-grid sg-grid--brief">
            <label className="sg-field sg-field--wide"><span className="sg-field__label">Audience</span>
              <input className="sg-input" aria-label="Topic audience" placeholder={`Empty: ${setup.audience}`} value={draftDetails.audience ?? ''} onChange={(event) => setDraftDetails({ ...draftDetails, audience: event.target.value })} />
              <span className="sg-example">Example: Children 4 to 6 and their parents.</span></label>
            <label className="sg-field"><span className="sg-field__label">Length</span>
              <select className="sg-input" aria-label="Topic length" value={draftDetails.length ?? 'standard'} onChange={(event) => setDraftDetails({ ...draftDetails, length: event.target.value as LengthPreset })}>
                {LENGTH_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
              </select></label>
            <label className="sg-field"><span className="sg-field__label">Episodes (a series)</span>
              <input className="sg-input" type="number" min={1} max={MAX_EPISODES} aria-label="Episodes" value={draftDetails.episodes ?? 1} onChange={(event) => setDraftDetails({ ...draftDetails, episodes: Number(event.target.value) || 1 })} />
              <span className="sg-hint">More than one makes one run for each episode (up to {MAX_EPISODES}).</span></label>
            <label className="sg-field"><span className="sg-field__label">Main characters</span>
              <input className="sg-input" type="number" min={0} max={12} aria-label="Main characters" value={draftDetails.cast ?? ''} onChange={(event) => setDraftDetails({ ...draftDetails, cast: Number(event.target.value) || undefined })} />
              <span className="sg-example">Example: 3</span></label>
            <label className="sg-field sg-field--wide"><span className="sg-field__label">Moral or takeaway</span>
              <input className="sg-input" aria-label="Moral" placeholder="The lesson the viewer takes away" value={draftDetails.moral ?? ''} onChange={(event) => setDraftDetails({ ...draftDetails, moral: event.target.value })} />
              <span className="sg-example">Example: Kindness shared is kindness doubled. It becomes the promise of the brief.</span></label>
            <label className="sg-field sg-field--wide"><span className="sg-field__label">Must include</span>
              <textarea className="sg-input sg-textarea" rows={3} aria-label="Topic must include" value={draftDetails.mustInclude ?? ''} onChange={(event) => setDraftDetails({ ...draftDetails, mustInclude: event.target.value })} />
              <span className="sg-example">Example: a glowing lantern; a song in the middle.</span></label>
            <label className="sg-field sg-field--wide"><span className="sg-field__label">Must avoid</span>
              <textarea className="sg-input sg-textarea" rows={3} aria-label="Topic must avoid" value={draftDetails.mustAvoid ?? ''} onChange={(event) => setDraftDetails({ ...draftDetails, mustAvoid: event.target.value })} />
              <span className="sg-example">Example: scary moments; real brands.</span></label>
          </div>
          <div className="sg-actions"><button type="button" className="app-button app-secondary" onClick={() => { void saveList(setTopicDetails(list, picked.typeId, picked.topic, draftDetails)); notify('Details saved with the topic.', { tone: 'info' }); }}>Save these details with the topic</button></div>
          <p className="sg-hint">The Setup of {nicheName(picked.niche)} (below) fills the brief. The brief opens first, so you can change anything before the steps run.</p>
          <div className="sg-actions"><button type="button" className="app-button app-primary" onClick={() => { void start(); }}>Start the brief</button></div>
        </section>
      )}

      <section className="sg-card" aria-label="Topics">
        <div className="sg-table-wrap">
          <table className="sg-table">
            <thead><tr><th>Topic</th><th>Type</th>{allNiches && <th>Niche</th>}<th>Film</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {rows.map((row) => {
                const isEditing = editing && editing.typeId === row.typeId && editing.topic === row.topic;
                return (
                  <tr key={`${row.typeId}|${row.topic}`}>
                    <td>{isEditing
                      ? <input className="sg-input" autoFocus aria-label="Edit topic" value={editing.text} onChange={(event) => setEditing({ ...editing, text: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') { void saveList(editTopic(list, row.typeId, row.topic, editing.text)); setEditing(null); } if (event.key === 'Escape') setEditing(null); }} />
                      : <><button type="button" className="sg-link" onClick={() => pick(row)}>{row.topic}</button>
                        {row.details.kind && <span className="sg-hint"> · {row.details.kind}{row.details.source ? <> · <a href={row.details.source} target="_blank" rel="noreferrer">source</a></> : null}{row.details.note ? ` · ${row.details.note}` : ''}</span>}
                        {(row.details.episodes || row.details.cast || row.details.moral || row.details.audience || row.details.length) && <span className="sg-hint"> · has details{row.details.episodes ? ` · ${row.details.episodes} episodes` : ''}</span>}</>}</td>
                    <td>{row.type}</td>
                    {allNiches && <td>{nicheName(row.niche)}</td>}
                    <td>{(() => { const info = states.get(`${row.typeId}|${row.topic}`); return info ? <span className={`sg-state sg-state--${info.state}`} title={info.runs.length ? `${info.runs.length} run${info.runs.length === 1 ? '' : 's'}` : 'No film made from this topic yet'}>{STATE_LABEL[info.state]}</span> : null; })()}</td>
                    <td className="sg-row-actions">
                      {isEditing
                        ? <><button type="button" className="app-button app-primary" onClick={() => { void saveList(editTopic(list, row.typeId, row.topic, editing.text)); setEditing(null); }}>Save</button><button type="button" className="app-button app-secondary" onClick={() => setEditing(null)}>Cancel</button></>
                        : <>
                          <button type="button" className="app-button app-primary" onClick={() => pick(row)}>Use</button>
                          {(states.get(`${row.typeId}|${row.topic}`)?.runs.length ?? 0) > 0 && <button type="button" className="app-button app-secondary" title="Open the film made from this topic" onClick={() => { const first = [...(states.get(`${row.typeId}|${row.topic}`)?.runs ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]; if (first) { setCurrentRunId(first.id); onOpenWizard(); } }}>Open film</button>}
                          <button type="button" className="app-button app-secondary" aria-label={`Edit ${row.topic}`} title="Edit" onClick={() => setEditing({ typeId: row.typeId, topic: row.topic, text: row.topic })}>Edit</button>
                          <button type="button" className="app-button app-secondary" aria-label={`Delete ${row.topic}`} title="Delete" onClick={() => { void saveList(removeTopic(list, row.typeId, row.topic)); }}>Delete</button>
                        </>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="sg-hint">No topics here. Add one below, or press "Ideas from AI".</p>}
      </section>

      <section className="sg-card" aria-label="Add a topic">
        <h3>Add a topic</h3>
        <div className="sg-grid sg-grid--brief">
          <label className="sg-field"><span className="sg-field__label">Type</span>
            <select className="sg-input" aria-label="Type of the new topic" value={newTopicType || nicheTypes[0]?.id || ''} onChange={(event) => setNewTopicType(event.target.value)}>
              {nicheTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </select>
          </label>
          <label className="sg-field sg-field--wide"><span className="sg-field__label">Topic</span>
            <input className="sg-input" aria-label="New topic" placeholder="One sentence a film can start from" value={newTopic} onChange={(event) => setNewTopic(event.target.value)} />
          </label>
        </div>
        <div className="sg-actions"><button type="button" className="app-button app-secondary" disabled={!newTopic.trim() || nicheTypes.length === 0} onClick={() => { void saveList(addTopic(list, newTopicType || nicheTypes[0].id, newTopic)); setNewTopic(''); }}>Add topic</button></div>
      </section>

      <section className="sg-card" aria-label="Types of this niche">
        <h3>Types of {nicheName(niche)}</h3>
        <ul className="sg-chips">
          {nicheTypes.map((type) => (
            <li key={type.id} className="sg-chip">
              <input className="sg-input" aria-label={`Name of ${type.name}`} defaultValue={type.name} onBlur={(event) => { if (event.target.value.trim() && event.target.value.trim() !== type.name) void saveList(renameType(list, type.id, event.target.value)); }} />
              <button type="button" className="app-button app-secondary" aria-label={`Delete the type ${type.name}`} title="Delete this type and its topics" onClick={async () => { if (await confirmAction(`Delete the type "${type.name}" and its ${type.topics.length} topics?`, { title: 'Delete type', confirmLabel: 'Delete', danger: true })) { await saveList(removeType(list, type.id)); setTypeId('all'); } }}>Delete</button>
            </li>
          ))}
        </ul>
        <div className="sg-actions">
          <input className="sg-input" aria-label="New type" placeholder="A new type, for example Festival Stories" value={newType} onChange={(event) => setNewType(event.target.value)} />
          <button type="button" className="app-button app-secondary" disabled={!newType.trim()} onClick={() => { void saveList(addType(list, niche, newType)); setNewType(''); }}>Add type</button>
          <button type="button" className="app-button app-secondary" onClick={async () => { if (await confirmAction(`Bring the types and topics of ${nicheName(niche)} back to the built-in list? Your changes to this niche are lost.`, { title: 'Reset the topics', confirmLabel: 'Reset' })) { await saveList(resetNicheTopics(list, niche)); notify('Topics reset to the built-in list.', { tone: 'info' }); } }}>Reset to built-in</button>
        </div>
      </section>

      <section className="sg-card" aria-label="Default setup">
        <div className="sg-editor__head"><h2>Default setup for {nicheName(niche)}</h2>
          <div className="sg-actions">
            <button type="button" className="app-button app-secondary" disabled={!customised} onClick={() => { void saveSetup(null); }}>Reset to built-in</button>
          </div>
        </div>
        <p className="sg-hint">A film started from a topic of this niche begins with these choices in its brief. {customised ? 'You changed them.' : 'These are the built-in choices.'} AI fills the rest (promise and look) when the steps run.</p>
        <div className="sg-grid sg-grid--brief">
          {SETUP_CHOICES.map((choice) => {
            const value = String(setup[choice.key] ?? '');
            const change = (next: string) => { void saveSetup({ ...setup, [choice.key]: next } as NicheSetup); };
            return (
              <label key={choice.key} className={`sg-field ${choice.kind === 'long' ? 'sg-field--wide' : ''}`}><span className="sg-field__label">{choice.label}{value !== String(defaults[choice.key]) ? ' (changed)' : ''}</span>
                {choice.kind === 'select'
                  ? <select className="sg-input" aria-label={choice.label} value={value} onChange={(event) => change(event.target.value)}>{choice.options!.map((option) => <option key={option} value={option}>{option}</option>)}</select>
                  : choice.kind === 'long'
                    ? <textarea className="sg-input sg-textarea" rows={3} aria-label={choice.label} defaultValue={value} key={`${niche}-${value}`} onBlur={(event) => { if (event.target.value !== value) change(event.target.value); }} />
                    : <input className="sg-input" aria-label={choice.label} defaultValue={value} key={`${niche}-${value}`} onBlur={(event) => { if (event.target.value !== value) change(event.target.value); }} />}
              </label>
            );
          })}
          <label className="sg-field"><span className="sg-field__label">Research</span>
            <select className="sg-input" aria-label="Default research" value={setup.researchMode} onChange={(event) => { void saveSetup({ ...setup, researchMode: event.target.value as ResearchMode }); }}>
              {(['full', 'light', 'none'] as ResearchMode[]).map((mode) => <option key={mode} value={mode}>{RESEARCH_MODE_LABELS[mode]}</option>)}
            </select>
          </label>
        </div>
        <p className="sg-hint">AI: {describePipelineTextSelection()}{availability.available ? '' : ` (not ready: ${availability.reason})`}.</p>
      </section>
      <StatusLine library={library} />
    </div>
  );
};

export default ScriptGeneratorTopicsWorkspace;
