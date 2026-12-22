/** Motion graphics (plan 103, ADD-04), a part of the Promo Templates page: a text, a talking video or a product photo becomes scenes that move. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import type { MediaItem } from '../types';
import { PriceLine } from '../components/PriceLine';
import { VoiceSourceSelect } from '../components/VoiceSourceSelect';
import { confirmAction } from '../services/appDialogs';
import { fetchEdgeVoices, type EdgeVoice } from '../services/voiceStudio';
import { pageVoiceReady } from '../services/pageVoiceSource';
import { loadPlainPictureModel, plainPictureModels, savePlainPictureModel } from '../services/plainPicture';
import { BeatList, emptyScene } from './BeatList';
import { fieldOf, filmProblems, newFilm, pictureKey, sceneLayers, sceneSeconds, scenesToDraw, scenesToSpeak } from './film';
import { MOTION_LOOKS, composeScene, lookOf } from './looks';
import { MOTION_LANGUAGES } from './motionLanguages';
import { changeScene, drawScenePicture, exportFilm, listFilms, makePlan, preparePicture, removeFilm, saveFilm, speakScene } from './motionApp';
import { MotionEditor } from './MotionEditor';
import { FilmCanvas } from './MotionPreview';
import { MotionStart } from './MotionStart';
import type { MotionFilm, MotionLookId, MotionScene } from './motionTypes';

const VOICE_KEY = 'motion_voice_v1';
const say = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const MotionWorkspace: React.FC<Pick<StudioToolProps, 'onAddGeneratedMedia' | 'onAddToTimeline'>> = ({ onAddGeneratedMedia, onAddToTimeline }) => {
  const [film, setFilm] = useState<MotionFilm>(newFilm);
  const [kept, setKept] = useState<MotionFilm[]>([]);
  const [past, setPast] = useState<MotionFilm[]>([]);
  const [compare, setCompare] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [changed, setChanged] = useState<{ sceneId: string; lines: string[] } | null>(null);
  const [modelId, setModelId] = useState(loadPlainPictureModel);
  const [voices, setVoices] = useState<EdgeVoice[]>([]);
  const [voiceNote, setVoiceNote] = useState('');
  const [voiceName, setVoiceName] = useState(() => { try { return localStorage.getItem(VOICE_KEY) ?? ''; } catch { return ''; } });
  const [made, setMade] = useState<{ path: string; item: MediaItem; where: string } | null>(null);
  const [, setVoiceTick] = useState(0);
  const current = useRef(film); current.current = film;
  const stop = useRef(false);
  const working = useRef(false);
  const job = useRef('');
  const lastEdit = useRef(0);
  const unsaved = useRef<MotionFilm | null>(null);

  const reload = useCallback(() => listFilms().then(setKept, (e: unknown) => setError(say(e))), []);
  const flush = useCallback(async () => { const next = unsaved.current; unsaved.current = null; if (next) try { await saveFilm(next); } catch (e) { setError(`The film is not saved: ${say(e)}`); } }, []);
  useEffect(() => { void reload(); return () => { stop.current = true; if (job.current) void window.electron?.promo?.cancel({ jobId: job.current }); void flush(); }; }, [reload, flush]);
  useEffect(() => { const timer = setTimeout(() => void flush(), 500); return () => clearTimeout(timer); }, [film, flush]);
  useEffect(() => { let alive = true; fetchEdgeVoices().then((all) => { if (alive) setVoices(all); }, (e: unknown) => { if (alive) setVoiceNote(say(e)); }); return () => { alive = false; }; }, []);
  const locale = MOTION_LANGUAGES.find((entry) => entry.name === film.language)?.locale ?? 'en-';
  const ofLanguage = useMemo(() => voices.filter((voice) => voice.locale.toLowerCase().startsWith(locale)), [voices, locale]);
  const voice = ofLanguage.find((entry) => entry.name === voiceName)?.name ?? ofLanguage[0]?.name ?? '';

  /** Every change goes through here: it is kept, saved, and can be undone. Changes typed one after the other are one step back. */
  const change = useCallback((next: (now: MotionFilm) => MotionFilm, step = true) => {
    const before = current.current;
    const after = { ...next(before), updatedAt: Date.now() };
    if (step && Date.now() - lastEdit.current > 900) setPast((all) => [...all.slice(-39), before]);
    if (step) lastEdit.current = Date.now();
    current.current = after;
    unsaved.current = after;
    setFilm(after);
    setMade(null);
  }, []);
  const openFilm = async (next: MotionFilm) => { await flush(); current.current = next; setFilm(next); setPast([]); setChanged(null); setCompare(null); setMade(null); setError(''); void reload(); };
  const undo = () => { const last = past[past.length - 1]; if (!last) return; setPast((all) => all.slice(0, -1)); setChanged(null); setMade(null); lastEdit.current = 0;
    // Pictures and voices that came since stay: undoing a colour must not lose what was paid for.
    const now = current.current; const back = { ...last, pictures: { ...last.pictures, ...now.pictures }, scenes: last.scenes.map((scene) => { const voiced = now.scenes.find((entry) => entry.id === scene.id)?.voice; return voiced && voiced.text === scene.beat.say.trim() ? { ...scene, voice: voiced } : scene; }), updatedAt: Date.now() };
    current.current = back; unsaved.current = back; setFilm(back); };

  const run = async (label: string, work: () => Promise<void>) => {
    if (working.current) return;
    working.current = true; stop.current = false; setBusy(label); setError('');
    try { await work(); } catch (e) { setError(say(e)); } finally { working.current = false; setBusy(''); }
  };
  /** Work that comes back later must land in the film it was started for. */
  const forFilm = (id: string, next: (now: MotionFilm) => MotionFilm) => { if (current.current.id === id) change(next, false); };

  const plan = (size: { count: number; seconds: number }) => run('Planning the beats…', async () => {
    const asked = current.current;
    const done = await makePlan(asked, size);
    forFilm(asked.id, (now) => ({ ...now, name: now.name || done.title, scenes: done.scenes, approved: false }));
  });
  const draw = (scenes: MotionScene[], look: MotionLookId = film.look) => run('Drawing…', async () => {
    const id = film.id;
    const failed: string[] = [];
    for (const [i, scene] of scenes.entries()) {
      if (stop.current) break;
      setBusy(scenes.length > 1 ? `Drawing picture ${i + 1} of ${scenes.length}…` : 'Drawing the picture…');
      try { const picture = await drawScenePicture(current.current, scene, look, model.id); forFilm(id, (now) => ({ ...now, pictures: { ...now.pictures, [`${scene.id}:${look}`]: picture }, scenes: now.scenes.map((entry) => (entry.id === scene.id && entry.layers ? { ...entry, layers: withPicture(now, entry, fieldOf(`${scene.id}:${look}`)) } : entry)) })); } catch (e) { failed.push(say(e)); }
    }
    if (failed.length) throw new Error(failed.length === 1 ? failed[0] : `${failed.length} pictures could not be drawn: ${failed[0]}`);
  });
  const drawLooks = (scene: MotionScene) => run('Drawing…', async () => {
    const id = film.id;
    const missing = looksToDraw(current.current, scene);
    for (const [i, look] of missing.entries()) {
      if (stop.current) break;
      setBusy(`Drawing look ${i + 1} of ${missing.length}…`);
      const picture = await drawScenePicture(current.current, scene, look.id, model.id);
      forFilm(id, (now) => ({ ...now, pictures: { ...now.pictures, [`${scene.id}:${look.id}`]: picture } }));
    }
  });
  const speak = () => run('Recording the voice…', async () => {
    const id = film.id;
    const scenes = scenesToSpeak(current.current);
    for (const [i, scene] of scenes.entries()) {
      if (stop.current) break;
      setBusy(`Recording the voice, ${i + 1} of ${scenes.length}…`);
      const spoken = await speakScene(scene, voice);
      forFilm(id, (now) => ({ ...now, scenes: now.scenes.map((entry) => (entry.id === scene.id ? { ...entry, voice: spoken } : entry)) }));
    }
  });
  const newVoice = () => change((now) => ({ ...now, scenes: now.scenes.map((scene) => ({ ...scene, voice: undefined })) }));
  const byWords = async (scene: MotionScene, request: string): Promise<boolean> => {
    let done = false;
    await run('Changing the scene…', async () => {
      const id = film.id;
      const layers = sceneLayers(film, scene);
      const fields = Object.keys(film.pictures).map((key) => ({ id: fieldOf(key), kind: 'image' as const, label: 'Picture' })).filter((field) => field.id === fieldOf('product') || JSON.stringify(layers).includes(`{{${field.id}}}`));
      const answer = await changeScene({ seconds: sceneSeconds(scene), background: scene.background ?? lookOf(film.look).background, layers }, { aspect: film.aspect, fields, fixedSeconds: Boolean(film.talk || (scene.voice && scene.voice.text === scene.beat.say.trim())) }, request);
      if (current.current.id !== id) return;
      lastEdit.current = 0;
      change((now) => ({ ...now, scenes: now.scenes.map((entry) => (entry.id === scene.id ? { ...entry, layers: answer.scene.layers, background: answer.scene.background, seconds: answer.scene.seconds } : entry)) }));
      lastEdit.current = 0;
      setChanged({ sceneId: scene.id, lines: answer.changed });
      done = true;
    });
    return done;
  };
  const chooseLook = async (look: MotionLookId) => {
    if (look === film.look) { setCompare(null); return; }
    const byHand = film.scenes.filter((scene) => scene.layers).length;
    if (byHand && !(await confirmAction(`${byHand} ${byHand === 1 ? 'scene was' : 'scenes were'} changed by hand. The new look draws ${byHand === 1 ? 'it' : 'them'} again from the beat list. You can undo this.`, { title: 'Change the look?', confirmLabel: 'Change the look' }))) return;
    lastEdit.current = 0;
    change((now) => ({ ...now, look, scenes: now.scenes.map((scene) => ({ ...scene, layers: undefined, background: undefined })) }));
    setChanged(null); setCompare(null);
  };
  const makeVideo = () => run('Choose where to save the video… (a window may be open behind this one)', async () => {
    job.current = `motion-${Date.now()}`;
    const asked = film;
    try {
      const done = await exportFilm(asked, job.current, (fraction) => setBusy(`Making the video… ${Math.round(fraction * 100)}%`));
      if (done && current.current.id === asked.id) setMade({ ...done, where: '' });
    } finally { job.current = ''; }
  });

  const models = plainPictureModels();
  const model = models.find((entry) => entry.id === modelId) ?? models[0];
  const problems = useMemo(() => (film.approved ? filmProblems(film) : []), [film]);
  const toDraw = scenesToDraw(film);
  const toSpeak = scenesToSpeak(film);
  const priceOf = (count: number) => ('free' in model.price ? model.price : ({ ...model.price, units: count } as typeof model.price));
  const spoken = film.scenes.filter((scene) => scene.voice).length;
  const compared = compare ? film.scenes.find((scene) => scene.id === compare) ?? null : null;
  const pictureSelect = <label className="flex flex-col gap-1 text-xs text-fg-muted">Picture model<select className="app-select" value={model.id} onChange={(e) => { setModelId(e.target.value); savePlainPictureModel(e.target.value); }}>{models.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select></label>;

  return (
    <div className="flex flex-col gap-3 pb-24" data-testid="motion-graphics">
      {film.scenes.length > 0 && (
        <header className="flex flex-wrap items-center gap-2">
          <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy)} onClick={() => void openFilm(newFilm())}>&larr; All films</button>
          <input className="app-input min-w-0 max-w-xs flex-1" value={film.name} aria-label="Name of the film" placeholder="Name of the film" onChange={(e) => change((now) => ({ ...now, name: e.target.value }))} />
          <span className="flex-1" />
          {film.approved && !compared && <>
            <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy)} onClick={() => change((now) => ({ ...now, approved: false }))}>Beat list</button>
            <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy)} onClick={() => setCompare((film.scenes.find((scene) => scene.beat.show === 'picture') ?? film.scenes[0]).id)}>Compare looks</button>
            <button type="button" className="app-button app-primary text-xs" disabled={Boolean(busy) || problems.length > 0} onClick={() => void makeVideo()}>Make the video</button>
          </>}
        </header>
      )}
      {busy && <div className="flex items-center gap-3 rounded-md border border-line bg-card p-2 text-xs text-fg" role="status"><span className="flex-1">{busy}</span>{(job.current || /Drawing|Recording/.test(busy)) && <button type="button" className="app-button app-secondary text-xs" onClick={() => { stop.current = true; if (job.current) void window.electron?.promo?.cancel({ jobId: job.current }); }}>Stop</button>}</div>}
      {error && <p className="rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-fg" role="alert">{error}</p>}
      {made && <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-card p-2 text-xs text-fg" data-testid="motion-made"><span className="min-w-0 flex-1 break-all">Saved to {made.path}</span>{made.where ? <span>{made.where}</span> : <><button type="button" className="app-button app-secondary text-xs" onClick={() => { onAddGeneratedMedia(made.item); setMade({ ...made, where: 'In the Media Bin' }); }}>Add to Media Bin</button>{onAddToTimeline && <button type="button" className="app-button app-primary text-xs" onClick={() => { onAddToTimeline(made.item); setMade({ ...made, where: 'On the timeline' }); }}>Add to timeline</button>}</>}</div>}

      {film.scenes.length === 0 ? (
        <MotionStart film={film} kept={kept} busy={busy} onChange={(patch) => change((now) => ({ ...now, ...patch }), false)} onPlan={(size) => void plan(size)} run={run} onOpen={(entry) => void openFilm(entry)}
          onEmpty={() => change((now) => ({ ...now, approved: true, scenes: [emptyScene()] }))}
          onRemove={(entry) => void confirmAction(`"${entry.name || 'Film without a name'}" will be deleted with its pictures and voice. This cannot be undone.`, { title: 'Delete this film?', confirmLabel: 'Delete', danger: true }).then(async (yes) => { if (yes) { if (unsaved.current?.id === entry.id) unsaved.current = null; await removeFilm(entry.id); await reload(); } }).catch((e: unknown) => setError(say(e)))} />
      ) : !film.approved ? (
        <BeatList film={film} busy={Boolean(busy)} onScenes={(scenes) => change((now) => ({ ...now, scenes }))} onBack={() => void openFilm(newFilm())}
          onApprove={() => { change((now) => ({ ...now, approved: true })); if (!film.scenes.some((scene) => Object.keys(film.pictures).some((key) => key.startsWith(scene.id)))) setCompare((film.scenes.find((scene) => scene.beat.show === 'picture') ?? film.scenes[0]).id); }} />
      ) : compared ? (
        <section className="flex flex-col gap-3" aria-label="Compare looks" data-testid="motion-looks">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1"><h2 className="text-sm font-semibold text-fg">One beat in four looks</h2><p className="text-xs text-fg-muted">Choose the look of the whole film. The rest is made after that.</p></div>
            <label className="flex flex-col gap-1 text-xs text-fg-muted">Beat<select className="app-select max-w-xs" value={compared.id} onChange={(e) => setCompare(e.target.value)}>{film.scenes.map((scene, i) => <option key={scene.id} value={scene.id}>{i + 1}. {scene.beat.heading.slice(0, 50) || 'Scene'}</option>)}</select></label>
            {compared.beat.show === 'picture' && !['own', 'product'].includes(pictureKey(film, compared).split(':').pop() ?? '') && <>{pictureSelect}<div className="flex flex-col gap-1"><button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy) || !compared.beat.picture.trim()} onClick={() => void drawLooks(compared)}>{looksToDraw(film, compared).length < MOTION_LOOKS.length || !Object.keys(film.pictures).some((key) => key.startsWith(compared.id)) ? 'Draw its picture in each look' : 'Draw all four again'}</button><PriceLine ask={priceOf(looksToDraw(film, compared).length)} /></div></>}
            <button type="button" className="app-button app-secondary text-xs" onClick={() => setCompare(null)}>Keep {lookOf(film.look).name}</button>
          </div>
          <LookGrid film={film} scene={compared} onChoose={(look) => void chooseLook(look)} />
        </section>
      ) : (
        <MotionEditor key={film.id} film={film} busy={busy} changed={changed} canUndo={past.length > 0} onUndo={undo} onFilm={(next) => change(next)} onLook={(look) => void chooseLook(look)} onWords={byWords} onDraw={(scene) => void draw([scene])}
          onOwnPicture={(scene, file) => void run('Preparing the picture…', async () => { const id = film.id; const url = URL.createObjectURL(file); try { const picture = await preparePicture(url, file.name); forFilm(id, (now) => ({ ...now, pictures: { ...now.pictures, [`${scene.id}:own`]: picture }, scenes: now.scenes.map((entry) => (entry.id === scene.id && entry.layers ? { ...entry, layers: withPicture(now, entry, fieldOf(`${scene.id}:own`)) } : entry)) })); } finally { URL.revokeObjectURL(url); } })}
          extra={<>
            {problems.length > 0 && <section className="rounded-md border border-warn/40 bg-warn/10 p-3 text-xs text-fg" role="alert"><strong>Before the video can be made</strong><ul className="list-disc pl-4">{problems.map((line) => <li key={line}>{line}</li>)}</ul></section>}
            {toDraw.length > 0 && <section className="app-panel flex flex-col gap-2 p-3">{pictureSelect}<button type="button" className="app-button app-primary text-xs" disabled={Boolean(busy)} onClick={() => void draw(toDraw)}>Draw {toDraw.length} {toDraw.length === 1 ? 'picture' : 'pictures'}</button><PriceLine ask={priceOf(toDraw.length)} /></section>}
            <section className="app-panel flex flex-col gap-2 p-3 text-xs text-fg-muted" aria-label="Voice">
              <h3 className="text-sm font-semibold text-fg">Voice</h3>
              {film.talk ? <p>The voice of {film.talk.name}.</p> : <>
                <VoiceSourceSelect onChange={() => { newVoice(); setVoiceTick((n) => n + 1); }} testId="motion-voice-source" />
                <label className="flex flex-col gap-1">Voice<select className="app-select" value={voice} disabled={!ofLanguage.length} onChange={(e) => { setVoiceName(e.target.value); try { localStorage.setItem(VOICE_KEY, e.target.value); } catch { /* not remembered */ } if (spoken) newVoice(); }}>{ofLanguage.map((entry) => <option key={entry.name} value={entry.name}>{entry.friendlyName || entry.name}</option>)}</select></label>
                {voiceNote && <p>{voiceNote}</p>}
                <button type="button" className="app-button app-secondary text-xs" disabled={Boolean(busy) || !toSpeak.length || !pageVoiceReady(voice)} onClick={() => void speak()}>{toSpeak.length ? `Record ${toSpeak.length} ${toSpeak.length === 1 ? 'scene' : 'scenes'}` : spoken ? 'All scenes are spoken' : 'Nothing to say yet'}</button>
              </>}
              <label className="flex items-center gap-2"><input type="checkbox" checked={film.captions} onChange={(e) => change((now) => ({ ...now, captions: e.target.checked }))} />Captions of what is said</label>
            </section>
          </>} />
      )}
    </div>
  );
};

