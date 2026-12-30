import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { takeSpend } from '../services/spendGuard';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import type { MediaItem } from '../types';
import { routesFor } from '../services/bulkQueueRoutes';
import { subscribeCustomEndpoints } from '../services/customEndpoints';
import { endpointPickerSignature } from '../services/endpointPages';
import { fetchEdgeVoices, type EdgeVoice } from '../services/voiceStudio';
import { VoiceSourceSelect } from '../components/VoiceSourceSelect';
import { pageVoiceReady, pageVoiceSettings } from '../services/pageVoiceSource';
import { CAPTION_STYLES } from '../captionStyles/captionStyles';
import { REEL_LANGUAGES, getReelLanguage, type ReelLanguageId } from '../reel/reelTypes';
import { reelMediaItem, voiceLines } from '../reel/reelSession';
import type { ReelVoiceTrack } from '../reel/reelVoice';
import { createExplainerComposer, explainerSeconds, EXPLAINER_SIZES, pictureKey, type ExplainerAspect } from './compose';
import type { DrawSpeed, Pixels } from './drawOn';
import { buildTopicScriptPrompt, cleanScriptReply, scriptProblem } from './explainerScript';
import { costNote, makePictures, makePlan, pictureTally, picturesToMake, planScript, sceneLines, voiceMatchesScript, type PictureResults, type PlannedScript } from './explainerSession';
import { EXPLAINER_STYLES, getExplainerStyle } from './styles';
import { clipFile, draftHasWork, draftName, newDraftId, pictureFile, videoFile, type DraftSummary, type ExplainerDraft } from './explainerDraft';
import { isPureWhiteBackground, lastFrameOf } from './clipFrame';
import { blockedAdvice, clipCostNote, clipTally, clipsToMake, getStickmanStyle, makeClips, stickmanProblems, STICKMAN_STYLES, type ClipResults } from './stickman';
import { StickmanClipsCard, StickmanScenes } from './StickmanPanels';
import { carryUnchanged, lossQuestion, paidWork, type PaidWork } from './keepPaid';
import { confirmAction } from '../services/appDialogs';

const askText = async (prompt: string) => {
  await takeSpend('gemini');
  return (await import('../services/geminiService')).generateTextWithGemini3Pro(prompt);
};
const readBytes = async (url: string): Promise<Uint8Array> => new Uint8Array(await (await fetch(url)).arrayBuffer());
const WORKING_EDGE = 900;
const AUTOSAVE_MS = 1500;

/** The bytes and the type of what an address holds (a voice clip, to be kept). */
const readClip = async (url: string): Promise<{ bytes: Uint8Array; mime: string }> => {
  const blob = await (await fetch(url)).blob();
  return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: blob.type || 'audio/mpeg' };
};

/** A picture's bytes as pixels (at most 900 px along the long edge), for the preview. */
const decodePixels = (bytes: Uint8Array): Promise<Pixels> => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart]));
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(url);
    const scale = Math.min(1, WORKING_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    resolve({ width: canvas.width, height: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data });
  };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That picture could not be read.')); };
  image.src = url;
});

const SPEEDS: Array<{ id: DrawSpeed; label: string }> = [{ id: 'slow', label: 'Slow' }, { id: 'normal', label: 'Normal' }, { id: 'fast', label: 'Fast' }];
const PREVIEW_WIDTH: Record<ExplainerAspect, number> = { '9:16': 270, '16:9': 480 };

const Card: React.FC<{ title: string; children: React.ReactNode; testId?: string }> = ({ title, children, testId }) => (
  <section className="flex flex-col gap-2 rounded-md border border-fg/10 bg-card p-3" data-testid={testId}>
    <h3 className="text-sm font-semibold text-fg">{title}</h3>
    {children}
  </section>
);

