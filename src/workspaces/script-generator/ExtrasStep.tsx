import React, { useMemo, useState } from 'react';
import { confirmAction, notify } from '../../services/appDialogs';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import { bibleOf } from '../../scriptgen/bible.ts';
import { limitsAgeDays } from '../../scriptgen/extraAge.ts';
import { commas, LIMITS_STALE_DAYS, numberWord, youtubeDefinitionOf } from '../../scriptgen/extraLimits.ts';
import { contextForRun } from '../../scriptgen/checker/index.ts';
import { approveAllExtras, customHasText, customIssues, customOf, customWanted, draftCustomWithAi, emptyCustom, withCustom } from '../../scriptgen/extraBuilder.ts';
import {
  chapterLines, descriptionOf, draftYoutubeWithAi, freshYoutube, extrasIssues, youtubeHasText, reopenExtras, thumbnailDefaults, withYoutube, youtubeOf, youtubeToText, youtubeWanted,
} from '../../scriptgen/extras.ts';
import { extrasList } from '../../scriptgen/publishing.ts';
import { shotPlan } from '../../scriptgen/shots.ts';
import { DEFAULT_YOUTUBE_LIMITS, type ExtraDefinition, type Run, type YoutubeExtra } from '../../scriptgen/types.ts';
import { cleanCommas, cleanLines, commasText, downloadText, linesText } from './ui';
import { DraftInput, DraftTextarea } from '../../components/DraftBoxes';
import type { Library } from './useLibrary';
import { useAgentRoute } from './AgentRouteNotice';
import CustomExtraForm from './CustomExtraForm';
import type { RunChange } from './runUpdate';

type Props = { run: Run; library: Library; commit: (next: RunChange, immediate?: boolean) => void };

const hashtagList = (text: string): string[] => text.split(/\s+/).filter(Boolean).map((h) => (h.startsWith('#') ? h : `#${h}`));
const spacesText = (list: string[]): string => list.join(' ');

