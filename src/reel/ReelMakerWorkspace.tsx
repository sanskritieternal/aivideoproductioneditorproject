import { FileButton } from '../components/FileButton';
import { useChanged, useKept, useKeptRef } from '../services/pageDrafts';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { StudioToolProps } from '../workspaces/studioToolsRegistry';
import { CAPTION_STYLES } from '../captionStyles/captionStyles';
import { fetchEdgeVoices, type EdgeVoice } from '../services/voiceStudio';
import { VoiceSourceSelect } from '../components/VoiceSourceSelect';
import { pageVoiceReady, pageVoiceSettings } from '../services/pageVoiceSource';
import { drawReelFrame } from './looks/drawReelFrame';
import type { StageVisual } from './looks/stage';
import { DATA_LOOKS } from './looks/dataLooks';
import { DEFAULT_CAPTION_STYLE } from './reelExport';
import { describeClaim, makeAdScript, readSite } from './adSession';
import { fetchPage } from './readPage';
import { parseCatalogue, productToAdInput, type Product } from './catalogue';
import { productFileName, runCatalogueBatch, type ProductResult } from './catalogueBatch';
import { alternativesNeeded, buildVariantsPrompt, combineVariants, parseVariantsReply, plannedCost, shortfallNote, splitScriptParts, variantClaims, variantCost, variantFileName, VARIANT_COUNTS, type ScriptVariant, type VariantCount } from './variants';
import { runVariants, type VariantResult } from './variantRun';
import { offeredModels } from '../data/modelLifecycle';
import { ModelStopNote } from '../components/ModelStopNote';
import { DEFAULT_PRESENTER_MODE, PRESENTER_CORNERS, PRESENTER_MODES, PRESENTER_NOTICE, PRESENTER_SHAPES, PRESENTER_SIZES, checkPresenter, getPresenterMode, presenterBox, type PresenterCorner, type PresenterMode, type PresenterShape, type PresenterSize } from './presenter';
import { bytesToBase64, makePresenterVideo } from './presenterFlow';
import { estimateWordTimings } from '../services/voiceTiming';
import { factsForPrompt, keepOwnFacts, ownFact, type SiteFact, type SiteRead } from './siteFacts';
import { thinFactsNote, unsupportedClaims } from './adScript';
import { buildRenderPayload, estimatePreview, estimateTrack, linesToText, makeScriptLines, reelMediaItem, renderButtonLabel, reelTitle, textToLines, voiceLines } from './reelSession';
import { PicturesPanel, SitePictures } from './PicturesPanel';
import { pictureRefs, prunedOverrides, visualsForRender, type ReelPicture } from './pictures';
import { placeVisuals, planVisuals, type CueOverride, type ReelAnimation } from './visuals';
import { REEL_LANGUAGES, REEL_LENGTHS, getReelLanguage, REEL_FORMATS, type ReelFormatId, type ReelLanguageId, type ReelLookId, type ReelScriptLine } from './reelTypes';
import { syncedLines, type ReelVoiceTrack } from './reelVoice';
import { makeMusicBed, writeMusicBrief, type MusicBrief } from './reelMusic';
import type { MediaItem } from '../types';
import { ReelChannelPicker } from './ReelChannelPicker';
import { reelFromChannel } from './reelChannel';
import { markTopicUsed, saveChannels, type Channel } from '../scriptgen/channels.ts';
import { getScriptGenStore, notifyLibraryChanged } from '../workspaces/script-generator/useLibrary';

/**
 * Reel Maker (plan 33, phase 1): a voiced, captioned 1080x1920 reel from a topic or from your own script.
 * Left: the form. Right: a live preview of the picture (drawn by the same code the export uses) and the export bar.
 */

const LOOKS: Array<{ id: ReelLookId; name: string; blurb: string }> = [
  { id: 'paper-notes', name: 'Sticky notes', blurb: 'Ruled paper, a taped note per line, a marker on the key words' },
  { id: 'bold-type', name: 'Big words', blurb: 'Dark picture, huge words that pop in as they are said' },
  ...DATA_LOOKS.map((look) => ({ id: look.id as ReelLookId, name: look.name, blurb: look.blurb })),
];

const SAMPLE_LINES = [{ index: 0, text: 'Small steps add up', role: 'hook' as const, keyWords: ['steps'], start: 0, end: 1.6 }];

const FrameCanvas: React.FC<{ look: ReelLookId; lines: ReturnType<typeof estimatePreview>['lines']; t: number; rtl: boolean; width: number; height: number; label: string; brand?: string; className?: string; visuals?: StageVisual[] }> = ({ look, lines, t, rtl, width, height, label, brand, className = 'w-full', visuals }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawReelFrame(ctx, { width, height, look, lines, t, rtl, brand, visuals });
  }, [look, lines, t, rtl, width, height, brand, visuals]);
  return <canvas ref={ref} width={width} height={height} className={`h-auto rounded-md ${className}`} role="img" aria-label={label} />;
};

const readBytes = async (url: string): Promise<Uint8Array> => new Uint8Array(await (await fetch(url)).arrayBuffer());
const composeMusic = async (prompt: string) => (await import('../services/replicateService')).generateMusicWithLyria2(prompt);
const askText = async (prompt: string) => (await import('../services/geminiService')).generateTextWithGemini3Pro(prompt);

