import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { registerBlobUrl, forgetBlobUrl } from '../utils/blobRegistry';
import { cropAt, cropBox, cropSize, shotsInClip } from './cropPath';
import { CLIP_SHAPES, clamp, localFileUrl, type ClipShape, type VideoClip } from './clipTypes';
import type { ClipSource } from './clipDraft';
import { previewBlob } from './clippingApp';

export type ClipPlayerHandle = { seek: (time: number) => void; toggle: () => void };
type Props = {
  source: ClipSource;
  clip: VideoClip;
  cuts: number[];
  shape: ClipShape;
  time: number;
  onTime: (time: number) => void;
  onPlaying: (playing: boolean) => void;
  onPictureSize: (width: number, height: number) => void;
  onCrop: (time: number, at: { x: number; y: number }) => void;
  /** Show only what the finished clip shows. */
  asClip: boolean;
};

/**
 * Plays one clip out of the long file, from its start to its end, with the crop frame on top. The long file is played from disk; a file the page
 * cannot play (some MKV or HEVC files) is shown as a small copy of just this clip, made by ffmpeg.
 */
const ClipPlayer = React.forwardRef<ClipPlayerHandle, Props>(({ source, clip, cuts, shape, time, onTime, onPlaying, onPictureSize, onCrop, asClip }, ref) => {
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [needsCopy, setNeedsCopy] = useState(false);
  const [copy, setCopy] = useState<{ url: string; from: number; to: number } | null>(null);
  const [problem, setProblem] = useState('');
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const grip = useRef<{ dx: number; dy: number } | null>(null);

  const offset = needsCopy ? copy?.from ?? clip.start : 0;
  const src = needsCopy ? copy?.url : localFileUrl(source.path);

  useEffect(() => { setNeedsCopy(false); setProblem(''); }, [source.path]);
  useEffect(() => {
    if (!needsCopy) return undefined;
    let live = true;
    let url = '';
    const { start, end } = clip;
    setCopy(null);
    // A trim changes the ends word by word: wait until the user stops pressing.
    const timer = setTimeout(() => {
      previewBlob(source.path, start, end).then((blob) => { if (live) { url = registerBlobUrl(blob); setCopy({ url, from: start, to: end }); setProblem(''); } })
        .catch((error) => { if (live) setProblem(error instanceof Error ? error.message : String(error)); });
    }, 300);
    return () => { live = false; clearTimeout(timer); if (url) { URL.revokeObjectURL(url); forgetBlobUrl(url); } };
  }, [needsCopy, source.path, clip.start, clip.end]);

  const seek = (to: number) => {
    const at = clamp(to, clip.start, clip.end - 0.02);
    if (video.current && video.current.readyState > 0) video.current.currentTime = Math.max(0, at - offset);
    onTime(at);
  };
  const toggle = () => {
    const element = video.current;
    if (!element) return;
    if (!element.paused) { element.pause(); return; }
    if (element.currentTime + offset >= clip.end - 0.1 || element.currentTime + offset < clip.start - 0.05) seek(clip.start);
    void element.play().catch(() => undefined);
  };
  useImperativeHandle(ref, () => ({ seek, toggle }));

  // Another clip: stop, and stand on its first picture.
  useEffect(() => { video.current?.pause(); seek(clip.start); }, [clip.id, src]);
  // The ends moved: stay inside them.
  useEffect(() => { if (time < clip.start || time > clip.end) seek(clip.start); }, [clip.start, clip.end]);

  // The frame moves with the picture, not only a few times a second.
  const follow = useRef(0);
  const tick = () => {
    const element = video.current;
    if (!element || element.paused) return;
    const at = element.currentTime + offset;
    if (at >= clip.end) { element.pause(); onTime(clip.end - 0.02); return; }
    onTime(at);
    follow.current = requestAnimationFrame(tick);
  };
  const latestTick = useRef(tick);
  latestTick.current = tick;
  useEffect(() => () => cancelAnimationFrame(follow.current), []);
  // The loop keeps the function it began with, so new ends start a new loop.
  useEffect(() => { if (video.current && !video.current.paused) { cancelAnimationFrame(follow.current); latestTick.current(); } }, [clip.start, clip.end]);

  const size = cropSize(source.width, source.height, shape);
  const centre = drag ?? cropAt(clip.crop, shotsInClip(clip, cuts), time);
  const box = cropBox(centre, size);
  const percent = (value: number) => `${value * 100}%`;
  const ratio = source.width > 0 && source.height > 0 ? source.width / source.height : 16 / 9;
  const { width, height } = CLIP_SHAPES[shape];
  const whole = !asClip || size.axis === 'none';

  const place = (event: React.PointerEvent) => {
    const rect = stage.current!.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  };
  const inside = (at: { x: number; y: number }) => ({ x: clamp(at.x, size.w / 2, 1 - size.w / 2), y: clamp(at.y, size.h / 2, 1 - size.h / 2) });
  const down = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    video.current?.pause();
    const at = place(event);
    const now = { x: box.left + size.w / 2, y: box.top + size.h / 2 };
    // Pressed outside the frame: the frame jumps there and can be dragged on.
    const inFrame = Math.abs(at.x - now.x) <= size.w / 2 && Math.abs(at.y - now.y) <= size.h / 2;
    grip.current = inFrame ? { dx: now.x - at.x, dy: now.y - at.y } : { dx: 0, dy: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag(inside(inFrame ? now : at));
    event.preventDefault();
  };
  const held = (event: React.PointerEvent) => { const at = place(event); return inside({ x: at.x + grip.current!.dx, y: at.y + grip.current!.dy }); };
  const move = (event: React.PointerEvent) => { if (grip.current) setDrag(held(event)); };
  // The place comes from the release itself: a fast drag can end before the last move is drawn.
  const up = (event: React.PointerEvent) => { if (!grip.current) return; const at = held(event); grip.current = null; setDrag(null); onCrop(time, at); };
  const keys = (event: React.KeyboardEvent) => {
    const by = (event.shiftKey ? 0.05 : 0.01) * (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0);
    if (!by) return;
    event.preventDefault();
    const now = { x: box.left + size.w / 2, y: box.top + size.h / 2 };
    onCrop(time, inside(size.axis === 'y' ? { ...now, y: now.y + by } : { ...now, x: now.x + by }));
  };
  const along = size.axis === 'y' ? centre.y : centre.x;

  return (
    <div className="mx-auto w-full overflow-hidden rounded bg-black" style={whole ? { aspectRatio: String(ratio), maxWidth: `calc(22rem * ${ratio})` } : { aspectRatio: `${width} / ${height}`, maxWidth: `calc(22rem * ${width / height})` }}>
      <div
        ref={stage}
        className="relative select-none"
        style={whole ? { width: '100%', height: '100%' } : { width: percent(1 / size.w), height: percent(1 / size.h), left: percent(-box.left / size.w), top: percent(-box.top / size.h) }}
      >
        {src && (
          <video
            ref={video} src={src} preload="auto" playsInline className="absolute inset-0 h-full w-full" data-testid="clip-video" aria-label={`Clip: ${clip.title}`}
            onLoadedMetadata={(event) => { onPictureSize(event.currentTarget.videoWidth, event.currentTarget.videoHeight); event.currentTarget.currentTime = Math.max(0, clamp(time, clip.start, clip.end) - offset); }}
            onPlay={() => { onPlaying(true); cancelAnimationFrame(follow.current); latestTick.current(); }}
            onPause={() => onPlaying(false)}
            onError={() => { if (needsCopy) setProblem('This clip could not be shown. It can still be exported.'); else setNeedsCopy(true); }}
          />
        )}
        {whole && size.axis !== 'none' && (
          <div className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { grip.current = null; setDrag(null); }}>
            <div
              role="slider" tabIndex={0} aria-label="Position of the crop frame" aria-orientation={size.axis === 'y' ? 'vertical' : 'horizontal'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(along * 100)}
              onKeyDown={keys} data-testid="crop-frame"
              className="absolute rounded-sm border-2 border-accent"
              style={{ left: percent(box.left), top: percent(box.top), width: percent(size.w), height: percent(size.h), boxShadow: '0 0 0 100vmax rgb(0 0 0 / 0.5)' }}
            />
          </div>
        )}
      </div>
      {(problem || (needsCopy && !copy)) && <p className="bg-card p-2 text-xs text-fg-muted" role="status">{problem || 'The page cannot play this file itself. A small copy of this clip is being made…'}</p>}
    </div>
  );
});
ClipPlayer.displayName = 'ClipPlayer';
export default ClipPlayer;
