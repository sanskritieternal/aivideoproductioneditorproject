/** Step 10: publishing and cost (plan 108, stage 12): playlist, title pattern, description template, thumbnail style, chapters and the YouTube draft. */
import React from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { patchDraft } from '../publishing/youtubeStore';
import { CostPanel } from './CostPanel';
import type { StepProps } from './SeriesBuilder';
import { Field, Panel } from './seriesUi';
import { DEFAULT_DESCRIPTION_TEMPLATE, DEFAULT_TITLE_PATTERN, draftFor } from './publishDraft';
import { renderTitle, thumbnailPlan, titlesFor } from './publish';
import { findEpisode } from './series';
import type { SeriesPublish } from './typesExtra';

const THUMBS: Array<{ id: NonNullable<SeriesPublish['thumbnailStyle']>; name: string }> = [{ id: 'frame-title', name: 'Frame and title' }, { id: 'close-up-number', name: 'Close-up and number' }, { id: 'manual', name: 'I make it myself' }];

export const PublishStep: React.FC<StepProps> = (props) => {
  const { series, change, episodeId, storyBible, project, pick } = props;
  const publish: SeriesPublish = series.publish ?? {};
  const set = (patch: Partial<SeriesPublish>) => { void change((entry) => ({ ...entry, publish: { ...(entry.publish ?? {}), ...patch } })); };
  const found = findEpisode(series, episodeId);
  const draft = found ? draftFor(series, episodeId) : null;
  const titles = titlesFor(series);
  const thumb = thumbnailPlan(publish.thumbnailStyle);
  const sample = renderTitle(publish.titlePattern ?? '', { season: 1, episode: 3, title: 'The Gate' });
  const openId = storyBible.seriesEpisode?.seriesId === series.id ? storyBible.seriesEpisode.episodeId : '';
  const isOpen = Boolean(found) && openId === episodeId;

  const prepare = async () => {
    if (!draft || !found) return;
    if (!isOpen || !project?.path) { notify('Open the project of this episode first. The YouTube form belongs to the open project.', { tone: 'warning' }); return; }
    const ok = await confirmAction(`Fill in the YouTube form for episode ${found.number} with this title and description? Nothing is uploaded. You check the form on the Distribution page and confirm there. The upload is always private.\n\nTitle: ${draft.title}`, { title: 'Prepare the YouTube draft', confirmLabel: 'Fill in the form' });
    if (!ok) return;
    patchDraft(project.path, { title: draft.title, description: draft.description });
    notify('The form is filled in. Nothing was uploaded. Choose the finished video there and press "Upload as private".', { tone: 'success' });
    project.show('DISTRIBUTION');
  };

  return (
    <div className="space-y-4">
      <Panel title="YouTube settings for the series">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Playlist" value={publish.playlist ?? ''} placeholder={series.title} hint="One playlist for the series. Episodes are listed in the order below." onSave={(playlist) => set({ playlist: playlist.trim() || undefined })} />
          <Field label="Title pattern" value={publish.titlePattern ?? ''} placeholder={DEFAULT_TITLE_PATTERN} hint={`Words you can use: {season} {episode} {title}. Example: "${sample}". The result is at most 100 letters.`} onSave={(titlePattern) => set({ titlePattern: titlePattern.trim() || undefined })} />
        </div>
        <Field label="Description template" rows={5} value={publish.descriptionTemplate ?? ''} placeholder={DEFAULT_DESCRIPTION_TEMPLATE} hint="Words you can use: {summary} {chapters} {next}. A line with an empty value is left out." onSave={(descriptionTemplate) => set({ descriptionTemplate: descriptionTemplate.trim() ? descriptionTemplate : undefined })} />
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block text-xs text-fg-muted">Thumbnail style
            <select className="app-select mt-1 w-full text-sm text-fg" value={thumb.style} onChange={(event) => set({ thumbnailStyle: event.target.value as SeriesPublish['thumbnailStyle'] })}>{THUMBS.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px]">{thumb.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          </label>
          <label className="flex items-start gap-2 text-sm text-fg">
            <input type="checkbox" className="mt-1" checked={publish.chapters !== false} onChange={(event) => set({ chapters: event.target.checked })} />
            <span>Write chapters in the description<span className="block text-xs text-fg-muted">From the time of each part. YouTube needs 00:00 first, at least three, each at least 10 seconds. If that cannot be met, none are written and this page says why.</span></span>
          </label>
        </div>
      </Panel>

      <Panel title={found ? `Episode ${found.number}: what will be published` : 'What will be published'}>
        {!found || !draft ? <p className="text-xs text-fg-muted">Add an episode first.</p> : (
          <>
            <p className="text-xs text-fg-muted">Title (live preview)</p>
            <p className="rounded-lg border border-line bg-surface p-2 text-sm text-fg">{draft.title}</p>
            <p className="text-xs text-fg-muted">Description (live preview)</p>
            <pre className="whitespace-pre-wrap rounded-lg border border-line bg-surface p-2 text-xs text-fg">{draft.description || '(empty)'}</pre>
            {draft.chapterNote && <p className="text-xs text-warn">{draft.chapterNote}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="app-button app-primary" onClick={() => { void prepare(); }}>Prepare the YouTube draft</button>
              <span className="text-xs text-fg-muted">{isOpen ? 'It asks first, fills the form only and never uploads. The upload is always private.' : 'The project of this episode must be the open one.'}</span>
            </div>
          </>
        )}
      </Panel>

      <Panel title="Playlist order" end={<span className="text-xs text-fg-muted">{titles.length} episode{titles.length === 1 ? '' : 's'}</span>}>
        <ol className="max-h-64 space-y-0.5 overflow-auto text-xs">
          {titles.map((item) => <li key={item.episodeId}><button type="button" className={`w-full rounded px-1 text-left hover:bg-accent/10 ${item.episodeId === episodeId ? 'bg-accent/15' : ''}`} onClick={() => pick(item.episodeId)}>{item.position}. {item.youtubeTitle}</button></li>)}
        </ol>
      </Panel>
      <CostPanel series={series} change={change} project={project} storyBible={storyBible} pick={pick} />
    </div>
  );
};
