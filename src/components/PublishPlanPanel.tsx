import { formatDayTime, formatDay } from '../utils/formatDay';
import React, { useState } from 'react';
import type { StoryBible } from '../types';
import { notify } from '../services/appDialogs';
import { PLATFORM_IDS, PLATFORM_PROFILES, platformProfile, type PlatformId, type VideoFacts } from '../services/socialPlatforms';
import { chosenPlatforms, entryFor, readinessFor, setChosen, updateEntry, type PlatformEntry } from '../services/publishPlan';
import { canWritePackages, plainPublishError, writePackage } from '../services/publishPackageFiles';
import { clearUploaded, currentRevision, deliveryReview, markUploaded, mediaIdOf, recordExport, recordFailure, replaceVideo, type DeliveryReview } from '../services/publishRevision';

type Props = {
  storyBible: StoryBible;
  setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
  /** The project folder on disk. Packages are written into it, so a project that is not saved yet cannot export. */
  projectPath?: string;
  projectName: string;
};

type ProbeBridge = {
  probeVideo?: (payload: { filePath: string }) => Promise<{ ok: boolean; duration?: number; width?: number; height?: number; error?: string }>;
};
type ElectronProbe = { window?: { electron?: { analysisTools?: ProbeBridge; publishFiles?: { pickVideo: () => Promise<{ path: string; name: string; bytes: number; modifiedMs?: number } | null> } } } };

const shapeOf = (width?: number, height?: number): VideoFacts['format'] => {
  if (!width || !height) return null;
  if (height > width) return 'vertical';
  if (width > height) return 'horizontal';
  return 'square';
};

const nameOf = (path: string) => path.split(/[\\/]/).pop() || path;

/** Makes the video's facts from ffmpeg's reading and the file size. Returns what could be read, and says what could not. */
const readVideo = async (filePath: string, bytes: number): Promise<{ facts: VideoFacts; error?: string }> => {
  const probe = (globalThis as ElectronProbe).window?.electron?.analysisTools?.probeVideo;
  const facts: VideoFacts = { megabytes: bytes / 1_000_000 };
  if (!probe) return { facts, error: 'The video could not be read here; length and shape are not checked.' };
  const result = await probe({ filePath });
  if (!result.ok) return { facts, error: result.error || 'The video could not be read; length and shape are not checked.' };
  return { facts: { ...facts, seconds: result.duration ?? null, format: shapeOf(result.width, result.height) } };
};

const STATUS_TEXT: Record<DeliveryReview['status'], string> = {
  'not-exported': 'Not exported yet',
  current: 'Package is current',
  outdated: 'Package is outdated',
  failed: 'Last export failed',
};

/** The delivery review of one platform (APP-807): what the package holds, the final caption, and how it compares with the last export. */
const DeliveryReviewBlock: React.FC<{ review: DeliveryReview; folder?: string; name: string }> = ({ review, folder, name }) => (
  <div data-delivery-status={review.status} data-upload-status={review.upload} style={{ display: 'grid', gap: 4 }} aria-label={`${name} delivery review`}>
    <p className={review.status === 'current' || review.status === 'not-exported' ? 'text-fg-muted' : 'text-fg font-semibold'}>
      {STATUS_TEXT[review.status]}
      {review.status === 'current' && review.lastExportAt ? ` · exported ${formatDayTime(review.lastExportAt)}${review.lastExportRevision ? ` · revision ${review.lastExportRevision}` : ''}` : ''}
    </p>
    {review.status === 'current' && review.legacy && (
      <p className="text-fg-subtle">Exported before changes were tracked, so it cannot be compared with what is chosen now.</p>
    )}
    {review.status === 'outdated' && (
      <p className="text-fg-muted">Changed since the last export: {review.changes.length ? review.changes.join(', ') : 'the package'}. Export again to update {folder || 'the folder'}.</p>
    )}
    {review.status === 'failed' && review.failure && (
      <p className="text-fg-muted">{review.failure.reason}{folder && review.lastExportAt ? ` The earlier package is still in ${folder}.` : ''}</p>
    )}
    {review.upload === 'older' && (
      <p className="text-fg-muted">Marked uploaded, but the video or text has changed since. Export and upload the new version, then mark it again.</p>
    )}
    <details>
      <summary className="text-fg-muted" style={{ cursor: 'pointer' }}>Review before export</summary>
      <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
        <div>
          <span className="text-fg-muted">Files an export writes: </span>
          <span className="text-fg">{review.files.length ? review.files.join(', ') : 'none yet'}</span>
        </div>
        <div>
          <span className="text-fg-muted">Final caption ({review.captionLength}{review.captionMax ? ` of ${review.captionMax}` : ''} characters): </span>
          <pre className="bg-panel p-2 rounded border border-line-strong text-fg" style={{ whiteSpace: 'pre-wrap', margin: '4px 0 0' }} data-final-caption>{review.caption || '(empty)'}</pre>
        </div>
        {review.title && <div><span className="text-fg-muted">Title: </span><span className="text-fg">{review.title}</span></div>}
        <div>
          <span className="text-fg-muted">Video length: </span>
          <span className="text-fg">{typeof review.seconds === 'number' ? `${Math.round(review.seconds)} s (measured)` : 'not measured'}</span>
        </div>
        {review.missing.length > 0 && (
          <ul style={{ margin: '0 0 0 16px', listStyle: 'disc' }} className="text-fg-muted" aria-label="Missing facts">
            {review.missing.map((fact) => <li key={fact}>{fact}</li>)}
          </ul>
        )}
        {review.history.length > 0 && (
          <ul style={{ margin: '0 0 0 16px', listStyle: 'disc' }} className="text-fg-subtle" aria-label="History">
            {review.history.slice(-5).map((event) => <li key={`${event.kind}-${event.at}`}>{event.kind} {formatDayTime(event.at)}{event.note ? ` (${event.note})` : ''}</li>)}
          </ul>
        )}
      </div>
    </details>
  </div>
);

