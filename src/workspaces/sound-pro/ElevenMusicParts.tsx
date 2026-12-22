import React from 'react';
import { ELEVEN_PART_SECONDS } from '../../services/elevenMusicService';

/** A part as it is typed: styles stay one line of text until the song is made. */
export type PartDraft = { text: string; seconds: number; styles: string; avoid: string };
export const newPart = (): PartDraft => ({ text: '', seconds: 20, styles: '', avoid: '' });

/** The parts of an Eleven Music song: words, length and style of each. */
export const ElevenMusicParts: React.FC<{ parts: PartDraft[]; onChange: (parts: PartDraft[]) => void }> = ({ parts, onChange }) => {
  const patch = (index: number, change: Partial<PartDraft>) => onChange(parts.map((part, i) => (i === index ? { ...part, ...change } : part)));
  return (
    <>
      {parts.map((part, index) => (
        <fieldset key={index} className="flex flex-col gap-1" data-automation-id={`sound-music-part-${index + 1}`}>
          <legend className="text-[11px] text-fg-muted">Part {index + 1}</legend>
          <textarea value={part.text} onChange={(event) => patch(index, { text: event.target.value })} placeholder={'[Verse]\nThe words to sing, or what happens in the music'} aria-label={`Words of part ${index + 1}`} rows={3} className="app-textarea" />
          <input value={part.styles} onChange={(event) => patch(index, { styles: event.target.value })} placeholder="Styles, with commas: soft piano, slow" aria-label={`Styles of part ${index + 1}`} className="app-input" />
          <input value={part.avoid} onChange={(event) => patch(index, { avoid: event.target.value })} placeholder="Avoid, with commas: drums" aria-label={`Styles to avoid in part ${index + 1}`} className="app-input" />
          <label className="fl-form__inline">Length<input type="number" min={ELEVEN_PART_SECONDS.min} max={ELEVEN_PART_SECONDS.max} value={part.seconds} onChange={(event) => patch(index, { seconds: Number(event.target.value) || ELEVEN_PART_SECONDS.min })} className="app-input" /><span>s</span></label>
          {parts.length > 1 && <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={() => onChange(parts.filter((_, i) => i !== index))}>Remove part {index + 1}</button>}
        </fieldset>
      ))}
      <button type="button" className="edit-text-btn edit-text-btn--outline" data-automation-id="sound-music-part-add" onClick={() => onChange([...parts, newPart()])}>Add a part</button>
    </>
  );
};
