/** Motion graphics, first step: what the film is made from, and the films that are kept. */
import React, { useState } from 'react';
import { PriceLine } from '../components/PriceLine';
import { getVideoDuration } from '../utils/helpers';
import { textRoute } from '../clipping/clippingApp';
import { MOTION_LANGUAGES } from './motionLanguages';
import { hearingRoute, preparePicture, readTalk, talkReady } from './motionApp';
import type { MotionFilm } from './motionTypes';

type Props = {
  film: MotionFilm;
  kept: MotionFilm[];
  busy: string;
  onChange: (patch: Partial<MotionFilm>) => void;
  onPlan: (size: { count: number; seconds: number }) => void;
  onEmpty: () => void;
  onOpen: (film: MotionFilm) => void;
  onRemove: (film: MotionFilm) => void;
  run: (label: string, work: () => Promise<void>) => Promise<void>;
};
const FROM: Array<{ id: MotionFilm['from']; name: string; text: string }> = [
  { id: 'topic', name: 'A topic or text', text: 'Write what the film explains, or paste your script or figures.' },
  { id: 'video', name: 'A talking video', text: 'The film keeps the speaker’s voice and shows pictures and figures to it.' },
  { id: 'product', name: 'One product photo', text: 'Add a photo and what is true about the product.' },
];

export const MotionStart: React.FC<Props> = ({ film, kept, busy, onChange, onPlan, onEmpty, onOpen, onRemove, run }) => {
  const [seconds, setSeconds] = useState(30);
  const route = textRoute();
  const ready = film.from === 'video' ? Boolean(film.talk) : film.text.trim().length > 5 && (film.from !== 'product' || Boolean(film.pictures.product));
  const pickVideo = (file?: File) => {
    if (!file) return;
    void run('Reading the speech…', async () => {
      const url = URL.createObjectURL(file);
      try { onChange({ talk: await readTalk(file, await getVideoDuration(url)), name: file.name.replace(/\.[^.]+$/, '') }); } finally { URL.revokeObjectURL(url); }
    });
  };
  const pickPhoto = (file?: File) => {
    if (!file) return;
    void run('Preparing the photo…', async () => {
      const url = URL.createObjectURL(file);
      try { const photo = await preparePicture(url, file.name); onChange({ pictures: { product: photo } }); } finally { URL.revokeObjectURL(url); }
    });
  };
  return (
    <div className="flex flex-col gap-4 lg:flex-row" data-testid="motion-start">
      <section className="app-panel flex min-w-0 flex-1 flex-col gap-3 p-4" aria-label="New film">
        <h2 className="text-sm font-semibold text-fg">New film</h2>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Make it from">
          {FROM.map((entry) => (
            <button key={entry.id} type="button" role="radio" aria-checked={film.from === entry.id} disabled={Boolean(busy)} onClick={() => onChange({ from: entry.id, talk: undefined, pictures: {} })}
              className={`rounded-md border p-3 text-left ${film.from === entry.id ? 'border-accent bg-accent/10' : 'border-line bg-card'}`}>
              <span className="block text-sm font-semibold text-fg">{entry.name}</span><span className="block text-xs text-fg-muted">{entry.text}</span>
            </button>
          ))}
        </div>
        {film.from === 'video' && (
          <div className="flex flex-col gap-1 text-xs text-fg-muted">
            <label className="flex flex-col gap-1">Video of someone talking, at most 5 minutes<input type="file" accept="video/*,audio/*" disabled={Boolean(busy) || !talkReady()} onChange={(e) => pickVideo(e.target.files?.[0])} /></label>
            {!talkReady() && <p className="text-warn">Reading a video needs the desktop app.</p>}
            <PriceLine ask={hearingRoute(film.talk ? film.talk.duration / 60 : 1).price} />
            {film.talk && <p className="text-fg" data-testid="motion-talk">{film.talk.name}: {Math.round(film.talk.duration)} s, {film.talk.words.length} words heard.</p>}
          </div>
        )}
        {film.from === 'product' && (
          <div className="flex items-center gap-3 text-xs text-fg-muted">
            <label className="flex flex-col gap-1">Product photo. A plain white background is cut away.<input type="file" accept="image/*" disabled={Boolean(busy)} onChange={(e) => pickPhoto(e.target.files?.[0])} /></label>
            {film.pictures.product && <img src={film.pictures.product.url} alt="The product" className="h-20 w-20 rounded-md border border-line object-contain" />}
          </div>
        )}
        <label className="flex flex-col gap-1 text-xs text-fg-muted">{film.from === 'product' ? 'What is true about it' : film.from === 'video' ? 'Notes for the planner (optional)' : 'What it explains'}
          <textarea className="app-input min-h-[120px]" value={film.text} onChange={(e) => onChange({ text: e.target.value })} placeholder={film.from === 'product' ? 'Steel bottle, 750 ml, keeps water cold for 12 hours, price ₹899' : 'Our sales in lakh: 12 in 2024, 24 in 2025, 48 in 2026. We opened shops in three new towns…'} />
        </label>
        <div className="flex flex-wrap gap-3 text-xs text-fg-muted">
          <label className="flex flex-col gap-1">Language<select className="app-select" value={film.language} onChange={(e) => onChange({ language: e.target.value })}>{MOTION_LANGUAGES.map((entry) => <option key={entry.name}>{entry.name}</option>)}</select></label>
          <label className="flex flex-col gap-1">Shape<select className="app-select" value={film.aspect} onChange={(e) => onChange({ aspect: e.target.value === '9:16' ? '9:16' : '16:9' })}><option value="16:9">Wide 16:9</option><option value="9:16">Upright 9:16</option></select></label>
          {film.from !== 'video' && <label className="flex flex-col gap-1">Length<select className="app-select" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>{[15, 30, 60, 90, 120, 180].map((entry) => <option key={entry} value={entry}>about {entry} s</option>)}</select></label>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="app-button app-primary" disabled={!ready || Boolean(busy) || !route.ready} onClick={() => onPlan({ seconds, count: Math.max(3, Math.min(30, Math.round(seconds / 5))) })}>Plan the beats</button>
          <button type="button" className="app-button app-secondary" disabled={Boolean(busy) || film.from === 'video'} onClick={onEmpty}>Start without a plan</button>
          <PriceLine ask={route.price} />
        </div>
        {!route.ready && <p className="text-xs text-warn">{route.reason}</p>}
      </section>
      <section className="app-panel flex w-full flex-col gap-2 p-4 lg:w-72 lg:shrink-0" aria-label="Your films">
        <h2 className="text-sm font-semibold text-fg">Your films</h2>
        {kept.length === 0 && <p className="text-xs text-fg-muted">Films are kept here on their own.</p>}
        {kept.map((entry) => (
          <div key={entry.id} className="flex items-center gap-2 rounded-md border border-line p-2">
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(entry)}><span className="block truncate text-sm text-fg">{entry.name || 'Film without a name'}</span><span className="block text-xs text-fg-muted">{entry.scenes.length} {entry.scenes.length === 1 ? 'scene' : 'scenes'}{entry.approved ? '' : ', beats not approved'}</span></button>
            <button type="button" className="app-button app-ghost text-xs" aria-label={`Delete ${entry.name || 'film without a name'}`} onClick={() => onRemove(entry)}>Delete</button>
          </div>
        ))}
      </section>
    </div>
  );
};