export const PublishPlanPanel: React.FC<Props> = ({ storyBible, setStoryBible, projectPath, projectName }) => {
  const [busy, setBusy] = useState<PlatformId | null>(null);
  const plan = storyBible.publishPlan;
  const details = storyBible.publishDetails;
  const caption = details?.description || '';
  const hashtags = details?.tags || [];
  const chosen = chosenPlatforms(plan);
  const canWrite = canWritePackages();

  const change = (id: PlatformId, next: Partial<PlatformEntry>) => {
    setStoryBible((prev) => ({ ...prev, publishPlan: updateEntry(prev.publishPlan, id, next) }));
  };

  const toggle = (id: PlatformId, on: boolean) => {
    setStoryBible((prev) => ({ ...prev, publishPlan: setChosen(prev.publishPlan, id, on) }));
  };

  const pickVideo = async (id: PlatformId) => {
    const picker = (globalThis as ElectronProbe).window?.electron?.publishFiles?.pickVideo;
    if (!picker) { notify('Choosing a video needs the desktop app.', { tone: 'warning' }); return; }
    try {
      const picked = await picker();
      if (!picked) return;
      const { facts, error } = await readVideo(picked.path, picked.bytes);
      const mediaId = mediaIdOf(picked.path, picked.bytes, picked.modifiedMs);
      setStoryBible((prev) => ({ ...prev, publishPlan: replaceVideo(prev.publishPlan, id, prev.publishDetails, { path: picked.path, facts, mediaId }) }));
      if (error) notify(error, { tone: 'warning' });
    } catch (error) {
      console.warn('[publish] pickVideo failed:', error);
      notify(plainPublishError(error, 'The video could not be chosen.'), { tone: 'warning' });
    }
  };

  const exportOne = async (id: PlatformId) => {
    setBusy(id);
    // What the package is made from is fixed now. If the video or the text is changed while it is written, the receipt still
    // says what was written, and the package then shows as outdated instead of certifying the new choice.
    const entry = entryFor(plan, id);
    const snapshotDetails = details;
    const madeFrom = currentRevision(id, entry, snapshotDetails);
    try {
      const written = await writePackage(projectPath, {
        projectName,
        platform: id,
        entry,
        details: snapshotDetails,
        videoPath: entry.videoPath,
        madeAt: formatDayTime(Date.now()),
      });
      const actualMedia = entry.videoPath ? mediaIdOf(entry.videoPath, written.bytes, written.videoModifiedMs) : '';
      const made = currentRevision(id, { ...entry, mediaId: actualMedia || entry.mediaId }, snapshotDetails);
      const at = new Date().toISOString();
      setStoryBible((prev) => {
        const now = entryFor(prev.publishPlan, id);
        let next = recordExport(prev.publishPlan, id, made, { at, folder: written.folder, revision: written.revision, files: written.files, seconds: entry.video?.seconds });
        // The copy is what counts if the file on disk changed after it was picked, unless another video was chosen meanwhile.
        if (actualMedia && now.videoPath === entry.videoPath && now.mediaId === entry.mediaId) next = updateEntry(next, id, { mediaId: actualMedia });
        return { ...prev, publishPlan: next };
      });
      notify(`${platformProfile(id).name} package written to ${written.folder}.${written.kept.length ? ` Kept your files: ${written.kept.join(', ')}.` : ''}`, { tone: 'success' });
    } catch (error) {
      const reason = plainPublishError(error);
      setStoryBible((prev) => ({ ...prev, publishPlan: recordFailure(prev.publishPlan, id, madeFrom, { at: new Date().toISOString(), reason }) }));
      notify(reason, { tone: 'warning' });
    } finally {
      setBusy(null);
    }
  };

  const setUploaded = (id: PlatformId) => {
    setStoryBible((prev) => ({ ...prev, publishPlan: markUploaded(prev.publishPlan, id, currentRevision(id, entryFor(prev.publishPlan, id), prev.publishDetails), new Date().toISOString()) }));
  };

  const unsetUploaded = (id: PlatformId) => {
    setStoryBible((prev) => ({ ...prev, publishPlan: clearUploaded(prev.publishPlan, id) }));
  };

  return (
    <div className="pk-card mb-4" aria-label="Platforms and schedule" data-publish-plan>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold text-fg">Platforms and schedule</h3>
          <p className="text-xs text-fg-muted">
            Tick the platforms this film goes to, set a time, and choose the finished video. Export writes a folder per platform into the project (Export/…) with the caption, tags and a readme. YouTube can also take a private upload from the card below.
          </p>
        </div>
        <span className="text-xs text-fg-muted">{chosen.length} of {PLATFORM_IDS.length} chosen</span>
      </div>
      {!projectPath && (
        <p className="text-xs text-fg-subtle" style={{ marginTop: 8 }}>Save the project first: an export package is written into its folder.</p>
      )}
      {!details?.description && (
        <p className="text-xs text-fg-subtle" style={{ marginTop: 4 }}>No description yet. Write it on the Marketing step, then export.</p>
      )}
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        {PLATFORM_PROFILES.map((profile) => {
          const entry = entryFor(plan, profile.id);
          const on = entry.chosen;
          const review = on ? deliveryReview(profile.id, entry, details) : null;
          const readiness = on ? readinessFor(profile.id, entry, { caption, hashtags, title: details?.chosenTitle }) : null;
          return (
            <div key={profile.id} className="text-xs bg-panel p-2 rounded border border-line-strong" data-platform={profile.id} style={{ display: 'grid', gap: 6 }}>
              <label className="flex items-center gap-2 text-fg">
                <input type="checkbox" checked={on} aria-label={`Post to ${profile.name}`} onChange={(event) => toggle(profile.id, event.target.checked)} />
                <span className="font-semibold">{profile.name}</span>
                {profile.directPost === 'export-only' && <span className="text-fg-subtle">export only</span>}
                {entry.uploadedAt && <span className="text-fg-muted">{review?.upload === 'older' ? 'uploaded an earlier version' : 'uploaded'} {formatDay(entry.uploadedAt)}</span>}
              </label>
              {on && (
                <div style={{ display: 'grid', gap: 6, paddingLeft: 22 }}>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-fg-muted">
                      When
                      <input type="datetime-local" className="app-input" aria-label={`${profile.name} time`} value={entry.scheduledAt || ''} onChange={(event) => change(profile.id, { scheduledAt: event.target.value || undefined })} />
                    </label>
                    <button type="button" className="app-button app-secondary" disabled={busy === profile.id} onClick={() => { void pickVideo(profile.id); }}>
                      {entry.videoPath ? 'Choose another video' : 'Choose video'}
                    </button>
                    {entry.videoPath && (
                      <span className="text-fg-muted">
                        {nameOf(entry.videoPath)}{entry.video?.seconds ? ` · ${Math.round(entry.video.seconds)} s` : ''}{entry.video?.format ? ` · ${entry.video.format}` : ''}
                      </span>
                    )}
                  </div>
                  {readiness && (
                    <ul className="flex flex-wrap gap-2" aria-label={`${profile.name} checklist`} style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                      {readiness.checks.filter((check) => check.key !== 'uploaded').map((check) => (
                        <li key={check.key} className={check.done ? 'text-fg' : 'text-fg-subtle'} title={check.done ? undefined : check.reason}>
                          {check.done ? '✓' : '○'} {check.label}
                        </li>
                      ))}
                    </ul>
                  )}
                  {readiness && readiness.problems.length > 0 && (
                    <ul style={{ margin: '0 0 0 16px', listStyle: 'disc' }} className="text-fg-muted">
                      {readiness.problems.map((problem) => <li key={problem}>{problem}</li>)}
                    </ul>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="app-button app-secondary"
                      disabled={!projectPath || !canWrite || busy === profile.id || !entry.videoPath}
                      onClick={() => { void exportOne(profile.id); }}
                    >
                      {busy === profile.id ? 'Writing…' : entry.exportedAt ? 'Export again' : 'Export package'}
                    </button>
                    {entry.exportFolder && <span className="text-fg-muted">in {entry.exportFolder}{entry.exportedAt ? ` · ${formatDayTime(entry.exportedAt)}` : ''}</span>}
                    {entry.uploadedAt ? (
                      <button type="button" className="app-button app-secondary" onClick={() => unsetUploaded(profile.id)}>Not uploaded yet</button>
                    ) : (
                      <button type="button" className="app-button app-secondary" onClick={() => setUploaded(profile.id)}>Mark uploaded</button>
                    )}
                  </div>
                  {review && <DeliveryReviewBlock review={review} folder={entry.exportFolder} name={profile.name} />}
                  {readiness && !readiness.ready && (
                    <p className="text-fg-subtle">Not ready yet: {readiness.checks.find((check) => check.key !== 'uploaded' && !check.done)?.reason}</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default PublishPlanPanel;
