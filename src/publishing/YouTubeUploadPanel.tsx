import React, { useCallback, useEffect, useState } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { accountState, publishAccountsAvailable, type PublishAccountStatus } from '../services/publishAccounts';
import { CARD_TOKENS } from '../utils/cardTokens';
import type { StoryBible } from '../types';
import { draftFromProject, draftProblems, recordUpload, tagsFromText, uploadPercent } from './youtubeDraft';
import { setDraft, useYouTube, youtubeActions, youtubeBridge } from './youtubeStore';
import type { YouTubeDraft, YouTubeUpload } from './youtubeTypes';

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
const nameOf = (path: string) => path.split(/[\\/]/).pop() || path;
const megabytes = (bytes: number) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${(bytes / 1e6).toFixed(1)} MB`);

const Choice: React.FC<{ name: string; legend: string; hint: string; value: boolean | null; onChange: (value: boolean) => void }> = ({ name, legend, hint, value, onChange }) => (
  <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
    <legend className="text-xs font-semibold text-fg">{legend}</legend>
    <p className="text-xs text-fg-muted">{hint}</p>
    <div className="mt-1 flex gap-4 text-xs text-fg">
      {([['Yes', true], ['No', false]] as const).map(([label, answer]) => (
        <label key={label} className="flex items-center gap-2"><input type="radio" name={name} checked={value === answer} onChange={() => onChange(answer)} />{label}</label>
      ))}
    </div>
  </fieldset>
);

const UploadRow: React.FC<{ upload: YouTubeUpload; go: (work: () => Promise<unknown>) => void; onSignIn: () => void }> = ({ upload, go, onSignIn }) => {
  const percent = uploadPercent(upload);
  const needsSignIn = upload.errorCode === 'needs-sign-in' || upload.errorCode === 'needs-permission';
  return (
    <li className="rounded border border-line bg-panel p-2 text-xs" data-youtube-upload={upload.status}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 flex-1 break-words font-semibold text-fg">{upload.title}</span>
        <span className={upload.status === 'done' ? 'text-success' : 'text-fg-muted'}>
          {upload.status === 'uploading' ? `Uploading, ${percent}%` : upload.status === 'stopped' ? `Stopped at ${percent}%` : upload.status === 'failed' ? `Not finished, ${percent}%` : `On YouTube, ${upload.privacy}`}
        </span>
      </div>
      <p className="mt-1 break-words text-fg-muted">{upload.fileName}, {megabytes(upload.bytes)}, {upload.account}</p>
      {upload.status !== 'done' && <progress className="mt-1 w-full" style={{ accentColor: 'rgb(var(--app-accent-rgb))' }} max={100} value={percent} aria-label={`Upload of ${upload.title}`} />}
      {upload.error && <p className="pk-alert pk-alert--warn mt-1" role="alert">{upload.error}</p>}
      {upload.note && <p className="pk-alert pk-alert--warn mt-1">{upload.note}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {upload.status === 'uploading' && <button type="button" className="app-button app-secondary text-xs" onClick={() => go(() => youtubeActions.stop(upload.id))}>Stop</button>}
        {needsSignIn && <button type="button" className="app-button app-secondary text-xs" onClick={onSignIn}>Sign in again</button>}
        {(upload.status === 'stopped' || upload.status === 'failed') && <button type="button" className="app-button app-secondary text-xs" onClick={() => go(() => youtubeActions.resume(upload.id))}>Resume</button>}
        {upload.url && <a className="app-button app-secondary text-xs" href={`https://studio.youtube.com/video/${upload.videoId}/edit`} target="_blank" rel="noreferrer">Open in YouTube Studio</a>}
        {upload.status !== 'uploading' && (
          <button type="button" className="app-button app-quiet text-xs" onClick={() => go(async () => {
            if (upload.status === 'done' || await confirmAction('Take this upload off the list? What was sent so far cannot be carried on after that.', { title: 'Remove upload', confirmLabel: 'Remove', danger: true })) await youtubeActions.remove(upload.id);
          })}>Remove from list</button>
        )}
      </div>
    </li>
  );
};

