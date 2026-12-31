/** Avatar page, Swap character: a saved character takes the place of a person in a clip (plan 103, ADD-02). */
import { takeHandSpend } from '../../services/spendGuard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AvatarProfile, MediaItem, ReferenceItem } from '../../types';
import LikenessConsentCard from '../../components/LikenessConsentCard';
import { PriceLine } from '../../components/PriceLine';
import { checkLikeness, type LikenessAnswer } from '../../services/aiChange';
import { SWAP_MODELS, planSwapPieces, swapModel, swapProblem, swapUnits, type SwapModelId, type SwapResolution } from '../../services/characterSwap';
import { runCharacterSwap } from '../../services/characterSwapRun';
import { findVideoCuts } from '../../services/burstVideoSplit';
import { hasFalAudioAccess } from '../../services/falAudioService';
import { notify } from '../../services/appDialogs';
import { getVideoDuration } from '../../utils/helpers';

/** A clip handed over by another page. With `onTake` the result also becomes a new take there; false = that project is not open any more. */
export type SwapSeed = { url: string; name: string; onTake?: (item: MediaItem) => boolean };
type Props = { seed?: SwapSeed | null; mediaItems: MediaItem[]; references: ReferenceItem[]; avatars: AvatarProfile[]; onAddGeneratedMedia?: (item: MediaItem) => void };
type Chosen = { id: string; replaces: string };

const clock = (seconds: number) => `${seconds.toFixed(1)} s`;

/** The original and the new clip, played together. The new one has the sound. */
const BeforeAfter: React.FC<{ before: { url: string; start: number }; after: string }> = ({ before, after }) => {
  const left = useRef<HTMLVideoElement>(null);
  const right = useRef<HTMLVideoElement>(null);
  const follow = () => {
    if (!left.current || !right.current) return;
    const at = before.start + right.current.currentTime;
    if (Math.abs(left.current.currentTime - at) > 0.15) left.current.currentTime = at;
  };
  return (
    <div className="grid gap-2 sm:grid-cols-2" data-testid="swap-before-after">
      <figure><figcaption className="mb-1 text-xs text-fg-muted">Before</figcaption>
        <video ref={left} src={before.url} muted playsInline onLoadedMetadata={follow} className="w-full rounded-lg bg-black" aria-label="Before the swap" /></figure>
      <figure><figcaption className="mb-1 text-xs text-fg-muted">After (plays both)</figcaption>
        <video ref={right} src={after} controls playsInline onPlay={() => { follow(); void left.current?.play().catch(() => undefined); }} onPause={() => left.current?.pause()} onSeeked={follow} onTimeUpdate={follow} className="w-full rounded-lg bg-black" aria-label="After the swap" /></figure>
    </div>
  );
};

