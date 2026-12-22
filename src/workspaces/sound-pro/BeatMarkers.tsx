import React, { useRef, useState } from 'react';
import type { MediaItem, TimelineClip } from '../../types';
import { timelineFps } from '../../utils/timecode';
import type { SequenceMarker } from '../edit-pro/markers';
import { addBeatMarkers, beatsOnTimeline, clipSourceRange, findBeats, isBeatMarker, removeBeatMarkers } from './beats';
import { sourceCache } from './engine/runtime';

type Props = { clip: TimelineClip; media: MediaItem; markers: SequenceMarker[]; onChange: (markers: SequenceMarker[]) => void; onStatus: (message: string) => void };

/** Finds the beats of the selected audio clip on this computer and marks them on the timeline. */
export const BeatMarkers: React.FC<Props> = (props) => {
  const { clip, media, markers, onChange, onStatus } = props;
  const [every, setEvery] = useState(1);
  const [busy, setBusy] = useState(false);
  // decoding takes a moment: the result must meet the markers of then, not of the click
  const latest = useRef(props);
  latest.current = props;

  const find = async () => {
    setBusy(true);
    onStatus('Listening for the beats…');
    try {
      await sourceCache.ensure([media]);
      const source = sourceCache.get(media.id);
      if (!source) throw new Error('This audio could not be read.');
      const { bpm, beats } = findBeats(source, ...clipSourceRange(clip));
      if (!beats.length) { onStatus('No steady beat was found in this clip.'); return; }
      const now = latest.current;
      const result = addBeatMarkers(now.markers, beatsOnTimeline(clip, beats, every), timelineFps());
      if (result.added) now.onChange(result.markers);
      onStatus(`${result.added} beat marker${result.added === 1 ? '' : 's'} added, about ${Math.round((bpm ?? 0) * (clip.speed || 1))} beats a minute. See them on the Edit page.`);
    } catch (error) {
      onStatus(error instanceof Error ? error.message : 'The beats could not be found.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fl-form p-2" data-automation-id="sound-beats">
      <p className="fl-form__hint">Selected: “{media.name}”</p>
      <label className="fl-form__inline">Mark<select value={every} onChange={(event) => setEvery(Number(event.target.value))} className="app-select"><option value={1}>every beat</option><option value={2}>every 2nd beat</option><option value={4}>every 4th beat</option></select></label>
      <button type="button" className="edit-text-btn edit-text-btn--outline w-full justify-center" data-automation-id="sound-beats-add" onClick={find} disabled={busy}>{busy ? 'Listening…' : 'Add beat markers'}</button>
      {markers.some(isBeatMarker) && <button type="button" className="edit-text-btn edit-text-btn--outline w-full justify-center" data-automation-id="sound-beats-remove" onClick={() => { onChange(removeBeatMarkers(markers)); onStatus('Beat markers removed.'); }}>Remove all beat markers</button>}
    </div>
  );
};
