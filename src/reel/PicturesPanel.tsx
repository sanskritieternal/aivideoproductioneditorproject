import { FileButton } from '../components/FileButton';
import React, { useState } from 'react';
import { MAX_PICTURES, SITE_PICTURE_RIGHTS_NOTICE, checkPictureFile, pictureFromBytes, sitePicturesFromCapture, type ReelPicture } from './pictures';
import { REEL_ANIMATIONS, crowdedVisuals, describePlacement, lineWords, type CueOverride, type PlacedVisual, type ReelAnimation } from './visuals';
import type { ReelScriptLine } from './reelTypes';

/**
 * Reel Maker, plan 33 phase 2: the pictures and word cards that appear above the words, and whether they follow the voice (Synced) or their line
 * (Classic). Two parts: SitePictures (photographs of the website's page, shown in the website tab) and PicturesPanel (the list, the cues).
 */

export const SitePictures: React.FC<{
  siteUrl: string;
  pictures: ReelPicture[];
  setPictures: (next: ReelPicture[]) => void;
  disabled: boolean;
}> = ({ siteUrl, pictures, setPictures, disabled }) => {
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const bridge = typeof window !== 'undefined' ? window.electron?.reel?.captureSite : undefined;
  const site = pictures.filter((picture) => picture.source === 'site');

  const capture = async () => {
    if (!bridge) { setNote('Photographing a page needs the desktop app.'); return; }
    setBusy(true); setNote('Opening the page in a hidden browser window… this takes a few seconds.');
    try {
      const result = await bridge({ url: siteUrl });
      if (!result.ok || !result.pictures) { setNote(result.error || 'The page could not be photographed.'); return; }
      const made = sitePicturesFromCapture(result.pictures, pictures.length);
      setPictures([...pictures, ...made]);
      setNote(made.length ? `${made.length} picture${made.length === 1 ? '' : 's'} of the page added below. Tick the ones to use.` : `Nothing was added: a reel can use at most ${MAX_PICTURES} pictures.`);
    } catch (e) { setNote(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-fg/10 p-2" data-testid="reel-site-pictures">
      <h4 className="text-xs font-semibold text-fg">Pictures of the page (optional)</h4>
      <p className="text-[11px]" data-testid="reel-capture-notice">{SITE_PICTURE_RIGHTS_NOTICE}</p>
      <label className="flex items-start gap-2 text-[11px]"><input type="checkbox" className="mt-0.5" checked={rights} onChange={(e) => setRights(e.target.checked)} data-testid="reel-capture-rights" /> I own this site or have permission to use its pictures in my ad.</label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="app-button app-secondary" disabled={!rights || !siteUrl.trim() || busy || disabled} onClick={() => void capture()} data-testid="reel-capture">{busy ? 'Photographing…' : 'Photograph this page'}</button>
        <span className="text-[11px]">Public https pages only. It opens the page in a hidden window with none of your sign-ins, and takes up to 4 pictures, top to bottom.</span>
      </div>
      {note && <p className="text-[11px]" role="status" data-testid="reel-capture-note">{note}</p>}
      {site.length > 0 && (
        <ul className="grid grid-cols-2 gap-2" aria-label="Pictures of the page" data-testid="reel-site-picture-list">
          {site.map((picture) => (
            <li key={picture.id} className="flex flex-col gap-1">
              <label className="flex items-center gap-1.5 text-[11px]"><input type="checkbox" checked={picture.on} onChange={(e) => setPictures(pictures.map((p) => (p.id === picture.id ? { ...p, on: e.target.checked } : p)))} aria-label={`Use: ${picture.name}`} data-testid={`reel-site-picture-use-${picture.id}`} /><span className="min-w-0 flex-1 truncate" title={picture.name}>{picture.name}</span></label>
              <img src={picture.url} alt={picture.name} className="h-auto w-full rounded border border-fg/10" />
              <button type="button" className="self-start text-[11px] underline" onClick={() => setPictures(pictures.filter((p) => p.id !== picture.id))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const PicturesPanel: React.FC<{
  lines: ReelScriptLine[];
  animation: ReelAnimation;
  setAnimation: (value: ReelAnimation) => void;
  pictures: ReelPicture[];
  setPictures: (next: ReelPicture[]) => void;
  wordCards: boolean;
  setWordCards: (value: boolean) => void;
  placed: PlacedVisual[];
  overrides: Record<string, CueOverride>;
  setOverrides: (next: Record<string, CueOverride>) => void;
  voiced: boolean;
  disabled: boolean;
}> = ({ lines, animation, setAnimation, pictures, setPictures, wordCards, setWordCards, placed, overrides, setOverrides, voiced, disabled }) => {
  const [note, setNote] = useState('');
  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const next = [...pictures];
    const problems: string[] = [];
    for (const file of Array.from(files)) {
      const problem = checkPictureFile(file, next.length);
      if (problem) { problems.push(problem); continue; }
      next.push(pictureFromBytes(file.name, file.type, new Uint8Array(await file.arrayBuffer()), 'file'));
    }
    setPictures(next); setNote(problems.join(' '));
  };
  const shown = pictures.filter((picture) => picture.on || picture.source === 'file');
  const crowded = crowdedVisuals(placed);
  const cueOf = (picture: ReelPicture) => placed.find((item) => item.visual.id === picture.id);

  return (
    <section className="flex flex-col gap-2 rounded-md border border-fg/10 p-2 text-xs text-fg-muted" aria-label="Pictures and word cards" data-testid="reel-pictures">
      <h3 className="text-sm font-semibold text-fg">Pictures and word cards (optional)</h3>
      <fieldset className="flex flex-col gap-1" data-testid="reel-animation">
        <legend className="mb-0.5">Animation</legend>
        {REEL_ANIMATIONS.map((option) => (
          <label key={option.id} className="flex items-start gap-2"><input type="radio" name="reel-animation" className="mt-0.5" checked={animation === option.id} onChange={() => setAnimation(option.id)} data-testid={`reel-animation-${option.id}`} /><span><b className="text-fg">{option.name}</b>: {option.blurb}</span></label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1">Add your own pictures (PNG, JPEG or WebP; a product photo, a logo)
        <FileButton text="Choose pictures" accept="image/png,image/jpeg,image/webp" multiple disabled={disabled} onChange={(e) => { void addFiles(e.target.files); e.target.value = ''; }} data-testid="reel-pictures-file" />
      </label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={wordCards} onChange={(e) => setWordCards(e.target.checked)} data-testid="reel-wordcards" /> Show the key word of the other lines as a big word card</label>
      {note && <p role="status" className="text-warn dark:text-amber-400">{note}</p>}
      {shown.length === 0 && !wordCards && <p>With none added, the video shows only the words. Pictures use only what you tick; each one appears {animation === 'synced' ? 'on the word you choose' : 'with the line you choose'} and stays until the next one.</p>}
      {shown.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Pictures" data-testid="reel-picture-list">
          {shown.map((picture) => {
            const cue = cueOf(picture);
            const line = cue?.visual.line ?? 0;
            const words = lineWords(lines[line]);
            return (
              <li key={picture.id} className="flex flex-col gap-1 rounded border border-fg/10 p-1.5">
                <div className="flex items-center gap-2">
                  {picture.source === 'file' && <input type="checkbox" checked={picture.on} onChange={(e) => setPictures(pictures.map((p) => (p.id === picture.id ? { ...p, on: e.target.checked } : p)))} aria-label={`Use: ${picture.name}`} data-testid={`reel-picture-use-${picture.id}`} />}
                  <img src={picture.url} alt="" className="h-10 w-16 shrink-0 rounded object-cover" />
                  <span className="min-w-0 flex-1 truncate text-fg" title={picture.name}>{picture.name}{picture.source === 'site' ? ' (from the site)' : ''}</span>
                  {picture.source === 'file' && <button type="button" className="underline" onClick={() => setPictures(pictures.filter((p) => p.id !== picture.id))}>Remove</button>}
                </div>
                {picture.on && cue && lines.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pl-1">
                    <label className="flex items-center gap-1">Line
                      <select className="app-select" value={line} onChange={(e) => setOverrides({ ...overrides, [picture.id]: { line: Number(e.target.value), word: '' } })} data-testid={`reel-picture-line-${picture.id}`}>
                        {lines.map((l, i) => <option key={i} value={i}>{i + 1}: {l.text.slice(0, 28)}</option>)}
                      </select>
                    </label>
                    {animation === 'synced' && (
                      <label className="flex items-center gap-1">Word
                        <select className="app-select" value={cue.visual.word} onChange={(e) => setOverrides({ ...overrides, [picture.id]: { line, word: e.target.value } })} data-testid={`reel-picture-word-${picture.id}`}>
                          {words.map((w, i) => <option key={`${w}-${i}`} value={w}>{w}</option>)}
                        </select>
                      </label>
                    )}
                    <span data-testid={`reel-picture-when-${picture.id}`} data-start={cue.start} data-word-time={cue.wordTime}>{voiced ? describePlacement(cue, animation) : `${describePlacement(cue, animation, false)} (estimated until the voice is recorded)`}</span>
                  </div>
                )}
                {picture.on && !cue && lines.length > 0 && <p className="pl-1 text-warn dark:text-amber-400">Not placed: a reel can show one picture per line, and every line already has one.</p>}
              </li>
            );
          })}
        </ul>
      )}
      {crowded.length > 0 && <ul className="list-disc pl-4 text-warn dark:text-amber-400" data-testid="reel-crowded">{crowded.map((text) => <li key={text}>{text}</li>)}</ul>}
      {placed.some((item) => item.visual.kind === 'word') && <p data-testid="reel-wordcard-count">{placed.filter((item) => item.visual.kind === 'word').length} word cards: {placed.filter((item) => item.visual.kind === 'word').map((item) => `“${item.visual.label}” at ${item.start.toFixed(1)} s`).join(', ')}</p>}
    </section>
  );
};