const ExplainerWorkspace: React.FC<StudioToolProps> = ({ onAddGeneratedMedia }) => {
  const [kind, setKind] = useState<'whiteboard' | 'stickman'>('whiteboard');
  const [mode, setMode] = useState<'topic' | 'script'>('topic');
  const [topic, setTopic] = useState('');
  const [topicScenes, setTopicScenes] = useState(5);
  const [script, setScript] = useState('');
  const [language, setLanguage] = useState<ReelLanguageId>('en');
  const [styleId, setStyleId] = useState(EXPLAINER_STYLES[0].id);
  const [aspect, setAspect] = useState<ExplainerAspect>('16:9');
  const [speed, setSpeed] = useState<DrawSpeed>('normal');
  const [sceneCount, setSceneCount] = useState(0);
  const [voices, setVoices] = useState<EdgeVoice[]>([]);
  const [voiceName, setVoiceName] = useState('');
  // The narration is the free Edge voice or the user's voice endpoint (APP-463); the page redraws when that choice changes.
  const [, bumpVoiceSource] = useState(0);
  const voiceReady = pageVoiceReady(voiceName);
  const [voiceNote, setVoiceNote] = useState('');
  const [captionsOn, setCaptionsOn] = useState(true);
  const [captionStyleId, setCaptionStyleId] = useState(EXPLAINER_STYLES[0].captionStyleId);
  // The picture and clip models include the user's endpoints, so the lists are made again when an endpoint is added or removed (APP-463).
  const endpointSignature = useSyncExternalStore(subscribeCustomEndpoints, endpointPickerSignature, endpointPickerSignature);
  const routes = useMemo(() => routesFor('image'), [endpointSignature]);
  const [routeId, setRouteId] = useState(routes[0]?.id ?? '');
  const videoRoutes = useMemo(() => routesFor('video'), [endpointSignature]);
  const [videoRouteId, setVideoRouteId] = useState(videoRoutes[0]?.id ?? '');
  const [keepFigure, setKeepFigure] = useState(true);
  const [clipResults, setClipResults] = useState<ClipResults>({});
  const [clipWorking, setClipWorking] = useState<Record<string, boolean>>({});

  const [planned, setPlanned] = useState<PlannedScript | null>(null);
  const [plannedFrom, setPlannedFrom] = useState('');
  const [track, setTrack] = useState<(ReelVoiceTrack & { items: MediaItem[] }) | null>(null);
  const [results, setResults] = useState<PictureResults>({});
  const [working, setWorking] = useState<Record<string, boolean>>({});
  const [pixels, setPixels] = useState<Record<string, Pixels>>({});
  const [busy, setBusy] = useState<null | 'script' | 'plan' | 'voice' | 'pictures' | 'clips' | 'render'>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ path: string; seconds: number; added: boolean; note: string } | null>(null);
  const [notice, setNotice] = useState('');
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [draftId, setDraftId] = useState('');
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [savedAt, setSavedAt] = useState(0);
  const [saveNote, setSaveNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState('');
  const draftIdRef = useRef('');
  /** What is already on disk for the open draft, so a save sends only what is new: the picture bytes and the voice track last saved. */
  const savedRef = useRef<{ pictures: Map<string, Uint8Array>; clips: Map<string, Uint8Array>; track: unknown; sig: string }>({ pictures: new Map(), clips: new Map(), track: null, sig: '' });
  const clipDataRef = useRef<{ track: unknown; clips: Array<{ bytes: Uint8Array; mime: string }> }>({ track: null, clips: [] });
  const keepCaptionRef = useRef(false);
  const stopRef = useRef({ aborted: false });
  const jobRef = useRef('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const style = getExplainerStyle(styleId);
  const stickStyle = getStickmanStyle(STICKMAN_STYLES[0].id);
  const stickman = kind === 'stickman';
  const lookCaptionId = stickman ? stickStyle.captionStyleId : style.captionStyleId;
  const route = routes.find((entry) => entry.id === routeId);
  const routeProblem = route ? route.unavailableReason() : 'There is no image model to use.';
  const languageName = getReelLanguage(language).name;
  const plan = useMemo(() => (planned ? makePlan(planned, track) : null), [planned, track]);
  const tally = useMemo(() => (plan ? pictureTally(plan, results) : { total: 0, done: 0, failed: 0, missing: 0 }), [plan, results]);
  const seconds = plan ? explainerSeconds(plan) : 0;
  const videoRoute = videoRoutes.find((entry) => entry.id === videoRouteId);
  const videoRouteProblem = videoRoute ? videoRoute.unavailableReason() : 'There is no video model to use.';
  const canChain = Boolean(videoRoute?.takesStartImage?.());
  const chained = canChain && keepFigure;
  const clipRequests = useMemo(() => (plan && videoRoute ? clipsToMake(plan, stickStyle, aspect, videoRoute.durations(), seconds) : []), [plan, videoRoute, stickStyle, aspect, seconds]);
  const clipCount = useMemo(() => clipTally(clipRequests, clipResults), [clipRequests, clipResults]);
  const clipPlanProblems = useMemo(() => (plan ? stickmanProblems(plan) : []), [plan]);
  const languageVoices = useMemo(() => voices.filter((voice) => voice.locale.toLowerCase().startsWith(`${language}-`)), [voices, language]);
  const stale = Boolean(planned) && plannedFrom !== script;

  useEffect(() => {
    let alive = true;
    fetchEdgeVoices().then((all) => { if (alive) { setVoices(all); setVoiceNote(''); } }).catch((e: unknown) => { if (alive) setVoiceNote(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (languageVoices.length && !languageVoices.some((voice) => voice.name === voiceName)) setVoiceName((languageVoices.find((voice) => voice.gender === 'Female') ?? languageVoices[0]).name);
  }, [languageVoices, voiceName]);
  useEffect(() => { if (keepCaptionRef.current) { keepCaptionRef.current = false; return; } setCaptionStyleId(lookCaptionId); }, [lookCaptionId]);
  // The pictures are drawn in the style's words (white board or chalk): another style needs new ones.
  const chooseStyle = async (id: string) => {
    if (id === styleId) return;
    const drawn = paidWork(results, {}, false);
    const question = lossQuestion(drawn);
    if (question && !(await mayDiscard(drawn, 'Change the style?'))) return;
    setStyleId(id); setResult(null);
    if (Object.keys(results).length) { setResults({}); setPixels({}); setNotice('The pictures were drawn for the other style, so they were cleared. Make them again for this one.'); }
  };
  useEffect(() => () => { stopRef.current.aborted = true; if (jobRef.current) { void window.electron?.explainer?.cancel({ jobId: jobRef.current }); void window.electron?.stickman?.cancel({ jobId: jobRef.current }); } }, []);

  // A made picture is decoded once for the preview.
  useEffect(() => {
    let alive = true;
    for (const [key, entry] of Object.entries(results)) {
      if (entry.state !== 'done' || pixels[key]) continue;
      decodePixels(entry.bytes).then((decoded) => { if (alive) setPixels((all) => ({ ...all, [key]: decoded })); }).catch(() => undefined);
    }
    return () => { alive = false; };
  }, [results, pixels]);

  const composer = useMemo(() => {
    if (!plan || plan.length === 0) return null;
    const { width, height } = EXPLAINER_SIZES[aspect];
    const scale = PREVIEW_WIDTH[aspect] / width;
    return createExplainerComposer({ plan, style, aspect, width: Math.round(width * scale), height: Math.round(height * scale), pictures: pixels, speed, makeCanvas: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; } });
  }, [plan, style, aspect, pixels, speed]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && composer) composer.drawFrame(ctx, t);
  }, [composer, t]);
  useEffect(() => { setT((value) => Math.min(value, Math.max(0, seconds))); }, [seconds]);
  useEffect(() => {
    if (!playing || !composer) return undefined;
    let raf = 0; let last = performance.now();
    const tick = (now: number) => { const dt = (now - last) / 1000; last = now; setT((value) => { const next = value + dt; if (next >= seconds) { setPlaying(false); return 0; } return next; }); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, composer, seconds]);

  const bridge = typeof window !== 'undefined' ? window.electron?.explainerDrafts : undefined;
  const refreshDrafts = async () => { const listed = await bridge?.list().catch(() => null); if (listed?.ok && listed.drafts) setDrafts(listed.drafts); };
  useEffect(() => { void refreshDrafts(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** The page as a draft, with the picture and voice bytes that are not on disk yet. */
  const collectDraft = async (): Promise<{ draft: ExplainerDraft; files: Record<string, Uint8Array>; sig: string }> => {
    const settings = { kind, mode, topic, topicScenes, script, language, styleId, aspect, speed, sceneCount, voiceName, captionsOn, captionStyleId, routeId, videoRouteId, keepFigure };
    const pictures: Record<string, string> = {}; const failed: Record<string, string> = {}; const files: Record<string, Uint8Array> = {};
    for (const [key, entry] of Object.entries(results)) {
      if (entry.state === 'done') { pictures[key] = pictureFile(key); if (savedRef.current.pictures.get(key) !== entry.bytes) files[pictureFile(key)] = entry.bytes; } else failed[key] = entry.error;
    }
    const clips: Record<string, string> = {}; const clipsFailed: Record<string, string> = {};
    for (const [scene, entry] of Object.entries(clipResults)) {
      if (entry.state === 'done') { clips[scene] = videoFile(scene); if (savedRef.current.clips.get(scene) !== entry.bytes) files[videoFile(scene)] = entry.bytes; } else clipsFailed[scene] = entry.error;
    }
    let savedTrack: ExplainerDraft['track'] = null;
    if (track && planned && track.clips.length === planned.scenes.length) {
      if (clipDataRef.current.track !== track) clipDataRef.current = { track, clips: await Promise.all(track.clips.map((clip) => readClip(clip.url))) };
      savedTrack = { clips: track.clips.map((clip, i) => ({ index: i, url: '', offset: clip.offset, duration: clip.duration, timing: clip.timing })), words: track.words, lines: track.lines, totalSeconds: track.totalSeconds, clipMimes: clipDataRef.current.clips.map((clip) => clip.mime) };
      if (savedRef.current.track !== track) clipDataRef.current.clips.forEach((clip, i) => { files[clipFile(i)] = clip.bytes; });
    }
    const id = draftIdRef.current || newDraftId();
    const draft: ExplainerDraft = { version: 1, id, name: draftName(settings), savedAt: 0, settings, planned, plannedFrom, track: savedTrack, pictures, failed, clips, clipsFailed };
    const sig = JSON.stringify({ ...draft, id: '' }) + Object.keys(pictures).map((key) => `${key}:${(results[key] as { bytes: Uint8Array }).bytes.length}`).join(',') + Object.keys(clips).map((scene) => `v${scene}:${(clipResults[scene] as { bytes: Uint8Array }).bytes.length}`).join(',');
    return { draft, files, sig };
  };

  const saveNow = async () => {
    if (!bridge || !draftHasWork({ topic, script }, planned)) return;
    try {
      const { draft, files, sig } = await collectDraft();
      if (sig === savedRef.current.sig && draftIdRef.current === draft.id) return;
      const saved = await bridge.save({ draft, files });
      if (!saved.ok) { setSaveNote(saved.error || 'The work could not be saved.'); return; }
      draftIdRef.current = draft.id; setDraftId(draft.id); setSavedAt(saved.savedAt ?? Date.now()); setSaveNote('');
      savedRef.current = { pictures: new Map(Object.entries(results).filter(([, entry]) => entry.state === 'done').map(([key, entry]) => [key, (entry as { bytes: Uint8Array }).bytes])), clips: new Map(Object.entries(clipResults).filter(([, entry]) => entry.state === 'done').map(([scene, entry]) => [scene, (entry as { bytes: Uint8Array }).bytes])), track, sig };
      void refreshDrafts();
    } catch (e) { setSaveNote(e instanceof Error ? e.message : String(e)); }
  };
  // The work is kept as it changes: a moment after the last change, not on every keystroke.
  useEffect(() => {
    if (!bridge) return undefined;
    const timer = window.setTimeout(() => { void saveNow(); }, AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const startNew = () => {
    draftIdRef.current = ''; setDraftId(''); setSavedAt(0); setSaveNote(''); setConfirmDelete('');
    savedRef.current = { pictures: new Map(), clips: new Map(), track: null, sig: '' }; clipDataRef.current = { track: null, clips: [] };
    setMode('topic'); setTopic(''); setScript(''); setPlanned(null); setPlannedFrom(''); setSceneCount(0); resetWork(); setError('');
  };

  const openDraft = async (id: string) => {
    if (!bridge) return;
    setError(''); setConfirmDelete('');
    const loaded = await bridge.read({ id });
    if (!loaded.ok || !loaded.draft || !loaded.files) { setError(loaded.error || 'That saved work could not be opened.'); void refreshDrafts(); return; }
    const { draft, files } = loaded;
    const settings = draft.settings;
    if ((settings.kind === 'stickman' ? stickStyle.captionStyleId : getExplainerStyle(settings.styleId).captionStyleId) !== lookCaptionId) keepCaptionRef.current = true;
    setKind(settings.kind);
    setMode(settings.mode); setTopic(settings.topic); setTopicScenes(settings.topicScenes); setScript(settings.script); setLanguage(settings.language as ReelLanguageId);
    setStyleId(settings.styleId); setAspect(settings.aspect); setSpeed(settings.speed); setSceneCount(settings.sceneCount); setVoiceName(settings.voiceName);
    setCaptionsOn(settings.captionsOn); setCaptionStyleId(settings.captionStyleId);
    if (settings.routeId && routes.some((entry) => entry.id === settings.routeId)) setRouteId(settings.routeId);
    if (settings.videoRouteId && videoRoutes.some((entry) => entry.id === settings.videoRouteId)) setVideoRouteId(settings.videoRouteId);
    setKeepFigure(settings.keepFigure !== false);
    setPlanned(draft.planned); setPlannedFrom(draft.plannedFrom);
    const restored: PictureResults = {};
    for (const [key, file] of Object.entries(draft.pictures)) if (files[file]) restored[key] = { state: 'done', bytes: new Uint8Array(files[file]) };
    for (const [key, message] of Object.entries(draft.failed)) restored[key] = { state: 'failed', error: message };
    const restoredClips: ClipResults = {};
    for (const [scene, file] of Object.entries(draft.clips)) if (files[file]) restoredClips[scene] = { state: 'done', bytes: new Uint8Array(files[file]) };
    for (const [scene, message] of Object.entries(draft.clipsFailed)) restoredClips[scene] = { state: 'failed', error: message };
    setResults(restored); setClipResults(restoredClips); setClipWorking({}); setPixels({}); setWorking({}); setResult(null); setT(0); setPlaying(false); setNotice('');
    let restoredTrack: (ReelVoiceTrack & { items: MediaItem[] }) | null = null;
    if (draft.track) {
      const saved = draft.track;
      const clips = saved.clips.map((clip, i) => ({ ...clip, url: URL.createObjectURL(new Blob([new Uint8Array(files[clipFile(i)]) as BlobPart], { type: saved.clipMimes[i] })) }));
      restoredTrack = { clips, words: saved.words as ReelVoiceTrack['words'], lines: saved.lines as ReelVoiceTrack['lines'], totalSeconds: saved.totalSeconds, items: [] };
    }
    setTrack(restoredTrack);
    draftIdRef.current = draft.id; setDraftId(draft.id); setSavedAt(0);
    // What is on disk now is what was just read, so the next save sends nothing that did not change.
    savedRef.current = { pictures: new Map(Object.entries(restored).filter(([, entry]) => entry.state === 'done').map(([key, entry]) => [key, (entry as { bytes: Uint8Array }).bytes])), clips: new Map(Object.entries(restoredClips).filter(([, entry]) => entry.state === 'done').map(([scene, entry]) => [scene, (entry as { bytes: Uint8Array }).bytes])), track: restoredTrack, sig: '' };
    clipDataRef.current = restoredTrack && draft.track ? { track: restoredTrack, clips: restoredTrack.clips.map((_clip, i) => ({ bytes: new Uint8Array(files[clipFile(i)]), mime: draft.track!.clipMimes[i] })) } : { track: null, clips: [] };
  };

  const removeDraft = async (id: string) => {
    if (confirmDelete !== id) { setConfirmDelete(id); return; }
    setConfirmDelete('');
    await bridge?.remove({ id });
    if (id === draftIdRef.current) startNew();
    void refreshDrafts();
  };

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));
  const resetWork = () => { setTrack(null); setResults({}); setClipResults({}); setClipWorking({}); setPixels({}); setResult(null); setT(0); setPlaying(false); setNotice(''); };

  /** True when nothing finished would be lost, or the person agrees to lose it. */
  const mayDiscard = async (lost: PaidWork, title: string) => {
    const question = lossQuestion(lost);
    return !question || confirmAction(question, { title, confirmLabel: 'Discard' });
  };
  const made = () => paidWork(results, clipResults, Boolean(track));
  const changeLanguage = async (next: ReelLanguageId) => {
    if (await mayDiscard(made(), 'Change the language?')) { setLanguage(next); resetWork(); }
  };
  const changeShape = async (next: ExplainerAspect) => {
    const clipsGo = stickman && Object.keys(clipResults).length > 0;
    if (clipsGo && !(await mayDiscard(paidWork({}, clipResults, false), 'Change the shape?'))) return;
    setAspect(next); setResult(null);
    if (clipsGo) { setClipResults({}); setNotice('The clips were made for the other shape, so they were cleared.'); }
  };

  const writeScript = async () => {
    setError(''); setBusy('script');
    try {
      const reply = await askText(buildTopicScriptPrompt({ topic, language: languageName, scenes: topicScenes }));
      const clean = cleanScriptReply(reply);
      if (!clean) throw new Error('The model did not write a narration. Try again, or write it yourself.');
      setScript(clean); setMode('script');
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const planScenes = async () => {
    setError('');
    const problem = scriptProblem(script);
    if (problem) { setError(problem); return; }
    setBusy('plan');
    try {
      const next = await planScript(script, languageName, askText, sceneCount > 0 ? { sceneCount } : {}, stickman ? 'stickman' : 'whiteboard');
      // Changed narration keeps what still fits; the same narration planned again means new ideas for every scene.
      const kept = planned && plannedFrom !== script ? carryUnchanged(planned, next, results, clipResults) : null;
      const before = made();
      const after = paidWork(kept?.results ?? {}, kept?.clips ?? {}, false);
      if (!(await mayDiscard({ pictures: before.pictures - after.pictures, clips: before.clips - after.clips, voice: before.voice }, 'Plan again?'))) return;
      setPlanned(kept?.planned ?? next);
      setPlannedFrom(script); resetWork();
      if (kept) { setResults(kept.results); setClipResults(kept.clips); }
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const editCue = (scene: number, cue: number, text: string) => {
    setPlanned((current) => current ? { ...current, cues: current.cues.map((list, i) => (i === scene ? list.map((entry, k) => (k === cue ? { ...entry, prompt: text } : entry)) : list)) } : current);
    // The picture made from the old words no longer fits them.
    setResults((all) => { const next = { ...all }; delete next[pictureKey(scene, cue)]; return next; });
    setPixels((all) => { const next = { ...all }; delete next[pictureKey(scene, cue)]; return next; });
    // On the stickman path the scene's first idea is what its clip shows.
    if (cue === 0) setClipResults((all) => { const next = { ...all }; delete next[String(scene)]; return next; });
    setResult(null);
  };

  const recordVoice = async () => {
    if (!planned) return;
    setError(''); setBusy('voice'); setProgress(0); setResult(null);
    try {
      if (!voiceReady) throw new Error('Pick a voice first.');
      const { speakScripted } = await import('../services/voiceScripted');
      const spoken = await voiceLines(sceneLines(planned.scenes), pageVoiceSettings(voiceName), speakScripted, (done, total) => setProgress(done / total));
      if (!voiceMatchesScript(planned, spoken)) throw new Error('The voice\'s word times do not match the script. Record the voice again.');
      setTrack(spoken);
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const makePicturesNow = async () => {
    if (!plan || !route || routeProblem) return;
    setError(''); setNotice(''); setBusy('pictures'); setResult(null);
    stopRef.current = { aborted: false };
    try {
      let started = 0;
      const made = await makePictures({
        plan, style, aspect, existing: results, signal: stopRef.current,
        generate: async ({ prompt, aspectRatio }) => {
          await takeSpend(route.id, { runItems: started++ });
          return route.generate({ prompt, aspectRatio, seconds: 0 });
        },
        fetchBytes: readBytes,
        onUpdate: (key, entry) => { setWorking((all) => ({ ...all, [key]: entry === null })); if (entry) setResults((all) => ({ ...all, [key]: entry })); },
      });
      setResults(made);
    } catch (e) { fail(e); } finally { setBusy(null); setWorking({}); }
  };

  const makeClipsNow = async () => {
    if (!plan || !videoRoute || videoRouteProblem || !clipRequests.length) return;
    setError(''); setNotice(''); setBusy('clips'); setResult(null);
    stopRef.current = { aborted: false };
    try {
      let started = 0;
      const made = await makeClips({
        requests: clipRequests, existing: clipResults, signal: stopRef.current, concurrency: 2,
        ...(chained ? { frameOf: (bytes: Uint8Array) => lastFrameOf(bytes, 'video/mp4', isPureWhiteBackground(stickStyle.background)) } : {}),
        generate: async ({ prompt, aspectRatio, seconds: length, startImage }) => {
          await takeSpend(videoRoute.id, { runItems: started++ });
          return videoRoute.generate({ prompt, aspectRatio, seconds: length, ...(startImage ? { startImage } : {}) });
        },
        fetchBytes: readBytes,
        onBlocked: (message, notAsked) => setError(blockedAdvice(message, notAsked)),
        onUpdate: (key, entry) => { setClipWorking((all) => ({ ...all, [key]: entry === null })); if (entry) setClipResults((all) => ({ ...all, [key]: entry })); },
      });
      setClipResults(made);
    } catch (e) { fail(e); } finally { setBusy(null); setClipWorking({}); }
  };

  const exportVideo = async () => {
    const bridge = stickman ? window.electron?.stickman : window.electron?.explainer;
    if (!plan || !track) return;
    if (!bridge) { setError('Making the video needs the desktop app.'); return; }
    setError(''); setResult(null); setProgress(0); setBusy('render'); setPlaying(false);
    const jobId = `explainer-${Date.now()}`;
    jobRef.current = jobId;
    const stop = bridge.onProgress((data: { jobId: string; fraction: number }) => { if (data.jobId === jobId) setProgress(data.fraction); });
    try {
      const pictures = Object.fromEntries(Object.entries(results).filter(([, entry]) => entry.state === 'done').map(([key, entry]) => [key, (entry as { bytes: Uint8Array }).bytes]));
      const videos = Object.fromEntries(Object.entries(clipResults).filter(([, entry]) => entry.state === 'done').map(([scene, entry]) => [scene, (entry as { bytes: Uint8Array }).bytes]));
      const clipBytes = await Promise.all(track.clips.map((clip) => readBytes(clip.url)));
      const audio = { track: { clips: track.clips.map((clip) => ({ ...clip, url: '' })), words: track.words, lines: track.lines, totalSeconds: track.totalSeconds }, clipBytes, ...(captionsOn ? { captionStyleId } : {}) };
      const name = (planned?.scenes[0]?.text ?? 'Explainer').split(/\s+/).slice(0, 6).join(' ');
      const done = stickman
        ? await (bridge as NonNullable<typeof window.electron>['stickman'] & object).render({ jobId, plan, aspect, clips: videos, audio, suggestedName: name })
        : await (bridge as NonNullable<typeof window.electron>['explainer'] & object).render({ jobId, plan, styleId, aspect, speed, pictures, audio, suggestedName: name });
      if (done.ok && done.path) setResult({ path: done.path, seconds: done.seconds ?? seconds, added: false, note: [done.sound ? 'with the voice' : '', done.captions ? 'and captions' : ''].filter(Boolean).join(' ') });
      else if (!done.canceled) setError(done.error || 'The video could not be made.');
    } catch (e) { fail(e); } finally { stop(); jobRef.current = ''; setBusy(null); }
  };

  const addToProject = () => {
    if (!result) return;
    onAddGeneratedMedia({ ...reelMediaItem(result.path, result.seconds, (planned?.scenes[0]?.text ?? 'Explainer').split(/\s+/).slice(0, 6).join(' ')), generatedBy: 'Explainer Videos' });
    setResult({ ...result, added: true });
  };

  const canVoice = Boolean(planned) && !stale && busy === null && voiceReady;
  const canPictures = Boolean(plan) && Boolean(track) && !stale && busy === null && !routeProblem && tally.total > 0 && tally.done < tally.total;
  const canClips = Boolean(plan) && Boolean(track) && !stale && busy === null && !videoRouteProblem && clipPlanProblems.length === 0 && clipCount.total > 0 && clipCount.done < clipCount.total;
  const canRender = Boolean(plan) && Boolean(track) && !stale && busy === null && (!stickman || clipCount.done > 0);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-4 lg:flex-row" data-testid="explainer-videos">
      <div className="flex w-full min-w-0 flex-col gap-3 lg:w-[28rem] lg:shrink-0">
        <header>
          <h1 className="text-base font-semibold text-fg">Explainer Videos</h1>
          <p className="text-xs text-fg-muted">{stickman ? 'A narrated stickman video: a video model makes a short clip for each scene, laid along your voice.' : 'A narrated whiteboard video: the scenes are drawn on, stroke by stroke, to your voice.'}</p>
        </header>

        <Card title="Saved work" testId="explainer-saved">
          {!bridge ? <p className="text-xs text-fg-muted">Saving your work needs the desktop app.</p> : (
            <>
              <div className="flex items-center gap-2 text-xs text-fg-muted">
                <span data-testid="explainer-save-status">{saveNote ? saveNote : savedAt ? `Saved ${new Date(savedAt).toLocaleTimeString()}` : draftId ? 'Opened' : 'Your work is kept as you go.'}</span>
                <button type="button" className="app-button app-secondary ml-auto text-xs" disabled={busy !== null} onClick={startNew} data-testid="explainer-new">Start a new one</button>
              </div>
              {drafts.length > 0 && (
                <ul className="flex max-h-40 flex-col gap-1 overflow-y-auto text-xs" data-testid="explainer-drafts">
                  {drafts.map((entry) => (
                    <li key={entry.id} className={`flex flex-wrap items-center gap-2 rounded border px-2 py-1 ${entry.id === draftId ? 'border-fg/40' : 'border-fg/10'}`} data-testid={`explainer-draft-${entry.id}`}>
                      <span className="w-full break-words font-semibold text-fg">{entry.name}</span>
                      <span className="mr-auto text-fg-muted">{entry.kind === 'stickman' ? stickStyle.name : getExplainerStyle(entry.styleId).name} · {entry.scenes} {entry.scenes === 1 ? 'scene' : 'scenes'} · {entry.kind === 'stickman' ? `${entry.clips} ${entry.clips === 1 ? 'clip' : 'clips'}` : `${entry.pictures} ${entry.pictures === 1 ? 'picture' : 'pictures'}`}{entry.hasVoice ? ' · voice' : ''}</span>
                      <button type="button" className="app-button app-secondary text-xs" disabled={busy !== null || entry.id === draftId} onClick={() => void openDraft(entry.id)} data-testid={`explainer-open-${entry.id}`}>Open</button>
                      <button type="button" className="app-button app-secondary text-xs" disabled={busy !== null} onClick={() => void removeDraft(entry.id)} data-testid={`explainer-delete-${entry.id}`}>{confirmDelete === entry.id ? 'Sure?' : 'Delete'}</button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Card>

        <Card title="1. The narration" testId="explainer-source">
          <div className="flex gap-2">
            {(['topic', 'script'] as const).map((id) => (
              <button key={id} type="button" className={`app-button text-xs ${mode === id ? 'app-primary' : 'app-secondary'}`} onClick={() => setMode(id)} data-testid={`explainer-mode-${id}`}>{id === 'topic' ? 'From a topic' : 'My own script'}</button>
            ))}
            <label className="ml-auto flex items-center gap-1 text-xs text-fg-muted">Language
              <select className="app-select" value={language} onChange={(e) => void changeLanguage(e.target.value as ReelLanguageId)} data-testid="explainer-language">
                {REEL_LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
          </div>
          {mode === 'topic' && (
            <div className="flex flex-col gap-2 text-xs text-fg-muted">
              <label className="flex flex-col gap-1">What is the video about?
                <input className="app-input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Why the sky is blue" data-testid="explainer-topic" />
              </label>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1">Scenes
                  <select className="app-select" value={topicScenes} onChange={(e) => setTopicScenes(Number(e.target.value))} data-testid="explainer-topic-scenes">
                    {[3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <button type="button" className="app-button app-secondary text-xs" disabled={busy !== null || !topic.trim()} onClick={() => void writeScript()} data-testid="explainer-write">{busy === 'script' ? 'Writing…' : 'Write the narration'}</button>
              </div>
            </div>
          )}
          <label className="flex flex-col gap-1 text-xs text-fg-muted">The narration (one paragraph for each scene is a good size; edit it freely)
            <textarea className="app-input min-h-[140px]" value={script} onChange={(e) => setScript(e.target.value)} placeholder="Paste or write it here, or have it written from a topic above." data-testid="explainer-script" />
          </label>
        </Card>

        <Card title="2. The look" testId="explainer-look">
          <div className="flex gap-2" role="radiogroup" aria-label="Kind of video">
            {([['whiteboard', 'Whiteboard (pictures drawn on)'], ['stickman', 'Stickman (video clips)']] as const).map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={kind === id} disabled={busy !== null} onClick={() => { setKind(id); setResult(null); if (planned && id !== kind) setNotice('The scene ideas were written for the other kind. Press Plan again to write them for this one.'); }} data-testid={`explainer-kind-${id}`}
                className={`flex-1 rounded-md border p-2 text-xs ${kind === id ? 'border-accent bg-accent/10 text-fg' : 'border-fg/10 text-fg-muted'}`}>{label}</button>
            ))}
          </div>
          {stickman && (
            <div className="rounded-md border border-accent bg-accent/10 p-2 text-xs" data-testid="stickman-style">
              <span className="mr-2 inline-block h-3 w-5 rounded-sm border align-middle" style={{ background: stickStyle.background }} />
              <strong className="text-fg">{stickStyle.name}</strong>
              <span className="block text-fg-muted">{stickStyle.bestFor}</span>
            </div>
          )}
          <div className={`flex flex-col gap-1.5 ${stickman ? 'hidden' : ''}`} role="radiogroup" aria-label="Style">
            {EXPLAINER_STYLES.map((entry) => (
              <button key={entry.id} type="button" role="radio" aria-checked={styleId === entry.id} onClick={() => chooseStyle(entry.id)} data-testid={`explainer-style-${entry.id}`}
                className={`rounded-md border p-2 text-left text-xs ${styleId === entry.id ? 'border-accent bg-accent/10' : 'border-fg/10'}`}>
                <span className="mr-2 inline-block h-3 w-5 rounded-sm align-middle" style={{ background: entry.boardColour, border: `2px solid ${entry.frameColour}` }} />
                <strong className="text-fg">{entry.name}</strong>
                <span className="block text-fg-muted">{entry.bestFor}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-fg-muted">
            <label className="flex flex-col gap-1">Shape
              <select className="app-select" value={aspect} onChange={(e) => void changeShape(e.target.value as ExplainerAspect)} data-testid="explainer-aspect">
                <option value="16:9">Wide 16:9 (YouTube)</option><option value="9:16">Tall 9:16 (Reels, Shorts)</option>
              </select>
            </label>
            <label className={`flex flex-col gap-1 ${stickman ? 'hidden' : ''}`}>Drawing speed
              <select className="app-select" value={speed} onChange={(e) => { setSpeed(e.target.value as DrawSpeed); setResult(null); }} data-testid="explainer-speed">
                {SPEEDS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
              </select>
            </label>
          </div>
        </Card>

        <Card title="3. Plan the scenes" testId="explainer-plan">
          <div className="flex items-center gap-2 text-xs text-fg-muted">
            <label className="flex items-center gap-1">Scenes
              <select className="app-select" value={sceneCount} onChange={(e) => setSceneCount(Number(e.target.value))} data-testid="explainer-scene-count">
                <option value={0}>Automatic</option>{[2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button type="button" className="app-button app-secondary text-xs" disabled={busy !== null || !script.trim()} onClick={() => void planScenes()} data-testid="explainer-plan-button">{busy === 'plan' ? 'Planning…' : planned ? 'Plan again' : 'Plan the scenes'}</button>
          </div>
          {stale && <p className="text-xs text-warn" role="status" data-testid="explainer-stale">The narration changed since the plan. Plan again to use the new words.</p>}
          {planned && (
            <ol className="flex flex-col gap-2 text-xs" data-testid="explainer-scenes">
              {planned.scenes.map((scene, i) => (
                <li key={scene.index} className="rounded-md border border-fg/10 p-2">
                  <div className="font-medium text-fg">Scene {i + 1} <span className="font-normal text-fg-muted">({scene.wordCount} words)</span></div>
                  <div className="line-clamp-2 text-fg-muted">{scene.text}</div>
                  {planned.cues[i].map((cue, k) => (
                    <label key={k} className="mt-1 flex flex-col gap-0.5 text-fg-muted">{stickman ? (k === 0 ? 'What the stickman does' : `Picture idea ${k + 1} (not used)`) : `Picture ${k + 1}`}{!stickman && cue.anchor ? ` (at "${cue.anchor}")` : ''}
                      <input className="app-input" value={cue.prompt} onChange={(e) => editCue(i, k, e.target.value)} data-testid={`explainer-cue-${i}-${k}`} />
                    </label>
                  ))}
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card title="4. The voice" testId="explainer-voice">
          <div className="flex flex-col gap-2 text-xs text-fg-muted">
            <VoiceSourceSelect onChange={() => { setTrack(null); setResult(null); bumpVoiceSource((n) => n + 1); }} testId="explainer-voice-source" />
            <label className="flex flex-col gap-1">Voice (the free Edge voices)
              <select className="app-select" value={voiceName} onChange={(e) => { setVoiceName(e.target.value); setTrack(null); setResult(null); }} disabled={!languageVoices.length} data-testid="explainer-voice-name">
                {languageVoices.map((voice) => <option key={voice.name} value={voice.name}>{voice.friendlyName || voice.name} ({voice.gender})</option>)}
              </select>
            </label>
            {voiceNote && <span role="note">{voiceNote}</span>}
            <button type="button" className="app-button app-secondary text-xs" disabled={!canVoice} onClick={() => void recordVoice()} data-testid="explainer-record">
              {busy === 'voice' ? `Recording the voice… ${Math.round(progress * 100)}%` : track ? 'Record the voice again' : 'Record the voice'}
            </button>
            {track && <span data-testid="explainer-voice-fit">The voice is {Math.round(track.totalSeconds * 10) / 10} s for {planned?.scenes.length} scenes. {stickman ? 'Each scene\'s clip lasts until the next scene\'s first word.' : 'The pictures appear on their words.'}</span>}
            {!planned && <span>Plan the scenes first.</span>}
          </div>
        </Card>

        {stickman ? (
          <Card title="5. The clips" testId="explainer-clips">
            <StickmanClipsCard
              routes={videoRoutes.map((entry) => ({ id: entry.id, label: entry.label }))} routeId={videoRouteId} onRoute={setVideoRouteId} routeProblem={clipPlanProblems[0] ?? videoRouteProblem} canChain={canChain} keepFigure={keepFigure} onKeepFigure={setKeepFigure}
              cost={plan && track ? clipCostNote(clipRequests.filter((request) => clipResults[request.key]?.state !== 'done'), videoRoute?.label ?? 'the video model') : 'Record the voice first: it decides how long each clip must be.'}
              tally={clipCount} failures={Object.entries(clipResults).filter(([, entry]) => entry.state === 'failed').map(([scene, entry]) => ({ scene: Number(scene), message: (entry as { error: string }).error }))}
              busy={busy === 'clips'} canMake={canClips} onMake={() => void makeClipsNow()} onStop={() => { stopRef.current.aborted = true; }} />
          </Card>
        ) : (
        <Card title="5. The pictures" testId="explainer-pictures">
          <div className="flex flex-col gap-2 text-xs text-fg-muted">
            <label className="flex flex-col gap-1">Image model
              <select className="app-select" value={routeId} onChange={(e) => setRouteId(e.target.value)} data-testid="explainer-route">
                {routes.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
              </select>
            </label>
            {routeProblem && <span role="note" data-testid="explainer-route-problem">{routeProblem}</span>}
            <span data-testid="explainer-cost">{plan && track ? costNote(picturesToMake(plan, style, aspect).filter((item) => results[item.key]?.state !== 'done').length, route?.label ?? 'the image model') : 'Record the voice first: then the pictures that fall too late to be seen are not made.'}</span>
            <div className="flex gap-2">
              <button type="button" className="app-button app-primary text-xs" disabled={!canPictures} onClick={() => void makePicturesNow()} data-testid="explainer-make-pictures">
                {busy === 'pictures' ? 'Making the pictures…' : tally.failed > 0 ? 'Try the failed ones again' : 'Make the pictures'}
              </button>
              {busy === 'pictures' && <button type="button" className="app-button app-secondary text-xs" onClick={() => { stopRef.current.aborted = true; }} data-testid="explainer-stop">Stop</button>}
            </div>
            {plan && tally.total > 0 && <span data-testid="explainer-tally">{tally.done} of {tally.total} made{tally.failed ? `, ${tally.failed} failed` : ''}.</span>}
            {plan && Object.entries(results).filter(([, entry]) => entry.state === 'failed').map(([key, entry]) => <span key={key} className="text-danger" role="note">Picture {key}: {(entry as { error: string }).error}</span>)}
          </div>
        </Card>
        )}

        <Card title="6. Captions">
          <label className="flex items-center gap-2 text-xs text-fg-muted"><input type="checkbox" checked={captionsOn} onChange={(e) => { setCaptionsOn(e.target.checked); setResult(null); }} data-testid="explainer-captions" /> Burn in captions</label>
          {captionsOn && (
            <select className="app-select text-xs" value={captionStyleId} onChange={(e) => setCaptionStyleId(e.target.value)} aria-label="Caption look" data-testid="explainer-caption-look">
              {CAPTION_STYLES.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          )}
        </Card>
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
        {stickman ? (
          plan ? <StickmanScenes plan={plan} results={clipResults} working={clipWorking} wide={aspect === '16:9'} />
            : <div className="rounded-md border border-dashed border-fg/20 p-6 text-xs text-fg-muted" data-testid="explainer-empty">Write or paste the narration, then plan the scenes. The scenes show up here with their clips.</div>
        ) : composer ? (
          <>
            <canvas ref={canvasRef} width={Math.round(EXPLAINER_SIZES[aspect].width * (PREVIEW_WIDTH[aspect] / EXPLAINER_SIZES[aspect].width))} height={Math.round(EXPLAINER_SIZES[aspect].height * (PREVIEW_WIDTH[aspect] / EXPLAINER_SIZES[aspect].width))} className="h-auto max-w-full rounded-md" role="img" aria-label="Preview of the video" data-testid="explainer-preview" />
            <div className="flex w-full max-w-[480px] items-center gap-2">
              <button type="button" className="app-button app-secondary text-xs" onClick={() => { if (!playing && t >= seconds - 0.05) setT(0); setPlaying((p) => !p); }} data-testid="explainer-play">{playing ? 'Pause' : 'Play'}</button>
              <input type="range" className="min-w-0 flex-1" min={0} max={Math.max(0.1, seconds)} step={0.05} value={Math.min(t, seconds)} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} aria-label="Preview time" data-testid="explainer-time" />
              <span className="w-16 text-right text-[11px] text-fg-muted">{t.toFixed(1)} / {seconds.toFixed(1)} s</span>
            </div>
            <p className="max-w-[480px] text-[11px] text-fg-muted">The preview is drawn by the same code as the video; the voice and the captions are added when the video is made.</p>
          </>
        ) : (
          <div className="rounded-md border border-dashed border-fg/20 p-6 text-xs text-fg-muted" data-testid="explainer-empty">Write or paste the narration, then plan the scenes. The preview shows up here.</div>
        )}

        {stickman && plan && track && clipCount.missing + clipCount.failed > 0 && <p className="max-w-md text-xs text-warn" role="status" data-testid="explainer-missing">{clipCount.missing + clipCount.failed} of {clipCount.total} scenes have no clip yet; they show a plain white screen in the video.</p>}
        {!stickman && plan && track && tally.missing + tally.failed > 0 && <p className="max-w-md text-xs text-warn" role="status" data-testid="explainer-missing">{tally.missing + tally.failed} of {tally.total} pictures are not made yet; they are left out of the video.</p>}
        <button type="button" className="app-button app-primary" disabled={!canRender} onClick={() => void exportVideo()} data-testid="explainer-make">{busy === 'render' ? (progress < 0 ? 'Choose where to save the video…' : `Making the video… ${Math.round(progress * 100)}%`) : 'Make the video'}</button>
        {busy === 'render' && <button type="button" className="app-button app-secondary text-xs" onClick={() => void (stickman ? window.electron?.stickman : window.electron?.explainer)?.cancel({ jobId: jobRef.current })}>Cancel</button>}
        {!track && planned && <p className="text-[11px] text-fg-muted">Record the voice to make the video: it decides {stickman ? 'how long each clip must be' : 'when each picture appears'}.</p>}
        {notice && <div className="max-w-md rounded-md border border-warn/40 bg-warn/10 p-2 text-xs text-fg" role="status" data-testid="explainer-notice">{notice}</div>}
        {error && <div className="max-w-md rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-fg" role="alert" data-testid="explainer-error">{error}</div>}
        {result && (
          <div className="max-w-md rounded-md border border-fg/10 bg-card p-2 text-xs text-fg" data-testid="explainer-result">
            <div>Saved {Math.round(result.seconds * 10) / 10} s{result.note ? ` ${result.note}` : ''} to <span className="break-all font-mono">{result.path}</span></div>
            <button type="button" className="app-button app-secondary mt-2 text-xs" disabled={result.added} onClick={addToProject}>{result.added ? 'Added to the project' : 'Add to the project'}</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ExplainerWorkspace;
