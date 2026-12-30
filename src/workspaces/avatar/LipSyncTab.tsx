/** Avatar page, Lip sync: a video from the Media Bin or the computer says a recording (plan 103, ADD-01). */
import { takeHandSpend } from '../../services/spendGuard';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem } from '../../types';
import LipSyncForm from '../../components/LipSyncForm';
import { runLipSync, urlVoice, type LipSyncRequest } from '../../services/lipSyncRun';
import { notify } from '../../services/appDialogs';
import { getVideoDuration } from '../../utils/helpers';

type Props = { mediaItems: MediaItem[]; onAddGeneratedMedia?: (item: MediaItem) => void };

const LipSyncTab: React.FC<Props> = ({ mediaItems, onAddGeneratedMedia }) => {
  const videos = mediaItems.filter((item) => item.type === 'video' && item.url);
  const [videoId, setVideoId] = useState('');
  const [upload, setUpload] = useState<{ name: string; url: string } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState<MediaItem | null>(null);
  const [note, setNote] = useState('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => () => { if (upload) URL.revokeObjectURL(upload.url); }, [upload]);

  const chosen = videos.find((item) => item.id === videoId) ?? null;
  const video = upload ?? (chosen ? { name: chosen.name, url: chosen.url } : null);
  useEffect(() => {
    let stale = false;
    setSeconds(0);
    if (video) getVideoDuration(video.url).then((value) => { if (!stale) setSeconds(value); }).catch(() => { if (!stale) notify('This video could not be read. Use an MP4, MOV or WebM file.', { tone: 'error' }); });
    return () => { stale = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video?.url]);
  const voices = useMemo(() => mediaItems.filter((item) => item.type === 'audio' && item.url).map((item) => urlVoice(item.id, item.name, item.url)), [mediaItems]);

  const start = (request: LipSyncRequest) => {
    setBusy('Starting…');
    setNote('');
    setResult(null);
    takeHandSpend('fal').then(() => runLipSync({ ...request, onStatus: (message) => { if (alive.current) setBusy(message); } }))
      .then((done) => {
        onAddGeneratedMedia?.(done.item);
        notify(`Lip sync is done. "${done.item.name}" is in the Media Bin.`, { tone: 'success' });
        if (alive.current) { setResult(done.item); setNote(done.note); }
      })
      .catch((error) => notify(`Lip sync failed: ${error instanceof Error ? error.message : String(error)}`, { tone: 'error' }))
      .finally(() => { if (alive.current) setBusy(''); });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2" data-testid="lip-sync-tab">
      <section className="bg-card/70 border border-line rounded-2xl p-4 flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Video</h2>
        <label className="flex flex-col gap-1 text-xs text-fg-muted">
          From the Media Bin
          <select className="app-input text-sm" aria-label="Video from the Media Bin" value={upload ? '' : videoId} onChange={(event) => { setUpload(null); setVideoId(event.target.value); setResult(null); }}>
            <option value="">{videos.length ? 'Choose a video' : 'No videos in the Media Bin yet'}</option>
            {videos.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-fg-muted">
          Or from this computer
          <input className="app-input-file" type="file" accept="video/*" aria-label="Video from this computer" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setUpload({ name: file.name, url: URL.createObjectURL(file) }); setResult(null); } }} />
        </label>
        {video && <video src={video.url} controls className="w-full rounded-lg bg-black max-h-80" aria-label="Original video" />}
        {result && (
          <div>
            <h3 className="text-sm font-semibold mb-1">New clip</h3>
            <video src={result.url} controls className="w-full rounded-lg bg-black max-h-80" aria-label="Lip sync result" />
            {note && <p className="mt-1 text-xs text-fg-muted">{note}</p>}
          </div>
        )}
      </section>
      <section className="bg-card/70 border border-line rounded-2xl p-4 flex flex-col gap-3">
        <h2 className="text-lg font-semibold">What they say</h2>
        <LipSyncForm source={video && seconds > 0 ? { name: video.name, url: video.url, start: 0, seconds, ...(chosen && !upload ? { mediaId: chosen.id } : {}) } : null} voices={voices} busy={busy} onStart={start} />
      </section>
    </div>
  );
};

export default LipSyncTab;
