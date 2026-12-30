import React, { useMemo } from 'react';
import { DraftTextarea } from './DraftBoxes';
import type { ShotPrompt, StoryBible } from '../types';
import { chapterTimestamps, emptyPublishDetails, publishDetailsAsText, withChapters, type PublishDetails } from '../services/publishDetails';
import { notify } from '../services/appDialogs';

type Chapter = { name: string; sceneStart: number };

type Props = {
  storyBible: StoryBible;
  setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
  shots: ShotPrompt[];
  /** The chapters (Scene Wall reels), in order. */
  chapters: Chapter[];
};

const copy = async (text: string, what: string) => {
  try {
    await navigator.clipboard.writeText(text);
    notify(`${what} copied.`, { tone: 'success' });
  } catch {
    notify(`Could not copy ${what.toLowerCase()}. Select the text and copy it by hand.`, { tone: 'warning' });
  }
};

/** Upload details for the film: choose a title, edit the description and tags, copy it all out. */
export const PublishPanel: React.FC<Props> = ({ storyBible, setStoryBible, shots, chapters }) => {
  const details: PublishDetails = storyBible.publishDetails || emptyPublishDetails();
  const update = (patch: Partial<PublishDetails>) => setStoryBible((previous) => ({ ...previous, publishDetails: { ...(previous.publishDetails || emptyPublishDetails()), ...patch } }));
  const chosen = details.chosenTitle ?? details.titles[0] ?? '';
  const lines = useMemo(() => chapterTimestamps(chapters, shots.map((shot) => ({ shot: shot.shot, sceneNumber: shot.sceneNumber })), 8), [chapters, shots]);

  const field = (label: string, value: string, onChange: (next: string) => void, rows = 1, copyAs?: string, box?: React.ReactNode) => (
    <div style={{ display: 'grid', gap: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <label className="text-[10px] uppercase tracking-wide text-fg-subtle">{label}</label>
        <button type="button" className="app-button app-secondary text-xs" onClick={() => { void copy(value, copyAs || label); }} disabled={!value.trim()}>Copy</button>
      </div>
      {box ?? (rows > 1
        ? <textarea className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent" aria-label={label} rows={rows} value={value} onChange={(event) => onChange(event.target.value)} />
        : <input className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />)}
    </div>
  );

  return (
    <div className="pk-card mb-4" aria-label="Publish details">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-fg">Publish details</h3>
          <p className="text-xs text-fg-muted">Title, description, tags, thumbnail text, pinned comment and upload settings. They come from the YouTube metadata file in the script package, or type them here.</p>
        </div>
        <button type="button" className="app-button app-secondary" onClick={() => { void copy(publishDetailsAsText(details), 'All publish details'); }} disabled={!details.description && details.titles.length === 0}>Copy everything</button>
      </div>

      <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
        {details.titles.length > 0 && (
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="text-[10px] uppercase tracking-wide text-fg-subtle">Title options</legend>
            {details.titles.map((title, index) => (
              <label key={index} className="flex items-start gap-2 text-xs text-fg" style={{ margin: '4px 0' }}>
                <input type="radio" name="publish-title" checked={chosen === title} onChange={() => update({ chosenTitle: title })} />
                <span>{title}</span>
              </label>
            ))}
            {details.titleReason && <p className="text-xs text-fg-subtle">{details.titleReason}</p>}
          </fieldset>
        )}
        {field('Title to upload', chosen, (next) => update({ chosenTitle: next }), 1, 'Title')}
        {chosen.length > 100 && <p className="text-xs" role="alert">This title is {chosen.length} characters; YouTube allows 100.</p>}
        {field('Description', details.description, (next) => update({ description: next }), 14, 'Description')}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="app-button app-secondary text-xs"
            disabled={lines.length === 0}
            title={lines.length === 0 ? 'Needs chapters on the Scene Wall and shots with scene numbers' : 'Rewrite the Chapters list from the scenes (8 seconds per shot unless a shot says otherwise)'}
            onClick={() => update({ description: withChapters(details.description, lines) })}
          >
            Rebuild chapter times from the scenes
          </button>
          {lines.length === 0 && <span className="text-xs text-fg-subtle">No chapters found on the Scene Wall.</span>}
        </div>
        {field('Tags (comma separated)', details.tags.join(', '), () => {}, 2, 'Tags', <DraftTextarea className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent" aria-label="Tags (comma separated)" rows={2} value={details.tags} format={(tags) => tags.join(', ')} parse={(text) => text.split(',').map((tag) => tag.trim()).filter(Boolean)} onChange={(tags) => update({ tags })} />)}
        {details.tags.join(', ').length > 500 && <p className="text-xs" role="alert">Tags are {details.tags.join(', ').length} characters; YouTube allows 500.</p>}
        {field('Thumbnail text', details.thumbnailText || '', (next) => update({ thumbnailText: next }), 1, 'Thumbnail text')}
        {field('Thumbnail prompt', details.thumbnailPrompt || '', (next) => update({ thumbnailPrompt: next }), 3, 'Thumbnail prompt')}
        {field('Pinned comment', details.pinnedComment || '', (next) => update({ pinnedComment: next }), 2, 'Pinned comment')}

        <div>
          <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Upload settings</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 200px) 1fr', gap: 6, marginTop: 4 }}>
            {Object.entries(details.settings).map(([key, value]) => (
              <React.Fragment key={key}>
                <span className="text-xs text-fg-muted" style={{ alignSelf: 'center' }}>{key}</span>
                <input className="w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent" aria-label={key} value={value} onChange={(event) => update({ settings: { ...details.settings, [key]: event.target.value } })} />
              </React.Fragment>
            ))}
          </div>
          {Object.keys(details.settings).length === 0 && <p className="text-xs text-fg-subtle">None yet. Import the YouTube metadata file to fill these in.</p>}
        </div>

        {(details.toDecide || []).length > 0 && (
          <div>
            <label className="text-[10px] uppercase tracking-wide text-fg-subtle">Still to decide by hand</label>
            <ul className="text-xs text-fg-muted" style={{ margin: '4px 0 0 16px', listStyle: 'disc' }}>{details.toDecide!.map((item, index) => <li key={index}>{item}</li>)}</ul>
          </div>
        )}
      </div>
    </div>
  );
};
