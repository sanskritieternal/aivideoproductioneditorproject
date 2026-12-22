import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { ShotPrompt } from '../types';
import { downloadTextFile } from '../utils/fcpxmlExport';
import { formatTimecode } from './framePlanner';
import { comparePace, HOOK_TEXT, MAX_REFERENCES, PACE_SENSITIVITY, paceCsv, planPace, readPace, type Pace, type PaceRaw, type PaceSensitivity } from './pacing';
import VideoSourceBox, { type VideoSource } from './VideoSourceBox';
import { ToolFrame, dangerButton, primaryButton, toolButton } from './toolUi';

type Item = { id: string; source: VideoSource; raw?: PaceRaw; level?: PaceSensitivity; hook?: number | null; error?: string };
const newItem = (source: VideoSource): Item => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, source });

/** Shots, talking and the hook of one video on a time line. All strips use the same scale, so lengths can be compared by eye. */
const PaceStrip: React.FC<{ name: string; pace: Pace; scale: number }> = ({ name, pace, scale }) => {
  const pct = (s: number) => `${(s / scale) * 100}%`;
  return (
    <div className="grid gap-1 md:grid-cols-[160px_1fr] items-center" data-testid="pace-strip">
      <div className="text-xs text-fg-muted truncate" title={name}>{name}</div>
      <div className="relative h-9" role="img" aria-label={`${name}: ${pace.shots.length} shots in ${formatTimecode(pace.duration)}, hook ${pace.hookAt === null ? 'not found' : `at ${formatTimecode(pace.hookAt)}`}`}>
        {pace.shots.map((s, i) => <div key={i} className="absolute top-0 h-5 bg-raised border-r border-line-strong" style={{ left: pct(s.start), width: pct(s.end - s.start) }} title={`Shot ${i + 1}: ${formatTimecode(s.start)} to ${formatTimecode(s.end)}`} />)}
        {pace.talk.map((s, i) => <div key={i} className="absolute top-6 h-2 rounded bg-accent" style={{ left: pct(s.start), width: pct(s.end - s.start) }} title={`Talking: ${formatTimecode(s.start)} to ${formatTimecode(s.end)}`} />)}
        {pace.hookAt !== null && <div className="absolute top-0 h-9 border-l-2 border-warn" style={{ left: pct(pace.hookAt) }} title={`Hook at ${formatTimecode(pace.hookAt)} (${HOOK_TEXT[pace.hookWhy]})`} />}
      </div>
    </div>
  );
};

