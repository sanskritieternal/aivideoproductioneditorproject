// "Who is in the video?" Asked before an AI model changes a person in a clip (plan 103, ADD-11). Nothing is chosen at first, and the last
// answer stops it. The rules live in services/aiChange.ts (checkLikeness).
import React from 'react';
import { LIKENESS_ANSWERS, type LikenessAnswer } from '../services/aiChange';

type Props = {
  answer: LikenessAnswer | '';
  person: string;
  onAnswer: (answer: LikenessAnswer) => void;
  onPerson: (person: string) => void;
};

const LikenessConsentCard: React.FC<Props> = ({ answer, person, onAnswer, onPerson }) => {
  const group = React.useId();
  return (
    <fieldset className="flex flex-col gap-1 rounded-lg border border-fg/10 p-2 text-xs" data-testid="likeness-consent">
      <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-fg-muted">Who is in the video?</legend>
      {LIKENESS_ANSWERS.map((option) => (
        <label key={option.id} className={`flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 ${answer === option.id ? (option.id === 'not-agreed' ? 'bg-danger/10' : 'bg-accent/10') : 'hover:bg-fg/5'}`}>
          <input type="radio" name={group} className="mt-0.5" checked={answer === option.id} onChange={() => onAnswer(option.id)} aria-label={option.label} />
          <span>
            <strong className="font-medium">{option.label}</strong>
            <span className="block text-[11px] text-fg-muted">{option.detail}</span>
          </span>
        </label>
      ))}
      {answer === 'agreed' && (
        <input className="app-input app-input--compact text-xs" placeholder="Name of the person who agreed" value={person} onChange={(event) => onPerson(event.target.value)} aria-label="Name of the person who agreed" autoComplete="off" />
      )}
      {answer === 'not-agreed' && (
        <p className="text-[11px] text-danger" role="alert">A real person is only changed with their agreement. Ask them first, or use a different clip.</p>
      )}
    </fieldset>
  );
};

export default LikenessConsentCard;
