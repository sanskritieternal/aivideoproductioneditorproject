import React, { useEffect, useMemo, useState } from 'react';
import type { RunChange } from './runUpdate';
import { confirmAction, notify } from '../../services/appDialogs';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import {
  CONFIDENCE_LEVELS, SHOW_KINDS, SOURCE_TYPES, acceptedCitationCount, addSourcesFromHits, approveResearch, researchModeOf, isSkippedResearch, skipResearch, turnResearchOn, citationText, hasAcceptedCitation, sameLinkKey, draftResearchWithAi, keepNotes, nextId, reopenResearch, researchIssues, researchOf, researchToText, withResearch,
} from '../../scriptgen/research.ts';
import { NOTE_MAX_CHARS, describeImport, importFromProject, offerFromProject } from '../../scriptgen/researchImport.ts';
import { fixConfidence, fixFor } from '../../scriptgen/fixes.ts';
import type { Research, ResearchFact, ResearchShowItem, ResearchSource, ResearchTerm, Run } from '../../scriptgen/types.ts';
import { LinesBox, downloadText } from './ui';
import { NicheRulesCard } from './SidePanels';
import type { Library } from './useLibrary';
import type { ProjectLink } from './projectLink';
import { useAgentRoute } from './AgentRouteNotice';

/** A list of ids ("S1, S3") that is parsed when you leave the box, so a comma typed in the middle is not eaten. */
export const IdsInput: React.FC<{ label: string; value: string[]; disabled: boolean; onChange: (ids: string[]) => void }> = ({ label, value, disabled, onChange }) => {
  const [text, setText] = useState(value.join(', '));
  useEffect(() => { setText(value.join(', ')); }, [value.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input
      className="sg-input" aria-label={label} disabled={disabled} value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => onChange([...new Set(text.split(/[,\s]+/).map((id) => id.trim().toUpperCase()).filter(Boolean))])}
    />
  );
};

type Props = {
  run: Run;
  library: Library;
  commit: (next: RunChange, immediate?: boolean) => void;
  /** The open project, for importing what its Research page holds (APP-250). */
  project?: ProjectLink | null;
};

