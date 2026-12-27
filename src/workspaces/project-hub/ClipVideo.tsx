import React, { useEffect, useRef, useState } from 'react';
import { recordError } from '../../services/errorLog';
import { describeClipFailure, MAX_CLIP_RETRIES } from './clipPlayback';

type ClipVideoProps = {
  src: string;
  className?: string;
  controls?: boolean;
  muted?: boolean;
  playsInline?: boolean;
  preload?: 'none' | 'metadata' | 'auto';
  /** Shown instead of the message when the clip cannot play (a tile shows its picture). */
  fallback?: React.ReactNode;
  /** For the Error log line. */
  shotLabel?: string;
};

/**
 * One clip player for the project pages (APP-1098). If the clip does not load it tries once more, then shows why and a Try again button,
 * and writes the reason to the Error log, so a blank clip is never silent.
 */
export const ClipVideo: React.FC<ClipVideoProps> = ({ src, className, controls, muted, playsInline, preload, fallback, shotLabel }) => {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const loggedFor = useRef('');
  useEffect(() => { setAttempt(0); setFailed(false); }, [src]);
  if (failed) {
    if (fallback !== undefined) return <>{fallback}</>;
    return (
      <div className="clip-video__failed" role="alert">
        <span>This clip could not be played here. The file may still be in the project folder.</span>
        <button type="button" className="btn-secondary" onClick={(event) => { event.stopPropagation(); setAttempt(0); setFailed(false); }}>Try again</button>
      </div>
    );
  }
  return (
    <video
      key={`${src}#${attempt}`}
      src={src}
      className={className}
      controls={controls}
      muted={muted}
      playsInline={playsInline}
      preload={preload}
      onError={(event) => {
        if (attempt < MAX_CLIP_RETRIES) { window.setTimeout(() => setAttempt((value) => value + 1), 400); return; }
        setFailed(true);
        const key = `${src}|${attempt}`;
        if (loggedFor.current === key) return;
        loggedFor.current = key;
        try { recordError({ source: 'Clip player', reason: describeClipFailure((event.currentTarget as HTMLVideoElement).error, src), shot: shotLabel }); } catch { /* logging must never break the page */ }
      }}
    />
  );
};

export default ClipVideo;
