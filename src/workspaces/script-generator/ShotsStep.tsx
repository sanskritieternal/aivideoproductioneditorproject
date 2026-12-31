import React, { useMemo, useState } from 'react';
import type { RunChange } from './runUpdate';
import { confirmAction, notify } from '../../services/appDialogs';
import { describePipelineTextSelection, getPipelineTextAvailability } from '../../services/pipelineTextService';
import { contextForRun } from '../../scriptgen/checker/index.ts';
import { CAMERA_MOVEMENT_PRESETS, CAMERA_PRESET_OPTIONS, LENS_PRESET_OPTIONS, LIGHTING_PRESET_OPTIONS, SHOT_TYPE_PRESET_OPTIONS, type PresetOption } from '../../data/shotPresetIds';
import { fixFor, prepareFix, type IssueFix } from '../../scriptgen/fixes.ts';
import { FOCUS_OPTIONS, PACE_OPTIONS, STABILITY_OPTIONS } from '../../data/cameraFeel';
import { formatOutfitPicks, parseOutfitPicks } from '../../services/characterWardrobe.ts';
import { cueAfterPicking, musicStyleOfCue } from '../../scriptgen/music.ts';
import { DIRECTOR_PERSONA_IDS } from '../../scriptgen/shotIds.ts';
import { aliasDraft } from '../../scriptgen/presetAliases.ts';
import { bibleOf } from '../../scriptgen/bible.ts';
import { loreHintLine, loreHintsFor } from '../../scriptgen/loreCheck.ts';
import { castChoices, readCast, toggleCast, voiceChoices } from '../../scriptgen/shotCast.ts';
import { frameApplies, scriptOf } from '../../scriptgen/script.ts';
import {
  TRANSITION_IDS, wardrobeOfScene, approveShots, bibleTextOf, chapterShots, draftShotsWithAi, emptyDraft, isWritten, packageOf, redoShotWithAi, reopenShots, shotCast, shotCodes, shotPlan, shotTotals, shotsApproved, shotsIssues, shotsOf, shotsToText, thumbnailShotOf, withShots,
} from '../../scriptgen/shots.ts';
import type { Run, ShotDraft, Shots } from '../../scriptgen/types.ts';
import { BeatsCard } from './SidePanels';
import { downloadText } from './ui';
import type { Library } from './useLibrary';
import { useAgentRoute } from './AgentRouteNotice';
import { listKnowledge } from '../../knowledge/registry';
import { AUDIO_POLICIES } from '../../services/audioPolicy';
import { mergeDrafted } from './runUpdate.ts';

type Props = { run: Run; library: Library; commit: (next: RunChange, immediate?: boolean) => void };