const ResearchEditor: React.FC<Props> = ({ run, library, commit, project }) => {
  const research = researchOf(run);
  const mode = researchModeOf(run);
  const locked = run.approved.includes(2);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<Array<{ url: string; title: string; snippet?: string; source?: string }>>([]);
  const [searchNote, setSearchNote] = useState('');
  // Per search result (by link): whether to attach it, and whether you opened it (C-016: attach and tick in one view).
  const [attach, setAttach] = useState<string[]>([]);
  const [opened, setOpened] = useState<string[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [pickedSources, setPickedSources] = useState<string[]>([]);
  const [pickedNotes, setPickedNotes] = useState<string[]>([]);
  const [importNote, setImportNote] = useState('');
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const agent = useAgentRoute(library.settings, run, commit);
  const availability = agent.availability(getPipelineTextAvailability());
  const projectResearch = project?.state.storyBible;
  const offer = useMemo(() => offerFromProject(research, { reports: projectResearch?.researchReports, sources: projectResearch?.researchSources }), [research, projectResearch?.researchReports, projectResearch?.researchSources]);
  const issues = useMemo(() => researchIssues(research, run.brief, mode), [research, run.brief, mode]);
  const errors = issues.filter((issue) => issue.level === 'error');
  const warnings = issues.filter((issue) => issue.level === 'warning');
  const text = researchToText(research, run.name);

  const update = (patch: Partial<Research>) => commit(withResearch(run, { ...research, ...patch }));
  const setSource = (index: number, patch: Partial<ResearchSource>) => update({ sources: research.sources.map((source, i) => (i === index ? { ...source, ...patch } : source)) });
  const setFact = (index: number, patch: Partial<ResearchFact>) => update({ facts: research.facts.map((fact, i) => (i === index ? { ...fact, ...patch } : fact)) });
  const setTerm = (index: number, patch: Partial<ResearchTerm>) => update({ terms: research.terms.map((term, i) => (i === index ? { ...term, ...patch } : term)) });
  const setShow = (index: number, patch: Partial<ResearchShowItem>) => update({ show: research.show.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  const allIds = [...research.sources.map((s) => s.id), ...research.facts.map((f) => f.id)];

  const draft = async () => {
    if (agent.intercept(() => { void draft(); })) return;
    const hasWork = research.sources.length + research.facts.length > 0;
    if (hasWork && !await confirmAction(`Draft the research again? Everything in this step is replaced, and every source starts unchecked.${research.notes?.length ? ' The notes you brought from the Research page stay and steer the draft.' : ''}`, { title: 'Draft the research with AI', confirmLabel: 'Replace it' })) return;
    setBusy(true); setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const niche = run.snapshots.niche ?? library.niches.find((entry) => entry.id.toLowerCase() === run.brief.niche.trim().toLowerCase()) ?? null;
      const result = await draftResearchWithAi(askStructuredJson, run.brief, niche, research.notes);
      // The answer took a while: put it on the newest run, so what was changed meanwhile is kept (GEN-087).
      commit((current) => withResearch(current, keepNotes(result.research, research)), true);
      const linked = result.research.sources.filter((source) => source.url).length;
      setMessage({ tone: 'info', text: `Drafted ${result.research.sources.length} sources (${linked} with a link) and ${result.research.facts.length} facts. Every link is unchecked: open each one and tick it before you approve. A model can invent links.${result.ignored.length ? ` Left out or changed: ${result.ignored.join('; ')}.` : ''}` });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally {
      setBusy(false);
    }
  };

  const searchWeb = async () => {
    const asked = (query || research.question || run.brief.topic || '').trim();
    if (!asked) { setSearchNote('Write what to search for, or fill in the research question first.'); return; }
    setSearching(true); setSearchNote(''); setHits([]); setAttach([]); setOpened([]);
    try {
      const { isBraveSearchConfigured, searchBrave } = await import('../../services/braveSearchService');
      if (!isBraveSearchConfigured()) { setSearchNote('Searching the web needs a Brave Search key: add it in Settings, API keys.'); return; }
      const result = await searchBrave(asked, 'web', { count: 8 });
      if (!result.ok) { setSearchNote(result.error || 'The search did not work.'); return; }
      setHits(result.hits);
      setSearchNote(result.hits.length ? `${result.hits.length} results. Add the ones you trust as sources, then open each link and tick it.` : 'The search found nothing. Try other words.');
    } catch (error) {
      setSearchNote(error instanceof Error ? error.message : String(error));
    } finally { setSearching(false); }
  };
  const sourceOfHit = (url: string): ResearchSource | undefined => research.sources.find((source) => source.url.trim() && sameLinkKey(source.url) === sameLinkKey(url));
  const attachTicked = () => {
    const choices = hits.filter((hit) => attach.includes(hit.url) && !sourceOfHit(hit.url)).map((hit) => ({ hit, opened: opened.includes(hit.url) }));
    const result = addSourcesFromHits(research, choices);
    if (result.added) update({ sources: result.research.sources });
    setAttach([]); setOpened([]);
    setSearchNote(`${result.added} result${result.added === 1 ? '' : 's'} added as source${result.added === 1 ? '' : 's'}${choices.filter((choice) => choice.opened).length ? `, ${choices.filter((choice) => choice.opened).length} marked as opened` : ''}.${result.skipped ? ` ${result.skipped} skipped: already a source, or the link is not usable.` : ''}`);
  };

  const toggle = (list: string[], key: string): string[] => (list.includes(key) ? list.filter((entry) => entry !== key) : [...list, key]);
  const tickAll = () => { setPickedSources(offer.sources.filter((row) => !row.already).map((row) => row.key)); setPickedNotes(offer.notes.filter((row) => !row.already).map((row) => row.key)); };
  const bringIn = () => {
    const result = importFromProject(research, offer, pickedSources, pickedNotes);
    update({ sources: result.research.sources, notes: result.research.notes });
    setImportNote(describeImport(result));
    setPickedSources([]); setPickedNotes([]);
  };
  const removeNote = (index: number) => { const left = (research.notes ?? []).filter((_, i) => i !== index); update({ notes: left.length ? left : undefined }); };
  const picked = pickedSources.length + pickedNotes.length;

  const fixRating = (text: string) => {
    const fix = fixFor(text);
    if (!fix || fix.kind !== 'confidence' || run.approved.includes(2)) return null;
    return <> <button type="button" className="sg-link" onClick={() => commit(fixConfidence(run, fix.target).run, true)}>Fix: rate it medium</button></>;
  };
  const approve = () => { if (!errors.length) { commit(approveResearch(run), true); setMessage({ tone: 'info', text: 'The research is approved.' }); } };
  const reopen = () => { commit(reopenResearch(run), true); setMessage(null); };
  const skip = async () => {
    if ((research.sources.length || research.facts.length) && !await confirmAction('Skip the research? The sources and facts on this page are replaced by a short file that says the story is invented.', { title: 'Skip the research', confirmLabel: 'Skip research' })) return;
    commit(skipResearch(run), true);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); notify('Copied the research text.', { tone: 'info' }); } catch { notify('Could not copy to the clipboard.', { tone: 'error' }); }
  };

  return (
    <>
      {agent.notice}
      {message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      <div className="sg-wizard">
        <div className="sg-wizard__form">
          <section className="sg-card">
            <div className="sg-editor__head">
              <h2>Step 2: Research</h2>
              <div className="sg-actions">
                <button type="button" className="app-button app-secondary" disabled={locked || busy} title="Skip step 2 for an invented story: the app writes a short research file and opens the bible" onClick={() => { void skip(); }}>Skip research</button>
                <button type="button" className="app-button app-secondary" disabled={locked || busy || !availability.available} title={availability.available ? 'Draft sources and facts' : availability.reason} onClick={() => { void draft(); }}>{busy ? 'Asking…' : 'Draft research with AI'}</button>
              </div>
            </div>
            <p className="sg-hint">AI: {describePipelineTextSelection()}{availability.available ? '' : ` (not ready: ${availability.reason})`}. A model cannot browse the web here, so every link it gives is unchecked until you open it and tick it. A fact can rest only on a source you checked.</p>
            {locked && <p className="sg-notice" role="status">The research is approved. <button type="button" className="sg-link" onClick={reopen}>Reopen it</button> to change it.</p>}
            <label className="sg-field"><span className="sg-field__label">Research mode</span>
              <select className="sg-input" aria-label="Research mode" disabled={locked} value={mode} onChange={(event) => commit({ ...run, researchMode: event.target.value as 'full' | 'light', updatedAt: new Date().toISOString() })}>
                <option value="full">Full research: every link opened and ticked</option>
                <option value="light">Light research: links may stay unchecked</option>
              </select>
              <span className="sg-hint">{mode === 'light' ? 'Light: an unopened link is kept and listed as unchecked in the bible; you get a warning instead of an error.' : 'Full: a fact can rest only on a link you opened and ticked.'}</span>
            </label>
            <label className="sg-field sg-field--wide"><span className="sg-field__label">Research question</span>
              <textarea className="sg-input sg-textarea" rows={2} disabled={locked} value={research.question} onChange={(event) => update({ question: event.target.value })} />
              <span className="sg-hint">One or two sentences made from the topic and the promise.</span>
            </label>
          </section>

          <section className="sg-card" aria-label="Search the web">
            <div className="sg-editor__head"><h3>Search the web</h3>
              <button type="button" className="app-button app-secondary" disabled={locked || searching} onClick={() => { void searchWeb(); }}>{searching ? 'Searching...' : 'Search the web'}</button></div>
            <input className="sg-input" aria-label="What to search for" placeholder={research.question || run.brief.topic || 'What to search for'} disabled={locked} value={query} onChange={(event) => setQuery(event.target.value)} />
            <p className="sg-hint">Real search results (Brave Search), so the links are real. Tick "Add" for the results you trust and "I opened it" for the ones you have opened and checked, then press "Add the ticked". A result is never ticked as opened for you.</p>
            {searchNote && <p className="sg-notice" role="status">{searchNote}</p>}
            {hits.length > 0 && (
              <ul className="sg-list" aria-label="Search results">
                {hits.map((hit, index) => {
                  const added = sourceOfHit(hit.url);
                  const index2 = research.sources.findIndex((source) => source === added);
                  return (
                  <li key={`${hit.url}-${index}`}>
                    <strong>{hit.title || hit.url}</strong> <a className="sg-link" href={hit.url} target="_blank" rel="noopener noreferrer">Open</a>{' '}
                    {added ? (
                      <label className="sg-chip"><span className="sg-hint">{added.id} added.</span> <input type="checkbox" aria-label={`I opened ${added.id}`} disabled={locked} checked={added.checked} onChange={(event) => setSource(index2, { checked: event.target.checked })} /> I opened it</label>
                    ) : (
                      <>
                        <label className="sg-chip"><input type="checkbox" aria-label={`Add ${hit.title || hit.url}`} disabled={locked} checked={attach.includes(hit.url)} onChange={() => setAttach((list) => toggle(list, hit.url))} /> Add</label>{' '}
                        <label className="sg-chip"><input type="checkbox" aria-label={`I opened ${hit.title || hit.url}`} disabled={locked || !attach.includes(hit.url)} checked={opened.includes(hit.url)} onChange={() => setOpened((list) => toggle(list, hit.url))} /> I opened it</label>
                      </>
                    )}
                    <span className="sg-hint"> {hit.url}</span>
                    {hit.snippet && <span className="sg-hint"> {hit.snippet.replace(/<[^>]+>/g, '')}</span>}
                  </li>
                  );
                })}
              </ul>
            )}
            {hits.length > 0 && (
              <div className="sg-actions">
                <button type="button" className="app-button app-primary" disabled={locked || attach.length === 0} onClick={attachTicked}>Add the ticked ({attach.length})</button>
              </div>
            )}
          </section>

          <section className="sg-card" aria-label="Import from the Research page">
            <div className="sg-editor__head"><h3>From the project's Research page</h3>
              <button type="button" className="app-button app-secondary" disabled={locked} aria-expanded={importOpen} onClick={() => { setImportOpen((open) => !open); setImportNote(''); }}>{importOpen ? 'Close' : "Import notes from this project's Research page"}</button></div>
            <p className="sg-hint">Saved links and the search results of the open project's Research page become sources, and a report's overview and key findings become notes for "Draft research with AI". A source is never ticked for you. A note is a lead, not a fact, and is not written into 2_Research.md.</p>
            {importNote && <p className="sg-notice" role="status">{importNote}</p>}
            {importOpen && !project && <p className="sg-hint">No project is open. Open a project whose Research page has reports or saved links, then come back.</p>}
            {importOpen && project && offer.sources.length === 0 && offer.notes.length === 0 && (
              <p className="sg-hint">The open project, "{project.name}", has nothing to bring in: its Research page has no report with findings and no saved link{offer.unusableLinks ? ` that is a usable web address (${offer.unusableLinks} left out)` : ''}. Make a report on the project's Research page, then import it.</p>
            )}
            {importOpen && project && (offer.sources.length > 0 || offer.notes.length > 0) && (
              <>
                <p className="sg-hint">From "{project.name}": {offer.reports} report{offer.reports === 1 ? '' : 's'}, {offer.savedSources} saved link{offer.savedSources === 1 ? '' : 's'}. Tick what to bring.{offer.unusableLinks ? ` ${offer.unusableLinks} link${offer.unusableLinks === 1 ? ' is' : 's are'} not usable web addresses and left out.` : ''}{offer.notShown ? ` ${offer.notShown} more link${offer.notShown === 1 ? '' : 's'} not shown.` : ''}</p>
                {offer.sources.length > 0 && (
                  <>
                    <h4>Sources ({offer.sources.length})</h4>
                    <ul className="sg-list" aria-label="Sources on the Research page">
                      {offer.sources.map((row) => (
                        <li key={row.key}>
                          <label className="sg-chip"><input type="checkbox" aria-label={`Bring ${row.title || row.url}`} disabled={locked || row.already} checked={row.already || pickedSources.includes(row.key)} onChange={() => setPickedSources((list) => toggle(list, row.key))} /> <strong>{row.title || row.url}</strong></label>{' '}
                          {row.already ? <span className="sg-hint">already a source</span> : <span className="sg-hint">{row.from}</span>}
                          <span className="sg-hint"> {row.url}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {offer.notes.length > 0 && (
                  <>
                    <h4>Notes ({offer.notes.length})</h4>
                    <ul className="sg-list" aria-label="Reports on the Research page">
                      {offer.notes.map((row) => (
                        <li key={row.key}>
                          <label className="sg-chip"><input type="checkbox" aria-label={`Bring the note of ${row.from}`} disabled={locked || row.already} checked={row.already || pickedNotes.includes(row.key)} onChange={() => setPickedNotes((list) => toggle(list, row.key))} /> <strong>{row.from}</strong></label>{' '}
                          <span className="sg-hint">{row.already ? 'already a note' : `${row.findings} finding${row.findings === 1 ? '' : 's'}${row.shortened ? `, cut to ${NOTE_MAX_CHARS} characters` : ''}`}</span>
                          <span className="sg-hint"> {row.text.length > 200 ? `${row.text.slice(0, 200)}…` : row.text}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <div className="sg-actions">
                  <button type="button" className="app-button app-secondary" disabled={locked} onClick={tickAll}>Tick all</button>
                  <button type="button" className="app-button app-secondary" disabled={locked || picked === 0} onClick={() => { setPickedSources([]); setPickedNotes([]); }}>Tick none</button>
                  <button type="button" className="app-button app-primary" disabled={locked || picked === 0} onClick={bringIn}>Bring in the ticked ({picked})</button>
                </div>
              </>
            )}
            {(research.notes?.length ?? 0) > 0 && (
              <>
                <h4>Notes the research draft uses ({research.notes!.length})</h4>
                <ul className="sg-list" aria-label="Notes for the research draft">
                  {research.notes!.map((note, index) => (
                    <li key={`${index}-${note.slice(0, 40)}`}>
                      <span className="sg-hint">{note.length > 240 ? `${note.slice(0, 240)}…` : note}</span>{' '}
                      <button type="button" className="app-button app-secondary" aria-label={`Remove note ${index + 1}`} disabled={locked} onClick={() => removeNote(index)}>✕</button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="sg-card">
            <div className="sg-editor__head"><h3>Sources</h3>
              <button type="button" className="app-button app-secondary" disabled={locked} onClick={() => update({ sources: [...research.sources, { id: nextId('S', allIds), url: '', title: '', type: 'reference', why: '', tags: '', checked: false }] })}>Add source</button>
            </div>
            {research.sources.length === 0 && <p className="sg-hint">No sources yet.</p>}
            {acceptedCitationCount(research) > 0 && <p className="sg-hint">{acceptedCitationCount(research)} source{acceptedCitationCount(research) === 1 ? ' is' : 's are'} accepted by edition and page, with no link to tick. Run all does not wait on them.</p>}
            <div className="sg-table-wrap">
              <table className="sg-table sg-research">
                <thead><tr><th>Id</th><th>Link</th><th>Title</th><th>Type</th><th>Why it is trusted</th><th>Opened</th><th aria-label="Remove" /></tr></thead>
                <tbody>
                  {research.sources.map((source, index) => (
                    <tr key={`${source.id}-${index}`}>
                      <td>{source.id}</td>
                      <td>
                        <input className="sg-input" aria-label={`${source.id} link`} disabled={locked} value={source.url} onChange={(event) => setSource(index, { url: event.target.value, checked: false })} />
                        {source.url && <a className="sg-link" href={source.url} target="_blank" rel="noopener noreferrer">Open</a>}
                      </td>
                      <td><input className="sg-input" aria-label={`${source.id} title`} disabled={locked} value={source.title} onChange={(event) => setSource(index, { title: event.target.value })} /></td>
                      <td>
                        <select className="sg-input" aria-label={`${source.id} type`} disabled={locked} value={source.type} onChange={(event) => setSource(index, { type: event.target.value })}>
                          {SOURCE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                        </select>
                      </td>
                      <td><input className="sg-input" aria-label={`${source.id} why`} disabled={locked} value={source.why} onChange={(event) => setSource(index, { why: event.target.value })} /></td>
                      <td>
                        <label className="sg-chip"><input type="checkbox" aria-label={`I opened ${source.id}`} disabled={locked || !source.url} checked={source.checked} onChange={(event) => setSource(index, { checked: event.target.checked })} /> I opened it</label>
                        {!source.url.trim() && source.id !== 'S0' && (
                          <div className="sg-citation">
                            <span className="sg-hint">No link? A book or manuscript is accepted with its edition and page.</span>
                            <input className="sg-input" aria-label={`${source.id} edition`} placeholder="Edition (publisher, year)" disabled={locked} value={source.citation?.edition ?? ''} onChange={(event) => setSource(index, { citation: { edition: event.target.value, page: source.citation?.page ?? '' } })} />
                            <input className="sg-input sg-num" aria-label={`${source.id} page`} placeholder="Page" disabled={locked} value={source.citation?.page ?? ''} onChange={(event) => setSource(index, { citation: { edition: source.citation?.edition ?? '', page: event.target.value } })} />
                            {hasAcceptedCitation(source) && <span className="sg-hint" role="status">Accepted: {citationText(source)}</span>}
                          </div>
                        )}
                      </td>
                      <td><button type="button" className="app-button app-secondary" aria-label={`Remove ${source.id}`} disabled={locked} onClick={() => update({ sources: research.sources.filter((_, i) => i !== index) })}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="sg-card">
            <div className="sg-editor__head"><h3>Verified facts</h3>
              <div className="sg-actions">
                <button type="button" className="app-button app-secondary" disabled={locked} onClick={() => update({ facts: [...research.facts, { id: nextId('F', allIds), fact: '', sources: [], confidence: 'medium', notes: '' }] })}>Add fact</button>
                <button type="button" className="app-button app-secondary" disabled={locked} title="A fact the story itself invents" onClick={() => update({ facts: [...research.facts, { id: nextId('C', allIds), fact: '', sources: ['S0'], confidence: 'canon', notes: 'Invented.' }] })}>Add canon fact</button>
              </div>
            </div>
            {research.facts.length === 0 && <p className="sg-hint">No facts yet. Each fact is one statement in your own words, tied to the sources that support it. A made-up story's own facts are canon (source S0).</p>}
            <div className="sg-table-wrap">
              <table className="sg-table sg-research">
                <thead><tr><th>Id</th><th>Fact</th><th>Sources</th><th>Confidence</th><th>Notes</th><th aria-label="Remove" /></tr></thead>
                <tbody>
                  {research.facts.map((fact, index) => (
                    <tr key={`${fact.id}-${index}`}>
                      <td>{fact.id}</td>
                      <td><textarea className="sg-input sg-textarea" rows={2} aria-label={`${fact.id} text`} disabled={locked} value={fact.fact} onChange={(event) => setFact(index, { fact: event.target.value })} /></td>
                      <td><IdsInput label={`${fact.id} sources`} disabled={locked} value={fact.sources} onChange={(ids) => setFact(index, { sources: ids })} /></td>
                      <td>
                        <select className="sg-input" aria-label={`${fact.id} confidence`} disabled={locked} value={fact.confidence} onChange={(event) => setFact(index, { confidence: event.target.value })}>
                          {CONFIDENCE_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
                        </select>
                      </td>
                      <td><input className="sg-input" aria-label={`${fact.id} notes`} disabled={locked} value={fact.notes} onChange={(event) => setFact(index, { notes: event.target.value })} /></td>
                      <td><button type="button" className="app-button app-secondary" aria-label={`Remove ${fact.id}`} disabled={locked} onClick={() => update({ facts: research.facts.filter((_, i) => i !== index) })}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="sg-card">
            <LinesBox key={`d-${run.id}`} label="Disputed or uncertain" hint="Where traditions or experts disagree: each view with its source. One per line." value={research.disputed} onChange={(disputed) => update({ disputed })} />
            <LinesBox key={`n-${run.id}`} label="Do not claim" hint="Statements the script must avoid, and why. One per line." value={research.doNotClaim} onChange={(doNotClaim) => update({ doNotClaim })} />
            <LinesBox key={`o-${run.id}`} label="Open items for you" hint="Anything not confirmed, or a source you must supply. One per line." value={research.openItems} onChange={(openItems) => update({ openItems })} />
          </section>

          <section className="sg-card">
            <div className="sg-editor__head"><h3>Names, terms and pronunciation</h3>
              <button type="button" className="app-button app-secondary" disabled={locked} onClick={() => update({ terms: [...research.terms, { term: '', meaning: '', note: '', source: '' }] })}>Add term</button>
            </div>
            <div className="sg-table-wrap">
              <table className="sg-table sg-research">
                <thead><tr><th>Term</th><th>Meaning</th><th>Pronunciation or spelling</th><th>Source</th><th aria-label="Remove" /></tr></thead>
                <tbody>
                  {research.terms.map((term, index) => (
                    <tr key={index}>
                      <td><input className="sg-input" aria-label={`Term ${index + 1}`} disabled={locked} value={term.term} onChange={(event) => setTerm(index, { term: event.target.value })} /></td>
                      <td><input className="sg-input" aria-label={`Term ${index + 1} meaning`} disabled={locked} value={term.meaning} onChange={(event) => setTerm(index, { meaning: event.target.value })} /></td>
                      <td><input className="sg-input" aria-label={`Term ${index + 1} note`} disabled={locked} value={term.note} onChange={(event) => setTerm(index, { note: event.target.value })} /></td>
                      <td><input className="sg-input sg-num" aria-label={`Term ${index + 1} source`} disabled={locked} value={term.source} onChange={(event) => setTerm(index, { source: event.target.value.toUpperCase() })} /></td>
                      <td><button type="button" className="app-button app-secondary" aria-label={`Remove term ${index + 1}`} disabled={locked} onClick={() => update({ terms: research.terms.filter((_, i) => i !== index) })}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="sg-card">
            <div className="sg-editor__head"><h3>People, places and things to show</h3>
              <button type="button" className="app-button app-secondary" disabled={locked} onClick={() => update({ show: [...research.show, { what: '', kind: 'character', why: '', facts: [] }] })}>Add item</button>
            </div>
            <p className="sg-hint">These become the bible's characters, environments and props.</p>
            <div className="sg-table-wrap">
              <table className="sg-table sg-research">
                <thead><tr><th>What</th><th>Kind</th><th>Why it matters</th><th>Facts it rests on</th><th aria-label="Remove" /></tr></thead>
                <tbody>
                  {research.show.map((item, index) => (
                    <tr key={index}>
                      <td><input className="sg-input" aria-label={`Item ${index + 1}`} disabled={locked} value={item.what} onChange={(event) => setShow(index, { what: event.target.value })} /></td>
                      <td>
                        <select className="sg-input" aria-label={`Item ${index + 1} kind`} disabled={locked} value={item.kind} onChange={(event) => setShow(index, { kind: event.target.value as ResearchShowItem['kind'] })}>
                          {SHOW_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
                        </select>
                      </td>
                      <td><input className="sg-input" aria-label={`Item ${index + 1} why`} disabled={locked} value={item.why} onChange={(event) => setShow(index, { why: event.target.value })} /></td>
                      <td><IdsInput label={`Item ${index + 1} facts`} disabled={locked} value={item.facts} onChange={(ids) => setShow(index, { facts: ids })} /></td>
                      <td><button type="button" className="app-button app-secondary" aria-label={`Remove item ${index + 1}`} disabled={locked} onClick={() => update({ show: research.show.filter((_, i) => i !== index) })}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <aside className="sg-wizard__side">
          <section className="sg-card">
            <h3>Check</h3>
            {errors.length === 0 ? <p className="sg-hint">No errors.</p> : <ul className="sg-warnings sg-errors">{errors.map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
            {warnings.length > 0 && <ul className="sg-warnings">{warnings.map((issue, index) => <li key={index}>{issue.text}{fixRating(issue.text)}</li>)}</ul>}
            <div className="sg-actions">
              <button type="button" className="app-button app-primary" disabled={locked || errors.length > 0} title={errors.length ? 'Fix the errors first' : ''} onClick={approve}>{locked ? 'Approved' : 'Approve the research'}</button>
            </div>
            <p className="sg-hint">Step 3 (the bible) opens once the research is approved. Steps 4 to 7 follow in order.</p>
          </section>
          <NicheRulesCard niche={run.snapshots.niche} section="research" />
          <section className="sg-card">
            <div className="sg-editor__head"><h3>2_Research.md</h3>
              <div className="sg-actions">
                <button type="button" className="app-button app-secondary" onClick={() => { void copy(); }}>Copy</button>
                <button type="button" className="app-button app-secondary" onClick={() => downloadText('2_Research.md', text)}>Download</button>
              </div>
            </div>
            <pre className="sg-pre" aria-label="Research text">{text}</pre>
          </section>
        </aside>
      </div>
    </>
  );
};

/** A film that skipped its research shows a short card with a way back; the rest of the page is the editor. */
export const ResearchStep: React.FC<Props> = (props) => {
  const { run, commit } = props;
  if (!isSkippedResearch(run.research) || !run.approved.includes(2)) return <ResearchEditor {...props} />;
  return (
    <section className="sg-card" aria-label="Step 2: Research">
      <div className="sg-editor__head"><h2>Step 2: Research (skipped)</h2></div>
      <p className="sg-notice" role="status">Research was skipped for this film because it is an invented story. The app wrote a short 2_Research.md that says so, and the bible (step 3) is open.</p>
      <p className="sg-hint">If the film does touch real things (a craft, an animal, a place), turn research on. The short file is removed, step 2 opens empty, and the steps after it need approving again.</p>
      <div className="sg-actions"><button type="button" className="app-button app-secondary" onClick={() => commit(turnResearchOn(run), true)}>Research this film</button></div>
    </section>
  );
};

export default ResearchStep;
