import React, { useMemo, useState } from 'react';
import type { RunChange } from './runUpdate';
import { confirmAction, notify, promptText } from '../../services/appDialogs';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import {
  approveBible, bibleIssues, bibleOf, bibleToText, codeFor, draftBibleSection, extrasOf, narratorCharacter, redoBibleCharacter, reopenBible, withBible, type BibleSection,
} from '../../scriptgen/bible.ts';
import { bibleCompleteness, colourDrift, describeMissing, type BibleSectionKey } from '../../scriptgen/bibleCompleteness.ts';
import {
  BASICS_FIELDS, CHARACTER_FIELDS, CHARACTER_MAIN_KEYS, DNA_FIELDS, FILM_LOOK_FIELDS, GLOSSARY_EXTRA_FIELDS, LOOK_FIELDS, MOODBOARD_KEYS, PROP_FIELDS, TIMES_OF_DAY, UNIVERSE_FIELDS, WORLD_LISTS, type BibleFieldDef, type WorldListKey,
} from '../../scriptgen/bibleFields.ts';
import { bibleTextOf } from '../../scriptgen/shots.ts';
import { contextForRun } from '../../scriptgen/checker/index.ts';
import type { Bible, BibleCharacter, BibleEnvironment, BibleProp, Run } from '../../scriptgen/types.ts';
import { NicheRulesCard } from './SidePanels';
import { downloadText } from './ui';
import type { Library } from './useLibrary';
import { useAgentRoute } from './AgentRouteNotice';
import { mergeDrafted } from './runUpdate.ts';

type Props = { run: Run; library: Library; commit: (next: RunChange, immediate?: boolean) => void };
type Tab = 'world' | 'direction' | 'places' | 'characters' | 'props';
// The tab each completeness section is edited on.
const TAB_OF: Record<BibleSectionKey, Tab> = { basics: 'world', moodboard: 'world', world: 'world', look: 'direction', direction: 'direction', places: 'places', characters: 'characters', props: 'props' };
const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'world', label: 'World' }, { key: 'direction', label: 'Direction' }, { key: 'places', label: 'Places' }, { key: 'characters', label: 'Characters' }, { key: 'props', label: 'Props' },
];

