import React, { useMemo, useState } from 'react';
import type { RunChange } from './runUpdate';
import { confirmAction, notify } from '../../services/appDialogs';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import { bibleOf } from '../../scriptgen/bible.ts';
import {
  approveScript, budgetFor, chapterOpeningCard, draftChapterWithAi, draftPlanWithAi, frameApplies, reopenScript, sceneCards, scriptIssues, scriptOf, scriptToText, startScript, withChapters, chaptersLost, remapForGrowth, withScript,
} from '../../scriptgen/script.ts';
import type { Run, Script, ScriptLine, ScriptScene } from '../../scriptgen/types.ts';
import { remapForChapterReplace, remapForInsert, remapForRemove, remapForSwap, remapSceneDrafts, shotsOf, withShots } from '../../scriptgen/shots.ts';
import { IdsInput } from './ResearchStep';
import { BeatsCard } from './SidePanels';
import { downloadText } from './ui';
import type { Library } from './useLibrary';
import { useAgentRoute } from './AgentRouteNotice';
import { mergeDrafted } from './runUpdate.ts';

type Props = { run: Run; library: Library; commit: (next: RunChange, immediate?: boolean) => void };

export const ScriptStep: React.FC<Props> = ({ run, library, commit }) => {
  const script = scriptOf(run);
  const bible = bibleOf(run);
  const locked = script.approved;
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const agent = useAgentRoute(library.settings, run, commit);
  const availability = agent.availability(getPipelineTextAvailability());
  const budget = useMemo(() => budgetFor(run, script), [run, script]);
  const issues = useMemo(() => scriptIssues(run), [run]);
  const errors = issues.filter((issue) => issue.level === 'error');
  const warnings = issues.filter((issue) => issue.level === 'warning');
  const text = useMemo(() => scriptToText(run), [run]);
  const cards = useMemo(() => sceneCards(run, script), [run, script]);
  const framed = frameApplies(run);
  const growable = (run.snapshots.structure?.beats ?? []).some((beat) => beat.chapters === '1+');
  const niche = run.snapshots.niche ?? library.niches.find((entry) => entry.id.toLowerCase() === run.brief.niche.trim().toLowerCase()) ?? null;
  const speakers = ['NARRATOR (V.O.)', ...bible.characters.filter((c) => c.id !== 'CH-NARRATOR').map((c) => (c.fields.name || '').toUpperCase())].filter(Boolean);
  const codes = [...bible.characters.filter((c) => c.id !== 'CH-NARRATOR').map((c) => ({ id: c.id, name: c.fields.name || c.id })), ...bible.props.map((p) => ({ id: p.id, name: p.name }))];

  // A structural edit (move, add, remove a scene) also moves each scene's written shots with it (audit C-001).
  const update = (next: Script, remap?: (oldIndex: number) => number | null) => {
    const edited = withScript(run, { ...next, approved: false });
    commit(remap ? withShots(edited, remapSceneDrafts(shotsOf(edited), remap)) : edited);
  };
  const setScene = (index: number, patch: Partial<ScriptScene>) => update({ ...script, scenes: script.scenes.map((scene, i) => (i === index ? { ...scene, ...patch } : scene)) });
  const setLine = (sceneIndex: number, lineIndex: number, patch: Partial<ScriptLine>) => setScene(sceneIndex, { lines: script.scenes[sceneIndex].lines.map((line, i) => (i === lineIndex ? { ...line, ...patch } : line)) });
  const moveScene = (index: number, by: number) => {
    const target = index + by;
    if (target < 0 || target >= script.scenes.length || script.scenes[target].chapter !== script.scenes[index].chapter) return;
    const scenes = [...script.scenes];
    [scenes[index], scenes[target]] = [scenes[target], scenes[index]];
    update({ ...script, scenes }, remapForSwap(index, target));
  };
  // The number is applied when it is finished (Enter or leaving the box), and written chapters go only after a yes (audit F-0005).
  const [growingText, setGrowingText] = useState<string | null>(null);
  const applyGrowing = async () => {
    if (growingText === null) return;
    const growing = Math.max(0, Math.min(8, Number(growingText) || 0));
    if (growingText.trim() === '' || growing === script.growingChapters) { setGrowingText(null); return; }
    const lost = chaptersLost(script, run, growing);
    if (lost.length && !await confirmAction(`This removes ${lost.join(', ')}, with everything written in ${lost.length === 1 ? 'it' : 'them'}.`, { title: 'Remove chapters', confirmLabel: 'Remove', danger: true })) { setGrowingText(null); return; }
    setGrowingText(null);
    update(withChapters(script, run, growing), remapForGrowth(script, run, growing));
  };
  const addScene = (chapter: number) => {
    const last = script.scenes.map((s, i) => ({ s, i })).filter((entry) => entry.s.chapter === chapter).pop();
    const scene: ScriptScene = { chapter, slugline: 'EXT. LOCATION - DAY', action: '', environment: bible.places[0]?.id ?? '', characters: [], facts: [], shots: 1, lines: [{ speaker: 'NARRATOR (V.O.)', text: '' }] };
    const at = last ? last.i + 1 : script.scenes.filter((s) => s.chapter < chapter).length;
    update({ ...script, scenes: [...script.scenes.slice(0, at), scene, ...script.scenes.slice(at)] }, remapForInsert(at));
  };

  const ask = async (kind: 'plan' | number) => {
    if (agent.intercept(() => { void ask(kind); })) return;
    const hasWork = kind === 'plan' ? script.chapters.some((c) => c.title) : script.scenes.some((s) => s.chapter === kind);
    if (hasWork && !await confirmAction(kind === 'plan' ? 'Draft the chapter plan again? The chapter titles, summaries and previews are replaced; your scenes stay.' : `Draft chapter ${kind + 1} again? Its scenes are replaced by the model's answer.`, { title: 'Draft with AI', confirmLabel: 'Replace it' })) return;
    setBusy(String(kind)); setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const result = kind === 'plan' ? await draftPlanWithAi(askStructuredJson, run, { niche }) : await draftChapterWithAi(askStructuredJson, run, kind, { niche });
      // The chapter's scenes are new; the scenes of other chapters keep their written shots even if their numbers shifted.
      // The answer took a while: put it on the newest run, so what was changed meanwhile is kept (GEN-087).
      commit((current) => {
        const now = scriptOf(current);
        if (kind === 'plan') return withScript(current, mergeDrafted(script, result.script, now));
        const scenes = [...now.scenes.filter((s) => s.chapter < kind), ...result.script.scenes.filter((s) => s.chapter === kind), ...now.scenes.filter((s) => s.chapter > kind)];
        const redrafted = withScript(current, { ...now, scenes, approved: false });
        return withShots(redrafted, remapSceneDrafts(shotsOf(redrafted), remapForChapterReplace(now.scenes, scenes, kind)));
      }, true);
      setMessage({ tone: 'info', text: `${kind === 'plan' ? 'Drafted the chapter plan.' : `Drafted chapter ${kind + 1}.`} Read it before you approve.${result.ignored.length ? ` Left out or changed: ${result.ignored.join('; ')}.` : ''}` });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(''); }
  };

  const approve = () => { if (!errors.length) { commit(approveScript(run), true); setMessage({ tone: 'info', text: 'The script is approved. The shots come next, below.' }); } };
  const reopen = () => { commit(reopenScript(run), true); setMessage(null); };
  const copy = async () => { try { await navigator.clipboard.writeText(text); notify('Copied the script text.', { tone: 'info' }); } catch { notify('Could not copy to the clipboard.', { tone: 'error' }); } };
  const aiDisabled = locked || Boolean(busy) || !availability.available;

  return (
    <>
      {agent.notice}
      {message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      <div className="sg-wizard">
        <div className="sg-wizard__form">
          <section className="sg-card">
            <div className="sg-editor__head"><h2>Step 4: Script</h2></div>
            <p className="sg-hint">AI: {describePipelineTextSelection()}{availability.available ? '' : ` (not ready: ${availability.reason})`}. The script comes first; the shots are written from it below once you approve it.</p>
            {locked && <p className="sg-notice" role="status">The script is approved. <button type="button" className="sg-link" onClick={reopen}>Reopen it</button> to change it.</p>}
            <p className="sg-hint" aria-label="Shot budget"><strong>{budget.total} shots planned</strong>: {budget.cards} card{budget.cards === 1 ? '' : 's'} and {budget.narrated} narrated shots{framed ? '' : ' (no frame: the film is under the length that has title, banner and end cards, or has no structure)'}.</p>
          </section>

          <section className="sg-card">
            <div className="sg-editor__head"><h3>Chapters</h3>
              <button type="button" className="app-button app-secondary" disabled={aiDisabled} title={availability.available ? '' : availability.reason} onClick={() => { void ask('plan'); }}>{busy === 'plan' ? 'Asking…' : 'Draft chapter plan with AI'}</button>
            </div>
            {growable && (
              <label className="sg-field"><span className="sg-field__label">Chapters in the growing beat</span>
                <input className="sg-input sg-num" type="number" min={0} max={8} disabled={locked} value={growingText ?? script.growingChapters} onChange={(event) => setGrowingText(event.target.value)} onBlur={() => { void applyGrowing(); }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void applyGrowing(); } }} />
                <span className="sg-hint">The structure lets one beat run over several chapters, one for each part of a longer film.</span></label>
            )}
            {framed && run.brief.cardNarration !== 'off' && (
              <label className="sg-field sg-field--wide"><span className="sg-field__label">Sentence after the title on the title card</span>
                <input className="sg-input" disabled={locked} value={script.titlePreview} onChange={(event) => update({ ...script, titlePreview: event.target.value })} /></label>
            )}
            <div className="sg-table-wrap"><table className="sg-table sg-research">
              <thead><tr><th>#</th><th>Beat</th><th>Title (about the content)</th><th>Summary</th>{framed && run.brief.cardNarration !== 'off' && <th>Banner sentence</th>}<th>Shots</th></tr></thead>
              <tbody>
                {script.chapters.map((chapter, index) => {
                  const have = script.scenes.filter((s) => s.chapter === index).reduce((sum, s) => sum + s.shots, 0);
                  const set = (patch: Partial<typeof chapter>) => update({ ...script, chapters: script.chapters.map((c, i) => (i === index ? { ...c, ...patch } : c)) });
                  return (
                    <tr key={index}>
                      <td>{index + 1}</td><td>{chapter.beat || '—'}</td>
                      <td><input className="sg-input" aria-label={`Chapter ${index + 1} title`} disabled={locked} value={chapter.title} onChange={(event) => set({ title: event.target.value })} /></td>
                      <td><textarea className="sg-input sg-textarea" rows={2} aria-label={`Chapter ${index + 1} summary`} disabled={locked} value={chapter.summary} onChange={(event) => set({ summary: event.target.value })} /></td>
                      {framed && run.brief.cardNarration !== 'off' && <td><textarea className="sg-input sg-textarea" rows={2} aria-label={`Chapter ${index + 1} banner sentence`} disabled={locked} value={chapter.preview} onChange={(event) => set({ preview: event.target.value })} /></td>}
                      <td>{have} of {budget.perChapter[index] ?? '?'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          </section>

          {script.chapters.map((chapter, chapterIndex) => (
            <section key={chapterIndex} className="sg-card" aria-label={`Chapter ${chapterIndex + 1} scenes`}>
              <div className="sg-editor__head">
                <h3>Chapter {chapterIndex + 1}: {chapter.title || '(untitled)'}</h3>
                <div className="sg-actions">
                  <button type="button" className="app-button app-secondary" disabled={aiDisabled || !chapter.title.trim()} title={availability.available ? (chapter.title.trim() ? '' : 'Give the chapter a title first') : availability.reason} onClick={() => { void ask(chapterIndex); }}>{busy === String(chapterIndex) ? 'Asking…' : 'Draft this chapter with AI'}</button>
                  <button type="button" className="app-button app-secondary" disabled={locked} onClick={() => addScene(chapterIndex)}>Add scene</button>
                </div>
              </div>
              {chapterOpeningCard(run, script, chapterIndex) && <p className="sg-hint">Opens with a {chapterOpeningCard(run, script, chapterIndex) === 'title' ? 'title card' : 'chapter banner'}, added by the app.</p>}
              {script.scenes.map((scene, sceneIndex) => scene.chapter !== chapterIndex ? null : (
                <div key={sceneIndex} className="sg-card sg-scene">
                  <div className="sg-editor__head"><strong>Scene {sceneIndex + 1}{cards[sceneIndex].some((c) => c.kind === 'end') ? ' (ends with the end card)' : ''}</strong>
                    <div className="sg-actions">
                      <button type="button" className="app-button app-secondary" aria-label={`Move scene ${sceneIndex + 1} up`} disabled={locked} onClick={() => moveScene(sceneIndex, -1)}>↑</button>
                      <button type="button" className="app-button app-secondary" aria-label={`Move scene ${sceneIndex + 1} down`} disabled={locked} onClick={() => moveScene(sceneIndex, 1)}>↓</button>
                      <button type="button" className="app-button app-secondary" aria-label={`Remove scene ${sceneIndex + 1}`} disabled={locked} onClick={() => update({ ...script, scenes: script.scenes.filter((_, i) => i !== sceneIndex) }, remapForRemove(sceneIndex))}>Remove</button>
                    </div>
                  </div>
                  <div className="sg-grid">
                    <label className="sg-field sg-field--wide"><span className="sg-field__label">Slugline</span>
                      <input className="sg-input" aria-label={`Scene ${sceneIndex + 1} slugline`} disabled={locked} value={scene.slugline} onChange={(event) => setScene(sceneIndex, { slugline: event.target.value })} />
                      <span className="sg-hint">INT. / EXT. / INT./EXT. / I/E., then LOCATION - TIME, 90 characters at most. A new one for every scene.</span></label>
                    <label className="sg-field"><span className="sg-field__label">Place</span>
                      <select className="sg-input" aria-label={`Scene ${sceneIndex + 1} place`} disabled={locked} value={scene.environment} onChange={(event) => setScene(sceneIndex, { environment: event.target.value })}>
                        <option value="">Choose…</option>
                        {scene.environment && !bible.places.some((p) => p.id === scene.environment) && <option value={scene.environment}>{scene.environment} (not in the bible)</option>}
                        {bible.places.map((place) => <option key={place.id} value={place.id}>{place.name} ({place.id})</option>)}
                      </select></label>
                    <label className="sg-field"><span className="sg-field__label">Narrated shots</span>
                      <select className="sg-input" aria-label={`Scene ${sceneIndex + 1} shots`} disabled={locked} value={scene.shots} onChange={(event) => setScene(sceneIndex, { shots: Number(event.target.value) })}>
                        {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select></label>
                    <label className="sg-field"><span className="sg-field__label">Facts it rests on</span>
                      <IdsInput label={`Scene ${sceneIndex + 1} facts`} disabled={locked} value={scene.facts} onChange={(ids) => setScene(sceneIndex, { facts: ids })} /></label>
                  </div>
                  <fieldset className="sg-field sg-field--wide"><legend className="sg-field__label">In frame</legend>
                    <div className="sg-chips">{codes.length === 0 && <span className="sg-hint">No characters or props in the bible yet.</span>}
                      {codes.map((entry) => (
                        <label key={entry.id} className="sg-chip"><input type="checkbox" aria-label={`Scene ${sceneIndex + 1} shows ${entry.id}`} disabled={locked} checked={scene.characters.includes(entry.id)}
                          onChange={(event) => setScene(sceneIndex, { characters: event.target.checked ? [...scene.characters, entry.id] : scene.characters.filter((c) => c !== entry.id) })} /> {entry.name}</label>
                      ))}
                    </div></fieldset>
                  <label className="sg-field sg-field--wide"><span className="sg-field__label">Action (what is seen, present tense, no camera directions)</span>
                    <textarea className="sg-input sg-textarea" rows={2} aria-label={`Scene ${sceneIndex + 1} action`} disabled={locked} value={scene.action} onChange={(event) => setScene(sceneIndex, { action: event.target.value })} /></label>
                  <div className="sg-editor__head"><span className="sg-field__label">Spoken lines</span>
                    <button type="button" className="app-button app-secondary" disabled={locked} onClick={() => setScene(sceneIndex, { lines: [...scene.lines, { speaker: 'NARRATOR (V.O.)', text: '' }] })}>Add line</button></div>
                  {scene.lines.map((line, lineIndex) => (
                    <div key={lineIndex} className="sg-line">
                      <select className="sg-input" aria-label={`Scene ${sceneIndex + 1} line ${lineIndex + 1} speaker`} disabled={locked} value={line.speaker} onChange={(event) => setLine(sceneIndex, lineIndex, { speaker: event.target.value })}>
                        {!speakers.includes(line.speaker) && <option value={line.speaker}>{line.speaker} (not in the bible)</option>}
                        {speakers.map((name) => <option key={name} value={name}>{name}</option>)}
                      </select>
                      <textarea className="sg-input sg-textarea" rows={2} aria-label={`Scene ${sceneIndex + 1} line ${lineIndex + 1} words`} disabled={locked} value={line.text} onChange={(event) => setLine(sceneIndex, lineIndex, { text: event.target.value })} />
                      <button type="button" className="app-button app-secondary" aria-label={`Remove scene ${sceneIndex + 1} line ${lineIndex + 1}`} disabled={locked} onClick={() => setScene(sceneIndex, { lines: scene.lines.filter((_, i) => i !== lineIndex) })}>✕</button>
                    </div>
                  ))}
                </div>
              ))}
              {!script.scenes.some((scene) => scene.chapter === chapterIndex) && <p className="sg-hint">No scenes in this chapter yet.</p>}
            </section>
          ))}
        </div>
        <aside className="sg-wizard__side">
          <BeatsCard run={run} />
          <section className="sg-card">
            <h3>Check</h3>
            {errors.length === 0 ? <p className="sg-hint">No errors.</p> : <ul className="sg-warnings sg-errors">{errors.slice(0, 30).map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
            {errors.length > 30 && <p className="sg-hint">… and {errors.length - 30} more.</p>}
            {warnings.length > 0 && <ul className="sg-warnings">{warnings.slice(0, 20).map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
            <div className="sg-actions"><button type="button" className="app-button app-primary" disabled={locked || errors.length > 0} title={errors.length ? 'Fix the errors first' : ''} onClick={approve}>{locked ? 'Script approved' : 'Approve the script'}</button></div>
            <p className="sg-hint">The shots (5_Shots.md) are written from the approved script, below.</p>
          </section>
          <section className="sg-card">
            <div className="sg-editor__head"><h3>4_Script.txt</h3><div className="sg-actions">
              <button type="button" className="app-button app-secondary" onClick={() => { void copy(); }}>Copy</button>
              <button type="button" className="app-button app-secondary" onClick={() => downloadText('4_Script.txt', text)}>Download</button></div></div>
            <pre className="sg-pre" aria-label="Script text">{text}</pre>
          </section>
        </aside>
      </div>
    </>
  );
};

export default ScriptStep;

export { startScript };
