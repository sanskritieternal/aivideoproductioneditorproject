/** After the episode, tab 4: chapters of the video for YouTube, made from the parts of the script and the times of the footage check (plan 108, stage 9). */
import React, { useMemo, useState } from 'react';
import { notify } from '../services/appDialogs';
import { chapterRules, mergeStarts, parseClock, reportCues } from './afterHelpers';
import { chapterParts, chapterStarts, chaptersFromParts, formatChapters, formatTime } from './fidelity';
import { changeEpisode, findEpisode } from './series';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';
import type { ReportProps } from './FootageCheckPanel';

export const ChaptersPanel: React.FC<StepProps & Pick<ReportProps, 'report'>> = ({ series, change, episodeId, report }) => {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const info = findEpisode(series, episodeId);
  const episode = info?.episode;
  const parts = useMemo(() => (episode ? chapterParts(episode) : []), [episode]);
  const starts = useMemo(() => {
    if (!episode) return [];
    const auto = report ? chapterStarts(episode, reportCues(report)) : [];
    return mergeStarts(mergeStarts(episode.chapters ?? [], Object.fromEntries(auto.map((entry) => [entry.partId, formatTime(entry.seconds)]))), typed);
  }, [episode, report, typed]);
  if (!info || !episode) return <p className="text-sm text-fg-muted">Make an episode first.</p>;
  const duration = report?.durationSec;
  const result = chaptersFromParts(parts, starts, duration);
  const text = formatChapters(result.chapters, parts);
  const rules = chapterRules(starts, duration);
  const saved = episode.chapters ?? [];
  const same = saved.length === result.chapters.length && saved.every((entry, index) => entry.partId === result.chapters[index]?.partId && entry.seconds === result.chapters[index]?.seconds);
  const save = () => { void change((entry) => changeEpisode(entry, episodeId, { chapters: result.chapters })).then((done) => { if (done) notify('The chapters are saved with the episode.', { tone: 'success' }); }); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); notify('Copied. Paste it into the description of the video.', { tone: 'success' }); } catch { notify('Copy did not work here. Select the text and copy it yourself.', { tone: 'warning' }); }
  };
  return (
    <div className="space-y-4">
      <Panel title={`Chapters of episode ${info.number}`}>
        <p className="text-xs text-fg-muted">Each part of the script is a chapter. Its time comes from the footage check, or from the time you type here. A time you type wins.</p>
        {!parts.length && <p className="text-xs text-warn">This episode has no parts. Add parts on the Episodes step, or write scene headings in the script.</p>}
        {!report && <p className="text-xs text-fg-muted">No footage check was run in this window, so only saved and typed times are used. Run it on the Footage check tab to fill the times.</p>}
        <ul className="space-y-2">
          {parts.map((part) => {
            const start = starts.find((entry) => entry.partId === part.id);
            const bad = typed[part.id] !== undefined && typed[part.id] !== '' && parseClock(typed[part.id]) === null;
            return (
              <li key={part.id} className="flex flex-wrap items-center gap-2 text-xs text-fg">
                <span className="min-w-0 flex-1" dir="auto">{part.title || 'Part'}</span>
                <label className="text-fg-muted">Starts at <input aria-label={`Start time of ${part.title}`} className="app-input ml-1 w-24 text-sm text-fg" placeholder={start ? formatTime(start.seconds) : 'mm:ss'} value={typed[part.id] ?? ''} onChange={(event) => setTyped((own) => ({ ...own, [part.id]: event.target.value }))} /></label>
                <span className={bad ? 'text-danger' : 'text-fg-muted'}>{bad ? 'Write it like 1:05' : start ? formatTime(start.seconds) : 'no time yet'}</span>
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel title="YouTube rules">
        <ul className="space-y-1 text-xs">{rules.map((rule) => <li key={rule.id} className="flex gap-2 text-fg"><span className={rule.ok ? 'font-semibold text-success' : 'font-semibold text-warn'}>{rule.ok ? 'OK' : 'Not yet'}</span>{rule.text}</li>)}</ul>
        {result.reason && <p className="text-xs text-warn" role="status">{result.reason}</p>}
        {duration === undefined && <p className="text-[11px] text-fg-muted">The length of the last chapter is checked when a footage check gives the length of the video.</p>}
      </Panel>
      <Panel title="Text for the description">
        <textarea readOnly aria-label="Chapters text" rows={Math.max(3, result.chapters.length + 1)} className="app-textarea w-full font-mono text-sm text-fg" value={text} placeholder="The chapters appear here when the rules are met." dir="auto" />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="app-button app-secondary" disabled={!text} onClick={() => { void copy(); }}>Copy</button>
          <button type="button" className="app-button app-primary" disabled={!result.chapters.length || same} onClick={save}>{same && saved.length ? 'Saved' : 'Save the chapters'}</button>
        </div>
      </Panel>
    </div>
  );
};
