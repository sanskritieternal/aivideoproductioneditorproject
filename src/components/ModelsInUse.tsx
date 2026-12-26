import React, { useSyncExternalStore } from 'react';
import { describePipelineTextSelection, getPipelineTextAvailability, getResolvedPipelineTextSelection } from '../services/pipelineTextService';
import { describePictureCheck, getPictureCheckAvailability, getPictureCheckSelection } from '../services/pictureCheckProvider';
import { modelChoiceVersion, subscribeModelChoice } from '../services/modelChoiceEvents';

/**
 * "Models in use": which model does pipeline text and which does picture checks, read from the one stored choice (plan 107).
 * Shown on Agents and Local AI with a link to where the choice is made, and as the job cards on the Models page.
 */
export const ModelsInUse: React.FC<{ onOpenModels?: () => void; variant?: 'cards' | 'lines' }> = ({ onOpenModels, variant = 'lines' }) => {
  useSyncExternalStore(subscribeModelChoice, modelChoiceVersion, modelChoiceVersion);
  const { selection, source } = getResolvedPipelineTextSelection();
  const text = { label: describePipelineTextSelection(selection), ...getPipelineTextAvailability(selection) };
  const pictureSelection = getPictureCheckSelection();
  const picture = { label: describePictureCheck(pictureSelection), ...getPictureCheckAvailability(pictureSelection) };
  const jobs = [
    { id: 'text', title: 'Pipeline text', hint: 'Script, analysis, shot planning, concept writing, reviews', now: text.label, ok: text.available, reason: text.reason, note: source === 'project' ? 'This film uses its own choice (Setup).' : '' },
    { id: 'picture', title: 'Picture checks', hint: 'Check frames, continuity review, photoreal check, burst analysis', now: picture.label, ok: picture.available, reason: picture.reason, note: '' },
  ];
  if (variant === 'cards') {
    return (
      <div className="models-jobs" data-testid="models-jobs">
        {jobs.map((job) => (
          <div key={job.id} className="models-jobs__card" data-job={job.id}>
            <div className="models-jobs__head"><strong>{job.title}</strong><span className={`pk-chip ${job.ok ? 'pk-chip--ok' : 'pk-chip--warn'}`}>{job.ok ? 'Ready' : 'Needs attention'}</span></div>
            <small>{job.hint}</small>
            <div className="models-jobs__now">{job.now}</div>
            {!job.ok && <small className="pk-alert pk-alert--info">{job.reason}</small>}
            {job.note && <small>{job.note}</small>}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="models-inuse" data-testid="models-in-use">
      <strong>Models in use</strong>
      {jobs.map((job) => (
        <p key={job.id} className="pk-hint" data-job={job.id}>
          {job.title}: <strong>{job.now}</strong>{!job.ok ? ` (${job.reason})` : ''}
        </p>
      ))}
      {onOpenModels && <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={onOpenModels}>Change in AI providers, Models</button>}
    </div>
  );
};

export default ModelsInUse;
