import React, { useEffect, useMemo, useRef, useState } from 'react';
import { clipClock } from '../clipping/clipTypes';
import { buildSentences, sentenceOfWord } from '../clipping/sentences';
import { PriceLine } from '../components/PriceLine';
import { useKeysStayInside } from '../components/useKeysStayInside';
import { useDialogFocus } from '../hooks/useDialogFocus';
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';
import { clipProblem, cutRanges, joinRanges, rangesOfWords, sourceSpan, suggestCuts, wordsInClip, type CutResult } from './cutPlan';
import { hearClipWithServices, hearingRoute } from './hearApp';
import { knownWords, type Heard } from './hearClip';

type Props = {
  clip: TimelineClip;
  media: MediaItem;
  clips: TimelineClip[];
  tracks: TimelineTrack[];
  fps: number;
  onApply: (result: CutResult) => void;
  onClose: () => void;
};

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
const KIND_TEXT = { filler: 'Filler', maybe: 'Maybe a filler', pause: 'Pause' } as const;

/** The words of one timeline clip. Mark words, filler words or pauses; one button cuts them all from the timeline as one undo step. */
const TranscriptEditDialog: React.FC<Props> = ({ clip, media, clips, tracks, fps, onApply, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const span = useMemo(() => sourceSpan(clip), [clip]);
  const [heard, setHeard] = useState<Heard | null>(() => knownWords(media, span));
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [cut, setCut] = useState<ReadonlySet<number>>(new Set());
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [choice, setChoice] = useState<{ anchor: number; head: number } | null>(null);
  const [pauseOver, setPauseOver] = useState(0.8);
  const [pauseKeep, setPauseKeep] = useState(0.3);
  const [moveOthers, setMoveOthers] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(-1);
  useDialogFocus(ref, true, onClose);
  useKeysStayInside(ref);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const problem = clipProblem(clip, media, tracks);
  const words = heard?.words ?? [];
  const { first, last } = useMemo(() => wordsInClip(words, clip), [words, clip]);
  const sentences = useMemo(() => buildSentences(words), [words]);
  const shown = first < 0 ? [] : sentences.filter((entry) => entry.last >= first && entry.first <= last);
  const suggestions = useMemo(() => suggestCuts(words, span, { pauseOver, pauseKeep }), [words, span, pauseOver, pauseKeep]);
  const ticked = suggestions.filter((entry) => ticks[entry.id] ?? false);
  const ranges = useMemo(() => joinRanges([...rangesOfWords(words, cut, span), ...ticked]), [words, cut, span, ticked.map((entry) => `${entry.id}${entry.from}${entry.to}`).join()]);
  const preview = useMemo(() => {
    if (!ranges.length || problem) return { result: null, reason: '' };
    try { return { result: cutRanges(clips, clip.id, ranges, { tracks, fps, moveOthers, makeId: () => `clip-${Date.now()}-${Math.random().toString(16).slice(2, 10)}` }), reason: '' }; } catch (reason) { return { result: null, reason: messageOf(reason) }; }
  }, [ranges, clips, clip.id, tracks, fps, moveOthers, problem]);
  const route = hearingRoute((span.to - span.from) / 60);

  const listen = async () => {
    setError('');
    setStatus('Reading the sound…');
    try { const next = await hearClipWithServices(media, span, (text) => { if (alive.current) setStatus(text); }); if (alive.current) setHeard(next); } catch (reason) { if (alive.current) setError(messageOf(reason)); } finally { if (alive.current) setStatus(''); }
  };

  const low = choice ? Math.min(choice.anchor, choice.head) : -1;
  const high = choice ? Math.max(choice.anchor, choice.head) : -1;
  const setChosen = (removed: boolean, from = low, to = high) => {
    if (from < 0) return;
    setCut((now) => { const next = new Set(now); for (let i = from; i <= to; i += 1) if (removed) next.add(i); else next.delete(i); return next; });
  };
  const wholeSentence = (word = choice?.head ?? -1) => { if (word < 0) return; const sentence = sentences[sentenceOfWord(sentences, word)]; setChoice({ anchor: Math.max(first, sentence.first), head: Math.min(last, sentence.last) }); };
  const allCut = low >= 0 && Array.from({ length: high - low + 1 }, (_, i) => low + i).every((i) => cut.has(i));

  const onKey = (event: React.KeyboardEvent) => {
    if (first < 0) return;
    const head = choice?.head ?? first - 1;
    const go = (next: number) => { event.preventDefault(); const to = Math.max(first, Math.min(last, next)); setChoice({ anchor: event.shiftKey && choice ? choice.anchor : to, head: to }); document.getElementById(`tx-word-${to}`)?.scrollIntoView({ block: 'nearest' }); };
    if (event.key === 'ArrowRight') go(head + 1);
    else if (event.key === 'ArrowLeft') go(head - 1);
    else if (event.key === 'ArrowDown') go(sentences[sentenceOfWord(sentences, Math.max(first, head))].last + 1);
    else if (event.key === 'ArrowUp') go(sentences[Math.max(0, sentenceOfWord(sentences, Math.max(first, head)) - 1)].first);
    else if (event.key === 'Home') go(first);
    else if (event.key === 'End') go(last);
    else if (event.key === 'Delete' || event.key === 'Backspace' || event.key === ' ') { event.preventDefault(); setChosen(!allCut); }
    else if (event.key.toLowerCase() === 's' && !event.ctrlKey && !event.metaKey) { event.preventDefault(); wholeSentence(); }
  };

  // The small player leaves out what is marked, so the cut can be heard before it is made.
  const cutsNow = useRef(ranges);
  cutsNow.current = ranges;
  const speed = clip.speed || 1;
  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    const step = () => {
      const element = player.current;
      if (element) {
        const skip = cutsNow.current.find((range) => element.currentTime >= range.from && element.currentTime < range.to - 0.02);
        if (skip) element.currentTime = skip.to;
        if (element.currentTime >= span.to - 0.02) { element.pause(); }
        setAt(words.findIndex((word) => element.currentTime >= word.start && element.currentTime < word.end + 0.05));
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, words, span]);
  const play = () => {
    const element = player.current;
    if (!element) return;
    if (!element.paused) { element.pause(); return; }
    const from = choice ? words[low].start : element.currentTime;
    element.currentTime = from >= span.from && from < span.to - 0.1 ? from : span.from;
    element.playbackRate = Math.min(4, Math.max(0.25, speed));
    void element.play().catch(() => setError('This file cannot be played here. The words and the cuts still work.'));
  };

  const result = preview.result;
  return (
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} className="app-confirm" role="dialog" aria-modal="true" aria-labelledby="tx-title" data-automation-id="transcript-edit.dialog" style={{ width: 'min(64rem, 100%)' }}>
        <h2 id="tx-title" className="app-confirm__title">Edit by words: {media.name}</h2>
        {problem ? <p className="app-confirm__message" role="alert">{problem}</p> : !heard ? (
          <>
            <p className="app-confirm__message">{`The speech in this clip (${clipClock(span.to - span.from)}) is turned into words first. Then you delete words, and the timeline is cut for you. Your files are not changed.`}</p>
            <div className="flex items-center gap-3 flex-wrap">
              <button type="button" className="app-button app-primary" onClick={() => void listen()} disabled={Boolean(status) || !route.ready} data-automation-id="transcript-edit.listen">{status ? 'Working…' : 'Turn the speech into words'}</button>
              <PriceLine ask={route.price} />
              <span className="text-[11px] text-fg-muted">With {route.label}. Change it in Settings.</span>
            </div>
            {status && <p role="status" className="text-xs text-fg-muted">{status}</p>}
          </>
        ) : (
          <>
            {heard.estimated && <p className="text-xs text-warn" role="note">The service gave no exact times for these words. Listen to each cut before you use it, or choose another transcription service in Settings.</p>}
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="grid gap-2 content-start min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <button type="button" className="app-button app-secondary" disabled={low < 0} onClick={() => setChosen(!allCut)} data-automation-id="transcript-edit.mark">{allCut ? 'Keep these words' : 'Mark to cut'}</button>
                  <button type="button" className="app-button app-quiet" disabled={low < 0} onClick={() => wholeSentence()}>Whole sentence</button>
                  <button type="button" className="app-button app-quiet" onClick={play} aria-pressed={playing}>{playing ? 'Stop' : 'Listen with the cuts'}</button>
                  <button type="button" className="app-button app-quiet" disabled={!cut.size} onClick={() => setCut(new Set())}>Keep all words</button>
                </div>
                <div
                  role="listbox" aria-label="Words of the clip" aria-multiselectable="true" tabIndex={0} onKeyDown={onKey} aria-activedescendant={choice ? `tx-word-${choice.head}` : undefined}
                  className="overflow-y-auto rounded-lg border border-line bg-inset p-3 text-sm leading-7 select-none" style={{ height: '42vh' }} data-automation-id="transcript-edit.words"
                >
                  {!shown.length && <p className="text-fg-muted">No words are spoken in this clip.</p>}
                  {shown.map((sentence) => (
                    <p key={sentence.first} className="mb-1">
                      <span className="mr-2 text-[11px] text-fg-muted tabular-nums" aria-hidden="true">{clipClock(clip.start + (Math.max(sentence.start, span.from) - span.from) / speed)}</span>
                      {words.slice(Math.max(first, sentence.first), Math.min(last, sentence.last) + 1).map((word, n) => {
                        const i = Math.max(first, sentence.first) + n;
                        const gone = cut.has(i);
                        const chosen = i >= low && i <= high;
                        return (
                          <span
                            key={i} id={`tx-word-${i}`} role="option" aria-selected={chosen} aria-label={gone ? `${word.text}, will be cut` : word.text}
                            className={`cursor-pointer rounded px-0.5 ${gone ? 'line-through text-danger' : ''} ${i === at ? 'underline' : ''}`}
                            style={chosen ? { background: 'color-mix(in srgb, var(--app-accent) 30%, transparent)' } : undefined}
                            onMouseDown={(event) => { if (event.button === 0) setChoice({ anchor: event.shiftKey && choice ? choice.anchor : i, head: i }); }}
                            onMouseEnter={(event) => { if (event.buttons === 1) setChoice((now) => (now ? { ...now, head: i } : { anchor: i, head: i })); }}
                            onDoubleClick={() => wholeSentence(i)}
                          >{word.text}{' '}</span>
                        );
                      })}
                    </p>
                  ))}
                </div>
                <p className="text-[11px] text-fg-muted">Drag over words, or use the arrow keys with Shift. Double-click or S takes the whole sentence. Delete marks or unmarks.</p>
              </div>
              <div className="grid gap-2 content-start min-w-0">
                <video ref={player} src={media.url} preload="metadata" playsInline className="w-full rounded-lg bg-black" style={{ maxHeight: '9rem', display: media.type === 'audio' ? 'none' : undefined }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onLoadedMetadata={(event) => { event.currentTarget.currentTime = span.from; }} aria-label="The clip" />
                <h3 className="text-sm font-semibold">Filler words and long pauses</h3>
                <div className="flex gap-3 flex-wrap text-xs">
                  <label className="grid gap-1">Pause longer than (s)<input type="number" className="app-input" style={{ width: '6rem' }} min={0.3} max={10} step={0.1} value={pauseOver} onChange={(event) => setPauseOver(Math.max(0.3, Math.min(10, Number(event.target.value) || 0.8)))} /></label>
                  <label className="grid gap-1">Keep of it (s)<input type="number" className="app-input" style={{ width: '6rem' }} min={0} max={2} step={0.1} value={pauseKeep} onChange={(event) => setPauseKeep(Math.max(0, Math.min(2, Number(event.target.value) || 0)))} /></label>
                </div>
                <div className="flex gap-2 flex-wrap">
                  <button type="button" className="app-button app-secondary" disabled={!suggestions.some((entry) => entry.on)} onClick={() => setTicks(Object.fromEntries(suggestions.map((entry) => [entry.id, entry.on])))} data-automation-id="transcript-edit.tick-all">Tick the clear ones ({suggestions.filter((entry) => entry.on).length})</button>
                  <button type="button" className="app-button app-quiet" disabled={!ticked.length} onClick={() => setTicks({})}>Untick all</button>
                </div>
                <ul className="grid gap-1 overflow-y-auto rounded-lg border border-line bg-inset p-2 text-xs" style={{ maxHeight: '20vh' }} data-automation-id="transcript-edit.suggestions">
                  {!suggestions.length && <li className="text-fg-muted">None were found.</li>}
                  {suggestions.map((entry) => (
                    <li key={entry.id}>
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input type="checkbox" checked={ticks[entry.id] ?? false} onChange={(event) => setTicks((now) => ({ ...now, [entry.id]: event.target.checked }))} />
                        <span className="min-w-0"><span className="text-fg-muted">{KIND_TEXT[entry.kind]}, {(entry.to - entry.from).toFixed(1)} s:</span> {entry.text}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={moveOthers} onChange={(event) => setMoveOthers(event.target.checked)} />Move titles, captions and later clips on the other tracks along with the picture</label>
            <p className="text-xs" role="status" data-automation-id="transcript-edit.summary">
              {result?.ranges.length ? `${plural(result.ranges.length, 'cut')}: ${result.removedSeconds.toFixed(1)} s will go. The clip gets ${(clip.end - clip.start - result.removedSeconds).toFixed(1)} s long, in ${plural(result.pieces.length, 'piece')}. ${result.notes.join(' ')}` : 'Nothing is marked yet.'}
            </p>
          </>
        )}
        {(error || preview.reason) && <p role="alert" className="text-xs text-danger">{error || preview.reason}</p>}
        <div className="app-confirm__actions">
          <button type="button" className="app-button app-secondary" onClick={onClose}>Close</button>
          {heard && !problem && <button type="button" className="app-button app-primary" disabled={!result?.ranges.length} onClick={() => { if (result) onApply(result); }} data-automation-id="transcript-edit.apply">Cut from the timeline</button>}
        </div>
      </div>
    </div>
  );
};

export default TranscriptEditDialog;