export const ExtrasStep: React.FC<Props> = ({ run, library, commit }) => {
  const locked = run.approved.includes(6);
  const wanted = youtubeWanted(run);
  const y = youtubeOf(run);
  const bible = bibleOf(run);
  const [busy, setBusy] = useState(false);
  const [busyExtra, setBusyExtra] = useState('');
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const agent = useAgentRoute(library.settings, run, commit);
  const availability = agent.availability(getPipelineTextAvailability());
  const ctx = useMemo(() => contextForRun(run, library), [run.snapshots, library]); // eslint-disable-line react-hooks/exhaustive-deps
  const issues = useMemo(() => (wanted ? extrasIssues(run, ctx) : []), [run, ctx, wanted]);
  const customs = useMemo(() => customWanted(run, library.extras), [run, library.extras]);
  const customIssueMap = useMemo(() => new Map(customs.map((definition) => [definition.id, customIssues(run, definition)])), [run, customs]);
  const anyWanted = wanted || customs.length > 0;
  const allIssues = [...issues, ...customs.flatMap((definition) => customIssueMap.get(definition.id) ?? [])];
  const errors = allIssues.filter((i) => i.level === 'error');
  const warnings = allIssues.filter((i) => i.level === 'warning');
  const chapters = useMemo(() => chapterLines(run), [run]);
  const description = useMemo(() => descriptionOf(run, y), [run, y]);
  const text = useMemo(() => (run.extras?.youtube ? youtubeToText(run) : ''), [run]);
  const niche = run.snapshots.niche ?? library.niches.find((entry) => entry.id.toLowerCase() === run.brief.niche.trim().toLowerCase()) ?? null;
  const definition = youtubeDefinitionOf(library.extras);
  const limits = ctx.youtubeLimits ?? DEFAULT_YOUTUBE_LIMITS;
  const age = definition ? limitsAgeDays(definition.checkedOn, new Date()) : null;
  const shots = shotPlan(run).filter((s) => s.kind === 'narrated');
  const codes = [...bible.characters.filter((c) => c.id !== 'CH-NARRATOR').map((c) => ({ id: c.id, name: c.fields.name || c.id })), ...bible.props.map((p) => ({ id: p.id, name: p.name }))];

  const update = (patch: Partial<YoutubeExtra>) => commit(withYoutube(run, { ...y, ...patch }));
  const start = () => {
    const base = { ...freshYoutube(run), videoLanguage: y.videoLanguage };
    const d = thumbnailDefaults(run);
    commit(withYoutube(run, { ...base, thumbnailShot: d.shot, thumbnailRefs: d.refs }), true);
  };
  const ask = async () => {
    if (agent.intercept(() => { void ask(); })) return;
    if (youtubeHasText(run.extras?.youtube) && !await confirmAction('Draft the YouTube metadata again? What is written is replaced by the model\'s answer.', { title: 'Draft with AI', confirmLabel: 'Replace it' })) return;
    setBusy(true); setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const result = await draftYoutubeWithAi(askStructuredJson, run, { niche, limits });
      // The model took seconds: add the answer to the newest run, so anything changed meanwhile is kept (GEN-087).
      commit((current) => withYoutube(current, result.youtube), true);
      setMessage({ tone: 'info', text: `Drafted the YouTube metadata. Read it before you approve.${result.ignored.length ? ` Left out or changed: ${result.ignored.join('; ')}.` : ''}` });
    } catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); } finally { setBusy(false); }
  };
  const startCustom = (definition: ExtraDefinition) => commit(withCustom(run, definition.id, emptyCustom()), true);
  const askCustom = async (definition: ExtraDefinition) => {
    if (agent.intercept(() => { void askCustom(definition); })) return;
    if (customHasText(customOf(run, definition.id)) && !await confirmAction(`Draft ${definition.name} again? What is written is replaced by the model's answer.`, { title: 'Draft with AI', confirmLabel: 'Replace it' })) return;
    setBusyExtra(definition.id); setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const result = await draftCustomWithAi(askStructuredJson, run, definition, { niche });
      commit((current) => withCustom(current, definition.id, result.custom), true);
      setMessage({ tone: 'info', text: `Drafted ${definition.name}. Read it before you approve.${result.ignored.length ? ` Left out or changed: ${result.ignored.join('; ')}.` : ''}` });
    } catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); } finally { setBusyExtra(''); }
  };
  const approve = () => { try { commit(approveAllExtras(run, ctx, library.extras), true); setMessage({ tone: 'info', text: 'The extras are approved. Step 7 imports the package into the open project.' }); } catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); } };
  const copy = async () => { try { await navigator.clipboard.writeText(text); notify('Copied.', { tone: 'info' }); } catch { notify('Could not copy to the clipboard.', { tone: 'error' }); } };
  const aiDisabled = locked || busy || !availability.available;

  return (
    <>
      {agent.notice}
      {message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      <div className="sg-wizard">
        <div className="sg-wizard__form">
          <section className="sg-card" aria-label="Extras">
            <div className="sg-editor__head"><h2>Step 6: Extras (optional)</h2>
              {wanted && <button type="button" className="app-button app-secondary" disabled={aiDisabled} title={availability.available ? '' : availability.reason} onClick={() => { void ask(); }}>{busy ? 'Asking…' : 'Draft YouTube metadata with AI'}</button>}</div>
            <p className="sg-hint">AI: {describePipelineTextSelection()}{availability.available ? '' : ` (not ready: ${availability.reason})`}. An extra is built from the finished project and never changes steps 1 to 5. The brief says extras: {run.brief.extras || 'none'}.</p>
            {locked && <p className="sg-notice" role="status">The extras are approved. <button type="button" className="sg-link" onClick={() => { commit(reopenExtras(run), true); setMessage(null); }}>Reopen them</button> to change them.</p>}
            {definition && <p className="sg-hint">YouTube's limits in the Library were checked on {definition.checkedOn || 'an unknown date'}{age !== null && age > LIMITS_STALE_DAYS ? ` (${age} days ago; check them again)` : ''}. The check uses the numbers set there: titles {limits.titleMax} characters ({limits.titleWarn} to be safe), description {commas(limits.descriptionMax)}, tags {limits.tagsMax}, chapters at least {limits.chapterMinSeconds} seconds.</p>}
            <ul className="sg-hint" aria-label="List of extras" style={{ listStyle: 'none', padding: 0 }}>
              {extrasList(run, library.extras).map((item) => (
                <li key={item.id} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0' }}>
                  <strong>{item.name}</strong> <span className="sg-chip">{item.status}</span>
                  {item.id === 'youtube' && item.status === 'not asked for' && !locked && <button type="button" className="app-button app-secondary" onClick={start}>Write YouTube metadata</button>}
                  {item.id !== 'youtube' && item.status === 'not asked for' && !locked && <button type="button" className="app-button app-secondary" onClick={() => startCustom(library.extras.find((entry) => entry.id === item.id)!)}>Write {item.name}</button>}
                </li>
              ))}
            </ul>
            <p className="sg-hint">A finished extra is saved with the run. Step 7 also puts the YouTube extra on the project's Publishing tab. Nothing is posted to YouTube.</p>
            {!anyWanted && !locked && (
              <div className="sg-actions"><button type="button" className="app-button app-primary" onClick={approve}>Skip the extras and finish</button></div>
            )}
          </section>

          {customs.map((definition) => (
            <CustomExtraForm key={definition.id} run={run} definition={definition} locked={locked} busy={busyExtra === definition.id} aiDisabled={!availability.available || Boolean(busyExtra) || busy} aiTitle={availability.available ? '' : availability.reason}
              onDraft={() => { void askCustom(definition); }} commit={commit} issues={customIssueMap.get(definition.id) ?? []} />
          ))}

          {wanted && (
            <>
              <section className="sg-card">
                <h3>Titles</h3>
                {y.titles.map((title, index) => (
                  <div key={index} className="sg-line">
                    <label className="sg-chip"><input type="radio" name="recommended" aria-label={`Recommend title ${index + 1}`} disabled={locked} checked={y.recommended === index + 1} onChange={() => update({ recommended: index + 1 })} /> {index + 1}</label>
                    <input className="sg-input" aria-label={`Title ${index + 1}`} disabled={locked} value={title} onChange={(event) => update({ titles: y.titles.map((t, i) => (i === index ? event.target.value : t)) })} />
                    <span className="sg-hint">{Array.from(title).length} / {limits.titleMax}</span>
                  </div>
                ))}
                <label className="sg-field sg-field--wide"><span className="sg-field__label">Why the recommended one</span>
                  <input className="sg-input" aria-label="Reason" disabled={locked} value={y.reason} onChange={(event) => update({ reason: event.target.value })} /></label>
              </section>
              <section className="sg-card">
                <h3>Description</h3>
                <label className="sg-field sg-field--wide"><span className="sg-field__label">Two lines that say what the viewer will learn</span>
                  <textarea className="sg-input sg-textarea" rows={2} aria-label="Intro" disabled={locked} value={y.intro} onChange={(event) => update({ intro: event.target.value })} /></label>
                <label className="sg-field sg-field--wide"><span className="sg-field__label">What the film covers (one per line)</span>
                  <DraftTextarea key={run.id} className="sg-input sg-textarea" rows={3} aria-label="Covers" disabled={locked} value={y.covers} format={linesText} parse={cleanLines} onChange={(covers) => update({ covers })} /></label>
                <label className="sg-field sg-field--wide"><span className="sg-field__label">A caution the script itself gives (its words), or empty</span>
                  <textarea className="sg-input sg-textarea" rows={2} aria-label="Caution" disabled={locked} value={y.caution} onChange={(event) => update({ caution: event.target.value })} /></label>
                <label className="sg-field sg-field--wide"><span className="sg-field__label">AI line</span>
                  <input className="sg-input" aria-label="AI line" disabled={locked} value={y.aiLine} onChange={(event) => update({ aiLine: event.target.value })} /></label>
                <label className="sg-field sg-field--wide"><span className="sg-field__label">Hashtags ({numberWord(3)} to {numberWord(limits.hashtagsWarnOver)}, separated by spaces)</span>
                  <DraftInput key={run.id} className="sg-input" aria-label="Hashtags" disabled={locked} value={y.hashtags} format={spacesText} parse={hashtagList} onChange={(hashtags) => update({ hashtags })} /></label>
                <p className="sg-hint">Chapters (calculated from the shots, {chapters.length} of them) and the sources (the opened ones in the bible) are added by the app:</p>
                <pre className="sg-pre" aria-label="Description text">{description}</pre>
                <p className="sg-hint">{Array.from(description).length} of {commas(limits.descriptionMax)} characters.</p>
              </section>
              <section className="sg-card">
                <h3>Tags</h3>
                <label className="sg-field sg-field--wide"><span className="sg-field__label">{numberWord(limits.tagsAimMin)} to {numberWord(limits.tagsAimMax)}, comma-separated, most specific first</span>
                  <DraftTextarea key={run.id} className="sg-input sg-textarea" rows={2} aria-label="Tags" disabled={locked} value={y.tags} format={commasText} parse={cleanCommas} onChange={(tags) => update({ tags })} /></label>
                <p className="sg-hint">{y.tags.length} tags.</p>
              </section>
              <section className="sg-card">
                <h3>Thumbnail</h3>
                <div className="sg-grid">
                  <label className="sg-field"><span className="sg-field__label">Based on shot</span>
                    <select className="sg-input" aria-label="Thumbnail based on shot" disabled={locked} value={y.thumbnailShot} onChange={(event) => update({ thumbnailShot: Number(event.target.value) })}>
                      <option value={0}>Automatic</option>
                      {shots.map((s) => <option key={s.key} value={s.number}>Shot {s.number} ({s.label})</option>)}
                    </select></label>
                  <label className="sg-field"><span className="sg-field__label">Text on the picture (two to four words)</span>
                    <input className="sg-input" aria-label="Thumbnail text" disabled={locked} value={y.thumbnailText} onChange={(event) => update({ thumbnailText: event.target.value })} /></label>
                </div>
                <fieldset className="sg-field sg-field--wide"><legend className="sg-field__label">References</legend>
                  <div className="sg-chips">{codes.map((entry) => (
                    <label key={entry.id} className="sg-chip"><input type="checkbox" aria-label={`Thumbnail shows ${entry.id}`} disabled={locked} checked={y.thumbnailRefs.includes(entry.id)}
                      onChange={(event) => update({ thumbnailRefs: event.target.checked ? [...y.thumbnailRefs, entry.id] : y.thumbnailRefs.filter((c) => c !== entry.id) })} /> {entry.name}</label>
                  ))}</div></fieldset>
                <label className="sg-field sg-field--wide"><span className="sg-field__label">Picture prompt (leave room for the text; end with the look of the film)</span>
                  <textarea className="sg-input sg-textarea" rows={3} aria-label="Thumbnail prompt" disabled={locked} value={y.thumbnailPrompt} onChange={(event) => update({ thumbnailPrompt: event.target.value })} /></label>
              </section>
              <section className="sg-card">
                <h3>Pinned comment and upload settings</h3>
                <label className="sg-field sg-field--wide"><span className="sg-field__label">Pinned comment (one question, no link, no fact)</span>
                  <input className="sg-input" aria-label="Pinned comment" disabled={locked} value={y.pinnedComment} onChange={(event) => update({ pinnedComment: event.target.value })} /></label>
                <div className="sg-grid">
                  <label className="sg-field"><span className="sg-field__label">Video language</span>
                    <input className="sg-input" aria-label="Video language" disabled={locked} value={y.videoLanguage} onChange={(event) => update({ videoLanguage: event.target.value })} /></label>
                  <label className="sg-field"><span className="sg-field__label">YouTube category</span>
                    <input className="sg-input" aria-label="Category" disabled={locked} value={y.category} onChange={(event) => update({ category: event.target.value })} /></label>
                  <label className="sg-field"><span className="sg-field__label">Made for kids</span>
                    <select className="sg-input" aria-label="Made for kids" disabled={locked} value={y.madeForKids} onChange={(event) => update({ madeForKids: event.target.value === 'yes' ? 'yes' : 'no' })}><option value="yes">yes</option><option value="no">no</option></select></label>
                  <label className="sg-field"><span className="sg-field__label">Why</span>
                    <input className="sg-input" aria-label="Made for kids reason" disabled={locked} value={y.madeForKidsReason} onChange={(event) => update({ madeForKidsReason: event.target.value })} /></label>
                  <label className="sg-field"><span className="sg-field__label">AI disclosure</span>
                    <select className="sg-input" aria-label="AI disclosure" disabled={locked} value={y.aiDisclosure} onChange={(event) => update({ aiDisclosure: event.target.value as YoutubeExtra['aiDisclosure'] })}><option value="required">required</option><option value="not required">not required</option><option value="decide at upload">decide at upload</option></select></label>
                  <label className="sg-field"><span className="sg-field__label">Why</span>
                    <input className="sg-input" aria-label="AI disclosure reason" disabled={locked} value={y.aiDisclosureReason} onChange={(event) => update({ aiDisclosureReason: event.target.value })} /></label>
                </div>
                <label className="sg-field sg-field--wide"><span className="sg-field__label">To decide by hand (one per line)</span>
                  <DraftTextarea key={run.id} className="sg-input sg-textarea" rows={2} aria-label="To decide by hand" disabled={locked} value={y.byHand} format={linesText} parse={cleanLines} onChange={(byHand) => update({ byHand })} /></label>
              </section>
            </>
          )}
        </div>
        <aside className="sg-wizard__side">
          {anyWanted && (
              <section className="sg-card">
                <h3>Check</h3>
                {errors.length === 0 ? <p className="sg-hint">No errors.</p> : <ul className="sg-warnings sg-errors">{errors.slice(0, 30).map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
                {warnings.length > 0 && <ul className="sg-warnings">{warnings.slice(0, 20).map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
                <div className="sg-actions"><button type="button" className="app-button app-primary" disabled={locked || errors.length > 0} title={errors.length ? 'Fix the errors first' : ''} onClick={approve}>{locked ? 'Extras approved' : 'Approve the extras'}</button></div>
              </section>
          )}
          {wanted && (
            <>
              <section className="sg-card">
                <div className="sg-editor__head"><h3>YouTube_Metadata.md</h3><div className="sg-actions">
                  <button type="button" className="app-button app-secondary" disabled={!text} onClick={() => { void copy(); }}>Copy</button>
                  <button type="button" className="app-button app-secondary" disabled={!text} onClick={() => downloadText('YouTube_Metadata.md', text)}>Download</button></div></div>
                <pre className="sg-pre" aria-label="YouTube metadata text">{text.slice(0, 5000)}</pre>
              </section>
            </>
          )}
        </aside>
      </div>
    </>
  );
};

export default ExtrasStep;