/** The looks a scene has no picture for; when it has them all, all four are drawn again. */
const looksToDraw = (film: MotionFilm, scene: MotionScene) => { const missing = MOTION_LOOKS.filter((look) => !film.pictures[`${scene.id}:${look.id}`]); return missing.length ? missing : MOTION_LOOKS; };

/** A scene changed by hand keeps its layers; only the picture inside is exchanged. */
const withPicture = (film: MotionFilm, scene: MotionScene, field: string) => (scene.layers ?? []).map((layer) => {
  if (layer.id !== 'picture') return layer;
  return layer.kind === 'image' ? { ...layer, src: `{{${field}}}` } : composeScene(scene, lookOf(film.look), film.aspect, field).find((entry) => entry.id === 'picture') ?? layer;
});

const LookGrid: React.FC<{ film: MotionFilm; scene: MotionScene; onChoose: (look: MotionLookId) => void }> = ({ film, scene, onChoose }) => {
  const scenes = useMemo(() => [{ ...scene, layers: undefined, background: undefined }], [scene]);
  const seconds = sceneSeconds(scene);
  const [t, setT] = useState(0);
  // The four pictures move together, so the way they move can be compared too.
  useEffect(() => { let raf = 0; const from = performance.now(); const tick = (now: number) => { setT(((now - from) / 1000) % (seconds + 0.8)); raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf); }, [seconds]);
  return (
    <div className={`grid gap-3 ${film.aspect === '16:9' ? 'sm:grid-cols-2' : 'grid-cols-2 xl:grid-cols-4'}`}>
      {MOTION_LOOKS.map((look) => (
        <article key={look.id} className="app-panel flex flex-col items-center gap-2 p-3" aria-label={look.name}>
          <FilmCanvas film={film} scenes={scenes} look={look.id} t={Math.min(t, seconds - 0.4)} width={film.aspect === '16:9' ? 420 : 200} label={`The beat in the look ${look.name}`} />
          <div className="flex w-full items-center gap-2"><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-fg">{look.name}</h3><p className="text-xs text-fg-muted">{look.bestFor}</p></div><button type="button" className="app-button app-primary text-xs" onClick={() => onChoose(look.id)}>Use this look</button></div>
        </article>
      ))}
    </div>
  );
};

export default MotionWorkspace;