const Choose: React.FC<{ label: string; value: string; options: PresetOption[]; disabled: boolean; blank?: string; onChange: (value: string) => void }> = ({ label, value, options, disabled, blank = 'No hint', onChange }) => (
  <label className="sg-field"><span className="sg-field__label">{label}</span>
    <select className="sg-input" aria-label={label} disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{blank}</option>
      {options.filter((o) => o.id !== 'auto').map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select></label>
);

const FRAME_OPTIONS = {
  composition: listKnowledge('composition') as unknown as PresetOption[],
  weather: listKnowledge('weather') as unknown as PresetOption[],
  eyeline: listKnowledge('eyeline') as unknown as PresetOption[],
  screenSide: listKnowledge('screenSide') as unknown as PresetOption[],
};
const AUDIO_OPTIONS = AUDIO_POLICIES.filter((entry) => entry.id !== 'auto') as unknown as PresetOption[];
const feelOptions = (options: Array<{ id: string; label: string }>): PresetOption[] => options.filter((o) => o.id !== 'none') as PresetOption[];
const PERSONA_OPTIONS = DIRECTOR_PERSONA_IDS.filter((id) => id !== 'none' && id !== 'custom').map((id) => ({ id, label: id.replace(/-/g, ' ') })) as PresetOption[];

const promptWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

export const ShotsStep: React.FC<Props> = ({ run, library, commit }) => {
  const script = scriptOf(run);
  const shots = shotsOf(run);
  const locked = shotsApproved(run);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const agent = useAgentRoute(library.settings, run, commit);
  const availability = agent.availability(getPipelineTextAvailability());
  const ctx = useMemo(() => contextForRun(run, library), [run.snapshots, library]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan = useMemo(() => shotPlan(run), [run]);
  const issues = useMemo(() => shotsIssues(run, ctx), [run, ctx]);
  const errors = issues.filter((issue) => issue.level === 'error');
  const warnings = issues.filter((issue) => issue.level === 'warning');
  const aliases = library.settings.presetAliases;
  const text = useMemo(() => shotsToText(run, aliases), [run, aliases]);
  const framed = frameApplies(run);
  const niche = run.snapshots.niche ?? library.niches.find((entry) => entry.id.toLowerCase() === run.brief.niche.trim().toLowerCase()) ?? null;
  const written = plan.filter((s) => s.kind === 'narrated' && isWritten(run, s.key)).length;
  const narrated = plan.filter((s) => s.kind === 'narrated').length;
  const thumb = thumbnailShotOf(run);

  const totals = useMemo(() => shotTotals(run), [run]);
  const update = (next: Shots) => commit(withShots(run, next));
  const setDraft = (key: string, patch: Partial<ShotDraft>) => update({ ...shots, drafts: { ...shots.drafts, [key]: { ...(shots.drafts[key] ?? emptyDraft()), ...patch } } });

  const redoOne = async (key: string, label: string) => {
    if (agent.intercept(() => { void redoOne(key, label); })) return;
    if (!await confirmAction(`Write ${label} again? What is written for this shot is replaced by the model's answer; the other shots stay.`, { title: 'Redo one shot', confirmLabel: 'Replace it' })) return;
    setBusy(`shot:${key}`); setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const result = await redoShotWithAi(askStructuredJson, run, key, { niche, music: library.music });
      // The answer took a while: put it on the newest run, so what was changed meanwhile is kept (GEN-087).
      commit((latest) => withShots(latest, mergeDrafted(shotsOf(run), result.shots, shotsOf(latest))), true);
      setMessage({ tone: 'info', text: `Wrote ${label} again. Read it before you approve.${result.ignored.length ? ` Left out or changed: ${result.ignored.join('; ')}.` : ''}` });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(''); }
  };
  const redoAll = async () => {
    if (agent.intercept(() => { void redoAll(); })) return;
    if (!await confirmAction('Write every shot of every chapter again? All that is written for the shots is replaced by the model\'s answers, one chapter at a time.', { title: 'Redo all shots', confirmLabel: 'Replace them all' })) return;
    setMessage(null);
    let current = run;
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      for (let chapter = 0; chapter < script.chapters.length; chapter += 1) {
        if (!chapterShots(current, chapter).length) continue;
        setBusy(String(chapter));
        const asked = shotsOf(current);
        const result = await draftShotsWithAi(askStructuredJson, current, chapter, { niche, music: library.music });
        current = withShots(current, result.shots);
        commit((latest) => withShots(latest, mergeDrafted(asked, result.shots, shotsOf(latest))), true);
      }
      setMessage({ tone: 'info', text: 'Wrote the shots of every chapter again. Read them before you approve.' });
    } catch (error) {
      setMessage({ tone: 'error', text: `${error instanceof Error ? error.message : String(error)} The chapters done before this one were saved.` });
    } finally { setBusy(''); }
  };

  const ask = async (chapter: number) => {
    if (agent.intercept(() => { void ask(chapter); })) return;
    const has = chapterShots(run, chapter).some((s) => isWritten(run, s.key));
    if (has && !await confirmAction(`Draft the shots of chapter ${chapter + 1} again? What is written for its shots is replaced by the model's answer.`, { title: 'Draft with AI', confirmLabel: 'Replace it' })) return;
    setBusy(String(chapter)); setMessage(null);
    try {
      const { askStructuredJson } = await import('../../services/scriptWriterAsk');
      const result = await draftShotsWithAi(askStructuredJson, run, chapter, { niche, music: library.music });
      commit((latest) => withShots(latest, mergeDrafted(shotsOf(run), result.shots, shotsOf(latest))), true);
      setMessage({ tone: 'info', text: `Drafted the shots of chapter ${chapter + 1}. Read them before you approve.${result.ignored.length ? ` Left out or changed: ${result.ignored.join('; ')}.` : ''}` });
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) });
    } finally { setBusy(''); }
  };

  const approve = () => {
    try { commit(approveShots(run, ctx), true); setMessage({ tone: 'info', text: 'Step 4 is approved: the script and the shots. Step 5, the check, is next.' }); } catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); }
  };
  const reopen = () => { commit(reopenShots(run), true); setMessage(null); };
  const [fixing, setFixing] = useState(false);
  const fixOne = async (fix: IssueFix) => {
    setFixing(true); setMessage(null);
    try { const ask = fix.ai ? (await import('../../services/scriptWriterAsk')).askStructuredJson : null; const step = await prepareFix(ask, run, fix); let note = ''; commit((current) => { const result = step(current); note = result.note; return result.run; }, true); setMessage({ tone: 'info', text: note }); }
    catch (error) { setMessage({ tone: 'error', text: error instanceof Error ? error.message : String(error) }); } finally { setFixing(false); }
  };
  const fixButton = (text: string) => {
    const fix = fixFor(text);
    if (!fix) return null;
    const off = locked || fixing || (fix.ai && !getPipelineTextAvailability().available);
    return <> <button type="button" className="sg-link" disabled={off} onClick={() => { void fixOne(fix); }}>{fix.ai ? 'AI Fix' : 'Fix'}</button></>;
  };
  const copy = async (what: string) => { try { await navigator.clipboard.writeText(what); notify('Copied.', { tone: 'info' }); } catch { notify('Could not copy to the clipboard.', { tone: 'error' }); } };
  const aiDisabled = locked || Boolean(busy) || !availability.available;
  const pkg = () => packageOf(run);

  return (
    <>
      {agent.notice}
      {message && <p className={message.tone === 'error' ? 'sg-warning' : 'sg-notice'} role={message.tone === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      <div className="sg-wizard">
        <div className="sg-wizard__form">
          <section className="sg-card" aria-label="Shots">
            <div className="sg-editor__head"><h2>Step 4: Shots</h2></div>
            <p className="sg-hint">AI: {describePipelineTextSelection()}{availability.available ? '' : ` (not ready: ${availability.reason})`}. The shot list comes from the script: <strong>{plan.length} shots</strong>, {narrated} narrated and {plan.length - narrated} card{plan.length - narrated === 1 ? '' : 's'}. {written} of {narrated} narrated shots are written.</p>
            {locked && <p className="sg-notice" role="status">Step 4 is approved. <button type="button" className="sg-link" onClick={reopen}>Reopen the shots</button> to change them.</p>}
            <div className="sg-grid">
              {framed && (
                <label className="sg-field"><span className="sg-field__label">Who draws the words of a title card or banner</span>
                  <select className="sg-input" aria-label="Who draws the card words" disabled={locked} value={shots.cardDrawn} onChange={(event) => update({ ...shots, cardDrawn: event.target.value === 'app' ? 'app' : 'video' })}>
                    <option value="video">The video model (the words are in the picture)</option>
                    <option value="app">The app (the words are placed on top)</option>
                  </select></label>
              )}
              <label className="sg-field"><span className="sg-field__label">Thumbnail picture (the bible's marketing row)</span>
                <select className="sg-input" aria-label="Thumbnail shot" disabled={locked} value={shots.thumbnailShot} onChange={(event) => update({ ...shots, thumbnailShot: Number(event.target.value) })}>
                  <option value={0}>Automatic{thumb ? ` (shot ${thumb.number}, ${thumb.label})` : ''}</option>
                  {plan.filter((s) => s.kind === 'narrated').map((s) => <option key={s.key} value={s.number}>Shot {s.number} ({s.label})</option>)}
                </select></label>
            </div>
          </section>

          <section className="sg-card" aria-label="Seconds count">
            <div className="sg-editor__head"><h3>{totals.seconds} s in {totals.narrated + totals.cards} shots</h3>
              <button type="button" className="app-button app-secondary" disabled={locked || Boolean(busy) || !availability.available || totals.narrated === 0} title={availability.available ? 'Writes every chapter\'s shots again, one chapter at a time' : availability.reason} onClick={() => { void redoAll(); }}>Redo all shots with AI</button></div>
            <p className="sg-hint">{totals.narrated} narrated shots and {totals.cards} cards. {totals.planned ? (totals.seconds === totals.planned ? `That is the ${totals.planned} s the brief asked for.` : `The brief asked for ${totals.planned} s: ${totals.seconds > totals.planned ? `${totals.seconds - totals.planned} s over` : `${totals.planned - totals.seconds} s short`}.`) : ''}</p>
          </section>

          {script.chapters.map((chapter, chapterIndex) => {
            const list = plan.filter((s) => s.chapter === chapterIndex);
            if (!list.length) return null;
            return (
              <section key={chapterIndex} className="sg-card" aria-label={`Chapter ${chapterIndex + 1} shots`}>
                <div className="sg-editor__head"><h3>Chapter {chapterIndex + 1}: {chapter.title || '(untitled)'}</h3>
                  <button type="button" className="app-button app-secondary" disabled={aiDisabled} title={availability.available ? '' : availability.reason} onClick={() => { void ask(chapterIndex); }}>{busy === String(chapterIndex) ? 'Asking…' : 'Draft these shots with AI'}</button></div>
                {list.map((s) => {
                  const d = shots.drafts[s.key] ?? emptyDraft();
                  // A preset id the Library replaced is shown (and written to the files) as its replacement.
                  const shown = aliasDraft(d, aliases);
                  const words = promptWords(d.prompt);
                  if (s.kind !== 'narrated') {
                    return (
                      <div key={s.key} className="sg-card sg-scene">
                        <strong>{s.label}: {s.kind === 'title' ? 'title card' : s.kind === 'chapter' ? 'chapter banner' : 'end card'}{s.cardText ? ` "${s.cardText}"` : ''}</strong>
                        <p className="sg-hint">Made by the app: still camera, {s.seconds} seconds{s.text ? `; spoken: "${s.text}"` : s.kind === 'end' ? '; silent' : '; silent (cards are not narrated)'}.</p>
                        {s.text && (
                          <label className="sg-field sg-field--wide"><span className="sg-field__label">Sources for the spoken line (one per line: url | title | tags), or "No factual claim"</span>
                            <textarea className="sg-input sg-textarea" rows={2} aria-label={`${s.label} sources`} disabled={locked} value={d.sources} onChange={(event) => setDraft(s.key, { sources: event.target.value })} /></label>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div key={s.key} className="sg-card sg-scene">
                      <div className="sg-editor__head"><strong>{s.label} (shot {s.number}, {s.seconds} s)</strong>
                        <button type="button" className="app-button app-secondary" disabled={locked || Boolean(busy) || !availability.available} title={availability.available ? 'Writes this one shot again; the others stay' : availability.reason} onClick={() => { void redoOne(s.key, s.label); }}>{busy === `shot:${s.key}` ? 'Writing...' : 'Redo shot'}</button></div>
                      <p className="sg-hint">{s.text ? <>Spoken by {s.speaker}: “{s.text}”</> : 'Silent shot.'}</p>
                      {(() => { const cast = shotCast(run, s); return <p className="sg-hint">In frame: {cast.inFrame.length ? cast.inFrame.join(', ') : 'nobody'}. Voice: {cast.voice || 'none (silent)'}.</p>; })()}
                      {(() => {
                        const bible = bibleOf(run);
                        const sceneCodes = script.scenes[s.sceneIndex]?.characters ?? [];
                        const inFrame = shotCodes(run, s.sceneIndex, d);
                        const own = readCast(d.cast) !== null;
                        return (
                          <div className="sg-grid">
                            <div className="sg-field sg-field--wide" role="group" aria-label={`${s.label} in frame`}>
                              <span className="sg-field__label">In frame in this shot {own ? '(your choice, not the scene\'s)' : locked ? '(as the scene has it)' : '(as the scene has it; click to change this shot only)'}</span>
                              <div className="sg-chips">
                                {castChoices(bible).map((choice) => (
                                  <label key={choice.code} className="sg-chip" title={choice.code}>
                                    <input type="checkbox" aria-label={`${s.label} in frame ${choice.name}`} disabled={locked} checked={inFrame.includes(choice.code)} onChange={() => setDraft(s.key, { cast: toggleCast(sceneCodes, d.cast, choice.code) })} /> {choice.name}
                                  </label>
                                ))}
                                {own && <button type="button" className="app-button app-secondary" disabled={locked} onClick={() => setDraft(s.key, { cast: '' })}>Back to the scene's cast</button>}
                              </div>
                            </div>
                            {s.text && (
                              <label className="sg-field"><span className="sg-field__label">Voice of this line</span>
                                <select className="sg-input" aria-label={`${s.label} voice`} disabled={locked} value={d.voice ?? ''} onChange={(event) => setDraft(s.key, { voice: event.target.value })}>
                                  <option value="">As the script says ({s.speaker})</option>
                                  {voiceChoices(bible).map((choice) => <option key={choice.code} value={choice.code}>{choice.name}</option>)}
                                </select></label>
                            )}
                          </div>
                        );
                      })()}
                      <label className="sg-field sg-field--wide"><span className="sg-field__label">Picture prompt ({words} of 40 words; repeat the locked look of everyone in frame)</span>
                        <textarea className="sg-input sg-textarea" rows={3} aria-label={`${s.label} prompt`} disabled={locked} value={d.prompt} onChange={(event) => setDraft(s.key, { prompt: event.target.value })} /></label>
                      {!locked && loreHintsFor(run, s.text, d.prompt, d.action).filter((hint) => !d.action.includes(hint.visualCue.replace(/[.\s]+$/, ''))).map((hint) => (
                        <p key={hint.term} className="sg-hint sg-lore-hint">Lore hint: {hint.term} looks like "{hint.visualCue}" (from the bible's glossary; it is not added to any prompt unless you add it).{' '}
                          <button type="button" className="sg-link" aria-label={`${s.label} add the look of ${hint.term} to the action`} onClick={() => setDraft(s.key, { action: `${d.action.trim()}${d.action.trim() ? ' ' : ''}${loreHintLine(hint)}` })}>Add it to the action</button></p>
                      ))}
                      <label className="sg-field sg-field--wide"><span className="sg-field__label">Action (what is seen in this shot)</span>
                        <textarea className="sg-input sg-textarea" rows={2} aria-label={`${s.label} action`} disabled={locked} value={d.action} onChange={(event) => setDraft(s.key, { action: event.target.value })} /></label>
                      <div className="sg-grid">
                        <label className="sg-field"><span className="sg-field__label">Key message</span>
                          <input className="sg-input" aria-label={`${s.label} key message`} disabled={locked} value={d.keyMessage} onChange={(event) => setDraft(s.key, { keyMessage: event.target.value })} /></label>
                        <label className="sg-field"><span className="sg-field__label">Camera angle (words)</span>
                          <input className="sg-input" aria-label={`${s.label} camera angle`} disabled={locked} value={d.cameraAngle} onChange={(event) => setDraft(s.key, { cameraAngle: event.target.value })} /></label>
                        <Choose label={`${s.label} shot type`} value={shown.shotType} options={SHOT_TYPE_PRESET_OPTIONS} disabled={locked} onChange={(value) => setDraft(s.key, { shotType: value })} />
                        <Choose label={`${s.label} lighting`} value={shown.lighting} options={LIGHTING_PRESET_OPTIONS} disabled={locked} onChange={(value) => setDraft(s.key, { lighting: value })} />
                        <Choose label={`${s.label} camera`} value={shown.camera} options={CAMERA_PRESET_OPTIONS} disabled={locked} onChange={(value) => setDraft(s.key, { camera: value })} />
                        <Choose label={`${s.label} lens`} value={shown.lens} options={LENS_PRESET_OPTIONS} disabled={locked} onChange={(value) => setDraft(s.key, { lens: value })} />
                        <label className="sg-field"><span className="sg-field__label">Yaw (−180 to 180)</span>
                          <input className="sg-input sg-num" type="number" min={-180} max={180} aria-label={`${s.label} yaw`} disabled={locked} value={d.yaw} onChange={(event) => setDraft(s.key, { yaw: Number(event.target.value) || 0 })} /></label>
                        <label className="sg-field"><span className="sg-field__label">Pitch (−60 to 60)</span>
                          <input className="sg-input sg-num" type="number" min={-60} max={60} aria-label={`${s.label} pitch`} disabled={locked} value={d.pitch} onChange={(event) => setDraft(s.key, { pitch: Number(event.target.value) || 0 })} /></label>
                        <Choose label={`${s.label} camera movement`} value={d.movement} options={CAMERA_MOVEMENT_PRESETS} disabled={locked} blank="none" onChange={(value) => setDraft(s.key, { movement: value || 'none' })} />
                        <label className="sg-field"><span className="sg-field__label">Motion (speed and feel)</span>
                          <input className="sg-input" aria-label={`${s.label} motion`} disabled={locked} value={d.motionPrompt} onChange={(event) => setDraft(s.key, { motionPrompt: event.target.value })} /></label>
                        {s.key.endsWith('.1') && (
                          <label className="sg-field sg-field--wide"><span className="sg-field__label">Music cue for the scene</span>
                            <select className="sg-input" aria-label={`${s.label} music style`} disabled={locked} value={musicStyleOfCue(library.music, d.music) ?? ''} onChange={(event) => setDraft(s.key, { music: cueAfterPicking(library.music, event.target.value, d.music) })}>
                              <option value="">Write my own</option>
                              {library.music.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}
                            </select>
                            <input className="sg-input" aria-label={`${s.label} music`} disabled={locked} value={d.music} onChange={(event) => setDraft(s.key, { music: event.target.value })} /></label>
                        )}
                        <label className="sg-field sg-field--wide"><span className="sg-field__label">Sounds and ambience</span>
                          <input className="sg-input" aria-label={`${s.label} sounds`} disabled={locked} value={d.sfx} onChange={(event) => setDraft(s.key, { sfx: event.target.value })} /></label>
                        <label className="sg-field sg-field--wide"><span className="sg-field__label">Leave out (things this picture must not show, comma separated; the app adds "Do not include: ...")</span>
                          <input className="sg-input" aria-label={`${s.label} leave out`} placeholder="text, a logo" disabled={locked} value={d.leaveOut ?? ''} onChange={(event) => setDraft(s.key, { leaveOut: event.target.value })} /></label>
                        <label className="sg-field"><span className="sg-field__label">Film look for this shot (optional)</span>
                          <input className="sg-input" aria-label={`${s.label} film look`} placeholder="off | flashback, or strength 90 | night" disabled={locked} value={d.filmLookOverride ?? ''} onChange={(event) => setDraft(s.key, { filmLookOverride: event.target.value })} /></label>
                        <label className="sg-field"><span className="sg-field__label">Transition out</span>
                          <select className="sg-input" aria-label={`${s.label} transition`} disabled={locked} value={d.transition} onChange={(event) => setDraft(s.key, { transition: event.target.value })}>
                            <option value="">None</option>
                            {TRANSITION_IDS.map((id) => <option key={id} value={id}>{id.toLowerCase().replace(/_/g, ' ')}</option>)}
                          </select></label>
                        <details className="sg-field sg-field--wide">
                          <summary className="sg-field__label">More choices for this shot (frame, weather, eyeline, lens numbers, sound, camera feel, continuity, persona, voice, transition length)</summary>
                          <div className="sg-grid">
                            <Choose label={`${s.label} composition`} value={d.composition ?? ''} options={FRAME_OPTIONS.composition} disabled={locked} blank="None" onChange={(value) => setDraft(s.key, { composition: value })} />
                            <Choose label={`${s.label} weather`} value={d.weather ?? ''} options={FRAME_OPTIONS.weather} disabled={locked} blank="None" onChange={(value) => setDraft(s.key, { weather: value })} />
                            <Choose label={`${s.label} eyeline`} value={d.eyeline ?? ''} options={FRAME_OPTIONS.eyeline} disabled={locked} blank="None" onChange={(value) => setDraft(s.key, { eyeline: value })} />
                            <Choose label={`${s.label} screen side`} value={d.screenSide ?? ''} options={FRAME_OPTIONS.screenSide} disabled={locked} blank="None" onChange={(value) => setDraft(s.key, { screenSide: value })} />
                            <label className="sg-field"><span className="sg-field__label">Focal length (mm, 8 to 800)</span>
                              <input className="sg-input" aria-label={`${s.label} focal length`} inputMode="decimal" placeholder="from the lens" disabled={locked} value={d.focalLength ?? ''} onChange={(event) => setDraft(s.key, { focalLength: event.target.value })} /></label>
                            <label className="sg-field"><span className="sg-field__label">Aperture (f-stop, 0.95 to 32)</span>
                              <input className="sg-input" aria-label={`${s.label} aperture`} inputMode="decimal" placeholder="e.g. 2.8" disabled={locked} value={d.aperture ?? ''} onChange={(event) => setDraft(s.key, { aperture: event.target.value })} /></label>
                            <label className="sg-field"><span className="sg-field__label">Focus distance (metres)</span>
                              <input className="sg-input" aria-label={`${s.label} focus distance`} inputMode="decimal" placeholder="e.g. 2" disabled={locked} value={d.focusDistance ?? ''} onChange={(event) => setDraft(s.key, { focusDistance: event.target.value })} /></label>
                            <Choose label={`${s.label} audio policy`} value={d.audioPolicy ?? ''} options={AUDIO_OPTIONS} disabled={locked} blank="Like the scene or film" onChange={(value) => setDraft(s.key, { audioPolicy: value })} />
                            <Choose label={`${s.label} second movement`} value={d.movement2 ?? ''} options={CAMERA_MOVEMENT_PRESETS.filter((o) => o.id !== 'none')} disabled={locked} blank="None" onChange={(value) => setDraft(s.key, { movement2: value })} />
                            <Choose label={`${s.label} focus`} value={d.focus ?? ''} options={feelOptions(FOCUS_OPTIONS)} disabled={locked} blank="Auto" onChange={(value) => setDraft(s.key, { focus: value })} />
                            <Choose label={`${s.label} camera stability`} value={d.stability ?? ''} options={feelOptions(STABILITY_OPTIONS)} disabled={locked} blank="Auto" onChange={(value) => setDraft(s.key, { stability: value })} />
                            <Choose label={`${s.label} camera pace`} value={d.pace ?? ''} options={feelOptions(PACE_OPTIONS)} disabled={locked} blank="Auto" onChange={(value) => setDraft(s.key, { pace: value })} />
                            <label className="sg-field"><span className="sg-field__label">Continuity context</span>
                              <select className="sg-input" aria-label={`${s.label} continuity`} disabled={locked} value={d.continuity ?? ''} onChange={(event) => setDraft(s.key, { continuity: event.target.value as ShotDraft['continuity'] })}>
                                <option value="">Auto</option><option value="on">Force On</option><option value="off">Force Off</option>
                              </select></label>
                            <Choose label={`${s.label} director persona`} value={d.persona ?? ''} options={PERSONA_OPTIONS} disabled={locked} blank="The project's" onChange={(value) => setDraft(s.key, { persona: value })} />
                            <label className="sg-field sg-field--wide"><span className="sg-field__label">Creative DNA for this shot (field: value, comma separated)</span>
                              <input className="sg-input" aria-label={`${s.label} creative dna`} placeholder="pacingMode: urgent, cameraBehavior: handheld" disabled={locked} value={d.dna ?? ''} onChange={(event) => setDraft(s.key, { dna: event.target.value })} /></label>
                            <label className="sg-field sg-field--wide"><span className="sg-field__label">Visual triggers (what the picture must show, comma separated)</span>
                              <input className="sg-input" aria-label={`${s.label} visual triggers`} disabled={locked} value={d.triggers ?? ''} onChange={(event) => setDraft(s.key, { triggers: event.target.value })} /></label>
                            {s.text && (
                              <label className="sg-field"><span className="sg-field__label">Who speaks this line</span>
                                <select className="sg-input" aria-label={`${s.label} voice source`} disabled={locked} value={d.voiceSource ?? ''} onChange={(event) => setDraft(s.key, { voiceSource: event.target.value as ShotDraft['voiceSource'] })}>
                                  <option value="">Follow the project</option><option value="auto">Auto</option><option value="model">The video model</option><option value="provider">A voice provider</option><option value="none">Nobody (silent)</option>
                                </select></label>
                            )}
                            {[...wardrobeOfScene(run, s.sceneIndex, shotCodes(run, s.sceneIndex, d)).values()].filter((who) => who.outfits.length).map((who) => {
                              const picks = parseOutfitPicks(d.outfits ?? '').picks;
                              const now = picks.find((p) => p.character.toLowerCase() === who.name.toLowerCase())?.outfit ?? '';
                              const change = (outfit: string) => setDraft(s.key, { outfits: formatOutfitPicks([...picks.filter((p) => p.character.toLowerCase() !== who.name.toLowerCase()), ...(outfit ? [{ character: who.name, outfit }] : [])]) });
                              return (
                                <label key={who.name} className="sg-field"><span className="sg-field__label">Outfit of {who.name}</span>
                                  <select className="sg-input" aria-label={`${s.label} outfit of ${who.name}`} disabled={locked} value={now} onChange={(event) => change(event.target.value)}>
                                    <option value="">Base look</option>
                                    {who.outfits.map((name) => <option key={name} value={name}>{name}</option>)}
                                  </select></label>
                              );
                            })}
                            <label className="sg-field"><span className="sg-field__label">Transition length (seconds)</span>
                              <input className="sg-input sg-num" type="number" min={0.2} max={5} step={0.1} placeholder="1" aria-label={`${s.label} transition length`} disabled={locked || !d.transition} value={d.transitionSeconds ?? ''} onChange={(event) => setDraft(s.key, { transitionSeconds: event.target.value })} /></label>
                          </div>
                        </details>
                      </div>
                    </div>
                  );
                })}
              </section>
            );
          })}
        </div>
        <aside className="sg-wizard__side">
          <BeatsCard run={run} />
          <section className="sg-card">
            <h3>Check</h3>
            {errors.length === 0 ? <p className="sg-hint">No errors.</p> : <ul className="sg-warnings sg-errors">{errors.slice(0, 30).map((issue, index) => <li key={index}>{issue.text}{fixButton(issue.text)}</li>)}</ul>}
            {errors.length > 30 && <p className="sg-hint">… and {errors.length - 30} more.</p>}
            {warnings.length > 0 && <ul className="sg-warnings">{warnings.slice(0, 25).map((issue, index) => <li key={index}>{issue.text}</li>)}</ul>}
            {warnings.length > 25 && <p className="sg-hint">… and {warnings.length - 25} more.</p>}
            <div className="sg-actions"><button type="button" className="app-button app-primary" disabled={locked || errors.length > 0} title={errors.length ? 'Fix the errors first' : ''} onClick={approve}>{locked ? 'Step 4 approved' : 'Approve the shots'}</button></div>
            <p className="sg-hint">Approving the shots approves step 4. The bible's registry and thumbnail row are filled from the script and the shots.</p>
          </section>
          <section className="sg-card">
            <div className="sg-editor__head"><h3>5_Shots.md</h3><div className="sg-actions">
              <button type="button" className="app-button app-secondary" onClick={() => { void copy(text); }}>Copy</button>
              <button type="button" className="app-button app-secondary" onClick={() => downloadText('5_Shots.md', text)}>Download</button></div></div>
            <pre className="sg-pre" aria-label="Shots text">{text.slice(0, 6000)}{text.length > 6000 ? '\n…' : ''}</pre>
          </section>
          <section className="sg-card">
            <div className="sg-editor__head"><h3>3_Production_Bible.md</h3><div className="sg-actions">
              <button type="button" className="app-button app-secondary" onClick={() => downloadText('3_Production_Bible.md', bibleTextOf(run))}>Download</button>
              <button type="button" className="app-button app-secondary" onClick={() => downloadText('4_Script.txt', pkg().script ?? '')}>Download 4_Script.txt</button></div></div>
            <p className="sg-hint">With the registry's first-appearance column and the thumbnail row filled in.</p>
          </section>
        </aside>
      </div>
    </>
  );
};

export default ShotsStep;
