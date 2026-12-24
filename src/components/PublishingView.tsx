import { formatDay } from '../utils/formatDay';
import React, { useMemo } from 'react';
import type { StoryBible } from '../types';
import { confirmAction, notify } from '../services/appDialogs';
import { extraDocumentAsText, extraDocumentRows, type ExtraDocument } from '../services/extraDocuments';
import { publishDetailsAsText } from '../services/publishDetails';
import { hasPublishing, publishingRows } from '../scriptgen/publishing';
import { PublishPlanPanel } from './PublishPlanPanel';
import { ActionBar } from './calm/CalmParts';
import { YouTubeUploadPanel } from '../publishing/YouTubeUploadPanel';

type Props = {
  storyBible: StoryBible;
  /** Opens the Marketing tab, where the same details can be edited. */
  onEdit?: () => void;
  /** Takes a finished extra out of the project (the run in the Script Generator keeps its own copy). */
  onRemoveExtra?: (id: string) => void;
  /** The platforms and schedule (plan 51). Shown only when the project can change its plan (the Project Hub passes it). */
  setStoryBible?: React.Dispatch<React.SetStateAction<StoryBible>>;
  projectPath?: string;
  projectName?: string;
};

const copy = async (text: string, what: string) => {
  try {
    await navigator.clipboard.writeText(text);
    notify(`${what} copied.`, { tone: 'success' });
  } catch {
    notify(`Could not copy ${what.toLowerCase()}. Select the text and copy it by hand.`, { tone: 'warning' });
  }
};

/** One finished extra of the Script Generator's builder (an Instagram caption, a blog post): each section with a Copy button, and Copy all. */
const ExtraCard: React.FC<{ doc: ExtraDocument; onRemove?: (id: string) => void }> = ({ doc, onRemove }) => {
  const rows = useMemo(() => extraDocumentRows(doc), [doc]);
  const made = new Date(doc.madeAt);
  return (
    <details className="pk-card mb-4" open aria-label={`Publishing: ${doc.name}`} data-publishing-extra={doc.id}>
      <summary className="cursor-pointer">
        <span className="text-lg font-semibold text-fg">Publishing: {doc.name}</span>
        <span className="text-xs text-fg-muted" style={{ marginLeft: 8 }}>
          {Number.isNaN(made.getTime()) ? '' : `made ${formatDay(made)}`}{doc.fromRun ? ` · from the run "${doc.fromRun}"` : ''}
        </span>
      </summary>
      <div className="flex flex-wrap items-center justify-between gap-2" style={{ marginTop: 8 }}>
        <p className="text-xs text-fg-muted">What the Script Generator wrote ({doc.fileName}). Nothing is posted from here: copy each field where it goes.</p>
        <div className="flex gap-2">
          <button type="button" className="app-button app-secondary" aria-label={`Copy all of ${doc.name}`} onClick={() => { void copy(extraDocumentAsText(doc), `All of ${doc.name}`); }}>Copy all</button>
          {onRemove && (
            <button type="button" className="app-button app-secondary" aria-label={`Remove ${doc.name} from the project`} onClick={() => {
              void confirmAction(`Remove "${doc.name}" from this project's Publishing tab? The run in the Script Generator keeps its own copy.`, { title: 'Remove extra', confirmLabel: 'Remove', danger: true }).then((ok) => { if (ok) onRemove(doc.id); });
            }}>Remove</button>
          )}
        </div>
      </div>
      <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
        {rows.map((row) => (
          <div key={row.id} style={{ display: 'grid', gap: 4 }} data-publishing-row={row.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="text-[10px] uppercase tracking-wide text-fg-subtle">{row.label}</span>
              <button type="button" className="app-button app-secondary text-xs" aria-label={`Copy ${doc.name}: ${row.label}`} onClick={() => { void copy(row.copy, row.label); }}>Copy</button>
            </div>
            <div className="text-xs text-fg bg-panel p-2 rounded border border-line-strong" style={{ whiteSpace: 'pre-wrap' }}>{row.value}</div>
            {row.note && <p className="text-xs text-fg-subtle">{row.note}</p>}
          </div>
        ))}
      </div>
    </details>
  );
};

/**
 * The Publishing tab: the YouTube details and the finished extras the Script Generator attached to the project, read only, with a Copy button for each field.
 * The YouTube card shows when it has something or when the project has no extra either (then it says what to do).
 */
export const PublishingView: React.FC<Props> = ({ storyBible, onEdit, onRemoveExtra, setStoryBible, projectPath, projectName }) => {
  const details = storyBible.publishDetails;
  const rows = useMemo(() => (details ? publishingRows(details) : []), [details]);
  const toDecide = details?.toDecide || [];
  const extras = storyBible.extraDocuments ?? [];
  const hasYoutube = Boolean(details && hasPublishing(details));
  const showYoutube = hasYoutube || extras.length === 0;

  return (
    <div className="h-full overflow-y-auto">
      <ActionBar title="Publishing" hideTitle hint="Platforms, the posting schedule and the text for each upload. A finished video can go to YouTube as private from here. For the rest, copy each field where it goes." />
      {setStoryBible && (
        <PublishPlanPanel storyBible={storyBible} setStoryBible={setStoryBible} projectPath={projectPath} projectName={projectName || storyBible.title || 'Project'} />
      )}
      {setStoryBible && <YouTubeUploadPanel projectPath={projectPath || ''} storyBible={storyBible} setStoryBible={setStoryBible} />}
      {showYoutube && (
        <div className="pk-card mb-4" aria-label="Publishing">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-fg">Publishing: YouTube</h3>
              <p className="text-xs text-fg-muted">What the Script Generator wrote for the upload. Nothing is posted from here: copy each field into YouTube.</p>
            </div>
            <div className="flex gap-2">
              {onEdit && <button type="button" className="app-button app-secondary" onClick={onEdit}>Edit in Marketing</button>}
              <button type="button" className="app-button app-secondary" disabled={!details || !hasPublishing(details)} onClick={() => { if (details) void copy(publishDetailsAsText(details), 'All publish details'); }}>Copy all</button>
            </div>
          </div>
          {!hasYoutube ? (
            <p className="text-xs text-fg-subtle" style={{ marginTop: 10 }}>Nothing here yet. Make the YouTube extra (or an extra of your own) in step 6 of the Script Generator and import the run in step 7, or type the YouTube details on the Marketing tab.</p>
          ) : (
            <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
              {rows.map((row) => (
                <div key={row.id} style={{ display: 'grid', gap: 4 }} data-publishing-row={row.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="text-[10px] uppercase tracking-wide text-fg-subtle">{row.label}</span>
                    <button type="button" className="app-button app-secondary text-xs" aria-label={`Copy ${row.label}`} onClick={() => { void copy(row.copy, row.label); }}>Copy</button>
                  </div>
                  <div className="text-xs text-fg bg-panel p-2 rounded border border-line-strong" style={{ whiteSpace: 'pre-wrap' }}>{row.value}</div>
                  {row.note && <p className="text-xs text-fg-subtle">{row.note}</p>}
                </div>
              ))}
              {toDecide.length > 0 && (
                <div>
                  <span className="text-[10px] uppercase tracking-wide text-fg-subtle">To decide by hand</span>
                  <ul className="text-xs text-fg-muted" style={{ margin: '4px 0 0 16px', listStyle: 'disc' }}>{toDecide.map((item, index) => <li key={index}>{item}</li>)}</ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {extras.map((doc) => <ExtraCard key={doc.id} doc={doc} onRemove={onRemoveExtra} />)}
    </div>
  );
};

export default PublishingView;
