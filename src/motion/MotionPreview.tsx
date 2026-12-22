/** The film drawn on the page by the code that draws the export, and a clock that plays it with its voice. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { drawPromoFrame, type PromoImages } from '../promo/promoRender';
import { usePromoFonts } from '../promo/promoFonts';
import { filmImages } from './motionApp';
import { filmSeconds, filmTemplate, filmTrack } from './film';
import type { MotionFilm, MotionLookId, MotionScene } from './motionTypes';

export const FilmCanvas: React.FC<{ film: MotionFilm; scenes?: MotionScene[]; look?: MotionLookId; t: number; width: number; label: string }> = ({ film, scenes, look = film.look, t, width, label }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const shown = scenes ?? film.scenes;
  const template = useMemo(() => filmTemplate(film, shown, look), [film, shown, look]);
  const [images, setImages] = useState<PromoImages>({});
  const fonts = usePromoFonts();
  useEffect(() => { let alive = true; void filmImages(film, shown, look).then((next) => { if (alive) setImages(next); }); return () => { alive = false; }; }, [film, shown, look]);
  const height = Math.round(film.aspect === '16:9' ? (width * 9) / 16 : (width * 16) / 9);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawPromoFrame(ctx, { template, values: {}, t: Math.min(t, template.durationSec - 0.001), width: width * 2, height: height * 2, images });
  }, [template, images, t, width, height, fonts]);
  return <canvas ref={ref} width={width * 2} height={height * 2} style={{ width, aspectRatio: `${width} / ${height}` }} className="h-auto max-w-full rounded-md border border-line" role="img" aria-label={label} />;
};

/** Plays the film: the clock runs on the page and the voice clips follow it. */
export const useFilmPlayer = (film: MotionFilm) => {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const total = filmSeconds(film);
  const track = useMemo(() => filmTrack(film), [film]);
  useEffect(() => { setT((now) => Math.min(now, Math.max(0, total - 0.01))); }, [total]);
  const clock = useRef(0);
  clock.current = t;
  useEffect(() => {
    if (!playing) return undefined;
    let raf = 0;
    let last = performance.now();
    let sound: { index: number; audio: HTMLAudioElement } | null = null;
    const tick = (now: number) => {
      const at = clock.current + (now - last) / 1000;
      last = now;
      if (at >= total) { setPlaying(false); setT(0); return; }
      const clip = track?.clips.find((entry) => at >= entry.offset && at < entry.offset + entry.duration);
      if (clip && sound?.index !== clip.index) {
        sound?.audio.pause();
        sound = { index: clip.index, audio: new Audio(clip.url) };
        sound.audio.currentTime = at - clip.offset;
        void sound.audio.play().catch(() => undefined);
      }
      clock.current = at;
      setT(at);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); sound?.audio.pause(); };
  }, [playing, total, track]);
  return { t, total, playing, seek: (at: number) => { setPlaying(false); setT(Math.max(0, Math.min(total - 0.01, at))); }, toggle: () => setPlaying((now) => !now), stop: () => setPlaying(false) };
};