type Props = {
  /** The project the upload belongs to ('' = none). */
  projectPath: string;
  storyBible?: StoryBible;
  /** Given on the project's Publishing step: a finished upload is then marked in the plan. */
  setStoryBible?: React.Dispatch<React.SetStateAction<StoryBible>>;
};

/** Upload one finished video to YouTube, always as private (plan 103, ADD-12). The desktop app asks again, in its own dialog, before anything is sent. */
export const YouTubeUploadPanel: React.FC<Props> = ({ projectPath, storyBible, setStoryBible }) => {
  const { uploads, drafts } = useYouTube();
  const [account, setAccount] = useState<PublishAccountStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [tagsText, setTagsText] = useState<string | null>(null);
  const saved = drafts[projectPath];
  const draft = saved ?? draftFromProject(storyBible?.publishDetails, storyBible?.publishPlan);
  const problems = draftProblems(draft);
  const patch = (change: Partial<YouTubeDraft>) => setDraft(projectPath, { ...draft, ...change });

  const readAccount = useCallback(async () => {
    const statuses = await window.electron?.publishAccounts?.status().catch(() => []);
    setAccount(statuses?.find((entry) => entry.platform === 'youtube') ?? null);
  }, []);
  useEffect(() => { void readAccount(); }, [readAccount]);

  useEffect(() => {
    if (!setStoryBible || !projectPath) return;
    const mine = uploads.filter((upload) => upload.projectPath === projectPath && upload.status === 'done');
    for (const upload of mine) if (recordUpload(storyBible?.publishPlan, storyBible?.publishDetails, upload) !== storyBible?.publishPlan) setStoryBible((prev) => ({ ...prev, publishPlan: recordUpload(prev.publishPlan, prev.publishDetails, upload) }));
  }, [uploads, projectPath, storyBible?.publishPlan, storyBible?.publishDetails, setStoryBible]);

  const go = (work: () => Promise<unknown>) => { void (async () => { setBusy(true); try { await work(); } catch (error) { notify(messageOf(error), { tone: 'warning', key: 'youtube' }); } finally { setBusy(false); } })(); };
  const signIn = () => go(async () => { setAccount(await window.electron!.publishAccounts!.connect({ platform: 'youtube' })); });
  const start = () => go(async () => {
    const { canceled } = await youtubeActions.start(projectPath, { ...draft, title: draft.title.trim() });
    if (canceled) { notify('Nothing was uploaded.', { tone: 'info', key: 'youtube' }); return; }
    setDraft(projectPath, null); setTagsText(null);
  });

  if (!youtubeBridge() || !publishAccountsAvailable()) return <section className="pk-card" style={CARD_TOKENS} aria-label="Upload to YouTube"><h2 className="text-lg font-semibold text-fg">Upload to YouTube</h2><p className="text-xs text-fg-muted">Uploading needs the desktop app.</p></section>;
  const where = account ? accountState(account) : 'needs client ID';
  const connected = where === 'connected';

  return (
    <section className="pk-card mb-4" style={CARD_TOKENS} aria-label="Upload to YouTube" data-youtube-panel>
      <div>
        <h2 className="text-lg font-semibold text-fg">Upload to YouTube</h2>
        <p className="text-xs text-fg-muted">The video goes up as private: only you can see it. When you are happy with it, make it public in YouTube Studio. You confirm every upload, and an AI agent can only fill in this form.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs" aria-live="polite">
        <span className="text-fg">{connected ? `Signed in as ${account?.channelTitle || 'your YouTube account'}` : 'Not signed in to YouTube'}</span>
        {where === 'ready to connect' && <button type="button" className="app-button app-secondary text-xs" disabled={busy} onClick={signIn}>{busy ? 'Waiting for the browser…' : 'Sign in'}</button>}
        {(where === 'needs client ID' || where === 'needs secret') && <span className="text-fg-muted">Add your Google client ID in Settings, Publishing accounts. Then sign in here.</span>}
        {where === 'ready to connect' && <span className="text-fg-muted">Your browser opens. Allow "Manage your YouTube videos": the app needs it to upload.</span>}
      </div>

      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))' }}>
        <div className="grid content-start gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button type="button" className="app-button app-secondary text-xs" onClick={() => go(async () => { const picked = await window.electron?.publishFiles?.pickVideo(); if (picked) patch({ filePath: picked.path }); })}>{draft.filePath ? 'Choose another video' : 'Choose video'}</button>
            <span className="min-w-0 break-all text-fg-muted" title={draft.filePath}>{draft.filePath ? nameOf(draft.filePath) : 'No video chosen'}</span>
          </div>
          <label className="grid gap-1 text-xs font-semibold text-fg">Title
            <input className="app-input" dir="auto" value={draft.title} maxLength={200} onChange={(event) => patch({ title: event.target.value })} />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-fg">Description
            <textarea className="app-input" dir="auto" rows={6} value={draft.description} onChange={(event) => patch({ description: event.target.value })} />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-fg">Tags, with a comma between them
            <input className="app-input" dir="auto" value={tagsText ?? draft.tags.join(', ')} onChange={(event) => { setTagsText(event.target.value); patch({ tags: tagsFromText(event.target.value) }); }} onBlur={() => setTagsText(null)} />
          </label>
        </div>
        <div className="grid content-start gap-3">
          <Choice name={`kids-${projectPath}`} legend="Is it made for kids?" hint="YouTube asks this by law. Yes turns off comments and personal ads." value={draft.madeForKids} onChange={(madeForKids) => patch({ madeForKids })} />
          <Choice name={`ai-${projectPath}`} legend="Realistic AI-made or changed content?" hint="Say yes when people could think an AI-made scene, person or voice is real. A clear cartoon does not need it." value={draft.syntheticMedia} onChange={(syntheticMedia) => patch({ syntheticMedia })} />
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button type="button" className="app-button app-secondary text-xs" onClick={() => go(async () => { const picked = await youtubeBridge()!.pickThumbnail(); if (picked.path) patch({ thumbnailPath: picked.path }); else if (picked.error) throw new Error(picked.error); })}>{draft.thumbnailPath ? 'Choose another thumbnail' : 'Choose thumbnail'}</button>
            <span className="min-w-0 break-all text-fg-muted">{draft.thumbnailPath ? nameOf(draft.thumbnailPath) : 'JPG or PNG, up to 2 MB. Without one, YouTube takes a picture from the video.'}</span>
            {draft.thumbnailPath && <button type="button" className="app-button app-quiet text-xs" onClick={() => patch({ thumbnailPath: '' })}>Remove thumbnail</button>}
          </div>
          <p className="text-xs text-fg"><strong>Privacy: Private.</strong> <span className="text-fg-muted">This cannot be changed here.</span></p>
          {problems.length > 0 && <ul className="text-xs text-fg-muted" style={{ margin: '0 0 0 16px', listStyle: 'disc' }} aria-label="Still to do">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="app-button app-primary" disabled={busy || !connected || problems.length > 0} onClick={start}>Upload as private…</button>
            {saved && <button type="button" className="app-button app-quiet text-xs" onClick={() => { setDraft(projectPath, null); setTagsText(null); }}>{storyBible ? 'Fill in again from the project' : 'Clear the form'}</button>}
          </div>
        </div>
      </div>

      {uploads.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold text-fg">Uploads from this computer</h3>
          <ul className="grid gap-2">{uploads.slice(0, 20).map((upload) => <UploadRow key={upload.id} upload={upload} go={go} onSignIn={signIn} />)}</ul>
        </div>
      )}
    </section>
  );
};

export default YouTubeUploadPanel;

