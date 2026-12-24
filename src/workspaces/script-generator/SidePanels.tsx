import React from 'react';
import { rulesPanel, type ChoicesPanel, type ShotAction } from '../../scriptgen/sidePanel.ts';
import type { Niche, Run } from '../../scriptgen/types.ts';
import { beatsPanel, type BeatStatus } from '../../scriptgen/beatsPanel.ts';

/** A rule as a person reads it: no code marks and no file names (plan 106, W8). */
export const plainRule = (line: string): string => line.replace(/\*\*|`/g, '').replace(/\b\d_([A-Za-z]+)\.md\b/g, 'the $1 file').replace(/\b([A-Z][A-Z_]+)\.md\b/g, (_, name: string) => `the ${name.replace(/_/g, ' ').toLowerCase()} guide`);

const Lines: React.FC<{ title: string; lines: string[] }> = ({ title, lines }) => (lines.length === 0 ? null : (
  <>
    <h4 className="sg-side-title">{title}</h4>
    <ul className="sg-hint sg-side-list">{lines.map((line, index) => <li key={index}>{plainRule(line)}</li>)}</ul>
  </>
));

/** Step 1: what the niche, the structure and the look mean for this run. */
export const ChoicesCard: React.FC<{ panel: ChoicesPanel }> = ({ panel }) => (
  <section className="sg-card" aria-label="What the choices mean">
    <h3>What the choices mean</h3>
    {panel.niche ? (
      <>
        <h4 className="sg-side-title">Niche: {panel.niche.name}</h4>
        {panel.niche.useWhen.length > 0 && <p className="sg-hint">{panel.niche.useWhen.join(' ')}</p>}
        <Lines title="Must" lines={panel.niche.must} />
        <Lines title="Never" lines={panel.niche.never} />
        {panel.niche.defaultStructure && <p className="sg-hint">Default structure: {panel.niche.defaultStructure}</p>}
      </>
    ) : <p className="sg-hint">No niche rules. The film follows only what the brief says.</p>}
    {panel.structure ? (
      <>
        <h4 className="sg-side-title">Structure: {panel.structure.name}, {panel.structure.beats.length} beats</h4>
        <ol className="sg-hint sg-side-list" aria-label="Beats">
          {panel.structure.beats.map((beat, index) => <li key={index}>{beat.name} <em>{beat.share}</em></li>)}
        </ol>
        {panel.structure.needs && <p className="sg-hint">{panel.structure.needs}</p>}
      </>
    ) : <p className="sg-hint">No structure chosen yet.</p>}
    {panel.look && (
      <>
        <h4 className="sg-side-title">Look: {panel.look.id} {panel.look.name}</h4>
        <p className="sg-hint">{panel.look.line}</p>
      </>
    )}
    {panel.plan && <p className="sg-hint">{panel.plan}</p>}
  </section>
);

/** Step 1: the shot-count warning with the ways out. */
export const ShotWarningCard: React.FC<{ panel: ChoicesPanel; disabled: boolean; onAction: (action: ShotAction) => void }> = ({ panel, disabled, onAction }) => {
  if (!panel.shotWarning) return null;
  return (
    <section className="sg-card" aria-label="Shot count warning">
      <p className="sg-warning" role="status">{panel.shotWarning.text}</p>
      {!disabled && (
        <div className="sg-actions">
          {panel.shotWarning.actions.map((action) => <button key={action.kind} type="button" className="app-button app-secondary" onClick={() => onAction(action)}>{action.label}</button>)}
        </div>
      )}
    </section>
  );
};

/** Steps 2 and 3: the niche's rules for that step, kept beside the form. */
export const NicheRulesCard: React.FC<{ niche: Niche | null | undefined; section: 'research' | 'bible' }> = ({ niche, section }) => {
  const panel = rulesPanel(niche, section);
  const title = section === 'research' ? 'Niche research rules' : 'Niche bible rules';
  if (!panel) return <section className="sg-card" aria-label={title}><h3>{title}</h3><p className="sg-hint">This run has no niche, so there are no niche rules.</p></section>;
  return (
    <section className="sg-card" aria-label={title}>
      <h3>{title} ({panel.niche})</h3>
      {panel.rules.length === 0 ? <p className="sg-hint">This niche has no {section} rules.</p> : <ul className="sg-hint sg-side-list">{panel.rules.map((line, index) => <li key={index}>{line}</li>)}</ul>}
      <Lines title="Must (all steps)" lines={panel.must} />
      <Lines title="Never (all steps)" lines={panel.never} />
    </section>
  );
};

const MARK: Record<BeatStatus, string> = { under: 'under', ok: 'ok', over: 'over !' };

/** Step 4: the beats of the structure with their shots, the live shot count and the niche's script-and-shots rules. */
export const BeatsCard: React.FC<{ run: Run }> = ({ run }) => {
  const panel = beatsPanel(run);
  return (
    <section className="sg-card" aria-label="Beats and shot count">
      <h3>Beats{panel.structure ? ` (${panel.structure})` : ''}</h3>
      <p className={panel.count.status === 'ok' && panel.beats.every((beat) => beat.status === 'ok') ? 'sg-hint' : 'sg-warning'} role="status" aria-label="Live shot count"><strong>{panel.beats.some((beat) => beat.status !== 'ok') ? `⚠ ${panel.beats.filter((beat) => beat.status === 'ok').length} of ${panel.beats.length} beats on plan. ` : ''}{panel.count.text}</strong>{panel.count.written > 0 ? ` Picture prompts written: ${panel.count.written}.` : ''}</p>
      {panel.beats.length === 0 ? <p className="sg-hint">No structure chosen, so there are no beats.</p> : (
        <ol className="sg-hint sg-side-list" aria-label="Beats">
          {panel.beats.map((beat, index) => (
            <li key={index} title={beat.note || undefined}>
              {beat.name} <em>{beat.share}</em>: shots {beat.scripted} of {beat.planned}{beat.written > 0 ? `, ${beat.written} written` : ''} <strong data-status={beat.status}>{MARK[beat.status]}</strong>
            </li>
          ))}
        </ol>
      )}
      {panel.niche && (
        <>
          {panel.niche.rules.length === 0 ? <p className="sg-hint">{panel.niche.name} has no script and shots rules.</p> : <Lines title={`Script and shots rules (${panel.niche.name})`} lines={panel.niche.rules} />}
          <Lines title="Must" lines={panel.niche.must} />
          <Lines title="Never" lines={panel.niche.never} />
        </>
      )}
    </section>
  );
};
