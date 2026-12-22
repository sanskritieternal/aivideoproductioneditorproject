import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import type { MediaItem } from '../types';
import { reelMediaItem, textToLines, voiceLines } from '../reel/reelSession';
import { fetchEdgeVoices, type EdgeVoice } from '../services/voiceStudio';
import { pageVoiceReady, pageVoiceSettings } from '../services/pageVoiceSource';
import { PromoSoundPanel, emptySound, type PromoSound } from './PromoSoundPanel';
import { PROMO_TEMPLATES, PROMO_TEMPLATE_PROBLEMS } from './promoTemplates';
import { exampleValues } from './promoLoader';
import { drawPromoFrame, type PromoImages } from './promoRender';
import { usePromoFonts } from './promoFonts';
import { checkContrast, describeContrast } from './promoContrast';
import { PROMO_SIZES, type PromoField, type PromoTemplate, type PromoValues } from './promoTypes';
import { PromoGallery } from './PromoGalleryView';
import { markRecent, parsePrefs, pruneUnknown, serializePrefs, toggleFavourite, type PromoPrefs } from './promoGallery';

const MotionWorkspace = React.lazy(() => import('../motion/MotionWorkspace'));

const PREFS_KEY = 'promo_prefs_v1';
/** Favourites and recent templates are kept in the browser storage of the app; a blocked or full storage just means they are not remembered. */
const readPrefs = (): PromoPrefs => { try { return pruneUnknown(parsePrefs(window.localStorage.getItem(PREFS_KEY)), PROMO_TEMPLATES); } catch { return { favourites: [], recent: [] }; } };

type Picture = { name: string; bytes: Uint8Array; element: HTMLImageElement };

const readBytes = async (url: string): Promise<Uint8Array> => new Uint8Array(await (await fetch(url)).arrayBuffer());

const loadElement = (bytes: Uint8Array, type: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: type || 'image/png' }));
  const element = new Image();
  element.onload = () => { URL.revokeObjectURL(url); resolve(element); };
  element.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file is not a picture the editor can read. Use a PNG, JPEG or WebP file.')); };
  element.src = url;
});

const PREVIEW_WIDTH = 270;

/** The live preview: the same drawing code the export uses, at a small size. */
const PromoPreview: React.FC<{ template: PromoTemplate; values: PromoValues; pictures: PromoImages; t: number }> = ({ template, values, pictures, t }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const size = PROMO_SIZES[template.aspect];
  const width = PREVIEW_WIDTH;
  const height = Math.round((width * size.height) / size.width);
  const fontsReady = usePromoFonts();
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawPromoFrame(ctx, { template, values, t, width, height, images: pictures });
  }, [template, values, pictures, t, width, height, fontsReady]);
  return <canvas ref={ref} width={width} height={height} className="h-auto max-w-full rounded-md" role="img" aria-label="Preview of the promo" data-testid="promo-preview" />;
};

const FieldInput: React.FC<{ field: PromoField; value: string; picture?: Picture; onChange: (value: string) => void; onPicture: (file: File | undefined) => void }> = ({ field, value, picture, onChange, onPicture }) => {
  const id = `promo-field-${field.id}`;
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-fg-muted" htmlFor={id}>{field.label}</label>
      {field.kind === 'image' ? (
        <div className="flex items-center gap-2">
          <input id={id} type="file" accept="image/*" onChange={(e) => onPicture(e.target.files?.[0])} data-testid={`promo-field-${field.id}`} />
          {picture && <span className="truncate text-[11px] text-fg-muted">{picture.name}</span>}
        </div>
      ) : field.kind === 'color' ? (
        <div className="flex items-center gap-2">
          <input id={id} type="color" className="h-8 w-12 cursor-pointer rounded border border-fg/10 bg-transparent" value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} data-testid={`promo-field-${field.id}`} />
          <span className="font-mono text-[11px] text-fg-muted">{value}</span>
        </div>
      ) : field.kind === 'longtext' ? (
        <textarea id={id} className="app-input min-h-[64px]" value={value} onChange={(e) => onChange(e.target.value)} data-testid={`promo-field-${field.id}`} />
      ) : (
        <input id={id} className="app-input" value={value} onChange={(e) => onChange(e.target.value)} data-testid={`promo-field-${field.id}`} />
      )}
    </div>
  );
};

