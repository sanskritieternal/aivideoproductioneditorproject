import { formatDayTime } from '../../utils/formatDay';
import React, { useEffect, useMemo, useState } from 'react';
import { confirmAction, notify } from '../../services/appDialogs';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import { PRODUCTION_FORMATS, ASPECT_RATIOS, NARRATOR_VOICES, type RunLibrary } from '../../scriptgen/brief.ts';
import { RESEARCH_MODE_LABELS } from '../../scriptgen/research.ts';
import {
  LOW_TOPICS, TOPIC_SEED_VERSION, addNewBuiltIns, addedAtOf, addedLabel, addTopic, builtInLabel, addType, askForFound, askForIdeas, defaultNicheSetup, editTopic, findTopics, isRunningLow, nicheSetupOf, removeTopic, removeType, renameType, resetNicheTopics, runsFromTopic,
  setTopicDetails, topicState, topicTypesOf, typesForNiche, unusedCount,
  type NicheSetup, type TopicRow, type TopicState, type TopicType,
} from '../../scriptgen/topics.ts';
import { askAboutWords, askForTypes, type AboutResult, type SuggestedType } from '../../scriptgen/topicsAbout.ts';
import type { ResearchMode } from '../../scriptgen/research.ts';
import { setCurrentRunId } from './currentRun';
import { getScriptGenStore, notifyLibraryChanged, useLibrary } from './useLibrary';
import { StatusLine } from './StatusLine';
import { TopicStartPage, type StartChoices } from './TopicStartPage';
import { ChannelStrip } from './ChannelStrip';
import { ChannelEditPage, ChannelStartPage, type ChannelProject } from './ChannelPage';
import { getCurrentChannelId, setCurrentChannelId } from './currentChannel';
import {
  applyChannelToRun, channelForIdeas, channelFromStart, channelSetup, channelTypes, channelsOf, characterLines, emptyChannel, hideTopic, markTopicUsed, newChannelId, putChannel, removeChannel, saveChannels,
  type Channel, type ChannelStart,
} from '../../scriptgen/channels.ts';
import { ActionBar } from '../../components/calm/CalmParts';
import '../generatorsCalm.css';
import '../calmBodiesH.css';

type Props = { onOpenWizard: () => void; /** The open project: a channel can take its characters and narrator from it. */ project?: ChannelProject | null };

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