const ReelMakerWorkspace: React.FC<StudioToolProps> = ({ onAddGeneratedMedia, onOpenSettings }) => {
  const [mode, setMode] = useKept<'topic' | 'script' | 'site' | 'catalogue'>('reel', 'mode', 'topic', true);
  const [topic, setTopic] = useKept('reel', 'topic', '', true);
  const [scriptText, setScriptText] = useKept('reel', 'scriptText', '', true);
  const [language, setLanguage] = useKept<ReelLanguageId>('reel', 'language', 'en', true);
  const [lengthSec, setLengthSec] = useKept<number>('reel', 'lengthSec', 30, true);
  const [cta, setCta] = useKept('reel', 'cta', '', true);
  const [feedText, setFeedText] = useKept('reel', 'feedText', '', true);
  const [products, setProducts] = useKept<Array<Product & { selected: boolean }>>('reel', 'products', []);
  const [feedNote, setFeedNote] = useKept('reel', 'feedNote', '');
  const [batch, setBatch] = useKept<Record<string, ProductResult>>('reel', 'batch', {});
  const [batchFolder, setBatchFolder] = useKept('reel', 'batchFolder', '');
  const stopRef = useKeptRef('reel', 'stopRef', false);
  const [presenterFile, setPresenterFile] = useKept<{ name: string; base64: string; mimeType: string; url: string } | null>('reel', 'presenterFile', null);
  const [presenterMode, setPresenterMode] = useKept<PresenterMode>('reel', 'presenterMode', DEFAULT_PRESENTER_MODE, true);
  const [presenterSize, setPresenterSize] = useKept<PresenterSize>('reel', 'presenterSize', 'medium', true);
  const [presenterCorner, setPresenterCorner] = useKept<PresenterCorner>('reel', 'presenterCorner', 'top-right', true);
  const [presenterShape, setPresenterShape] = useKept<PresenterShape>('reel', 'presenterShape', 'circle', true);
  const [presenterOn, setPresenterOn] = useKept('reel', 'presenterOn', true);
  const [presenterVideo, setPresenterVideo] = useKept<{ bytes: Uint8Array; seconds: number } | null>('reel', 'presenterVideo', null);
  const [presenterConfirm, setPresenterConfirm] = useKept('reel', 'presenterConfirm', false);
  const [presenterStatus, setPresenterStatus] = useKept('reel', 'presenterStatus', '');
  const [vCount, setVCount] = useKept<VariantCount>('reel', 'vCount', 3, true);
  const [variants, setVariants] = useKept<ScriptVariant[]>('reel', 'variants', [], true);
  const [vSelected, setVSelected] = useKept<Record<number, boolean>>('reel', 'vSelected', {}, true);
  const [vNote, setVNote] = useKept('reel', 'vNote', '');
  const [vResults, setVResults] = useKept<Record<number, VariantResult>>('reel', 'vResults', {});
  const [vFolder, setVFolder] = useKept('reel', 'vFolder', '');
  const [vConfirm, setVConfirm] = useKept('reel', 'vConfirm', false);
  const vStopRef = useKeptRef('reel', 'vStopRef', false);
  const [siteUrl, setSiteUrl] = useKept('reel', 'siteUrl', '', true);
  const [site, setSite] = useKept<SiteRead | null>('reel', 'site', null);
  const [facts, setFacts] = useKept<SiteFact[]>('reel', 'facts', [], true);
  const [productName, setProductName] = useKept('reel', 'productName', '', true);
  const [audience, setAudience] = useKept('reel', 'audience', '', true);
  const [offer, setOffer] = useKept('reel', 'offer', '', true);
  const [look, setLook] = useKept<ReelLookId>('reel', 'look', 'paper-notes', true);
  const [animation, setAnimation] = useKept<ReelAnimation>('reel', 'animation', 'synced', true);
  const [pictures, setPictures] = useKept<ReelPicture[]>('reel', 'pictures', []);
  const [wordCards, setWordCards] = useKept('reel', 'wordCards', false, true);
  const [cueOverrides, setCueOverrides] = useKept<Record<string, CueOverride>>('reel', 'cueOverrides', {}, true);
  const [images, setImages] = useKept<Record<string, HTMLImageElement>>('reel', 'images', {});
  const [format, setFormat] = useKept<ReelFormatId>('reel', 'format', '9:16', true);
  const [brand, setBrand] = useKept('reel', 'brand', '', true);
  const [lines, setLines] = useKept<ReelScriptLine[]>('reel', 'lines', [], true);
  const [linesText, setLinesText] = useKept('reel', 'linesText', '', true);
  const [voices, setVoices] = useState<EdgeVoice[]>([]);
  const [voiceName, setVoiceName] = useKept('reel', 'voiceName', '', true);
  // The narration is the free Edge voice or the user's voice endpoint (APP-463); the page redraws when that choice changes.
  const [, bumpVoiceSource] = useState(0);
  const voiceReady = pageVoiceReady(voiceName);
  const [voiceNote, setVoiceNote] = useKept('reel', 'voiceNote', '');
  const [captionsOn, setCaptionsOn] = useKept('reel', 'captionsOn', true, true);
  const [captionStyleId, setCaptionStyleId] = useKept<string>('reel', 'captionStyleId', DEFAULT_CAPTION_STYLE['paper-notes'], true);
  const [music, setMusic] = useKept<{ name: string; bytes: Uint8Array; mime: string } | null>('reel', 'music', null);
  const [musicLevel, setMusicLevel] = useKept('reel', 'musicLevel', 0.32, true);
  const [musicBrief, setMusicBrief] = useKept<MusicBrief>('reel', 'musicBrief', { prompt: '', mood: '' }, true);
  const [musicBusy, setMusicBusy] = useKept<null | 'brief' | 'music'>('reel', 'musicBusy', null);
  const [musicNote, setMusicNote] = useKept('reel', 'musicNote', '');
  const [track, setTrack] = useKept<(ReelVoiceTrack & { items: MediaItem[] }) | null>('reel', 'track', null);
  const [busy, setBusy] = useKept<null | 'script' | 'site' | 'voice' | 'render' | 'batch' | 'variants' | 'versions' | 'presenter'>('reel', 'busy', null);
  const [progress, setProgress] = useKept('reel', 'progress', 0);
  const [renderStarted, setRenderStarted] = useKept('reel', 'renderStarted', false);
  const [error, setError] = useKept('reel', 'error', '');
  const [result, setResult] = useKept<{ path: string; seconds: number; added: boolean } | null>('reel', 'result', null);
  const [previewT, setPreviewT] = useKept('reel', 'previewT', 1, true);
  const jobRef = useKeptRef('reel', 'jobRef', '');
  const [channel, setChannel] = useKept<Channel | null>('reel', 'channel', null, true);
  const [channelRefresh, setChannelRefresh] = useState(0);
  /** The channel's voice, kept until the voice list has loaded, and its caption look, kept when the look changes. */
  const channelVoice = useKeptRef('reel', 'channelVoice', '');
  const channelCaption = useKeptRef('reel', 'channelCaption', '');
  /** The topic the script on the page was written from. */
  const writtenTopic = useKeptRef('reel', 'writtenTopic', '');
  const rtl = getReelLanguage(language).rtl;

  useEffect(() => {
    let alive = true;
    fetchEdgeVoices().then((all) => { if (alive) { setVoices(all); setVoiceNote(''); } }).catch((e: unknown) => { if (alive) setVoiceNote(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, []);

  const languageVoices = useMemo(() => voices.filter((voice) => voice.locale.toLowerCase().startsWith(`${language}-`)), [voices, language]);
  useEffect(() => {
    if (channelVoice.current && languageVoices.some((voice) => voice.name === channelVoice.current)) { setVoiceName(channelVoice.current); channelVoice.current = ''; return; }
    // Before the voice list has arrived there is nothing to choose from: keep the chosen voice.
    if (!voices.length) return;
    if (!languageVoices.some((voice) => voice.name === voiceName)) setVoiceName((languageVoices.find((voice) => voice.gender === 'Female') ?? languageVoices[0])?.name ?? '');
  }, [voices.length, languageVoices, voiceName]);
  // These react to a change, not to the page being opened again.
  const lookChanged = useChanged('reel', 'look');
  const presenterChanged = useChanged('reel', 'presenter');
  const linesChanged = useChanged('reel', 'lines');
  useEffect(() => { if (lookChanged([look])) setCaptionStyleId(channelCaption.current || DEFAULT_CAPTION_STYLE[look]); }, [look]);
  useEffect(() => () => { if (jobRef.current) void window.electron?.reel?.cancel({ jobId: jobRef.current }); }, []);

  // The timeline everything is placed on: the recorded voice, or an estimate of it until there is one. In Synced mode every word shows on its own time.
  const timeline = useMemo(() => track ?? (lines.length ? estimateTrack(lines, language) : null), [track, lines, language]);
  const preview = useMemo(() => (timeline ? { lines: animation === 'synced' ? syncedLines(timeline) : timeline.lines, totalSeconds: timeline.totalSeconds } : estimatePreview(lines, language)), [timeline, animation, lines, language]);
  const visuals = useMemo(() => (mode === 'catalogue' ? [] : planVisuals(lines, pictureRefs(pictures), { wordCards, overrides: prunedOverrides(cueOverrides, pictures) })), [mode, lines, pictures, wordCards, cueOverrides]);
  const placed = useMemo(() => (timeline && visuals.length ? placeVisuals(visuals, timeline, animation) : []), [timeline, visuals, animation]);
  useEffect(() => {
    let alive = true;
    for (const picture of pictures) {
      if (images[picture.id]) continue;
      const image = new Image();
      image.onload = () => { if (alive) setImages((all) => ({ ...all, [picture.id]: image })); };
      image.src = picture.url;
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pictures]);
  const stage = useMemo<StageVisual[]>(() => placed.flatMap((item): StageVisual[] => (item.visual.kind === 'word' ? [{ kind: 'word', text: item.visual.label, start: item.start, end: item.end }] : images[item.visual.id] ? [{ kind: 'picture', image: images[item.visual.id], start: item.start, end: item.end }] : [])), [placed, images]);
  useEffect(() => { setPreviewT((t) => Math.min(t, Math.max(0, preview.totalSeconds - 0.1))); }, [preview.totalSeconds]);

  // A presenter video belongs to the voice, picture and provider it was made for: changing any of them clears it.
  useEffect(() => { if (!presenterChanged([track, presenterFile, presenterMode])) return; setPresenterVideo(null); setPresenterConfirm(false); setPresenterStatus(''); }, [track, presenterFile, presenterMode]);
  const presenterCheck = useMemo(() => checkPresenter({ track, hasImage: !!presenterFile, mode: presenterMode }), [track, presenterFile, presenterMode]);

  const pickPresenterPicture = async (file: File | undefined) => {
    if (!file) { setPresenterFile(null); return; }
    if (!file.type.startsWith('image/')) { setError('The presenter needs a picture file (PNG or JPG).'); return; }
    const base64 = bytesToBase64(new Uint8Array(await file.arrayBuffer()));
    setError('');
    setPresenterFile({ name: file.name, base64, mimeType: file.type, url: `data:${file.type};base64,${base64}` });
  };

  const makePresenter = async () => {
    const bridge = window.electron?.reel;
    if (!track || !presenterFile) return;
    if (!bridge?.presenterAudio) { setError('The presenter needs the desktop app.'); return; }
    setError(''); setPresenterConfirm(false); setBusy('presenter'); setPresenterStatus('');
    try {
      const clipBytes: Uint8Array[] = [];
      for (const clip of track.clips) clipBytes.push(await readBytes(clip.url));
      const trackForMain = { ...track, clips: track.clips.map((clip) => ({ ...clip, url: '' })) };
      const made = await makePresenterVideo({ track, image: { base64: presenterFile.base64, mimeType: presenterFile.mimeType }, mode: presenterMode }, {
        audio: async () => {
          const result = await bridge.presenterAudio({ track: trackForMain, clipBytes });
          if (!result.ok || !result.bytes) throw new Error(result.error || 'The voice for the presenter could not be made.');
          return { base64: bytesToBase64(result.bytes), mimeType: result.mimeType || 'audio/wav' };
        },
        generate: async (request) => {
          const { generateAvatarVideo } = await import('../services/avatarGeneration');
          const item = await generateAvatarVideo({ ...request, onStatus: setPresenterStatus });
          onAddGeneratedMedia?.(item); // paid for: kept in the Media Bin whatever is changed next (audit F-0307)
          return { url: item.url, duration: item.duration };
        },
        fetchBytes: readBytes,
        onStatus: setPresenterStatus,
      });
      setPresenterVideo({ bytes: made.bytes, seconds: made.seconds }); setPresenterStatus('');
    } catch (e) { fail(e); setPresenterStatus(''); } finally { setBusy(null); }
  };

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));
  const changeLines = (next: ReelScriptLine[]) => { setLines(next); setLinesText(linesToText(next)); setTrack(null); setResult(null); };

  const fetchSite = async () => {
    // A new reading replaces the list: the facts of the page read before are dropped at once, so a page that cannot be read does not leave another
    // site's facts behind to be written into this ad (seen live on 2026-12-03: blender.org refused, and the ad was written from rust-lang.org's facts). Facts typed by hand stay.
    setError(''); setBusy('site'); setSite(null); setFacts((all) => keepOwnFacts(all));
    try {
      const read = await readSite(siteUrl, fetchPage);
      setSite(read); setFacts((all) => [...read.facts, ...keepOwnFacts(all)]);
      if (!productName.trim()) setProductName(read.siteName || read.facts.find((f) => f.kind === 'title')?.text.split(/\s[-|–—]\s/)[0] || '');
      if (read.language && REEL_LANGUAGES.some((l) => l.id === read.language)) setLanguage(read.language as ReelLanguageId);
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const readFeed = (text: string) => {
    setError(''); setBatch({});
    const read = parseCatalogue(text);
    if (!read.products.length) { setProducts([]); setFeedNote(''); setError('No products were found. Use a CSV export or an XML product feed with a title for every product.'); return; }
    setProducts(read.products.map((product) => ({ ...product, selected: true })));
    setFeedNote(`${read.products.length} products read from the ${read.format.toUpperCase()} file${read.skipped ? `, ${read.skipped} rows skipped (no title or repeated)` : ''}${read.truncated ? '. Only the first 200 are used' : ''}.`);
  };
  const pickFeedFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setFeedText(text.length > 200_000 ? '' : text);
    readFeed(text);
  };

  const makeBatch = async () => {
    const bridge = window.electron?.reel;
    const chosen = products.filter((product) => product.selected);
    if (!chosen.length) return;
    if (!bridge) { setError('Making videos needs the desktop app.'); return; }
    if (!voiceReady) { setError('Pick a voice first.'); return; }
    setError('');
    const folder = await bridge.chooseFolder();
    if (!folder.ok || !folder.folder) { if (!folder.canceled) setError(folder.error || 'The folder could not be chosen.'); return; }
    setBatchFolder(folder.folder); setBatch({}); setBusy('batch'); setProgress(0); stopRef.current = false;
    const taken = new Set<string>();
    try {
      const { speakScripted } = await import('../services/voiceScripted');
      await runCatalogueBatch(chosen, {
        script: (product) => makeAdScript(productToAdInput(product, { language, lengthSec, cta, audience }), askText),
        voice: (lines) => voiceLines(lines, pageVoiceSettings(voiceName), speakScripted),
        render: async (track, product) => {
          const jobId = `reel-${Date.now().toString(36)}-${product.id}`;
          jobRef.current = jobId;
          const stop = bridge.onProgress((data) => { if (data.jobId === jobId) setProgress(data.fraction); });
          try {
            const payload = await buildRenderPayload({
              jobId, track, look, rtl, captionStyleId: captionsOn ? captionStyleId : null, format, brand: brand || undefined, outDir: folder.folder,
              suggestedName: productFileName(product, taken), music: music ? { bytes: music.bytes, mime: music.mime, level: musicLevel } : null,
              animation,
            }, readBytes);
            const done = await bridge.render(payload);
            if (!done.ok || !done.path) throw new Error(done.canceled ? 'Stopped.' : done.error || 'The video could not be made.');
            return { path: done.path };
          } finally { stop(); jobRef.current = ''; }
        },
      }, { onStatus: (result) => setBatch((all) => ({ ...all, [result.id]: result })), shouldStop: () => stopRef.current });
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const stopBatch = () => { stopRef.current = true; if (jobRef.current) void window.electron?.reel?.cancel({ jobId: jobRef.current }); };

  // The other versions belong to the script they were written for: editing the script clears them.
  useEffect(() => { if (!linesChanged([lines])) return; setVariants([]); setVResults({}); setVNote(''); setVConfirm(false); }, [lines]);
  const variantAllowed = useMemo(() => [...lines.map((line) => line.text), topic, scriptText, cta, ...(mode === 'site' ? [...factsForPrompt(facts), offer, productName, audience] : [])], [lines, topic, scriptText, cta, mode, facts, offer, productName, audience]);
  const variantFlags = useMemo(() => Object.fromEntries(variants.map((variant) => [variant.number, variantClaims(variant, variantAllowed, language)])), [variants, variantAllowed, language]);
  // A version the claim check flags is shown with the reason and is never made.
  const chosenVariants = variants.filter((variant) => vSelected[variant.number] !== false && !(variantFlags[variant.number] ?? []).length);
  const canVersions = splitScriptParts(lines) !== null && mode !== 'catalogue';

  const writeVersions = async () => {
    const parts = splitScriptParts(lines);
    if (!parts) return;
    setError(''); setBusy('variants'); setVResults({}); setVConfirm(false);
    try {
      const site = mode === 'site';
      const reply = await askText(buildVariantsPrompt({ lines, count: vCount, language, facts: site ? factsForPrompt(facts) : undefined, offer: site ? offer : undefined }));
      const made = combineVariants(lines, parseVariantsReply(reply, { hook: parts.hook.text, cta: parts.cta?.text }), vCount);
      if (made.length < 2) { setVariants([]); setVNote('The model did not give any different hooks that could be used. Try again.'); return; }
      setVariants(made); setVSelected({}); setVNote(shortfallNote(made, vCount));
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const makeVersions = async () => {
    const bridge = window.electron?.reel;
    if (!chosenVariants.length) return;
    if (!bridge) { setError('Making videos needs the desktop app.'); return; }
    if (!voiceReady) { setError('Pick a voice first.'); return; }
    if (chosenVariants.length > 3 && !vConfirm) { setVConfirm(true); return; }
    setVConfirm(false); setError('');
    const folder = await bridge.chooseFolder();
    if (!folder.ok || !folder.folder) { if (!folder.canceled) setError(folder.error || 'The folder could not be chosen.'); return; }
    setVFolder(folder.folder); setVResults({}); setBusy('versions'); setProgress(0); vStopRef.current = false;
    const base = reelTitle(mode === 'site' ? productName : topic, lines);
    try {
      const { speakScripted } = await import('../services/voiceScripted');
      const voice = pageVoiceSettings(voiceName);
      await runVariants(chosenVariants, {
        claims: (variant) => variantFlags[variant.number] ?? [],
        speak: async (text) => {
          const item = await speakScripted(text, voice);
          return { url: item.url, duration: item.duration ?? estimateWordTimings(text, 2, 0).slice(-1)[0]?.end ?? 2, wordTimings: item.wordTimings, wordTimingSource: item.wordTimingSource };
        },
        render: async (track, variant) => {
          const jobId = `reel-${Date.now().toString(36)}-v${variant.number}`;
          jobRef.current = jobId;
          const stop = bridge.onProgress((data) => { if (data.jobId === jobId) setProgress(data.fraction); });
          try {
            const payload = await buildRenderPayload({
              jobId, track, look, rtl, captionStyleId: captionsOn ? captionStyleId : null, format, brand: brand || undefined, outDir: folder.folder,
              suggestedName: variantFileName(base, variant), music: music ? { bytes: music.bytes, mime: music.mime, level: musicLevel } : null,
              animation, visuals: visualsForRender(visuals, pictures),
            }, readBytes);
            const done = await bridge.render(payload);
            if (!done.ok || !done.path) throw new Error(done.canceled ? 'Stopped.' : done.error || 'The video could not be made.');
            return { path: done.path };
          } finally { stop(); jobRef.current = ''; }
        },
      }, { onStatus: (result) => setVResults((all) => ({ ...all, [result.number]: result })), shouldStop: () => vStopRef.current });
    } catch (e) { fail(e); } finally { setBusy(null); }
  };
  const stopVersions = () => { vStopRef.current = true; if (jobRef.current) void window.electron?.reel?.cancel({ jobId: jobRef.current }); };

  const editFact = (id: string, patch: Partial<SiteFact>) => setFacts((all) => all.map((f) => (f.id === id ? { ...f, ...patch } : f)));

  // Checked live against the current lines, so editing a flagged line (or ticking the fact) clears the warning.
  const claims = useMemo(() => (mode === 'site' ? unsupportedClaims(lines, [...factsForPrompt(facts), offer, productName, audience, cta], language) : []), [mode, lines, facts, offer, productName, audience, cta, language]);
  const thinNote = useMemo(() => (mode === 'site' ? thinFactsNote(factsForPrompt(facts), offer, lengthSec, language) : null), [mode, facts, offer, lengthSec, language]);
  const [ownText, setOwnText] = useKept('reel', 'ownText', '', true);
  const addOwnFact = () => { const made = ownFact(ownText); if (!made) return; setFacts((all) => [...all, made]); setOwnText(''); };

  const writeAd = async () => {
    setError(''); setBusy('script');
    try {
      const made = await makeAdScript({ productName, audience, offer, facts: factsForPrompt(facts), language, lengthSec, cta }, askText);
      changeLines(made.lines);
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const chooseChannel = (next: Channel | null) => {
    setChannel(next);
    channelVoice.current = ''; channelCaption.current = '';
    if (!next) return;
    const from = reelFromChannel(next);
    if (from.language) setLanguage(from.language);
    if (from.lengthSec) setLengthSec(from.lengthSec);
    if (from.format) setFormat(from.format);
    if (from.voice) { channelVoice.current = from.voice; if (voices.length) setVoiceName(from.voice); }
    setCaptionsOn(from.captionsOn);
    if (from.captionStyleId) { channelCaption.current = from.captionStyleId; setCaptionStyleId(from.captionStyleId); }
    if (from.music) setMusicBrief({ prompt: from.music, mood: '' });
    if (from.audience) setAudience(from.audience);
    setTrack(null); setResult(null);
  };

  const writeScript = async () => {
    setError(''); setBusy('script');
    try {
      const request = mode === 'topic' ? { mode: 'topic', topic, language, lengthSec, cta, notes: channel ? reelFromChannel(channel).scriptNotes : undefined } as const : { mode: 'script', script: scriptText } as const;
      changeLines(await makeScriptLines(request, askText));
      writtenTopic.current = mode === 'topic' ? topic.trim() : '';
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const speak = async () => {
    setError(''); setBusy('voice'); setProgress(0); setResult(null);
    try {
      if (!voiceReady) throw new Error('Pick a voice first.');
      const { speakScripted } = await import('../services/voiceScripted');
      const spoken = await voiceLines(lines, pageVoiceSettings(voiceName), speakScripted, (done, total) => setProgress(done / total));
      setTrack(spoken);
      setPreviewT(spoken.lines[0]?.start ?? 0);
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const render = async () => {
    const bridge = window.electron?.reel;
    if (!track) return;
    if (!bridge) { setError('Exporting the video needs the desktop app.'); return; }
    setError(''); setBusy('render'); setProgress(0); setRenderStarted(false); setResult(null);
    const jobId = `reel-${Date.now().toString(36)}`;
    jobRef.current = jobId;
    const stop = bridge.onProgress((data) => { if (data.jobId === jobId) { setRenderStarted(true); setProgress(data.fraction); } });
    try {
      const payload = await buildRenderPayload({
        jobId, track, look, rtl, captionStyleId: captionsOn ? captionStyleId : null, format, brand: brand || undefined, suggestedName: reelTitle(mode === 'site' ? productName : topic, lines),
        music: music ? { bytes: music.bytes, mime: music.mime, level: musicLevel } : null,
        presenter: presenterVideo && presenterOn ? { bytes: presenterVideo.bytes, size: presenterSize, corner: presenterCorner, shape: presenterShape } : null,
        animation, visuals: visualsForRender(visuals, pictures),
      }, readBytes);
      const done = await bridge.render(payload);
      if (done.ok && done.path) {
        setResult({ path: done.path, seconds: done.seconds ?? track.totalSeconds, added: false });
        const made = writtenTopic.current;
        if (channel && mode === 'topic' && made) void saveChannels(getScriptGenStore(), (all) => markTopicUsed(all, channel.id, made)).then(() => { notifyLibraryChanged(); setChannelRefresh((n) => n + 1); }).catch(() => { /* the reel is made; only the topic mark is missing */ });
      } else if (!done.canceled) setError(done.error || 'The reel could not be made.');
    } catch (e) { fail(e); } finally { stop(); jobRef.current = ''; setBusy(null); }
  };

  const addToProject = () => {
    if (!result) return;
    onAddGeneratedMedia(reelMediaItem(result.path, result.seconds, reelTitle(mode === 'site' ? productName : topic, lines)));
    setResult({ ...result, added: true });
  };

  const assistantBrief = async () => {
    setMusicBusy('brief'); setMusicNote('');
    try {
      setMusicBrief(await writeMusicBrief({ lines, language, seconds: preview.totalSeconds, lookName: LOOKS.find((entry) => entry.id === look)?.name }, { ask: askText }));
      setMusicNote('Brief written from the script. Change it if you like, then make the music.');
    } catch (e) { setMusicNote(e instanceof Error ? e.message : String(e)); } finally { setMusicBusy(null); }
  };

  const assistantMusic = async () => {
    setMusicBusy('music'); setMusicNote('Composing with Lyria 2. This uses one generation on your music provider.');
    try {
      const bed = await makeMusicBed(musicBrief, preview.totalSeconds, { compose: composeMusic, read: async (url) => { const response = await fetch(url); return { bytes: new Uint8Array(await response.arrayBuffer()), mime: response.headers.get('content-type') ?? undefined }; } });
      setMusic(bed);
      setMusicNote(`Music added to the reel: ${bed.name}. It is looped and lowered under the voice.`);
    } catch (e) { setMusicNote(e instanceof Error ? e.message : String(e)); } finally { setMusicBusy(null); }
  };

  const pickMusic = async (file: File | undefined) => {
    if (!file) { setMusic(null); return; }
    setMusic({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type || 'audio/mpeg' });
  };

  const canWrite = mode === 'topic' ? topic.trim().length > 0 : mode === 'script' ? scriptText.trim().length > 0 : productName.trim().length > 0 && facts.some((f) => f.kept);
  const words = lines.reduce((sum, line) => sum + line.text.split(/\s+/).filter(Boolean).length, 0);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-4 lg:flex-row" data-testid="reel-maker">
      <div className="flex w-full min-w-0 flex-col gap-3 lg:w-[26rem] lg:shrink-0">
        <header>
          <h1 className="text-base font-semibold text-fg">Reel Maker</h1>
          <p className="text-xs text-fg-muted">A voiced, captioned video (vertical, square or wide) from a topic, your own script or a website. Check every fact before you post it: the writer is told not to invent numbers, prices or offers, but it can still be wrong.</p>
        </header>

        <ReelChannelPicker disabled={busy !== null} refresh={channelRefresh} channelId={channel?.id ?? ''} topic={topic} onChannel={chooseChannel} onTopic={(next) => { setMode('topic'); setTopic(next); }} />

        <div className="flex gap-1" role="tablist" aria-label="Where the script comes from">
          {([['topic', 'From a topic'], ['script', 'My own script'], ['site', 'From a website'], ['catalogue', 'From a catalogue']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)} className={`app-button text-xs ${mode === id ? 'app-primary' : 'app-secondary'}`} data-testid={`reel-mode-${id}`}>{label}</button>
          ))}
        </div>

        {mode === 'catalogue' ? (
          <div className="flex flex-col gap-2 text-xs text-fg-muted" data-testid="reel-catalogue">
            <p>One video per product from your store's product file: a CSV export (Shopify, WooCommerce, a sheet) or an XML feed (Google Merchant). Each ad uses only that product's own title, brand and description, and the price only if the file has one.</p>
            <FileButton text="Choose product file" accept=".csv,.tsv,.xml,.txt,text/csv,text/xml" onChange={(e) => void pickFeedFile(e.target.files?.[0])} aria-label="Product file" data-testid="reel-feed-file" />
            <textarea className="app-input min-h-[64px] font-mono text-[11px]" value={feedText} onChange={(e) => setFeedText(e.target.value)} placeholder="…or paste the file's text here" aria-label="Product file text" data-testid="reel-feed-text" />
            <button type="button" className="app-button app-secondary" disabled={!feedText.trim() || busy !== null} onClick={() => readFeed(feedText)} data-testid="reel-feed-read">Read the products</button>
            {feedNote && <p data-testid="reel-feed-note">{feedNote}</p>}
            {products.length > 0 && (
              <>
                <div className="flex gap-3"><button type="button" className="underline" onClick={() => setProducts((all) => all.map((p) => ({ ...p, selected: true })))}>All</button><button type="button" className="underline" onClick={() => setProducts((all) => all.map((p) => ({ ...p, selected: false })))}>None</button></div>
                <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-md border border-fg/10 p-2" aria-label="Products" data-testid="reel-products">
                  {products.map((product) => {
                    const result = batch[product.id];
                    return (
                      <li key={product.id} className="flex flex-col gap-0.5">
                        <label className="flex items-start gap-2">
                          <input type="checkbox" className="mt-0.5" checked={product.selected} disabled={busy === 'batch'} onChange={(e) => setProducts((all) => all.map((p) => (p.id === product.id ? { ...p, selected: e.target.checked } : p)))} />
                          <span className="min-w-0 flex-1 truncate text-fg" title={product.title}>{product.title}</span>
                          <span className="shrink-0">{product.price || 'no price'}</span>
                        </label>
                        {result && result.status !== 'waiting' && (
                          <p className="pl-6 text-[11px]" data-testid={`reel-product-${result.status}`}>
                            {result.status === 'done' ? `Saved: ${result.path}` : result.status === 'needs-review' ? `Needs review, not made: ${(result.claims ?? []).map((c) => `“${c.token}”`).join(', ')} is not in this product's file.` : result.status === 'error' ? `Failed: ${result.error}` : result.status === 'skipped' ? 'Skipped.' : `${result.status}…`}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <label className="flex flex-col gap-1">Who it is for (optional)
                  <input className="app-input" value={audience} onChange={(e) => setAudience(e.target.value)} />
                </label>
              </>
            )}
          </div>
        ) : mode === 'site' ? (
          <div className="flex flex-col gap-2 text-xs text-fg-muted" data-testid="reel-site">
            <div className="flex gap-2">
              <input className="app-input min-w-0 flex-1" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} placeholder="https://your-product.com" aria-label="Website address" data-testid="reel-site-url" />
              <button type="button" className="app-button app-secondary" disabled={!siteUrl.trim() || busy !== null} onClick={() => void fetchSite()} data-testid="reel-site-fetch">{busy === 'site' ? 'Reading…' : 'Fetch and fill'}</button>
            </div>
            <p>Only the page's own words are read. Untick or edit anything that is wrong; the ad can use only what stays ticked, plus your offer below.</p>
            {(site || facts.length > 0) && (
              <ul className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-md border border-fg/10 p-2" aria-label="Facts from the website" data-testid="reel-facts">
                {facts.map((fact) => (
                  <li key={fact.id} className="flex items-start gap-2">
                    <input type="checkbox" className="mt-1" checked={fact.kept} onChange={(e) => editFact(fact.id, { kept: e.target.checked })} aria-label={`Use: ${fact.text}`} />
                    <span className="w-[4.5rem] shrink-0 pt-1 text-[10px] uppercase tracking-wide">{fact.kind === 'own' ? 'yours' : fact.kind}</span>
                    <input className="app-input min-w-0 flex-1 text-xs" value={fact.text} onChange={(e) => editFact(fact.id, { text: e.target.value })} aria-label={`${fact.kind} text`} />
                    <button type="button" className="px-1 text-fg-muted hover:text-fg" onClick={() => setFacts((all) => all.filter((f) => f.id !== fact.id))} aria-label="Delete this fact">×</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <input className="app-input min-w-0 flex-1" value={ownText} onChange={(e) => setOwnText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOwnFact(); } }} placeholder="Or type a fact about the product yourself" aria-label="Add your own fact" data-testid="reel-own-fact" />
              <button type="button" className="app-button app-secondary" disabled={ownText.trim().length < 3} onClick={addOwnFact} data-testid="reel-add-fact">Add</button>
            </div>
            <label className="flex flex-col gap-1">Product name
              <input className="app-input" value={productName} onChange={(e) => setProductName(e.target.value)} data-testid="reel-product" />
            </label>
            <label className="flex flex-col gap-1">Who it is for (optional)
              <input className="app-input" value={audience} onChange={(e) => setAudience(e.target.value)} placeholder="Busy parents" />
            </label>
            <label className="flex flex-col gap-1">Offer (optional; the only place a price, discount or deadline can come from)
              <input className="app-input" value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="20% off until Friday" data-testid="reel-offer" />
            </label>
            {thinNote && <p className="text-warn dark:text-amber-400" data-testid="reel-thin-facts">{thinNote}</p>}
            <p className="text-[11px]">Pictures and logos on a website belong to its owner. Use them only if you have the right to.</p>
            <SitePictures siteUrl={site?.url ?? siteUrl} pictures={pictures} setPictures={setPictures} disabled={busy !== null} />
          </div>
        ) : mode === 'topic' ? (
          <label className="flex flex-col gap-1 text-xs text-fg-muted">What is the reel about?
            <textarea className="app-input min-h-[72px]" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="For example: three habits that make mornings easier" data-testid="reel-topic" />
          </label>
        ) : (
          <label className="flex flex-col gap-1 text-xs text-fg-muted">Your script (used word for word, cut into short lines)
            <textarea className="app-input min-h-[120px]" value={scriptText} onChange={(e) => setScriptText(e.target.value)} data-testid="reel-script" />
          </label>
        )}

        <div className="grid grid-cols-2 gap-2 text-xs text-fg-muted">
          <label className="flex flex-col gap-1">Language
            <select className="app-select" value={language} onChange={(e) => { setLanguage(e.target.value as ReelLanguageId); setTrack(null); }} data-testid="reel-language">
              {REEL_LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
          {mode !== 'script' && (
            <label className="flex flex-col gap-1">Length
              <select className="app-select" value={lengthSec} onChange={(e) => setLengthSec(Number(e.target.value))} data-testid="reel-length">
                {REEL_LENGTHS.map((n) => <option key={n} value={n}>{n} seconds</option>)}
              </select>
            </label>
          )}
          {mode !== 'script' && (
            <label className="col-span-2 flex flex-col gap-1">Call to action (optional)
              <input className="app-input" value={cta} onChange={(e) => setCta(e.target.value)} placeholder="Follow for more" />
            </label>
          )}
        </div>

        {mode === 'catalogue' ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="app-button app-primary" disabled={!products.some((p) => p.selected) || !voiceReady || busy !== null} onClick={() => void makeBatch()} data-testid="reel-batch-make">{busy === 'batch' ? `Making videos… ${Math.round(progress * 100)}%` : `Make ${products.filter((p) => p.selected).length} videos`}</button>
            {busy === 'batch' && <button type="button" className="app-button app-secondary" onClick={stopBatch} data-testid="reel-batch-stop">Stop</button>}
            {batchFolder && <span className="break-all text-[11px] text-fg-muted">Saving to {batchFolder}</span>}
          </div>
        ) : (
        <button type="button" className="app-button app-primary" disabled={!canWrite || busy !== null} onClick={() => void (mode === 'site' ? writeAd() : writeScript())} data-testid="reel-write">
          {busy === 'script' ? 'Writing…' : mode === 'script' ? 'Cut into lines' : mode === 'site' ? 'Write the ad script' : 'Write the script'}
        </button>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-xs text-fg-muted">Look</legend>
          <div className="grid max-h-[26rem] grid-cols-2 gap-2 overflow-y-auto pr-1" role="radiogroup" aria-label="Reel look">
            {LOOKS.map((entry) => (
              <button key={entry.id} type="button" role="radio" aria-checked={look === entry.id} onClick={() => { setLook(entry.id); setResult(null); }} title={entry.blurb}
                className={`flex flex-col gap-1 rounded-lg border p-2 text-left ${look === entry.id ? 'border-accent bg-accent/10' : 'border-fg/10 bg-card hover:bg-fg/5'}`} data-testid={`reel-look-${entry.id}`}>
                <FrameCanvas look={entry.id} lines={SAMPLE_LINES} t={1.2} rtl={false} width={108} height={192} brand={brand || undefined} label={`${entry.name} sample`} className="mx-auto w-full max-w-[96px]" />
                <span className="text-xs font-semibold text-fg">{entry.name}</span>
                <span className="text-[11px] leading-tight text-fg-muted">{entry.blurb}</span>
              </button>
            ))}
          </div>
        </fieldset>

        {mode !== 'catalogue' && (
          <PicturesPanel lines={lines} animation={animation} setAnimation={(value) => { setAnimation(value); setResult(null); }} pictures={pictures} setPictures={(next) => { setPictures(next); setResult(null); }} wordCards={wordCards} setWordCards={setWordCards} placed={placed} overrides={cueOverrides} setOverrides={setCueOverrides} voiced={!!track} disabled={busy !== null} />
        )}
        {mode === 'catalogue' && (
          <fieldset className="flex flex-col gap-1 text-xs text-fg-muted" data-testid="reel-animation-catalogue">
            <legend className="mb-0.5">Animation</legend>
            {(['synced', 'classic'] as const).map((id) => <label key={id} className="flex items-center gap-2"><input type="radio" name="reel-animation-catalogue" checked={animation === id} onChange={() => setAnimation(id)} /> {id === 'synced' ? 'Synced to the voice' : 'Classic layouts'}</label>)}
          </fieldset>
        )}

        <div className="flex flex-col gap-2 text-xs text-fg-muted">
          <label className="flex flex-col gap-1">Shape of the video
            <select className="app-select" value={format} onChange={(e) => { setFormat(e.target.value as ReelFormatId); setResult(null); }} data-testid="reel-format">
              {(Object.keys(REEL_FORMATS) as ReelFormatId[]).map((id) => <option key={id} value={id}>{REEL_FORMATS[id].label}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2" data-testid="reel-brand">
            <span>Brand colour</span>
            <input type="color" value={brand || '#3366ff'} onChange={(e) => setBrand(e.target.value)} aria-label="Brand colour" />
            {(site?.assets.colours ?? []).map((colour) => (
              <button key={colour} type="button" className="h-5 w-5 rounded-full border border-fg/20" style={{ background: colour }} onClick={() => setBrand(colour)} title={`Use ${colour} from the website`} aria-label={`Use ${colour}`} />
            ))}
            {brand && <button type="button" className="underline" onClick={() => setBrand('')}>Clear</button>}
          </div>
          <VoiceSourceSelect onChange={() => { setTrack(null); bumpVoiceSource((n) => n + 1); }} testId="reel-voice-source" />
          <label className="flex flex-col gap-1">Voice (free Edge voices)
            <select className="app-select" value={voiceName} onChange={(e) => { channelVoice.current = ''; setVoiceName(e.target.value); setTrack(null); }} disabled={!languageVoices.length} data-testid="reel-voice">
              {languageVoices.length === 0 && <option value="">{voiceNote || 'No voice for this language'}</option>}
              {languageVoices.map((v) => <option key={v.name} value={v.name}>{v.friendlyName || v.name} ({v.gender})</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={captionsOn} onChange={(e) => setCaptionsOn(e.target.checked)} data-testid="reel-captions" /> Burn in captions</label>
          {captionsOn && (
            <label className="flex flex-col gap-1">Caption look
              <select className="app-select" value={captionStyleId} onChange={(e) => setCaptionStyleId(e.target.value)}>
                {CAPTION_STYLES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1">Music bed (optional audio file, looped and lowered under the voice)
            <FileButton text="Choose audio file" accept="audio/*" onChange={(e) => void pickMusic(e.target.files?.[0])} data-testid="reel-music" />
          </label>
          <details className="flex flex-col gap-1" data-testid="reel-music-assistant">
            <summary className="cursor-pointer">Or let the music assistant make it</summary>
            <div className="mt-1 flex flex-col gap-1">
              <button type="button" className="app-button app-secondary" disabled={musicBusy !== null || lines.length === 0} onClick={() => void assistantBrief()} data-testid="reel-music-brief">{musicBusy === 'brief' ? 'Writing the brief…' : 'Write a brief from the script'}</button>
              <textarea className="app-input min-h-[70px] text-xs" value={musicBrief.prompt} onChange={(e) => setMusicBrief({ ...musicBrief, prompt: e.target.value })} placeholder="Warm acoustic guitar, slow build, hopeful. Or write the brief yourself." aria-label="Music brief" data-testid="reel-music-prompt" />
              <button type="button" className="app-button app-secondary" disabled={musicBusy !== null || !musicBrief.prompt.trim()} onClick={() => void assistantMusic()} data-testid="reel-music-make">{musicBusy === 'music' ? 'Composing…' : 'Make the music'}</button>
              <span className="text-[11px] text-fg-muted">Makes one instrumental piece of about 30 seconds with Lyria 2 and repeats it when the reel is longer. It needs your Replicate key and uses credit. The file you pick above is replaced.</span>
              {musicNote && <span className="text-[11px]" role="status" data-testid="reel-music-note">{musicNote}</span>}
            </div>
          </details>
          {music && (
            <label className="flex items-center justify-between gap-2">Music level
              <input type="range" min={0.05} max={0.8} step={0.01} value={musicLevel} onChange={(e) => setMusicLevel(Number(e.target.value))} aria-label="Music level" />
            </label>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <section className="flex flex-col gap-1" aria-label="Script lines">
          <label className="text-xs text-fg-muted" htmlFor="reel-lines">Script lines — one per row; edit, add or delete rows{words ? ` (${words} words)` : ''}</label>
          <textarea id="reel-lines" className="app-input min-h-[140px] font-mono text-xs" dir={rtl ? 'rtl' : 'ltr'} value={linesText} onChange={(e) => { setLinesText(e.target.value); setLines(textToLines(e.target.value, lines)); setTrack(null); setResult(null); }} placeholder="Write the script above, or type lines here." data-testid="reel-lines" />
        </section>

        {claims.length > 0 && (
          <div className="rounded-md border border-warn/50 bg-warn/10 p-2 text-xs text-fg" role="alert" data-testid="reel-claims">
            <p className="font-semibold">Check these before you record: the script says something your facts and offer do not.</p>
            <ul className="mt-1 list-disc pl-4">{claims.map((claim, i) => <li key={`${claim.line}-${claim.token}-${i}`}>{describeClaim(claim, lines)}</li>)}</ul>
            <p className="mt-1">Edit the line, or add the fact to the ticked facts or the offer.</p>
          </div>
        )}

        {canVersions && (
          <section className="flex flex-col gap-2 rounded-md border border-fg/10 p-2 text-xs text-fg-muted" aria-label="Versions to test" data-testid="reel-versions">
            <h3 className="text-sm font-semibold text-fg">Versions to test</h3>
            <p>Your script stays version 1. The other versions keep the body as it is and change only the first line and the last line. Post them and compare the real results yourself: this tool does not say which one will win.</p>
            {!splitScriptParts(lines)?.cta && <p data-testid="reel-vnocta">Your last line is not marked as a call to action, so only the first line changes.</p>}
            <div className="flex flex-wrap items-center gap-3">
              <span>How many in all</span>
              {VARIANT_COUNTS.map((n) => (
                <label key={n} className="flex items-center gap-1"><input type="radio" name="reel-vcount" checked={vCount === n} disabled={busy !== null} onChange={() => { setVCount(n); setVariants([]); setVResults({}); setVNote(''); setVConfirm(false); }} data-testid={`reel-vcount-${n}`} /> {n}</label>
              ))}
            </div>
            <p data-testid="reel-vcost">{(() => {
              const cost = variants.length ? variantCost(chosenVariants) : plannedCost(lines, vCount);
              return `${variants.length ? 'This will take' : 'Up to'}: ${variants.length ? '' : '1 question to the writing model, then '}${cost.spokenLines} lines to speak (about ${cost.spokenCharacters} letters; the Edge voice is free, it matters only for a voice paid by the letter) and ${cost.renders} videos to make. The body is spoken once and shared.`;
            })()}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="app-button app-secondary" disabled={busy !== null} onClick={() => void writeVersions()} data-testid="reel-vwrite">{busy === 'variants' ? 'Writing…' : variants.length ? 'Write them again' : `Write ${alternativesNeeded(vCount)} other versions`}</button>
            </div>
            {vNote && <p role="status" data-testid="reel-vnote">{vNote}</p>}
            {variants.length > 0 && (
              <>
                <ul className="flex flex-col gap-1.5" aria-label="Versions" data-testid="reel-vlist">
                  {variants.map((variant) => {
                    const flags = variantFlags[variant.number] ?? [];
                    const result = vResults[variant.number];
                    return (
                      <li key={variant.number} className="flex flex-col gap-0.5">
                        <label className="flex items-start gap-2">
                          <input type="checkbox" className="mt-0.5" checked={vSelected[variant.number] !== false} disabled={busy === 'versions'} onChange={(e) => setVSelected((all) => ({ ...all, [variant.number]: e.target.checked }))} />
                          <span className="min-w-0 flex-1 text-fg"><b>{variant.label}{variant.number === 1 ? ' (your script)' : ''}</b>: {variant.hook}{variant.cta ? <> … <i>{variant.cta}</i></> : null}</span>
                        </label>
                        {flags.length > 0 && <p className="pl-6 text-warn dark:text-amber-400" data-testid="reel-vflag">Needs review, will not be made: {flags.map((c) => `“${c.token}”`).join(', ')} is not in your script, facts or offer.</p>}
                        {result && result.status !== 'waiting' && result.status !== 'needs-review' && (
                          <p className="pl-6 text-[11px]" data-testid={`reel-vstatus-${result.status}`}>{result.status === 'done' ? `Saved: ${result.path}` : result.status === 'error' ? `Failed: ${result.error}` : result.status === 'skipped' ? 'Skipped.' : `${result.status}…`}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {vConfirm && (
                  <div className="rounded-md border border-warn/50 bg-warn/10 p-2 text-fg" role="alert" data-testid="reel-vconfirm">
                    <p>This makes {chosenVariants.length} videos, one after another, and may take a while. Make them?</p>
                    <div className="mt-1 flex gap-2"><button type="button" className="app-button app-primary" onClick={() => void makeVersions()} data-testid="reel-vconfirm-yes">Yes, make {chosenVariants.length} videos</button><button type="button" className="app-button app-secondary" onClick={() => setVConfirm(false)}>Not now</button></div>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="app-button app-primary" disabled={!chosenVariants.length || !voiceReady || busy !== null} onClick={() => void makeVersions()} data-testid="reel-vmake">{busy === 'versions' ? `Making videos… ${Math.round(progress * 100)}%` : `Make ${chosenVariants.length} videos`}</button>
                  {busy === 'versions' && <button type="button" className="app-button app-secondary" onClick={stopVersions} data-testid="reel-vstop">Stop</button>}
                  {vFolder && <span className="break-all text-[11px]">Saving to {vFolder}</span>}
                </div>
              </>
            )}
          </section>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="app-button app-primary" disabled={!lines.length || !voiceReady || busy !== null} onClick={() => void speak()} data-testid="reel-voice-it">
            {busy === 'voice' ? `Recording the voice… ${Math.round(progress * 100)}%` : track ? 'Record the voice again' : 'Record the voice'}
          </button>
          <span className="text-[11px] text-fg-muted">{track ? `${track.totalSeconds.toFixed(1)} s, ${track.clips.filter((c) => c.timing === 'voice').length}/${track.clips.length} lines timed by the voice` : lines.length ? `About ${preview.totalSeconds.toFixed(0)} s (estimate until the voice is recorded)` : ''}</span>
        </div>

        <section className="flex flex-col gap-2 rounded-md border border-fg/10 p-2 text-xs text-fg-muted" aria-label="Presenter" data-testid="reel-presenter">
          <h3 className="text-sm font-semibold text-fg">Presenter (optional, paid)</h3>
          <p>A talking presenter in a corner of the video, lip-synced to the reel's own voice. It uses a paid provider, charged by the second of speech, and is added to a single video (not to batches or versions).</p>
          <p data-testid="reel-presenter-notice">{PRESENTER_NOTICE}</p>
          <label className="flex flex-col gap-1">Picture of the presenter
            <FileButton text="Choose picture" accept="image/png,image/jpeg,image/webp" onChange={(e) => void pickPresenterPicture(e.target.files?.[0])} data-testid="reel-presenter-file" />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1">Provider
              <select className="app-select" value={presenterMode} onChange={(e) => setPresenterMode(e.target.value as PresenterMode)} data-testid="reel-presenter-mode">
                {offeredModels(PRESENTER_MODES, presenterMode).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1">Size
              <select className="app-select" value={presenterSize} onChange={(e) => setPresenterSize(e.target.value as PresenterSize)} data-testid="reel-presenter-size">{PRESENTER_SIZES.map((v) => <option key={v} value={v}>{v}</option>)}</select>
            </label>
            <label className="flex items-center gap-1">Corner
              <select className="app-select" value={presenterCorner} onChange={(e) => setPresenterCorner(e.target.value as PresenterCorner)} data-testid="reel-presenter-corner">{PRESENTER_CORNERS.map((v) => <option key={v} value={v}>{v.replace('-', ' ')}</option>)}</select>
            </label>
            <label className="flex items-center gap-1">Shape
              <select className="app-select" value={presenterShape} onChange={(e) => setPresenterShape(e.target.value as PresenterShape)} data-testid="reel-presenter-shape">{PRESENTER_SHAPES.map((v) => <option key={v} value={v}>{v}</option>)}</select>
            </label>
          </div>
          <p>{getPresenterMode(presenterMode).limitNote}</p>
          <ModelStopNote id={presenterMode} />
          {track && presenterFile && <p data-testid="reel-presenter-cost">Cost: {presenterCheck.cost.label}.</p>}
          {track && presenterFile && presenterCheck.refusal && <p className="text-danger dark:text-red-400" role="alert" data-testid="reel-presenter-refusal">{presenterCheck.refusal}</p>}
          {presenterCheck.warning && <p className="text-warn dark:text-amber-400" data-testid="reel-presenter-warning">{presenterCheck.warning}</p>}
          {!track && <p>Record the voice first: the presenter speaks the reel's own voice.</p>}
          {presenterConfirm && (
            <div className="rounded-md border border-warn/50 bg-warn/10 p-2 text-fg" role="alert" data-testid="reel-presenter-confirm">
              <p>This sends the voice and the picture to {getPresenterMode(presenterMode).label} and charges {presenterCheck.cost.label}. The charge is not refunded if you do not like the result. Go ahead?</p>
              <div className="mt-1 flex gap-2"><button type="button" className="app-button app-primary" onClick={() => void makePresenter()} data-testid="reel-presenter-yes">Yes, spend about ${presenterCheck.cost.dollars.toFixed(2)}</button><button type="button" className="app-button app-secondary" onClick={() => setPresenterConfirm(false)}>Not now</button></div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="app-button app-secondary" disabled={!presenterCheck.ok || busy !== null || !!presenterVideo} onClick={() => setPresenterConfirm(true)} data-testid="reel-presenter-make">{busy === 'presenter' ? 'Making the presenter…' : presenterVideo ? 'Presenter ready' : 'Make the presenter video'}</button>
            {presenterVideo && <label className="flex items-center gap-1"><input type="checkbox" checked={presenterOn} onChange={(e) => setPresenterOn(e.target.checked)} data-testid="reel-presenter-use" /> Use it in the video</label>}
            {presenterStatus && <span role="status" data-testid="reel-presenter-status">{presenterStatus}</span>}
          </div>
        </section>

        <section className="flex flex-col items-center gap-2" aria-label="Preview">
          <div className={`relative w-full ${format === '16:9' ? 'max-w-[480px]' : format === '1:1' ? 'max-w-[360px]' : 'max-w-[270px]'}`}>
            <FrameCanvas look={look} lines={preview.lines} t={previewT} rtl={rtl} width={format === '16:9' ? 480 : format === '1:1' ? 360 : 270} height={format === '16:9' ? 270 : format === '1:1' ? 360 : 480} brand={brand || undefined} label="Reel preview" visuals={stage} />
            {presenterFile && presenterOn && (() => {
              const box = presenterBox(format, presenterSize, presenterCorner, presenterShape);
              const frame = REEL_FORMATS[format];
              return <img src={presenterFile.url} alt="Presenter position" className="pointer-events-none absolute object-cover object-top ring-2 ring-white/70" style={{ left: `${(box.x / frame.width) * 100}%`, top: `${(box.y / frame.height) * 100}%`, width: `${(box.width / frame.width) * 100}%`, height: `${(box.height / frame.height) * 100}%`, borderRadius: presenterShape === 'circle' ? '50%' : '12%' }} data-testid="reel-presenter-preview" />;
            })()}
          </div>
          <input type="range" className="w-full max-w-[270px]" min={0} max={Math.max(0.1, preview.totalSeconds)} step={0.05} value={previewT} onChange={(e) => setPreviewT(Number(e.target.value))} aria-label="Preview time" data-testid="reel-scrub" />
          <p className="text-[11px] text-fg-muted">Preview of the picture only; captions and sound are added when you make the video.</p>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="app-button app-primary" disabled={!track || busy !== null} onClick={() => void render()} data-testid="reel-make">
            {busy === 'render' ? renderButtonLabel(renderStarted, progress) : 'Make the video'}
          </button>
          {busy === 'render' && <button type="button" className="app-button app-secondary" onClick={() => void window.electron?.reel?.cancel({ jobId: jobRef.current })}>Cancel</button>}
          {!track && lines.length > 0 && <span className="text-[11px] text-fg-muted">Record the voice first.</span>}
        </div>

        {error && (
          <div className="rounded-md border border-danger/40 bg-danger/10 p-2 text-xs text-fg" role="alert" data-testid="reel-error">
            {error}{/api key/i.test(error) && <> <button type="button" className="underline" onClick={onOpenSettings}>Open settings</button></>}
          </div>
        )}
        {result && (
          <div className="rounded-md border border-fg/10 bg-card p-2 text-xs text-fg" data-testid="reel-result">
            <p>Saved {result.seconds.toFixed(1)} s reel to <span className="break-all font-mono">{result.path}</span></p>
            <button type="button" className="app-button app-secondary mt-1 text-xs" disabled={result.added} onClick={addToProject}>{result.added ? 'Added to the media bin' : 'Add to the project'}</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReelMakerWorkspace;