const PromoWorkspace: React.FC<StudioToolProps> = ({ onAddGeneratedMedia, onAddToTimeline }) => {
  const [view, setView] = useState<'gallery' | 'editor' | 'motion'>('gallery');
  const [prefs, setPrefs] = useState<PromoPrefs>(readPrefs);
  const [templateId, setTemplateId] = useState(PROMO_TEMPLATES[0]?.id ?? '');
  const template = useMemo(() => PROMO_TEMPLATES.find((entry) => entry.id === templateId), [templateId]);
  const [values, setValues] = useState<PromoValues>(() => (PROMO_TEMPLATES[0] ? exampleValues(PROMO_TEMPLATES[0]) : {}));
  const [pictures, setPictures] = useState<Record<string, Picture>>({});
  const [t, setT] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sound, setSound] = useState<PromoSound>(emptySound);
  const [voices, setVoices] = useState<EdgeVoice[]>([]);
  const [voiceNote, setVoiceNote] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceProgress, setVoiceProgress] = useState(0);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ path: string; seconds: number; added: boolean; note?: string } | null>(null);
  const jobRef = useRef('');

  useEffect(() => { try { window.localStorage.setItem(PREFS_KEY, serializePrefs(prefs)); } catch { /* not remembered */ } }, [prefs]);
  const useTemplate = (id: string) => { setTemplateId(id); setPrefs((all) => markRecent(all, id)); setView('editor'); };
  useEffect(() => { if (template) { setValues(exampleValues(template)); setPictures({}); setSound((all) => ({ ...emptySound(), language: all.language, voiceName: all.voiceName, captionStyleId: all.captionStyleId })); setT(1); setResult(null); } }, [template]);
  useEffect(() => {
    let alive = true;
    fetchEdgeVoices().then((all) => { if (alive) { setVoices(all); setVoiceNote(''); } }).catch((e: unknown) => { if (alive) setVoiceNote(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, []);
  // The voice follows the language: the first female voice of it until the user picks another.
  useEffect(() => {
    const ofLanguage = voices.filter((voice) => voice.locale.toLowerCase().startsWith(`${sound.language}-`));
    if (ofLanguage.length && !ofLanguage.some((voice) => voice.name === sound.voiceName)) setSound((all) => ({ ...all, voiceName: (ofLanguage.find((voice) => voice.gender === 'Female') ?? ofLanguage[0]).name }));
  }, [voices, sound.language, sound.voiceName]);
  useEffect(() => () => { if (jobRef.current) void window.electron?.promo?.cancel({ jobId: jobRef.current }); }, []);

  // Play: the clock runs on the page; a frame is drawn for each tick, so what plays is what exports.
  useEffect(() => {
    if (!playing || !template) return undefined;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const next = (now - last) / 1000;
      last = now;
      setT((current) => { const advanced = current + next; if (advanced >= template.durationSec) { setPlaying(false); return 0; } return advanced; });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, template]);

  const images: PromoImages = useMemo(() => Object.fromEntries(Object.entries(pictures).map(([id, picture]) => [id, picture.element])), [pictures]);
  const contrast = useMemo(() => (template ? describeContrast(checkContrast(template, values)) : []), [template, values]);

  const pickPicture = async (field: PromoField, file: File | undefined) => {
    setError('');
    if (!file) { setPictures((all) => { const next = { ...all }; delete next[field.id]; return next; }); return; }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const element = await loadElement(bytes, file.type);
      setPictures((all) => ({ ...all, [field.id]: { name: file.name, bytes, element } }));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  const recordVoice = async () => {
    setError(''); setVoiceBusy(true); setVoiceProgress(0); setResult(null);
    try {
      const lines = textToLines(sound.script);
      if (!lines.length) throw new Error('Write the words to speak first.');
      if (!pageVoiceReady(sound.voiceName)) throw new Error('Pick a voice first.');
      const asked = { script: sound.script, voiceName: sound.voiceName };
      const { speakScripted } = await import('../services/voiceScripted');
      const spoken = await voiceLines(lines, pageVoiceSettings(sound.voiceName), speakScripted, (done, total) => setVoiceProgress(done / total));
      // The words or the voice may have been changed while it was recording: then this recording is not for what is on the page any more.
      setSound((all) => (all.script === asked.script && all.voiceName === asked.voiceName ? { ...all, track: spoken } : all));
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setVoiceBusy(false); }
  };

  const pickMusic = async (file: File | undefined) => {
    if (!file) { setSound((all) => ({ ...all, music: null })); return; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    setSound((all) => ({ ...all, music: { name: file.name, bytes, mime: file.type || 'audio/mpeg' } }));
    setResult(null);
  };

  const exportVideo = async () => {
    if (!template) return;
    const bridge = window.electron?.promo;
    if (!bridge) { setError('Exporting needs the desktop app.'); return; }
    setError(''); setResult(null); setProgress(0); setBusy(true); setPlaying(false);
    const jobId = `promo-${Date.now()}`;
    jobRef.current = jobId;
    const stop = bridge.onProgress((data) => { if (data.jobId === jobId) setProgress(data.fraction); });
    try {
      // The sound goes along as bytes: the voice clips (read from where the voice service put them), the music file, and the caption look.
      const track = sound.track ? { clips: sound.track.clips, words: sound.track.words, lines: sound.track.lines, totalSeconds: sound.track.totalSeconds } : null;
      const audio = track || sound.music ? {
        ...(track ? { track: { ...track, clips: track.clips.map((clip) => ({ ...clip, url: '' })) }, clipBytes: await Promise.all(track.clips.map((clip) => readBytes(clip.url))) } : {}),
        ...(sound.music ? { music: { bytes: sound.music.bytes, mime: sound.music.mime, level: sound.musicLevel } } : {}),
        ...(track && sound.captionsOn ? { captionStyleId: sound.captionStyleId } : {}),
      } : undefined;
      const done = await bridge.render({ jobId, template, values, images: Object.fromEntries(Object.entries(pictures).map(([id, picture]) => [id, picture.bytes])), ...(audio ? { audio } : {}), suggestedName: values.productName || template.name });
      if (done.ok && done.path) setResult({ path: done.path, seconds: done.seconds ?? template.durationSec, added: false, note: [done.sound ? 'with sound' : '', done.captions ? 'with captions' : ''].filter(Boolean).join(' and ') });
      else if (!done.canceled) setError(done.error || 'The video could not be made.');
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { stop(); jobRef.current = ''; setBusy(false); }
  };

  const addToProject = () => {
    if (!result || !template) return;
    const item: MediaItem = { ...reelMediaItem(result.path, result.seconds, `${values.productName || template.name} promo`), generatedBy: 'Promo Templates' };
    onAddGeneratedMedia(item);
    setResult({ ...result, added: true });
  };

  if (view === 'gallery' || view === 'motion') {
    return (
      <div className="h-full min-h-0 overflow-y-auto p-4" data-testid="promo-templates">
        <div className="mb-4 flex gap-1" role="tablist" aria-label="Ways to make a video">
          {([['gallery', 'Templates'], ['motion', 'Motion graphics']] as const).map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={view === id} className={`app-button text-xs ${view === id ? 'app-primary' : 'app-secondary'}`} onClick={() => setView(id)}>{name}</button>)}
        </div>
        {view === 'motion' ? <Suspense fallback={<p className="text-xs text-fg-muted">Opening…</p>}><MotionWorkspace onAddGeneratedMedia={onAddGeneratedMedia} onAddToTimeline={onAddToTimeline} /></Suspense> : <PromoGallery templates={PROMO_TEMPLATES} prefs={prefs} onUse={useTemplate} onToggleFavourite={(id) => setPrefs((all) => toggleFavourite(all, id))} problems={PROMO_TEMPLATE_PROBLEMS.length} />}
      </div>
    );
  }

  if (!template) {
    return (
      <div className="p-4 text-sm text-fg-muted" data-testid="promo-empty">
        There are no promo templates yet.
        {PROMO_TEMPLATE_PROBLEMS.length > 0 && <span> {PROMO_TEMPLATE_PROBLEMS.length} template file(s) were left out because they have mistakes.</span>}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-4 lg:flex-row" data-testid="promo-templates">
      <div className="flex w-full min-w-0 flex-col gap-3 lg:w-[26rem] lg:shrink-0">
        <header className="flex items-center gap-2">
          <button type="button" className="app-button app-secondary text-xs" onClick={() => { setPlaying(false); setView('gallery'); }} data-testid="promo-back">&larr; All templates</button>
          <h2 className="min-w-0 truncate text-base font-semibold text-fg">{template.name}</h2>
        </header>
        <div className="flex flex-col gap-2 rounded-md border border-fg/10 bg-card p-3" data-testid="promo-form">
          {template.fields.map((field) => (
            <FieldInput key={field.id} field={field} value={values[field.id] ?? ''} picture={pictures[field.id]}
              onChange={(value) => { setValues((all) => ({ ...all, [field.id]: value })); setResult(null); }}
              onPicture={(file) => { void pickPicture(field, file); setResult(null); }} />
          ))}
        </div>
        <PromoSoundPanel sound={sound} onChange={(next) => { setSound(next); setResult(null); }} voices={voices} voiceNote={voiceNote} videoSeconds={template.durationSec} busy={voiceBusy} progress={voiceProgress} onRecord={() => void recordVoice()} onPickMusic={(file) => void pickMusic(file)} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
        <PromoPreview template={template} values={values} pictures={images} t={t} />
        <div className="flex w-full max-w-[270px] items-center gap-2">
          <button type="button" className="app-button app-secondary text-xs" onClick={() => { if (!playing && t >= template.durationSec - 0.05) setT(0); setPlaying((p) => !p); }} data-testid="promo-play">{playing ? 'Pause' : 'Play'}</button>
          <input type="range" className="min-w-0 flex-1" min={0} max={template.durationSec} step={0.05} value={Math.min(t, template.durationSec)} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }} aria-label="Preview time" data-testid="promo-time" />
          <span className="w-12 text-right text-[11px] text-fg-muted">{t.toFixed(1)} s</span>
        </div>
        <p className="max-w-[270px] text-[11px] text-fg-muted">The preview is drawn by the same code as the video.</p>

        {contrast.length > 0 && (
          <div className="max-w-md rounded-md border border-warn/40 bg-warn/10 p-2 text-xs text-fg" role="alert" data-testid="promo-contrast">
            <strong>Some text is hard to read</strong>
            <ul className="mt-1 list-disc pl-4">{contrast.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}

        <button type="button" className="app-button app-primary" disabled={busy || contrast.length > 0} onClick={() => void exportVideo()} data-testid="promo-make">
          {busy ? `Making the video… ${Math.round(progress * 100)}%` : 'Make the video'}
        </button>
        {busy && <button type="button" className="app-button app-secondary text-xs" onClick={() => void window.electron?.promo?.cancel({ jobId: jobRef.current })}>Cancel</button>}
        {error && <div className="max-w-md rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-fg" role="alert" data-testid="promo-error">{error}</div>}
        {result && (
          <div className="max-w-md rounded-md border border-fg/10 bg-card p-2 text-xs text-fg" data-testid="promo-result">
            <div>Saved {result.seconds} s{result.note ? ` ${result.note}` : ''} to <span className="break-all font-mono">{result.path}</span></div>
            <button type="button" className="app-button app-secondary mt-2 text-xs" disabled={result.added} onClick={addToProject}>{result.added ? 'Added to the project' : 'Add to the project'}</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PromoWorkspace;