const ScriptGeneratorTopicsWorkspace: React.FC<Props> = ({ onOpenWizard, project }) => {
  const library = useLibrary();
  const [niche, setNiche] = useState('Cartoon');
  const [typeId, setTypeId] = useState('all');
  const [query, setQuery] = useState('');
  const [allNiches, setAllNiches] = useState(false);
  const [stateFilter, setStateFilter] = useState<TopicState | 'all'>('all');
  const [newestFirst, setNewestFirst] = useState(false);
  const [view, setView] = useState<'topics' | 'setup' | 'types' | 'channel-start' | 'channel'>('topics');
  const [channelId, setChannelId] = useState(getCurrentChannelId);
  /** The channel being made or changed. `topicTypes` is the topic list with the starting point's own type; the type is saved together with the channel. */
  const [channelDraft, setChannelDraft] = useState<{ channel: Channel; isNew: boolean; start?: ChannelStart; topicTypes?: TopicType[] } | null>(null);
  const [picked, setPicked] = useState<TopicRow | null>(null);
  const [newType, setNewType] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [newTopicType, setNewTopicType] = useState('');
  const [editing, setEditing] = useState<{ typeId: string; topic: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [about, setAbout] = useState<{ phrase: string; result: AboutResult; chosen: boolean[]; typeId: string } | null>(null);
  const [suggested, setSuggested] = useState<{ types: SuggestedType[]; chosen: boolean[] } | null>(null);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);

  const list = useMemo(() => topicTypesOf(library.settings), [library.settings]);
  const channels = useMemo(() => channelsOf(library.settings), [library.settings]);
  const channel = channels.find((entry) => entry.id === channelId) ?? null;
  const nicheTypes = useMemo(() => typesForNiche(list, niche), [list, niche]);
  const found = useMemo(() => findTopics(list, { niche: allNiches ? 'all' : niche, typeId: allNiches ? 'all' : typeId, query }), [list, niche, typeId, query, allNiches]);
  const states = useMemo(() => new Map(found.map((row) => [`${row.typeId}|${row.topic}`, topicState(row.topic, row.details, library.runs)])), [found, library.runs]);
  const rows = useMemo(() => found.filter((row) => stateFilter === 'all' || states.get(`${row.typeId}|${row.topic}`)?.state === stateFilter), [found, states, stateFilter]);
  /** The rows as shown: in list order, or with the newest added topics first (the built-in topics, which share one date, after the ones you added). */
  const shown = useMemo(() => (newestFirst ? [...rows].sort((a, b) => addedAtOf(b.details).localeCompare(addedAtOf(a.details))) : rows), [rows, newestFirst]);
  const lowTypes = useMemo(() => nicheTypes.filter((type) => isRunningLow(type, library.runs)), [nicheTypes, library.runs]);
  // Default off so opening Topics never triggers unrequested paid text calls.
  const autoRefill = library.settings.topicAutoRefill === true;
  const setup = useMemo(() => nicheSetupOf(library.settings, niche), [library.settings, niche]);
  const nicheName = (id: string) => library.niches.find((entry) => entry.id.toLowerCase() === id.toLowerCase())?.name ?? id;
  const runLibrary: RunLibrary = { niches: library.niches, structures: library.structures, styles: library.styles, frameRules: library.settings.frameRules };

  // The settings are read again before every save: asking the model takes a while, and a channel (or another page) may have saved something meanwhile.
  const saveList = async (next: TopicType[] | ((saved: TopicType[]) => TopicType[])) => {
    const store = getScriptGenStore();
    const settings = await store.getSettings();
    await store.saveSettings({ ...settings, topicTypes: typeof next === 'function' ? next(topicTypesOf(settings)) : next, topicSeedVersion: TOPIC_SEED_VERSION });
    notifyLibraryChanged();
  };
  const saveSetup = async (next: NicheSetup | null) => {
    const store = getScriptGenStore();
    const settings = await store.getSettings();
    const setups = { ...(settings.nicheSetups ?? {}) };
    if (next) setups[niche] = next as unknown as Record<string, string>; else delete setups[niche];
    await store.saveSettings({ ...settings, nicheSetups: setups });
    notifyLibraryChanged();
  };

  const chooseNiche = (id: string) => { setNiche(id); setTypeId('all'); setPicked(null); setNewTopicType(''); };
  /** Shows the topics of a channel: its niche, and its type when it has only one. */
  const showChannel = (next: Channel | null) => {
    setChannelId(next?.id ?? ''); setCurrentChannelId(next?.id ?? ''); setMessage(null);
    if (!next) return;
    chooseNiche(next.niche); setAllNiches(false); setQuery('');
    if (next.typeIds.length === 1) setTypeId(next.typeIds[0]);
  };
  const beginChannel = (start: ChannelStart | null) => {
    if (start) {
      const made = channelFromStart(start, list, channels);
      setChannelDraft({ channel: made.channel, isNew: true, start, ...(made.topicTypes !== list ? { topicTypes: made.topicTypes } : {}) });
    } else setChannelDraft({ channel: emptyChannel(newChannelId(), '', niche), isNew: true });
    setView('channel');
  };
  const saveChannel = async (next: Channel) => {
    // The starting point's own topics are added only when the channel still uses its niche.
    if (channelDraft?.start && channelDraft.topicTypes && next.niche === channelDraft.channel.niche) await saveList(channelFromStart(channelDraft.start, list, []).topicTypes);
    const saved = await saveChannels(getScriptGenStore(), (all) => putChannel(all, next));
    notifyLibraryChanged();
    showChannel(saved.find((entry) => entry.id === next.id) ?? null);
    setChannelDraft(null); setView('topics');
    notify(`Saved the channel "${next.name.trim()}".`, { tone: 'info' });
  };
  const deleteChannel = async (gone: Channel) => {
    if (!await confirmAction(`Delete the channel "${gone.name}"? Its films and the topics stay. The channel's own choices and characters are lost.`, { title: 'Delete channel', confirmLabel: 'Delete', danger: true })) return;
    await saveChannels(getScriptGenStore(), (all) => removeChannel(all, gone.id));
    notifyLibraryChanged();
    showChannel(null); setChannelDraft(null); setView('topics');
  };
  const pick = (row: TopicRow) => { setPicked(row); setMessage(null); };

  const start = async (choices: StartChoices) => {
    if (!picked) return;
    const runs = runsFromTopic(picked.topic, picked.type, picked.niche, channelSetup(nicheSetupOf(library.settings, picked.niche), channel), { rules: choices.rules, researchMode: choices.research, approvalMode: choices.approval }, runLibrary, choices.details);
    const made = channel ? runs.map((run) => applyChannelToRun(run, channel, runLibrary)) : runs;
    for (const run of made) await getScriptGenStore().runs.put(run);
    if (channel) await saveChannels(getScriptGenStore(), (all) => markTopicUsed(all, channel.id, picked.topic));
    setCurrentRunId(made[0].id);
    notifyLibraryChanged();
    if (made.length > 1) notify(`Made ${made.length} runs, one for each episode. Episode 1 is open; the others are on the Runs page.`, { tone: 'info' });
    onOpenWizard();
  };

  /** Asks the model, or the model with a web search, for new topics in one type, and saves them. */
  const addMore = async (type: TopicType, how: 'ideas' | 'trending' | 'upcoming', quiet = false, forChannel: Channel | null = null) => {
    setBusy(true); if (!quiet) setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      // Added to the list as it is when the model has answered, not as it was at the click (audit F-0331).
      const additions: Array<(saved: TopicType[]) => TopicType[]> = [];
      let count = 0;
      let searchedNote = '';
      if (how === 'ideas') {
        const ideas = await askForIdeas(askStructuredJson, nicheName(type.niche), type.name, forChannel ? [...new Set([...forChannel.usedTopics.slice(-20), ...type.topics])] : type.topics, forChannel ? channelForIdeas(forChannel) : '');
        for (const topic of ideas) { additions.push((saved) => addTopic(saved, type.id, topic)); count += 1; }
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
        for (const entry of topics) { additions.push((saved) => addTopic(saved, type.id, entry.topic, { kind: how, source: entry.source, note: entry.note })); count += 1; }
        if (searched) searchedNote = ` Searched: ${searched}.`;
      }
      await saveList((saved) => additions.reduce((all, add) => add(all), saved));
      setMessage({ tone: 'info', text: `Added ${count} ${how === 'ideas' ? '' : `${how} `}topic${count === 1 ? '' : 's'} to "${type.name}".${searchedNote}` });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(false); }
  };
  /** The search found no topic: look for topics about the words themselves (trend sources when ready, then the model). */
  const findAbout = async () => {
    const phrase = query.trim();
    if (!phrase) return;
    setBusy(true); setMessage(null); setAbout(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const { searchTrends } = await import('../../services/trendRuntime');
      const existing = nicheTypes.flatMap((type) => type.topics);
      const result = await askAboutWords(askStructuredJson, async (words, kind) => {
        const merged = await searchTrends(words, kind);
        return { ok: true, hits: merged.hits.map((hit) => ({ url: hit.url, title: hit.title, snippet: hit.snippet, from: merged.report.find((line) => line.id === hit.source)?.label })) };
      }, phrase, nicheName(niche), existing);
      setAbout({ phrase, result, chosen: result.topics.map(() => true), typeId: '__new__' });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(false); }
  };
  const saveAbout = async () => {
    if (!about) return;
    let next = list;
    let target = about.typeId;
    if (target === '__new__') {
      next = addType(next, niche, about.result.typeName);
      target = next.find((type) => type.niche === niche && type.name.toLowerCase() === about.result.typeName.toLowerCase())?.id ?? '';
    }
    if (!target) { setMessage({ tone: 'error', text: 'Could not make the type. Choose an existing one.' }); return; }
    let count = 0;
    about.result.topics.forEach((entry, index) => {
      if (!about.chosen[index]) return;
      next = addTopic(next, target, entry.topic, { kind: 'idea', source: entry.source, note: entry.note });
      count += 1;
    });
    await saveList(next);
    setAbout(null); setQuery(''); setTypeId(target);
    setMessage({ tone: 'info', text: `Added ${count} topic${count === 1 ? '' : 's'}.` });
  };

  /** More types for this niche, chosen from a list the model writes. */
  const suggestTypes = async () => {
    setBusy(true); setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const types = await askForTypes(askStructuredJson, nicheName(niche), nicheTypes.map((type) => type.name));
      setSuggested({ types, chosen: types.map(() => true) });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(false); }
  };
  const saveSuggested = async () => {
    if (!suggested) return;
    let next = list;
    let count = 0;
    suggested.types.forEach((entry, index) => {
      if (!suggested.chosen[index]) return;
      const before = next.length;
      next = addType(next, niche, entry.name);
      if (next.length === before) return;
      const id = next[next.length - 1].id;
      for (const topic of entry.topics) next = addTopic(next, id, topic);
      count += 1;
    });
    await saveList(next);
    setSuggested(null);
    setMessage({ tone: 'info', text: `Added ${count} type${count === 1 ? '' : 's'}.` });
  };
  /** The one type the AI buttons work on. With "All types" (or "Search every niche") there is none: the buttons wait until you choose a type, so no topics are made in a type you did not pick. */
  const chosenType = typeId !== 'all' && !allNiches ? nicheTypes.find((entry) => entry.id === typeId) : undefined;
  const needType = 'Choose one type first (the Type list), so the topics are made for that niche and type only.';
  const askAbout = (how: 'ideas' | 'trending' | 'upcoming') => {
    if (!chosenType) { setMessage({ tone: 'error', text: needType }); return; }
    void addMore(chosenType, how);
  };

  /** Where new ideas for the channel go: the type chosen in the list when it is one of the channel's, or the channel's only type. */
  const ideaType = (() => {
    if (!channel) return null;
    const mine = channelTypes(list, channel);
    return mine.find((type) => type.id === typeId) ?? (mine.length === 1 ? mine[0] : null);
  })();
  const channelLine = channel ? [
    nicheName(channel.niche), channel.language, channel.lengthSeconds ? `${channel.lengthSeconds} seconds` : '', channel.aspectRatio,
    library.styles.find((style) => style.id === channel.styleId)?.name ?? '', channel.characters.length ? `${channel.characters.length} character${channel.characters.length === 1 ? '' : 's'}` : '',
    channel.madeForKids ? 'made for kids' : '', `${channel.usedTopics.length} topic${channel.usedTopics.length === 1 ? '' : 's'} used`,
  ].filter(Boolean).join(' · ') : '';

  const availability = getPipelineTextAvailability();
  const defaults = defaultNicheSetup(niche);
  const customised = Boolean(library.settings.nicheSetups?.[niche]);

  // A list saved before the longer built-in list gets the new types once, and nothing it already has is changed.
  useEffect(() => {
    if (!library.loaded || !library.settings.topicTypes || (library.settings.topicSeedVersion ?? 1) >= TOPIC_SEED_VERSION) return;
    void saveList(addNewBuiltIns(library.settings.topicTypes));
  }, [library.loaded, library.settings.topicTypes, library.settings.topicSeedVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  // The channel chosen last time is still chosen: show its topics once the Library is read.
  useEffect(() => { if (library.loaded && channel) showChannel(channel); }, [library.loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // A type that runs low is refilled by itself, once for each type in this window, when the page is on and a model is ready.
  useEffect(() => {
    if (!library.loaded || !autoRefill || !availability.available || busy) return;
    const target = lowTypes.find((type) => !refilled.has(type.id));
    if (!target) return;
    refilled.add(target.id);
    void addMore(target, 'ideas', true);
  }, [library.loaded, autoRefill, availability.available, lowTypes, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const nicheSelect = (
    <label className="sg-field"><span className="sg-field__label">Niche</span>
      <select className="sg-input" aria-label="Niche" value={niche} onChange={(event) => chooseNiche(event.target.value)}>
        {library.niches.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </select>
    </label>
  );
  const backBar = (title: string, hint: string) => (
    <ActionBar title={title} hint={hint}>
      <button type="button" className="app-button app-secondary" onClick={() => setView('topics')}>Back to topics</button>
    </ActionBar>
  );

  if (picked) {
    return (
      <TopicStartPage
        key={`${picked.typeId}|${picked.topic}`}
        row={picked}
        nicheName={nicheName(picked.niche)}
        setup={channelSetup(nicheSetupOf(library.settings, picked.niche), channel)}
        channel={channel ? { name: channel.name, characters: characterLines(channel), mustAvoid: channel.mustAvoid } : null}
        ai={availability}
        onBack={() => setPicked(null)}
        onSave={(details) => { void saveList(setTopicDetails(list, picked.typeId, picked.topic, details)); notify('Details saved with the topic.', { tone: 'info' }); }}
        onStart={(choices) => { void start(choices); }}
      />
    );
  }
  if (view === 'channel-start') return <ChannelStartPage onBack={() => setView('topics')} onStart={beginChannel} />;
  if (view === 'channel' && channelDraft) {
    return (
      <ChannelEditPage
        key={channelDraft.channel.id}
        initial={channelDraft.channel} isNew={channelDraft.isNew} note={channelDraft.start?.note}
        channels={channels} library={library} topicTypes={channelDraft.topicTypes ?? list} project={project}
        onSave={saveChannel} onDelete={() => deleteChannel(channelDraft.channel)}
        onBack={() => { setChannelDraft(null); setView('topics'); }}
      />
    );
  }
  if (view === 'setup') {
    return (
      <div className="sg-page">
        {backBar('Default setup', 'What a film of this niche starts with in its brief. Changes are saved as you make them.')}
        <section className="sg-card" aria-label="Niche">{nicheSelect}</section>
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
      </div>
    );
  }
  if (view === 'types') {
    return (
      <div className="sg-page">
        {backBar('Types', 'The kinds of film in this niche. Each type has its own topics.')}
        <section className="sg-card" aria-label="Niche">{nicheSelect}</section>
      <section className="sg-card" aria-label="Types of this niche">
        <h3>Types of {nicheName(niche)} ({nicheTypes.length})</h3>
        <ul className="sg-chips">
          {nicheTypes.map((type) => (
            <li key={type.id} className="sg-chip">
              <input className="sg-input" aria-label={`Name of ${type.name}`} defaultValue={type.name} onBlur={(event) => { if (event.target.value.trim() && event.target.value.trim() !== type.name) void saveList(renameType(list, type.id, event.target.value)); }} />
              <button type="button" className="app-button app-secondary" aria-label={`Delete the type ${type.name}`} title="Delete this type and its topics" onClick={async () => { if (await confirmAction(`Delete the type "${type.name}" and its ${type.topics.length} topics?`, { title: 'Delete type', confirmLabel: 'Delete', danger: true })) { await saveList(removeType(list, type.id)); setTypeId('all'); } }}>Delete</button>
            </li>
          ))}
        </ul>
        {suggested && (
          <div className="sg-card sg-card--note" aria-label="Suggested types">
            <h3>Suggested types</h3>
            <ul className="sg-list">
              {suggested.types.map((entry, index) => (
                <li key={entry.name}>
                  <label className="sg-chip"><input type="checkbox" checked={suggested.chosen[index]} onChange={(event) => setSuggested({ ...suggested, chosen: suggested.chosen.map((on, at) => (at === index ? event.target.checked : on)) })} /> <strong>{entry.name}</strong></label>
                  <span className="sg-hint"> {entry.topics.join(' / ')}</span>
                </li>
              ))}
            </ul>
            <div className="sg-actions">
              <button type="button" className="app-button app-primary" disabled={!suggested.chosen.some(Boolean)} onClick={() => { void saveSuggested(); }}>Add the chosen types</button>
              <button type="button" className="app-button app-secondary" onClick={() => setSuggested(null)}>Close</button>
            </div>
          </div>
        )}
        <div className="sg-actions">
          <input className="sg-input" aria-label="New type" placeholder="A new type, for example Bedtime Lullabies" value={newType} onChange={(event) => setNewType(event.target.value)} />
          <button type="button" className="app-button app-secondary" disabled={!newType.trim()} onClick={() => { void saveList(addType(list, niche, newType)); setNewType(''); }}>Add type</button>
          <button type="button" className="app-button app-secondary" disabled={busy || !availability.available} title={availability.available ? 'Ask the text model for fifteen more types of this niche' : 'Choose a text model first'} onClick={() => { void suggestTypes(); }}>Suggest more types</button>
          <button type="button" className="app-button app-secondary" onClick={async () => { if (await confirmAction(`Bring the types and topics of ${nicheName(niche)} back to the built-in list? Your changes to this niche are lost.`, { title: 'Reset the topics', confirmLabel: 'Reset' })) { await saveList(resetNicheTopics(list, niche)); notify('Topics reset to the built-in list.', { tone: 'info' }); } }}>Reset to built-in</button>
        </div>
      </section>
      </div>
    );
  }

  return (
    <div className="sg-page">
      <ActionBar title="Topics" hint="Pick a niche, a type and a topic, then start a film. The niche's default setup is applied and the brief opens for you to review.">
        <button type="button" className="app-button app-secondary" disabled={busy || !availability.available || !chosenType} title={!availability.available ? availability.reason : chosenType ? `Ask the model for new topics in ${nicheName(chosenType.niche)}, ${chosenType.name}` : needType} onClick={() => askAbout('ideas')}>{busy ? 'Asking…' : 'Ideas from AI'}</button>
        <button type="button" className="app-button app-secondary" disabled={busy || !availability.available || !chosenType} title={chosenType ? `Search the trend sources you switched on (Settings, Trend sources) for what is trending in ${nicheName(chosenType.niche)}, ${chosenType.name} only, and turn the results into topics` : needType} onClick={() => askAbout('trending')}>Find trending</button>
        <button type="button" className="app-button app-secondary" disabled={busy || !availability.available || !chosenType} title={chosenType ? `Search the trend sources for events, festivals and releases coming up in ${nicheName(chosenType.niche)}, ${chosenType.name} only, and turn the results into topics` : needType} onClick={() => askAbout('upcoming')}>Find upcoming</button>
        <button type="button" className="app-button app-secondary" title={`The default setup of ${nicheName(niche)}: what a film starts with`} onClick={() => setView('setup')}>Default setup</button>
        <button type="button" className="app-button app-secondary" title={`The types of ${nicheName(niche)}`} onClick={() => setView('types')}>Types</button>
      </ActionBar>
      {chosenType
        ? <p className="sg-hint">Ideas from AI, Find trending and Find upcoming work on <strong>{nicheName(chosenType.niche)}, {chosenType.name}</strong> only.</p>
        : <p className="sg-hint">{needType}</p>}
      {message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      <ChannelStrip
        channels={channels} channel={channel} summary={channelLine} topicTypes={list} busy={busy} ideaType={ideaType} ai={availability}
        onChoose={(id) => showChannel(channels.find((entry) => entry.id === id) ?? null)}
        onNew={() => setView('channel-start')}
        onEdit={() => { if (channel) { setChannelDraft({ channel, isNew: false }); setView('channel'); } }}
        onUse={pick}
        onHide={(row) => { if (channel) void saveChannels(getScriptGenStore(), (all) => hideTopic(all, channel.id, row.topic)).then(notifyLibraryChanged); }}
        onIdeas={(type) => { void addMore(type, 'ideas', false, channel); }}
      />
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
        <label className="sg-chip"><input type="checkbox" checked={autoRefill} onChange={(event) => { const on = event.target.checked; const store = getScriptGenStore(); void store.getSettings().then((settings) => store.saveSettings({ ...settings, topicAutoRefill: on })).then(notifyLibraryChanged); }} /> Add topics by itself when a type has fewer than {LOW_TOPICS} unused (uses your text model)</label>
        {!allNiches && lowTypes.length > 0 && (
          <div className="sg-notice" role="status">
            Running low: {lowTypes.map((type) => `${type.name} (${unusedCount(type, library.runs)} unused)`).join(', ')}.
            <span className="sg-actions">{lowTypes.slice(0, 4).map((type) => <button key={type.id} type="button" className="app-button app-secondary" disabled={busy || !availability.available} onClick={() => { void addMore(type, 'ideas'); }}>Add ideas to {type.name}</button>)}</span>
          </div>
        )}
        <p className="sg-hint">{rows.length} topic{rows.length === 1 ? '' : 's'}. {library.settings.topicTypes ? 'Your own list.' : 'The built-in list; the first change you make saves it as your own.'}</p>
      </section>

      <section className="sg-card" aria-label="Topics">
        <div className="sg-table-wrap">
          <table className="sg-table">
            <thead><tr><th className="sg-table__no" scope="col">No.</th><th>Topic</th><th>Type</th>{allNiches && <th>Niche</th>}<th aria-sort={newestFirst ? 'descending' : 'none'}><button type="button" className="sg-link" title={newestFirst ? 'Newest first. Press to show the list order again.' : 'Press to show the newest topics first.'} onClick={() => setNewestFirst((on) => !on)}>Added{newestFirst ? ' ↓' : ''}</button></th><th>Film</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {shown.map((row, index) => {
                const isEditing = editing && editing.typeId === row.typeId && editing.topic === row.topic;
                return (
                  <tr key={`${row.typeId}|${row.topic}`}>
                    <td className="sg-table__no">{index + 1}</td>
                    <td>{isEditing
                      ? <input className="sg-input" autoFocus aria-label="Edit topic" value={editing.text} onChange={(event) => setEditing({ ...editing, text: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') { void saveList(editTopic(list, row.typeId, row.topic, editing.text)); setEditing(null); } if (event.key === 'Escape') setEditing(null); }} />
                      : <><button type="button" className="sg-link" onClick={() => pick(row)}>{row.topic}</button>
                        {row.details.kind && <span className="sg-hint"> · {row.details.kind}{row.details.source ? <> · <a href={row.details.source} target="_blank" rel="noreferrer">source</a></> : null}{row.details.note ? ` · ${row.details.note}` : ''}</span>}
                        {(row.details.episodes || row.details.cast || row.details.moral || row.details.audience || row.details.length) && <span className="sg-hint"> · has details{row.details.episodes ? ` · ${row.details.episodes} episodes` : ''}</span>}</>}</td>
                    <td>{row.type}</td>
                    {allNiches && <td>{nicheName(row.niche)}</td>}
                    <td className="sg-table__date" title={row.details.addedAt ? `Added ${formatDayTime(row.details.addedAt)}` : `Came with the app on ${builtInLabel()}`}>{addedLabel(row.details.addedAt) || <>{builtInLabel()} <span className="sg-hint">(built in)</span></>}</td>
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
        {rows.length === 0 && !query.trim() && <p className="sg-hint">No topics here. Add one below, or press "Ideas from AI".</p>}
        {rows.length === 0 && query.trim() && (
          <div className="sg-card sg-card--note" aria-label="Find topics about these words">
            <p className="sg-hint">No topic has "{query.trim()}" in it. Find topics about it? This searches the trend sources you switched on, then asks your text model for topics, and shows them here for you to choose.</p>
            <div className="sg-actions">
              <button type="button" className="app-button app-primary" disabled={busy || !availability.available} onClick={() => { void findAbout(); }}>{busy ? 'Searching...' : `Find topics about "${query.trim().slice(0, 40)}"`}</button>
              {!availability.available && <span className="sg-hint">Choose a text model first (Settings).</span>}
            </div>
          </div>
        )}
        {about && (
          <div className="sg-card sg-card--note" aria-label="Topics found about the words">
            <h3>Topics about "{about.phrase}"</h3>
            <p className="sg-hint">{about.result.pages > 0 ? `Based on ${about.result.pages} web page${about.result.pages === 1 ? '' : 's'}${about.result.sources ? ` (${about.result.sources})` : ''} and the model.` : `From the model only: no web pages were found${about.result.searchNote ? ` (${about.result.searchNote})` : ''}, so check the facts before you film.`}</p>
            <ul className="sg-list">
              {about.result.topics.map((entry, index) => (
                <li key={entry.topic}>
                  <label className="sg-chip"><input type="checkbox" checked={about.chosen[index]} onChange={(event) => setAbout({ ...about, chosen: about.chosen.map((on, at) => (at === index ? event.target.checked : on)) })} /> {entry.topic}</label>
                  {entry.note && <span className="sg-hint"> {entry.note}</span>}
                  {entry.source && <a className="sg-hint" href={entry.source} target="_blank" rel="noreferrer"> source</a>}
                </li>
              ))}
            </ul>
            <label className="sg-field"><span className="sg-field__label">Save under</span>
              <select className="sg-input" aria-label="Type to save the topics under" value={about.typeId} onChange={(event) => setAbout({ ...about, typeId: event.target.value })}>
                <option value="__new__">New type: {about.result.typeName}</option>
                {nicheTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
              </select>
            </label>
            <div className="sg-actions">
              <button type="button" className="app-button app-primary" disabled={!about.chosen.some(Boolean)} onClick={() => { void saveAbout(); }}>Add the chosen topics</button>
              <button type="button" className="app-button app-secondary" onClick={() => setAbout(null)}>Close</button>
            </div>
          </div>
        )}
      </section>

      <StatusLine library={library} />
    </div>
  );
};

export default ScriptGeneratorTopicsWorkspace;