const FieldInputs: React.FC<{ defs: BibleFieldDef[]; values: Record<string, string>; disabled: boolean; prefix: string; readOnly?: string[]; onChange: (key: string, value: string) => void }> = ({ defs, values, disabled, prefix, readOnly = [], onChange }) => (
  <div className="sg-grid">
    {defs.map((def) => {
      const value = values[def.key] ?? '';
      const off = disabled || readOnly.includes(def.key);
      const id = `${prefix}-${def.key}`;
      return (
        <div key={def.key} className={`sg-field ${def.kind === 'long' ? 'sg-field--wide' : ''}`}>
          <label className="sg-field__label" htmlFor={id}>{def.label}{def.required ? ' *' : ''}</label>
          {def.kind === 'long' ? <textarea id={id} className="sg-input sg-textarea" rows={2} disabled={off} value={value} onChange={(event) => onChange(def.key, event.target.value)} />
            : def.kind === 'select' ? (
              <select id={id} className="sg-input" disabled={off} value={value} onChange={(event) => onChange(def.key, event.target.value)}>
                <option value="">Choose…</option>
                {def.options!.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : <input id={id} className="sg-input" disabled={off} value={value} onChange={(event) => onChange(def.key, event.target.value)} />}
          {def.help && <span className="sg-hint">{def.help}</span>}
        </div>
      );
    })}
  </div>
);

export const BibleStep: React.FC<Props> = ({ run, library, commit }) => {
  const bible = bibleOf(run);
  const locked = run.approved.includes(3);
  const [tab, setTab] = useState<Tab>('world');
  const [busy, setBusy] = useState<BibleSection | ''>('');
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [selectedCharacter, setSelectedCharacter] = useState('');
  const agent = useAgentRoute(library.settings, run, commit);
  const availability = agent.availability(getPipelineTextAvailability());
  const ctx = useMemo(() => contextForRun(run, library), [run.snapshots, library]); // eslint-disable-line react-hooks/exhaustive-deps
  const issues = useMemo(() => bibleIssues(run, ctx), [run, ctx]);
  const errors = issues.filter((issue) => issue.level === 'error');
  const warnings = issues.filter((issue) => issue.level === 'warning');
  const text = useMemo(() => bibleTextOf(run), [run]);
  const completeness = useMemo(() => bibleCompleteness(bible), [bible]);
  const drift = useMemo(() => colourDrift(bible), [bible]);

  const update = (patch: Partial<Bible>) => commit(withBible(run, { ...bible, ...patch }));
  const setIn = (group: 'basics' | 'moodboard' | 'universe' | 'look' | 'dna', key: string, value: string) => update({ [group]: { ...bible[group], [key]: value } } as Partial<Bible>);
  const taken = [...bible.characters.map((c) => c.id), ...bible.places.map((p) => p.id), ...bible.props.map((p) => p.id)];
  const namesTaken = () => new Set([...bible.characters.map((c) => (c.fields.name || '').toLowerCase()), ...bible.places.map((p) => p.name.toLowerCase()), ...bible.props.map((p) => p.name.toLowerCase())]);

  const ask = async (section: BibleSection) => {
    if (agent.intercept(() => { void ask(section); })) return;
    const hasWork = section === 'world' ? Boolean(bible.universe.universeName || bible.dna.directorMode) : section === 'places' ? bible.places.length > 0 : section === 'characters' ? bible.characters.some((c) => c.id !== 'CH-NARRATOR') : bible.props.length > 0;
    if (hasWork && !await confirmAction(`Draft this part again? What is written in ${section === 'world' ? 'World and Direction' : section} is replaced by the model's answer.`, { title: 'Draft with AI', confirmLabel: 'Replace it' })) return;
    setBusy(section); setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const niche = run.snapshots.niche ?? null;
      const result = await draftBibleSection(askStructuredJson, section, run, { niche, structure: run.snapshots.structure });
      // The answer took a while: only the part it drafted goes onto the newest run (GEN-087, audit F-0069).
      commit((current) => withBible(current, mergeDrafted(bible, result.bible, bibleOf(current))), true);
      setMessage({ tone: 'info', text: `Drafted ${section === 'world' ? 'the world and the direction' : section}. Read it before you approve; a model can get a detail wrong.${result.ignored.length ? ` Left out or ignored: ${result.ignored.join('; ')}.` : ''}` });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(''); }
  };

  const redoOne = async (id: string) => {
    if (agent.intercept(() => { void redoOne(id); })) return;
    const name = bible.characters.find((c) => c.id === id)?.fields.name || id;
    if (!await confirmAction(`Draft ${name} again? What is written for ${name} is replaced by the model's answer; the other characters stay as they are.`, { title: 'Draft one character', confirmLabel: 'Replace it' })) return;
    setBusy('characters'); setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const result = await redoBibleCharacter(askStructuredJson, run, { niche: run.snapshots.niche ?? null, structure: run.snapshots.structure }, id);
      commit((current) => withBible(current, mergeDrafted(bible, result.bible, bibleOf(current))), true);
      setMessage({ tone: 'info', text: `Drafted ${name} again. Read it before you approve; a model can get a detail wrong.${result.ignored.length ? ` Left out or ignored: ${result.ignored.slice(0, 4).join('; ')}.` : ''}` });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(''); }
  };

  const approve = () => { if (!errors.length) { commit(approveBible(run), true); setMessage({ tone: 'info', text: 'The bible is approved.' }); } };
  const reopen = () => { commit(reopenBible(run), true); setMessage(null); };
  const copy = async () => { try { await navigator.clipboard.writeText(text); notify('Copied the bible text.', { tone: 'info' }); } catch { notify('Could not copy to the clipboard.', { tone: 'error' }); } };

  const aiButton = (section: BibleSection, label: string) => (
    <button type="button" className="app-button app-secondary" disabled={locked || Boolean(busy) || !availability.available} title={availability.available ? '' : availability.reason} onClick={() => { void ask(section); }}>{busy === section ? 'Asking…' : label}</button>
  );

  const addName = async (what: string): Promise<string | null> => {
    const name = (await promptText(`Name of the new ${what}`, { title: `New ${what}` }))?.trim();
    if (!name) return null;
    if (namesTaken().has(name.toLowerCase())) { notify(`Another reference is already called "${name}". Names must be unique.`, { tone: 'warning' }); return null; }
    return name;
  };
  const addPlace = async () => {
    const name = await addName('place'); if (!name) return;
    update({ places: [...bible.places, { id: codeFor('ENV', name, taken), name, description: '', prompt: '', timeOfDay: 'auto' }] });
  };
  const addProp = async () => {
    const name = await addName('prop'); if (!name) return;
    update({ props: [...bible.props, { id: codeFor('PROP', name, taken), type: 'prop', name, description: '', prompt: '', propStatePrompt: '', brandingColorNotes: '', brandingApplicationPrompt: '' }] });
  };
  const addCharacter = async () => {
    const name = await addName('character'); if (!name) return;
    const deity = await confirmAction(`Is ${name} a deity? A deity gets a DV- code instead of CH-.`, { title: 'Code type', confirmLabel: 'Yes, a deity', cancelLabel: 'No, CH-' });
    const id = codeFor(deity ? 'DV' : 'CH', name, taken);
    const fields = Object.fromEntries(CHARACTER_FIELDS.map((f) => [f.key, ''])) as Record<string, string>;
    Object.assign(fields, { id, name, baseReferenceMode: 'auto', characterPerspective: 'auto', characterBackground: 'auto' });
    update({ characters: [...bible.characters, { id, fields }] });
    setSelectedCharacter(id);
  };
  const renderLists = (keys: WorldListKey[]) => keys.map((key) => {
        const defs = WORLD_LISTS[key];
        const rows = bible.world?.[key] ?? [];
        const title = { regions: 'Map regions', factions: 'Factions', spots: 'Places of the world (lore)', looks: 'Looks of the world', personas: 'Custom director personas', stacks: 'Persona presets' }[key];
        const nameKey = key === 'looks' || key === 'personas' || key === 'stacks' ? 'label' : 'name';
        const setRows = (next: Array<Record<string, string>>) => update({ world: { ...bible.world, [key]: next } });
        return (
          <details key={key} open={rows.length > 0}><summary>{title} ({rows.length}, optional)</summary>
            <p className="sg-hint">{key === 'looks' ? 'At most four looks can be used; name the ones to use in the universe field "Look style ids".' : 'Only when the story turns on a world of its own; leave empty for an explainer or a documentary.'}</p>
            {rows.map((row, index) => (
              <div key={index} className="sg-card">
                <div className="sg-editor__head"><strong>{row[nameKey] || `New entry ${index + 1}`}</strong>
                  <button type="button" className="app-button app-secondary" disabled={locked} aria-label={`Remove ${title} ${index + 1}`} onClick={() => setRows(rows.filter((_, i) => i !== index))}>Remove</button></div>
                <FieldInputs defs={defs} values={row} disabled={locked} prefix={`${key}-${index}`} onChange={(k, v) => setRows(rows.map((r, i) => (i === index ? { ...r, [k]: v } : r)))} />
              </div>
            ))}
            <button type="button" className="app-button app-secondary" disabled={locked} onClick={() => setRows([...rows, Object.fromEntries(defs.map((d) => [d.key, d.options ? d.options[0] : '']))])}>Add to {title.toLowerCase()}</button>
          </details>
        );
  });

  const setPlace = (index: number, patch: Partial<BibleEnvironment>) => update({ places: bible.places.map((p, i) => (i === index ? { ...p, ...patch } : p)) });
  const setProp = (index: number, patch: Partial<BibleProp>) => update({ props: bible.props.map((p, i) => (i === index ? { ...p, ...patch } : p)) });
  const setCharacter = (id: string, key: string, value: string) => update({ characters: bible.characters.map((c) => (c.id === id ? { ...c, fields: { ...c.fields, [key]: value } } : c)) });
  const resetNarrator = () => update({ characters: [narratorCharacter(run.brief), ...bible.characters.filter((c) => c.id !== 'CH-NARRATOR')] });

  const character: BibleCharacter | undefined = bible.characters.find((c) => c.id === selectedCharacter) ?? bible.characters[0];

  return (
    <>
      {agent.notice}
      {message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      <div className="sg-wizard">
        <div className="sg-wizard__form">
          <section className="sg-card">
            <div className="sg-editor__head"><h2>Step 3: Production bible</h2></div>
            <p className="sg-hint">AI: {describePipelineTextSelection()}{availability.available ? '' : ` (not ready: ${availability.reason})`}. The bible is written in the app's own sections. The model drafts each part from the brief and the approved research; you read and change it.</p>
            {locked && <p className="sg-notice" role="status">The bible is approved. <button type="button" className="sg-link" onClick={reopen}>Reopen it</button> to change it.</p>}
            <div className="sg-tabs" role="tablist" aria-label="Bible parts">
              {TABS.map((entry) => (
                <button key={entry.key} type="button" role="tab" aria-selected={tab === entry.key} className={`sg-tab ${tab === entry.key ? 'is-active' : ''}`} onClick={() => setTab(entry.key)}>
                  {entry.label}{entry.key === 'places' ? ` (${bible.places.length})` : entry.key === 'characters' ? ` (${bible.characters.length})` : entry.key === 'props' ? ` (${bible.props.length})` : ''}
                </button>
              ))}
            </div>
          </section>

          {tab === 'world' && (
            <section className="sg-card">
              <div className="sg-editor__head"><h3>World</h3>{aiButton('world', 'Draft world and direction with AI')}</div>
              <FieldInputs defs={BASICS_FIELDS} values={bible.basics} disabled={locked} prefix="basics" onChange={(k, v) => setIn('basics', k, v)} />
              <h3>Universe</h3>
              <FieldInputs defs={UNIVERSE_FIELDS} values={bible.universe} disabled={locked} prefix="universe" onChange={(k, v) => setIn('universe', k, v)} />
              <div className="sg-editor__head"><h3>Glossary</h3><button type="button" className="app-button app-secondary" disabled={locked} onClick={() => update({ glossary: [...bible.glossary, { term: '', meaning: '' }] })}>Add term</button></div>
              <div className="sg-table-wrap"><table className="sg-table sg-research"><thead><tr><th>Term</th><th>Meaning</th><th aria-label="Remove" /></tr></thead><tbody>
                {bible.glossary.map((entry, index) => (
                  <tr key={index}>
                    <td><input className="sg-input" aria-label={`Glossary term ${index + 1}`} disabled={locked} value={entry.term} onChange={(event) => update({ glossary: bible.glossary.map((g, i) => (i === index ? { ...g, term: event.target.value } : g)) })} /></td>
                    <td><input className="sg-input" aria-label={`Glossary meaning ${index + 1}`} disabled={locked} value={entry.meaning} onChange={(event) => update({ glossary: bible.glossary.map((g, i) => (i === index ? { ...g, meaning: event.target.value } : g)) })} /></td>
                    <td><button type="button" className="app-button app-secondary" aria-label={`Remove glossary term ${index + 1}`} disabled={locked} onClick={() => update({ glossary: bible.glossary.filter((_, i) => i !== index) })}>✕</button></td>
                  </tr>
                ))}
              </tbody></table></div>
              {bible.glossary.length > 0 && (
                <details><summary>Lore details of the glossary terms (optional)</summary>
                  {bible.glossary.map((entry, index) => (
                    <div key={index} className="sg-card"><strong>{entry.term || `Term ${index + 1}`}</strong>
                      <FieldInputs defs={GLOSSARY_EXTRA_FIELDS} values={entry as unknown as Record<string, string>} disabled={locked} prefix={`lore-${index}`}
                        onChange={(k, v) => update({ glossary: bible.glossary.map((g, i) => (i === index ? { ...g, [k]: v } : g)) })} />
                    </div>
                  ))}
                </details>
              )}
              <h3>Map and factions</h3>
              <label className="sg-field sg-field--wide"><span className="sg-field__label">Map and factions note</span>
                <textarea className="sg-input sg-textarea" rows={2} disabled={locked} value={bible.mapNote} onChange={(event) => update({ mapNote: event.target.value })} />
                <span className="sg-hint">"N/A — why" when no map or factions matter to this film.</span></label>
              <label className="sg-field sg-field--wide"><span className="sg-field__label">Factions summary</span>
                <input className="sg-input" disabled={locked} value={bible.factionsSummary} onChange={(event) => update({ factionsSummary: event.target.value })} /></label>
              {renderLists(['regions', 'factions', 'spots', 'looks'])}
              <details><summary>Moodboard (UI only)</summary>
                <div className="sg-grid">{MOODBOARD_KEYS.map((key) => (
                  <label key={key} className="sg-field"><span className="sg-field__label">{key}</span>
                    <input className="sg-input" disabled={locked} value={bible.moodboard[key] ?? ''} onChange={(event) => setIn('moodboard', key, event.target.value)} /></label>
                ))}</div></details>
              <details><summary>Project-wide look</summary><FieldInputs defs={LOOK_FIELDS} values={bible.look} disabled={locked} prefix="look" onChange={(k, v) => setIn('look', k, v)} /></details>
              <details><summary>Film look (optional, section 9a)</summary><p className="sg-hint">Written to the bible only when one of these is filled. The app adds the film look to every picture; the names are the ones in the project's Film look panel.</p><FieldInputs defs={FILM_LOOK_FIELDS} values={bible.look} disabled={locked} prefix="filmlook" onChange={(k, v) => setIn('look', k, v)} /></details>
            </section>
          )}

          {tab === 'direction' && (
            <section className="sg-card">
              <div className="sg-editor__head"><h3>Direction (Creative DNA)</h3>{aiButton('world', 'Draft world and direction with AI')}</div>
              <p className="sg-hint">Seven values, each from its list, and the notes. Most of the niche's rules land here.</p>
              <FieldInputs defs={DNA_FIELDS} values={bible.dna} disabled={locked} prefix="dna" onChange={(k, v) => setIn('dna', k, v)} />
              {renderLists(['personas', 'stacks'])}
            </section>
          )}

          {tab === 'places' && (
            <section className="sg-card">
              <div className="sg-editor__head"><h3>Places</h3><div className="sg-actions">{aiButton('places', 'Draft places with AI')}<button type="button" className="app-button app-secondary" disabled={locked} onClick={() => { void addPlace(); }}>Add place</button></div></div>
              <p className="sg-hint">One row for each place the shots use. A place seen at dawn and at night is two rows. The prompt describes the empty place.</p>
              {bible.places.length === 0 && <p className="sg-hint">No places yet.</p>}
              {bible.places.map((place, index) => (
                <div key={place.id} className="sg-card">
                  <div className="sg-editor__head"><strong>{place.id}</strong><button type="button" className="app-button app-secondary" disabled={locked} aria-label={`Remove ${place.id}`} onClick={() => update({ places: bible.places.filter((_, i) => i !== index) })}>Remove</button></div>
                  <div className="sg-grid">
                    <label className="sg-field"><span className="sg-field__label">Name</span><input className="sg-input" aria-label={`${place.id} name`} disabled={locked} value={place.name} onChange={(event) => setPlace(index, { name: event.target.value })} /></label>
                    <label className="sg-field"><span className="sg-field__label">Time of day</span>
                      <select className="sg-input" aria-label={`${place.id} time of day`} disabled={locked} value={place.timeOfDay} onChange={(event) => setPlace(index, { timeOfDay: event.target.value })}>{TIMES_OF_DAY.map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
                  </div>
                  <label className="sg-field sg-field--wide"><span className="sg-field__label">Description</span><textarea className="sg-input sg-textarea" rows={2} aria-label={`${place.id} description`} disabled={locked} value={place.description} onChange={(event) => setPlace(index, { description: event.target.value })} /></label>
                  <label className="sg-field sg-field--wide"><span className="sg-field__label">Coverage zones (optional: named areas shots can use, separated by semicolons)</span><input className="sg-input" aria-label={`${place.id} coverage zones`} disabled={locked} value={place.coverageZones ?? ''} onChange={(event) => setPlace(index, { coverageZones: event.target.value })} /></label>
                  <label className="sg-field sg-field--wide"><span className="sg-field__label">Image prompt (the empty place)</span><textarea className="sg-input sg-textarea" rows={2} aria-label={`${place.id} prompt`} disabled={locked} value={place.prompt} onChange={(event) => setPlace(index, { prompt: event.target.value })} /></label>
                </div>
              ))}
            </section>
          )}

          {tab === 'characters' && (
            <section className="sg-card">
              <div className="sg-editor__head"><h3>Characters</h3><div className="sg-actions">{aiButton('characters', 'Draft characters with AI')}<button type="button" className="app-button app-secondary" disabled={locked} onClick={() => { void addCharacter(); }}>Add character</button></div></div>
              <p className="sg-hint">Every person, deity or creature seen in more than one shot, and every voice. The narrator is added by the app from the brief.</p>
              {bible.characters.length === 0 && <p className="sg-hint">No characters yet.</p>}
              {bible.charactersNone && !bible.characters.some((c) => c.id !== 'CH-NARRATOR') && (
                <p className="sg-hint" data-testid="sg-no-characters">The model wrote no character besides the narrator: nothing in the research is a character, so the narrator tells this film alone. Add a character if the film needs one; Run all carries on without one.</p>
              )}
              {bible.characters.length > 0 && (
                <div className="sg-chars">
                  <ul className="sg-chars__list" aria-label="Characters">
                    {bible.characters.map((entry) => (
                      <li key={entry.id}><button type="button" className={`sg-list__item ${entry.id === character?.id ? 'is-selected' : ''}`} onClick={() => setSelectedCharacter(entry.id)}><span className="sg-list__label">{entry.fields.name || entry.id}</span><em>{entry.id}</em></button></li>
                    ))}
                  </ul>
                  {character && (
                    <div className="sg-chars__detail">
                      <div className="sg-editor__head"><strong>{character.id}</strong>
                        <div className="sg-actions">
                          {character.id === 'CH-NARRATOR' && <button type="button" className="app-button app-secondary" disabled={locked} onClick={resetNarrator}>Reset from the brief</button>}
                          {character.id !== 'CH-NARRATOR' && <button type="button" className="app-button app-secondary" disabled={locked || Boolean(busy) || !availability.available} title={availability.available ? 'The model writes this one character again; the others stay' : availability.reason} onClick={() => { void redoOne(character.id); }}>{busy === 'characters' ? 'Drafting...' : 'Draft this character again'}</button>}
                          <button type="button" className="app-button app-secondary" disabled={locked} aria-label={`Remove ${character.id}`} onClick={() => update({ characters: bible.characters.filter((c) => c.id !== character.id) })}>Remove</button>
                        </div>
                      </div>
                      <FieldInputs defs={CHARACTER_FIELDS.filter((f) => CHARACTER_MAIN_KEYS.includes(f.key))} values={character.fields} disabled={locked} prefix={`char-${character.id}`} onChange={(k, v) => setCharacter(character.id, k, v)} />
                      <details><summary>More fields</summary>
                        <FieldInputs defs={CHARACTER_FIELDS.filter((f) => !CHARACTER_MAIN_KEYS.includes(f.key) && f.key !== 'id' && f.key !== 'name')} values={character.fields} disabled={locked} prefix={`charmore-${character.id}`} onChange={(k, v) => setCharacter(character.id, k, v)} />
                      </details>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {tab === 'props' && (
            <section className="sg-card">
              <div className="sg-editor__head"><h3>Props and products</h3><div className="sg-actions">{aiButton('props', 'Draft props with AI')}<button type="button" className="app-button app-secondary" disabled={locked} onClick={() => { void addProp(); }}>Add prop</button></div></div>
              <p className="sg-hint">Only objects that recur or carry meaning. The image prompt describes the object only.</p>
              {bible.props.length === 0 && <p className="sg-hint">No props yet.</p>}
              {bible.props.map((prop, index) => (
                <div key={prop.id} className="sg-card">
                  <div className="sg-editor__head"><strong>{prop.id}</strong><button type="button" className="app-button app-secondary" disabled={locked} aria-label={`Remove ${prop.id}`} onClick={() => update({ props: bible.props.filter((_, i) => i !== index) })}>Remove</button></div>
                  <FieldInputs defs={PROP_FIELDS} values={prop as unknown as Record<string, string>} disabled={locked} prefix={prop.id} onChange={(k, v) => setProp(index, { [k]: v } as Partial<BibleProp>)} />
                </div>
              ))}
            </section>
          )}
        </div>
        <aside className="sg-wizard__side">
          <section className="sg-card" aria-label="Completeness">
            <h3>Completeness {completeness.done} of {completeness.total} done</h3>
            <ul className="sg-list">
              {completeness.sections.map((section) => (
                <li key={section.key}>
                  <button type="button" className="sg-link" title={describeMissing(section)} onClick={() => setTab(TAB_OF[section.key])}>{section.ok ? '✓' : '○'} {section.label}</button>
                  {!section.ok && <span className="sg-hint"> lacks {section.missing.join('; ')}</span>}
                </li>
              ))}
            </ul>
            <p className="sg-hint">A section is done when its required fields are written. This list does not stop the approval; the Check card below does.</p>
          </section>
          <section className="sg-card">
            <h3>Check</h3>
            {errors.length === 0 ? <p className="sg-hint">No errors.</p> : <ul className="sg-warnings sg-errors">{errors.slice(0, 30).map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
            {errors.length > 30 && <p className="sg-hint">… and {errors.length - 30} more.</p>}
            {warnings.length > 0 && <ul className="sg-warnings">{warnings.slice(0, 20).map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
            {drift.length > 0 && <><p className="sg-hint"><strong>Colour drift</strong> (a warning; it does not stop the approval)</p><ul className="sg-warnings">{drift.slice(0, 10).map((line, index) => <li key={index}>{line}</li>)}</ul></>}
            {warnings.length > 20 && <p className="sg-hint">… and {warnings.length - 20} more warnings.</p>}
            <div className="sg-actions">{locked ? <span className="pk-chip pk-chip--ok">✓ Approved</span> : <button type="button" className="app-button app-primary" disabled={errors.length > 0} title={errors.length ? 'Fix the errors first' : ''} onClick={approve}>Approve the bible</button>}</div>
            <p className="sg-hint">The chapter ranges, marketing rows and the registry's first-appearance column are filled in with the script and shots (step 4).</p>
          </section>
          <NicheRulesCard niche={run.snapshots.niche} section="bible" />
          <section className="sg-card">
            <div className="sg-editor__head"><h3>3_Production_Bible.md</h3><div className="sg-actions">
              <button type="button" className="app-button app-secondary" onClick={() => { void copy(); }}>Copy</button>
              <button type="button" className="app-button app-secondary" onClick={() => downloadText('3_Production_Bible.md', text)}>Download</button></div></div>
            <pre className="sg-pre" aria-label="Bible text">{text}</pre>
          </section>
        </aside>
      </div>
    </>
  );
};

export default BibleStep;