/** Compare pace: measures local videos with ffmpeg and puts the numbers beside the user's own episode. Free; nothing is uploaded. */
const ComparePaceTool: React.FC<{ shots?: ShotPrompt[] }> = ({ shots = [] }) => {
  const [mine, setMine] = useState<Item | null>(null);
  const [usePlan, setUsePlan] = useState(false);
  const [references, setReferences] = useState<Item[]>([]);
  const [level, setLevel] = useState<PaceSensitivity>('normal');
  const [working, setWorking] = useState('');
  const [message, setMessage] = useState('');
  const job = useRef('');
  const stopped = useRef(false);
  const stop = () => { stopped.current = true; if (job.current) void window.electron?.pacing?.cancel({ jobId: job.current }); };
  useEffect(() => stop, []);

  const change = (id: string, patch: Partial<Item>) => {
    setMine((now) => (now?.id === id ? { ...now, ...patch } : now));
    setReferences((now) => now.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };
  const items = [...(mine && !usePlan ? [mine] : []), ...references];
  const waiting = items.filter((item) => !item.raw || item.level !== level);

  const measure = async () => {
    const tools = window.electron?.pacing;
    if (!tools) { setMessage('This tool reads video files with ffmpeg, so it works in the desktop app only.'); return; }
    stopped.current = false;
    setMessage('');
    for (const item of waiting) {
      if (stopped.current) break;
      setWorking(item.source.name);
      job.current = `pace-${item.id}`;
      try {
        const out = await tools.measure({ filePath: item.source.path, threshold: PACE_SENSITIVITY[level], jobId: job.current });
        if (out.ok) change(item.id, { raw: out as PaceRaw, level, error: undefined });
        else if (!out.canceled) change(item.id, { raw: undefined, error: out.error || 'The video could not be measured.' });
      } catch (error) { change(item.id, { raw: undefined, error: error instanceof Error ? error.message : String(error) }); }
    }
    job.current = '';
    setWorking('');
    if (stopped.current) setMessage('Stopped. Videos that were finished keep their numbers.');
  };

  const myPace = useMemo(() => (usePlan ? planPace(shots) : mine?.raw ? readPace(mine.raw, mine.hook) : null), [usePlan, shots, mine]);
  const measured = references.filter((item) => item.raw);
  const refPaces = measured.map((item) => readPace(item.raw!, item.hook));
  const rows = comparePace(myPace, refPaces);
  const scale = Math.max(1, myPace?.duration ?? 0, ...refPaces.map((p) => p.duration));
  const refName = (item: Item) => `Reference ${references.indexOf(item) + 1}`;

  const hookField = (item: Item) => item.raw && (
    <label className="flex items-center gap-2 text-xs text-fg-muted">Hook at second
      <input className="app-input w-24" type="number" min={0} max={item.raw.duration} step={0.1} value={item.hook ?? ''} placeholder={String(readPace(item.raw).hookAt ?? '')} onChange={(e) => change(item.id, { hook: e.target.value === '' ? null : Number(e.target.value) })} />
      <span className="text-fg-subtle">{HOOK_TEXT[readPace(item.raw, item.hook).hookWhy]}</span>
    </label>
  );

  return (
    <ToolFrame title="Compare pace" testId="compare-pace" intro="Measures how fast videos are cut, how much is talked, where the hook comes and how they end. Only numbers and times are read, so nothing of a reference's story is copied. It is free, and nothing is uploaded.">
      <p className="text-xs text-fg-muted">Use only videos that you may analyse.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-fg">My episode</h3>
          {shots.length > 0 && <label className="flex items-center gap-2 text-xs text-fg"><input type="checkbox" checked={usePlan} disabled={!!working} onChange={(e) => setUsePlan(e.target.checked)} />Use the storyboard plan of this project ({shots.length} shots)</label>}
          {!usePlan && <VideoSourceBox testId="pace-mine" source={mine?.source ?? null} disabled={!!working} onChange={(source) => setMine(source ? newItem(source) : null)} />}
          {usePlan && <p className="text-xs text-fg-muted">Uses the seconds of each shot. A shot without seconds gets the time its line needs, or 4 seconds.</p>}
          {!usePlan && mine?.error && <p className="text-xs text-danger" role="alert">{mine.error}</p>}
          {!usePlan && mine && hookField(mine)}
        </section>
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-fg">References ({references.length} of {MAX_REFERENCES})</h3>
          {references.map((item) => (
            <div key={item.id} className="rounded-lg border border-line bg-card p-2 space-y-1">
              <div className="flex items-center gap-2 text-xs text-fg">
                <span className="font-semibold shrink-0">{refName(item)}</span>
                <span className="truncate text-fg-muted" title={item.source.name}>{item.source.name}, {formatTimecode(item.source.duration)}</span>
                <button type="button" className={`${toolButton} ml-auto`} aria-label={`Remove ${refName(item)}`} disabled={!!working} onClick={() => setReferences((now) => now.filter((x) => x.id !== item.id))}><X size={12} /></button>
              </div>
              {item.error && <p className="text-xs text-danger" role="alert">{item.error}</p>}
              {hookField(item)}
            </div>
          ))}
          {references.length < MAX_REFERENCES && <VideoSourceBox testId="pace-reference" source={null} disabled={!!working} hint="Up to 60 minutes each." onChange={(source) => { if (source) setReferences((now) => [...now, newItem(source)]); }} />}
        </section>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs text-fg-muted flex items-center gap-2">Find cuts
          <select className="app-input" value={level} disabled={!!working} onChange={(e) => setLevel(e.target.value as PaceSensitivity)}>
            <option value="low">Fewer cuts</option><option value="normal">Normal</option><option value="high">More cuts</option>
          </select>
        </label>
        {working ? <button type="button" className={dangerButton} onClick={stop}>Stop</button>
          : <button type="button" className={primaryButton} disabled={!waiting.length} onClick={() => { void measure(); }}>Measure {waiting.length} video{waiting.length === 1 ? '' : 's'}</button>}
        <span className="text-[11px] text-fg-muted">Free, on this computer</span>
        {working && <span className="text-xs text-fg-muted" role="status">Measuring {working}…</span>}
        {message && <span className="text-xs text-fg-muted" role="status">{message}</span>}
      </div>
      {(myPace || refPaces.length > 0) && (
        <>
          <section className="rounded-lg border border-line bg-card p-3 space-y-2">
            {myPace && <PaceStrip name="My episode" pace={myPace} scale={scale} />}
            {measured.map((item, i) => <PaceStrip key={item.id} name={refName(item)} pace={refPaces[i]} scale={scale} />)}
            <p className="text-[11px] text-fg-muted">Blocks are shots, the line below them is talking, the upright line is the hook. Rest the pointer on a part to see its time.</p>
          </section>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-fg" data-testid="pace-table">
              <thead><tr className="text-left text-fg-muted border-b border-line"><th className="p-2">Measure</th><th className="p-2">My episode</th>{measured.map((item) => <th key={item.id} className="p-2">{refName(item)}</th>)}{measured.length > 1 && <th className="p-2">Middle of references</th>}<th className="p-2">My episode is</th></tr></thead>
              <tbody>{rows.map((row) => <tr key={row.key} className="border-b border-line"><th scope="row" className="p-2 text-left font-normal text-fg-muted">{row.label}</th><td className="p-2 font-semibold">{row.mine}</td>{row.references.map((cell, i) => <td key={i} className="p-2">{cell}</td>)}{measured.length > 1 && <td className="p-2">{row.middle}</td>}<td className="p-2">{row.note}</td></tr>)}</tbody>
            </table>
          </div>
          <button type="button" className={toolButton} onClick={() => downloadTextFile('pace-comparison.csv', paceCsv(myPace, refPaces), 'text/csv')}>Save as a table (CSV)</button>
          <p className="text-[11px] text-fg-muted">Talking is estimated from the sound. Singing can count as talking, and a whisper can be missed. These numbers describe pace, not quality.</p>
        </>
      )}
    </ToolFrame>
  );
};

export default ComparePaceTool;
