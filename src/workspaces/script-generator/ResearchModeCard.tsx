import React from 'react';
import { defaultResearchMode, researchModeOf, type ResearchMode } from '../../scriptgen/research.ts';
import type { Run } from '../../scriptgen/types.ts';

const OPTIONS: Array<{ id: ResearchMode; label: string; help: string }> = [
  { id: 'full', label: 'Research the topic', help: 'Step 2 collects sources and facts, and every link has to be opened and ticked. Use it for a documentary, a how-to or anything that states real facts.' },
  { id: 'light', label: 'Light research', help: 'Step 2 as usual, but a link need not be opened and ticked: an unopened link is kept and listed as unchecked, with a warning. Use it when you want quick facts and will check the links later.' },
  { id: 'none', label: 'No research (an invented story)', help: 'Step 2 is skipped: the app writes a short research file that says the story is invented, and you go straight to the bible. Use it for a cartoon, a horror story, a comedy or any made-up film.' },
];

/** "Research for this film": whether step 2 is done or skipped. The niche sets the first choice; you can change it until the brief is approved, and later in step 2. */
export const ResearchModeCard: React.FC<{ run: Run; locked: boolean; commit: (next: Run) => void }> = ({ run, locked, commit }) => {
  const mode = researchModeOf(run);
  const fallback = defaultResearchMode(run.brief.niche ?? '');
  const shown = OPTIONS.find((option) => option.id === mode) ?? OPTIONS[0];
  return (
    <section className="sg-card" aria-label="Research for this film">
      <div className="sg-editor__head"><h2>Research for this film</h2></div>
      <label className="sg-field">
        <span className="sg-field__label">Research</span>
        <select className="sg-input" aria-label="Research mode" disabled={locked} value={mode} onChange={(event) => commit({ ...run, researchMode: event.target.value as ResearchMode, updatedAt: new Date().toISOString() })}>
          {OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}{option.id === fallback ? ' (the niche default)' : ''}</option>)}
        </select>
        <span className="sg-hint">{shown.help}</span>
        {locked && <span className="sg-hint">The brief is approved. Change this in step 2.</span>}
      </label>
    </section>
  );
};

export default ResearchModeCard;
