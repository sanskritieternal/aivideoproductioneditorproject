/** Step 1: the kind of story, the imported text, the report and the episode breaks. */
import React, { useRef, useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { readScriptFile, SCRIPT_IMPORT_ACCEPT } from '../services/scriptFileImport';
import { chaptersToText, countWords, describeImport } from '../services/scriptImport';
import { episodesFromText, lengthBreaks, namedBreaks, putEpisodes, roughEpisodeCount, splitParagraphs } from './episodeBreaks';
import { GENRE_CARDS, genreCard } from './genreCards';
import { askBreaks, askReport, BREAKS_SCHEMA, ideaPrompt, languageName, numberedStory, readIdeaPlan, SERIES_LANGUAGES } from './seriesAi';
import { newEpisode } from './series';
import type { StepProps } from './SeriesBuilder';
import { AiButton, Field, Panel, useTextModel } from './seriesUi';
import type { SeriesEpisode, StorySource } from './types';

const KINDS: Array<{ id: StorySource['kind']; name: string }> = [{ id: 'story', name: 'Novel or story' }, { id: 'script', name: 'Finished script' }, { id: 'idea', name: 'Idea or notes' }];
const SUITS = { well: 'It suits a micro drama', partly: 'It suits in part', poorly: 'It does not suit well' };

export const StoryStep: React.FC<StepProps> = ({ series, change, goTo }) => {
  const file = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<StorySource['kind']>(series.source?.kind ?? 'story');
  const [pasted, setPasted] = useState('');
  const [reading, setReading] = useState(false);
  const { busy, run } = useTextModel();
  const source = series.source;
  const rough = source ? roughEpisodeCount(source.text, series.episodeSeconds, source.kind) : 0;
  const [count, setCount] = useState<number | null>(null);
  const wanted = count ?? series.report?.episodes ?? (source ? rough : 5);
  const card = genreCard(series.genreId);

  const keep = async (text: string, name: string) => {
    if (!text.trim()) return;
    if (source && !(await confirmAction('Take this text as the story of the series? The story text that is here now is replaced. The episodes and their scripts stay.', { confirmLabel: 'Replace the story text' }))) return;
    setCount(null);
    setPasted('');
    await change((entry) => ({ ...entry, source: { name, kind, words: countWords(text), text }, report: undefined }));
  };
  const read = async (chosen: File | undefined) => {
    if (!chosen) return;
    setReading(true);
    try {
      const result = await readScriptFile(chosen);
      notify(describeImport(result));
      await keep(chaptersToText(result.chapters), result.name || chosen.name);
    } catch (error) { notify(error instanceof Error ? error.message : String(error), { tone: 'error' }); } finally { setReading(false); }
  };
  const putIn = async (episodes: SeriesEpisode[]) => {
    const saved = await change((entry) => putEpisodes(entry, episodes));
    if (!saved) return;
    notify(`${episodes.length} ${episodes.length === 1 ? 'episode' : 'episodes'} made. You can move each break in the season grid.`, { tone: 'success' });
    goTo('season');
  };
  const cut = () => {
    if (!source) return;
    const paragraphs = splitParagraphs(source.text);
    const named = namedBreaks(paragraphs);
    void putIn(episodesFromText(source.text, source.kind, named.length && count === null ? named : lengthBreaks(paragraphs, wanted)));
  };
  const shortened = source ? numberedStory(source.text) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="The series">
        <Field label="Title" value={series.title} onSave={(title) => { void change((entry) => ({ ...entry, title: title.trim() || entry.title })); }} />
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs text-fg-muted"><span className="mb-1 block">Language of the dialogue</span><select className="app-select w-full text-sm" value={series.language} onChange={(event) => { const language = event.target.value; void change((entry) => ({ ...entry, language })); }}>{SERIES_LANGUAGES.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}</select></label>
          <Field label="Seconds in one episode" type="number" value={String(series.episodeSeconds)} onSave={(value) => { const seconds = Math.min(600, Math.max(15, Math.round(Number(value) || 90))); void change((entry) => ({ ...entry, episodeSeconds: seconds })); }} />
        </div>
        <Field label="The idea in a few sentences" rows={4} value={series.idea} onSave={(idea) => { void change((entry) => ({ ...entry, idea })); }} />
        <div>
          <p className="mb-1 text-xs text-fg-muted">Kind of story</p>
          <div className="flex flex-wrap gap-2">{GENRE_CARDS.map((entry) => <button key={entry.id} type="button" aria-pressed={series.genreId === entry.id} className={`ck-setup__chip${series.genreId === entry.id ? ' ck-setup__chip--on' : ''}`} onClick={() => { void change((old) => ({ ...old, genreId: old.genreId === entry.id ? '' : entry.id })); }}>{entry.name}</button>)}</div>
        </div>
        {card && (
          <div className="space-y-2 rounded-lg border border-line bg-surface p-3 text-xs text-fg">
            <p>{card.about}</p>
            {([['Viewers expect', card.expect], ['Hooks that work', card.hooks], ['Worn-out plots', card.wornOut]] as const).map(([title, lines]) => <div key={title}><p className="font-semibold">{title}</p><ul className="list-disc pl-4 text-fg-muted">{lines.map((line) => <li key={line}>{line}</li>)}</ul></div>)}
          </div>
        )}
      </Panel>
      <Panel title="Import a story or script">
        <label className="text-xs text-fg-muted">This text is a <select className="app-select mt-1 text-sm" value={kind} onChange={(event) => setKind(event.target.value as StorySource['kind'])}>{KINDS.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="app-button app-secondary" disabled={reading} onClick={() => file.current?.click()}>{reading ? 'Reading...' : 'Choose a file (EPUB, DOCX, PDF, TXT)'}</button>
          <input ref={file} type="file" accept={SCRIPT_IMPORT_ACCEPT} className="hidden" aria-label="Story or script file" onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ''; }} />
        </div>
        <label className="block text-xs text-fg-muted"><span className="mb-1 block">Or paste it here</span><textarea rows={4} className="app-textarea w-full text-sm text-fg" value={pasted} onChange={(event) => setPasted(event.target.value)} /></label>
        <button type="button" className="app-button app-secondary" disabled={!pasted.trim()} onClick={() => { void keep(pasted, 'Pasted text'); }}>Use this text</button>
        {source && (
          <div className="space-y-3 border-t border-line pt-3">
            <p className="text-xs text-fg"><strong>{source.name}</strong>: {source.words.toLocaleString('en-US')} words. By length alone: about {rough} {rough === 1 ? 'episode' : 'episodes'}.</p>
            {shortened?.shortened && <p className="text-xs text-warn">The text is long. The text model gets the start and end of each paragraph{shortened.sent < shortened.total ? `, up to paragraph ${shortened.sent} of ${shortened.total}` : ''}.</p>}
            <AiButton name="Report" busy={busy} onClick={() => { void run('Report', async (ask) => { const report = await askReport(series, ask, new Date().toISOString()); await change((entry) => ({ ...entry, report })); }); }} />
            {series.report && (
              <div className="space-y-2 rounded-lg border border-line bg-surface p-3 text-xs text-fg">
                <p className="font-semibold">{SUITS[series.report.suits]}: about {series.report.episodes} episodes</p>
                <p className="text-fg-muted">{series.report.why}</p>
                {series.report.strengths.length > 0 && <p><strong>Strong:</strong> {series.report.strengths.join('; ')}</p>}
                {series.report.risks.map((risk) => <div key={risk.risk}><p><strong>Risk:</strong> {risk.risk}</p>{risk.quote && <blockquote className="border-l-2 border-line-strong pl-2 text-fg-muted" dir="auto">{risk.quote}</blockquote>}{risk.fix && <p className="text-fg-muted">What to do: {risk.fix}</p>}</div>)}
              </div>
            )}
          </div>
        )}
        <div className="space-y-2 border-t border-line pt-3">
          <label className="text-xs text-fg-muted">Number of episodes <input type="number" min={1} max={120} className="app-input mt-1 w-20 text-sm" value={wanted} onChange={(event) => setCount(Math.min(120, Math.max(1, Math.round(Number(event.target.value) || 1))))} /></label>
          {source && source.kind !== 'idea' ? (
            <>
              <div className="flex flex-wrap items-center gap-2"><button type="button" className="app-button app-secondary" onClick={cut}>Find breaks without AI</button><span className="text-[11px] text-fg-muted">Free. It uses the headings in the text, or the length.</span></div>
              <AiButton name="Find breaks" busy={busy} primary onClick={() => { void run('Find breaks', async (ask) => { const result = await askBreaks(series, wanted, ask); await putIn(episodesFromText(source.text, source.kind, result.starts, result.plans.map((plan, index) => ({ ...plan, title: plan.title || `Episode ${index + 1}` })))); }); }} />
            </>
          ) : (
            <AiButton name="Plan the season" busy={busy} primary disabled={!series.idea.trim() && !source} onClick={() => { void run('Plan the season', async (ask) => { const plans = readIdeaPlan(await ask(ideaPrompt(series, wanted), BREAKS_SCHEMA)); await putIn(plans.map((plan, index) => newEpisode({ ...plan, title: plan.title || `Episode ${index + 1}` }))); }); }} />
          )}
        </div>
      </Panel>
    </div>
  );
};
