import React, { useMemo, useState, useSyncExternalStore } from 'react';
import type { ReferenceItem, ShotPrompt } from '../types';
import { buildCoverageReview } from '../services/coverageReviewReport';
import { getContinuityOverrides, markDefectIntended, subscribeContinuityOverrides } from '../services/continuityDefects';

const subscribeOverrides = (onChange: () => void) => subscribeContinuityOverrides(() => onChange());
const overridesSnapshot = () => JSON.stringify(getContinuityOverrides());

/** The Director's coverage review, the camera direction notes and the conflicts of each shot, for the whole storyboard. Nothing is sent or changed. */
const CoverageReviewPanel: React.FC<{ script: string; shots: ShotPrompt[]; references: ReferenceItem[]; format?: string }> = ({ script, shots, references, format }) => {
  const [open, setOpen] = useState(false);
  const overridesText = useSyncExternalStore(subscribeOverrides, overridesSnapshot, overridesSnapshot);
  const report = useMemo(() => (open ? buildCoverageReview(script, shots, references, format, JSON.parse(overridesText) as string[]) : null), [open, script, shots, references, format, overridesText]);
  return (
    <div className={open ? 'rounded border border-line bg-panel/40 p-2 text-xs' : 'text-xs'} data-automation-id="coverage.review">
      <button type="button" className="app-button app-secondary text-xs" onClick={() => setOpen((value) => !value)} data-automation-id="coverage.review.toggle">
        {open ? 'Hide coverage review' : 'Review coverage'}
      </button>
      {report ? (
        report.total === 0 ? (
          <p className="mt-2 text-success" data-automation-id="coverage.review.clean">Nothing to flag: every scene has coverage, no camera notes, no conflicting choices.</p>
        ) : (
          <div className="mt-2 space-y-3" data-automation-id="coverage.review.report">
            {report.scenes.map((scene) => (
              <div key={scene.sceneNumber}>
                <div className="font-medium text-fg">Scene {scene.sceneNumber}{scene.slugline ? `: ${scene.slugline}` : ''} <span className="text-fg-subtle">({scene.shotCount} shots, about {scene.targetShots} expected)</span></div>
                <ul className="list-disc pl-5 text-fg-muted">{scene.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
              </div>
            ))}
            {report.orphanShots.length > 0 ? <p className="text-fg-muted">Shots that belong to no scene: {report.orphanShots.join(', ')}.</p> : null}
            {report.cameraNotes.length > 0 ? (
              <div><div className="font-medium text-fg">Camera direction</div><ul className="list-disc pl-5 text-fg-muted">{report.cameraFindings.map((finding) => <li key={finding.text}>{finding.text} <span className="pk-chip" title="The rule id; the review of rendered frames uses the same id for the same rule">{finding.code}</span></li>)}</ul></div>
            ) : null}
            {report.continuity.length > 0 ? (
              <div data-automation-id="coverage.review.continuity"><div className="font-medium text-fg">Continuity between shots</div>
                <ul className="space-y-1 pl-1">{report.continuity.map((defect) => (
                  <li key={defect.key} className="flex items-start gap-2 text-fg-muted">
                    <span className="flex-1"><strong>{defect.confidence}:</strong> {defect.message}{defect.referenceName ? ` (reference: ${defect.referenceName})` : ''}</span>
                    <button type="button" className="app-button app-secondary px-2 py-0.5 text-[10px]" title="This is on purpose: do not list it again" data-automation-id={`coverage.review.intended.${defect.key}`} onClick={() => markDefectIntended(defect.key)}>Intended</button>
                  </li>
                ))}</ul>
              </div>
            ) : null}
            {report.shotConflicts.length > 0 ? (
              <div><div className="font-medium text-fg">Choices that work against each other</div>
                <ul className="list-disc pl-5 text-fg-muted">{report.shotConflicts.map((conflict, index) => <li key={`${conflict.shot}-${index}`}><strong>Shot {conflict.shot} ({conflict.severity}):</strong> {conflict.message}</li>)}</ul>
              </div>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
};

export default CoverageReviewPanel;