const SwapTab: React.FC<Props> = ({ seed, mediaItems, references, avatars, onAddGeneratedMedia }) => {
  const videos = mediaItems.filter((item) => item.type === 'video' && item.url);
  const characters = useMemo(() => [
    ...references.filter((item) => item.type === 'character' && item.imageUrl).map((item) => ({ id: item.id, name: item.name, imageUrl: item.imageUrl!, from: 'project' })),
    ...avatars.filter((item) => item.imageUrl).map((item) => ({ id: item.id, name: item.name, imageUrl: item.imageUrl!, from: 'saved avatar' })),
  ], [references, avatars]);
  const [videoId, setVideoId] = useState('');
  const [upload, setUpload] = useState<SwapSeed | null>(seed ?? null);
  const [length, setLength] = useState(0);
  const [from, setFrom] = useState('0');
  const [to, setTo] = useState('');
  const [cuts, setCuts] = useState<number[] | null>(null);
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [modelId, setModelId] = useState<SwapModelId>('h3-recast');
  const [resolution, setResolution] = useState<SwapResolution>('768P');
  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState<LikenessAnswer | ''>('');
  const [person, setPerson] = useState('');
  const [characterOk, setCharacterOk] = useState(false);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<{ item: MediaItem; before: { url: string; start: number } } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => () => { if (upload) URL.revokeObjectURL(upload.url); }, [upload]);

  const bin = videos.find((item) => item.id === videoId) ?? null;
  const video = upload ?? (bin ? { name: bin.name, url: bin.url } : null);
  // A new video asks the question again: the answer was about the person in the other one.
  useEffect(() => {
    let stale = false;
    setLength(0); setFrom('0'); setTo(''); setAnswer(''); setPerson('');
    if (video) getVideoDuration(video.url).then((value) => { if (!stale) { setLength(value); setTo(String(Math.floor(value * 10) / 10)); } }).catch(() => { if (!stale) notify('This video could not be read. Use an MP4, MOV or WebM file.', { tone: 'error' }); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video?.url]);

  const start = Math.min(length, Math.max(0, Number(from) || 0));
  // A typed end that is the length without its last fraction means "to the end".
  const end = Math.abs((Number(to) || 0) - length) < 0.1 ? length : Math.min(length, Number(to) || 0);
  const seconds = Math.max(0, end - start);
  useEffect(() => {
    let stale = false;
    setCuts(null);
    if (!video || seconds <= 0) return undefined;
    const timer = setTimeout(() => {
      findVideoCuts(video.url, start, seconds).then((found) => { if (!stale) setCuts(found); }).catch(() => { if (!stale) setCuts([]); });
    }, 500);
    return () => { stale = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video?.url, start, seconds]);

  const model = swapModel(modelId);
  const canJoin = Boolean(window.electron?.media?.joinClips && window.electron?.media?.cutVideoData);
  const pieces = cuts ? planSwapPieces(seconds, cuts, model) : null;
  const people = chosen.flatMap((entry) => { const found = characters.find((item) => item.id === entry.id); return found ? [{ name: found.name, imageUrl: found.imageUrl, replaces: entry.replaces }] : []; });
  const consent = checkLikeness(answer, person);
  const problem = !video ? 'Choose a video first.'
    : !length ? 'Reading the video…'
      : seconds > 0 && !cuts ? 'Looking for cuts…'
        : seconds <= 0 ? 'The end must be after the start.'
          : swapProblem({ seconds, people: people.length, model, canJoin, pieces })
            || (!canJoin && start > 0.05 ? 'Only the desktop app can use a part of a video.' : '')
            || (!consent.ok ? consent.message : '')
            || (!characterOk ? 'Confirm where the character comes from.' : '')
            || (!hasFalAudioAccess() ? 'Swapping needs your fal key (Settings, AI providers).' : '');

  const toggle = (id: string) => setChosen((current) => (current.some((entry) => entry.id === id) ? current.filter((entry) => entry.id !== id) : model.people === 1 ? [{ id, replaces: '' }] : [...current, { id, replaces: '' }]));
  const run = () => {
    if (!video || !pieces || !cuts || !consent.consent) return;
    const before = { url: video.url, start };
    const onTake = upload?.onTake;
    setBusy('Starting…');
    setResult(null);
    takeHandSpend('fal').then(() => runCharacterSwap({
      source: { name: video.name, url: video.url, start, seconds, ...(bin && !upload ? { mediaId: bin.id } : {}) },
      people, modelId, resolution, prompt, pieces, cuts, consent: consent.consent,
      onStatus: (message) => { if (alive.current) setBusy(message); },
    }))
      .then((item) => {
        onAddGeneratedMedia?.(item);
        const taken = onTake?.(item) ?? false;
        notify(`The swap is done. "${item.name}" is in the Media Bin${taken ? ' and is a new take of the shot' : ''}.`, { tone: 'success' });
        if (alive.current) setResult({ item, before });
      })
      .catch((error) => {
        (error as { parts?: MediaItem[] })?.parts?.forEach((part) => onAddGeneratedMedia?.(part));
        notify(`The swap failed: ${error instanceof Error ? error.message : String(error)}`, { tone: 'error' });
      })
      .finally(() => { if (alive.current) setBusy(''); });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2" data-testid="swap-tab">
      <section className="bg-card/70 border border-line rounded-2xl p-4 flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Video</h2>
        <label className="flex flex-col gap-1 text-xs text-fg-muted">
          From the Media Bin
          <select className="app-input text-sm" aria-label="Video from the Media Bin" value={upload ? '' : videoId} disabled={Boolean(busy)} onChange={(event) => { setUpload(null); setVideoId(event.target.value); setResult(null); }}>
            <option value="">{videos.length ? 'Choose a video' : 'No videos in the Media Bin yet'}</option>
            {videos.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-fg-muted">
          Or from this computer
          <input className="app-input-file" type="file" accept="video/*" disabled={Boolean(busy)} aria-label="Video from this computer" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setUpload({ name: file.name, url: URL.createObjectURL(file) }); setResult(null); } }} />
        </label>
        {upload && <p className="text-xs text-fg-muted">{upload.name}</p>}
        {video && !result && <video src={video.url} controls className="w-full rounded-lg bg-black max-h-80" aria-label="Original video" />}
        {result && <BeforeAfter before={result.before} after={result.item.url} />}
        {video && length > 0 && (
          <div className="flex flex-wrap items-end gap-3 text-xs text-fg-muted">
            <label className="flex flex-col gap-1">From (seconds)<input type="number" min={0} max={length} step={0.1} className="app-input text-sm w-24" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
            <label className="flex flex-col gap-1">To (seconds)<input type="number" min={0} max={length} step={0.1} className="app-input text-sm w-24" value={to} onChange={(event) => setTo(event.target.value)} /></label>
            <span role="status">{!cuts ? 'Looking for cuts…' : `${clock(seconds)}, ${cuts.length ? `${cuts.length} cut${cuts.length === 1 ? '' : 's'} found` : 'one shot'}${pieces && pieces.length > 1 ? `, made in ${pieces.length} parts and joined again` : ''}`}</span>
          </div>
        )}
      </section>

      <section className="bg-card/70 border border-line rounded-2xl p-4 flex flex-col gap-3 text-sm">
        <h2 className="text-lg font-semibold">New character</h2>
        {characters.length ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label="Characters">
            {characters.map((item) => {
              const at = chosen.findIndex((entry) => entry.id === item.id);
              return (
                <button key={item.id} type="button" aria-pressed={at >= 0} onClick={() => toggle(item.id)} title={`${item.name} (${item.from})`} className={`relative rounded-lg border p-1 text-left ${at >= 0 ? 'border-accent bg-accent/10' : 'border-line hover:bg-fg/5'}`}>
                  <img src={item.imageUrl} alt="" className="aspect-square w-full rounded object-cover object-top" />
                  <span className="mt-1 block truncate text-xs">{at >= 0 && model.people > 1 ? `${at + 1}. ` : ''}{item.name}</span>
                </button>
              );
            })}
          </div>
        ) : <p className="text-xs text-fg-muted">No characters with a picture yet. Make one in Project work, Concept, or add an avatar on the first tab.</p>}
        {model.people > 1 && people.length > 0 && (
          <div className="flex flex-col gap-2">
            {chosen.map((entry, index) => { const item = characters.find((found) => found.id === entry.id); return item ? (
              <label key={entry.id} className="flex flex-col gap-1 text-xs text-fg-muted">
                Who does {item.name} replace? (optional)
                <input className="app-input text-sm" value={entry.replaces} placeholder={index ? 'the man in the blue shirt' : 'the woman on the left'} onChange={(event) => setChosen((current) => current.map((other) => (other.id === entry.id ? { ...other, replaces: event.target.value } : other)))} />
              </label>) : null; })}
            {people.length > 1 && <p className="text-xs text-fg-muted">Without these words, people are replaced from left to right in the order you chose.</p>}
          </div>
        )}
        <label className="flex flex-col gap-1 text-xs text-fg-muted">
          Model
          <select className="app-input text-sm" aria-label="Swap model" value={modelId} onChange={(event) => { const next = swapModel(event.target.value); setModelId(next.id); setChosen((current) => current.slice(0, next.people)); }}>
            {SWAP_MODELS.map((entry) => <option key={entry.id} value={entry.id}>{entry.label} ({entry.use})</option>)}
          </select>
        </label>
        {model.kind === 'swap' ? (
          <label className="flex flex-col gap-1 text-xs text-fg-muted">
            Size
            <select className="app-input text-sm" aria-label="Size" value={resolution} onChange={(event) => setResolution(event.target.value as SwapResolution)}>
              <option value="768P">768p</option><option value="1080P">1080p (costs more)</option>
            </select>
          </label>
        ) : <p className="text-xs text-fg-muted">This model makes a new picture: the place comes from the character&apos;s picture, not from your video.</p>}
        <label className="flex flex-col gap-1 text-xs text-fg-muted">
          Extra words (optional)
          <input className="app-input text-sm" value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Keep the red scarf" />
        </label>
        <LikenessConsentCard answer={answer} person={person} onAnswer={setAnswer} onPerson={setPerson} />
        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" className="mt-0.5" checked={characterOk} onChange={(event) => setCharacterOk(event.target.checked)} />
          <span>The new character is made up, or is a person who agreed to be shown this way.</span>
        </label>
        <p className="text-xs text-fg-muted">{canJoin ? 'The sound of your video is kept.' : 'The clip has the sound the model returns.'} The original stays. Exports get an AI label, which you can turn off in Export.</p>
        <div className="flex flex-wrap items-center gap-2">
          <PriceLine ask={{ provider: 'fal', kind: 'video', model: model.endpoint, units: pieces && cuts ? swapUnits(pieces, cuts, model, resolution) : undefined }} />
          <span className="flex-1" />
          <button type="button" className="app-button app-primary disabled:opacity-50" data-automation-id="swap.start" disabled={Boolean(busy) || Boolean(problem)} onClick={run}>{busy ? 'Working…' : 'Swap character'}</button>
        </div>
        {(busy || problem) && <p className="text-xs text-fg-muted" role="status">{busy || problem}</p>}
      </section>
    </div>
  );
};

export default SwapTab;
