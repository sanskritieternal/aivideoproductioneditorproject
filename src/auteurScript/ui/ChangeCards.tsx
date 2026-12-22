/** The co-writer: a question to the text model, and its answer as change cards that are accepted or refused one by one. */
import React, { useState } from 'react';
import { openCards, type ChangeCard } from '../changeCards.ts';
import { TextModelButton } from './parts';
import type { AuteurStudio } from './useAuteurStudio';

const Lines: React.FC<{ title: string; lines: string[]; tone: string; empty: string }> = ({ title, lines, tone, empty }) => (
  <div className="min-w-0">
    <div className="mb-1 text-[11px] font-semibold text-fg-muted">{title}</div>
    <div className={`min-h-[2rem] whitespace-pre-wrap break-words rounded border-l-2 bg-inset px-2 py-1 text-sm text-fg ${tone}`}>{lines.some((line) => line.trim()) ? lines.join('\n') : <span className="text-fg-subtle">{lines.length ? 'Empty line' : empty}</span>}</div>
  </div>
);

const Card: React.FC<{ card: ChangeCard; number: number; studio: AuteurStudio }> = ({ card, number, studio }) => (
  <li className="rounded-lg border border-line bg-card p-3" aria-label={`Change ${number}`}>
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-semibold text-fg">Change {number}, line {card.line}</span>
      {card.status === 'open' ? (
        <span className="flex gap-2">
          <button type="button" className="app-button app-secondary" onClick={() => studio.say(() => studio.decide(card.id, false))}>Refuse</button>
          <button type="button" className="app-button app-primary" onClick={() => studio.say(() => studio.decide(card.id, true))}>Accept</button>
        </span>
      ) : <span className={`text-xs font-semibold ${card.status === 'accepted' ? 'text-success' : 'text-fg-muted'}`}>{card.status === 'accepted' ? 'Accepted' : 'Refused'}</span>}
    </div>
    {card.status === 'open' ? (
      <div className="grid gap-2 md:grid-cols-2">
        <Lines title="Before" lines={card.before} tone="border-danger" empty="Nothing here before" />
        <Lines title="After" lines={card.after} tone="border-success" empty="Taken out" />
      </div>
    ) : null}
  </li>
);

/** Shown on every tab while cards wait, so they are not forgotten. */
export const ChangeCardList: React.FC<{ studio: AuteurStudio }> = ({ studio }) => {
  const { proposal } = studio.state;
  if (!proposal) return null;
  const open = openCards(proposal);
  return (
    <section aria-label="Change cards" className="my-3 space-y-3 rounded-xl border border-accent bg-panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-fg">Changes from {proposal.source}: {open.length} of {proposal.cards.length} to decide</h2>
          {proposal.summary ? <p className="text-xs text-fg-muted">{proposal.summary}</p> : null}
        </div>
        {open.length
          ? <button type="button" className="app-button app-secondary" onClick={() => studio.say(() => open.forEach((card) => studio.decide(card.id, false)))}>Refuse the rest</button>
          : <button type="button" className="app-button app-secondary" onClick={studio.closeProposal}>Close</button>}
      </div>
      <ul className="max-h-[60vh] space-y-2 overflow-auto">
        {proposal.cards.map((card, i) => <Card key={card.id} card={card} number={i + 1} studio={studio} />)}
      </ul>
    </section>
  );
};

export const CoWriterPanel: React.FC<{ studio: AuteurStudio }> = ({ studio }) => {
  const [instruction, setInstruction] = useState('');
  const [brief, setBrief] = useState('');
  const [answers, setAnswers] = useState<string[]>([]);
  const waiting = openCards(studio.state.proposal).length > 0;
  const { questions } = studio;
  return (
    <section aria-label="AI co-writer" className="space-y-4 rounded-xl border border-line bg-panel p-4">
      <div>
        <h2 className="text-sm font-semibold text-fg">AI co-writer</h2>
        <p className="text-xs text-fg-muted">The answer comes as change cards. Your script changes only when you accept a card.{waiting ? ' Decide the waiting cards before you ask again.' : ''}</p>
      </div>
      <label className="block text-xs text-fg-muted">What should change?
        <input type="text" className="app-input mt-1 w-full text-sm text-fg" value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="Add a short reaction after beat 2" />
      </label>
      {questions ? (
        <div className="space-y-2 rounded-lg border border-line bg-card p-3">
          <p className="text-xs font-semibold text-fg">The model asks:</p>
          {questions.list.map((question, i) => (
            <label key={question} className="block text-sm text-fg">{question}
              <input type="text" className="app-input mt-1 w-full text-sm" value={answers[i] ?? ''} onChange={(event) => setAnswers((all) => { const next = all.slice(); next[i] = event.target.value; return next; })} />
            </label>
          ))}
          <TextModelButton primary label="Send answers and ask" busy={studio.busy} disabled={waiting || !questions.list.some((_q, i) => answers[i]?.trim())}
            onClick={() => studio.say(async () => { await studio.askChanges(questions.instruction, questions.list.map((question, i) => ({ question, answer: answers[i]?.trim() || 'You decide.' }))); setAnswers([]); setInstruction(''); })} />
          <button type="button" className="app-button app-quiet" onClick={() => studio.setQuestions(null)}>Cancel</button>
        </div>
      ) : <TextModelButton primary label="Ask for changes" busy={studio.busy} disabled={waiting || !instruction.trim()} onClick={() => studio.say(() => studio.askChanges(instruction.trim()))} />}
      <details>
        <summary className="cursor-pointer text-xs font-semibold text-fg">Write a new script from a short text</summary>
        <div className="mt-2 space-y-2">
          <textarea className="app-textarea w-full text-sm text-fg" rows={3} aria-label="Short text about the scene" value={brief} onChange={(event) => setBrief(event.target.value)} placeholder="Tell the scene in a few sentences" />
          <TextModelButton label="Write a draft" busy={studio.busy} disabled={waiting || !brief.trim()} onClick={() => studio.say(() => studio.askDraft(brief.trim()))} />
        </div>
      </details>
    </section>
  );
};
