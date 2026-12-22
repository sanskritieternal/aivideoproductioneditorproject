/** Writes the three parts of the Microdrama page from an idea, with the chosen text model (plan 103, IMP-01). */
import React, { useState } from 'react';
import { GENRE_CARDS } from './genreCards';
import { languageName, partsPrompt, PARTS_SCHEMA, readParts, SERIES_LANGUAGES } from './seriesAi';
import { AiButton, useTextModel } from './seriesUi';

export const WriteParts: React.FC<{ mayReplace: () => Promise<boolean>; onWritten: (parts: { hook: string; escalation: string; freeze: string }) => void }> = ({ mayReplace, onWritten }) => {
  const [idea, setIdea] = useState('');
  const [genre, setGenre] = useState('');
  const [language, setLanguage] = useState('hi');
  const { busy, run } = useTextModel();
  const write = async () => {
    if (!(await mayReplace())) return;
    await run('Write', async (ask) => onWritten(readParts(await ask(partsPrompt(idea, genre || 'as the idea says', language), PARTS_SCHEMA))));
  };
  return (
    <div className="space-y-2 rounded-lg border border-line bg-surface p-3">
      <label className="block text-xs text-fg-muted"><span className="mb-1 block">Write the three parts from your idea</span><textarea rows={2} className="app-textarea w-full text-sm text-fg" value={idea} placeholder="Example: a shop helper finds out that the new owner is her lost brother" onChange={(event) => setIdea(event.target.value)} /></label>
      <div className="flex flex-wrap items-center gap-2">
        <select className="app-select text-sm" aria-label="Kind of story" value={genre} onChange={(event) => setGenre(event.target.value)}><option value="">Kind: as the idea says</option>{GENRE_CARDS.map((card) => <option key={card.id} value={card.name}>{card.name}</option>)}</select>
        <select className="app-select text-sm" aria-label="Language of the dialogue" value={language} onChange={(event) => setLanguage(event.target.value)}>{SERIES_LANGUAGES.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}</select>
        <AiButton name="Write" busy={busy} disabled={!idea.trim()} onClick={() => { void write(); }} />
      </div>
    </div>
  );
};
