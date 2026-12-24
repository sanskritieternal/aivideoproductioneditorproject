/** Step 5: reviews of the script, the storyboard and the finished cut. */
import { formatDayTime } from '../utils/formatDay';
import React, { useState } from 'react';
import { notify } from '../services/appDialogs';
import { addChangeRequest } from '../services/reviewLogic';
import { addNameToShot } from './continuityLocks';
import { askReview, LEVEL_NAMES, problemToRequest, REVIEW_NAMES, reviewCut, reviewScript, reviewStoryboard, saveReview } from './reviews';
import { changeEpisode, findEpisode } from './series';
import type { StepProps } from './SeriesBuilder';
import { AiButton, Panel, useTextModel } from './seriesUi';
import { isOpenEpisode } from './sendEpisode';
import type { ReviewKind, ReviewProblem, SeriesReview } from './types';

const LEVEL_CLASS = { must: 'text-danger', should: 'text-warn', small: 'text-fg-muted' } as const;

export const ReviewStep: React.FC<StepProps> = ({ series, change, episodeId, storyBible, shotPrompts, setShotPrompts, setReviewData }) => {
  const [kind, setKind] = useState<ReviewKind>('script');
  const { busy, run } = useTextModel();
  const found = findEpisode(series, episodeId);
  if (!found) return <p className="text-sm text-fg-muted">Make an episode in step 1 or 3 first.</p>;
  const { episode, number } = found;
  const isOpen = isOpenEpisode(storyBible, series, episodeId);
  const blocked = kind !== 'script' && !isOpen;
  const reviews = (episode.reviews ?? []).filter((review) => review.kind === kind);
  const keep = (by: SeriesReview['by'], problems: ReviewProblem[]) => change((entry) => changeEpisode(entry, episodeId, (now) => saveReview(now, { kind, by, at: new Date().toISOString(), problems })));
  const check = () => { void keep('rules', kind === 'script' ? reviewScript(series, episode) : kind === 'storyboard' ? reviewStoryboard(series, storyBible, shotPrompts) : reviewCut(series, storyBible, shotPrompts)); };
  const patch = (id: string, next: Partial<ReviewProblem> | null) => change((entry) => changeEpisode(entry, episodeId, (now) => ({ ...now, reviews: (now.reviews ?? []).map((review) => ({ ...review, problems: next ? review.problems.map((problem) => (problem.id === id ? { ...problem, ...next } : problem)) : review.problems.filter((problem) => problem.id !== id) })) })));
  const fix = (problem: ReviewProblem) => {
    if (!problem.addName || problem.shot === undefined) return;
    const name = problem.addName;
    setShotPrompts((shots) => shots.map((shot) => (shot.shot === problem.shot ? addNameToShot(shot, name) : shot)));
    void patch(problem.id, null);
    notify(`Shot ${problem.shot} now lists ${name.name}. The fixed words are sent the next time you make its picture or clip.`, { tone: 'success' });
  };
  const send = (problem: ReviewProblem) => {
    setReviewData?.((data) => addChangeRequest(data, problemToRequest(problem, `Episode ${number}, ${REVIEW_NAMES[kind].toLowerCase()} review`), shotPrompts).data);
    void patch(problem.id, { sent: true });
    notify('Added to the Requests of the open project.', { tone: 'success' });
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Kind of review">{(Object.keys(REVIEW_NAMES) as ReviewKind[]).map((id) => <button key={id} type="button" role="tab" aria-selected={kind === id} className={`ck-setup__chip${kind === id ? ' ck-setup__chip--on' : ''}`} onClick={() => setKind(id)}>{REVIEW_NAMES[id]}</button>)}</div>
      <Panel title={`${REVIEW_NAMES[kind]} of episode ${number}`}>
        {blocked ? <p className="text-xs text-warn">Open the project of this episode first. The review reads its shots.</p> : (
          <>
            <div className="flex flex-wrap items-center gap-2"><button type="button" className="app-button app-primary" onClick={check}>Check by rules</button><span className="text-[11px] text-fg-muted">Free. It checks length, missing looks, empty shots and missing clips.</span></div>
            <AiButton name="Review" busy={busy} onClick={() => { void run('Review', async (ask) => { await keep('model', await askReview(kind, series, episode, shotPrompts, ask)); }); }} />
            {kind !== 'script' && <p className="text-[11px] text-fg-muted">The text model reads the shot list and the saved clip reviews. It does not see the pictures or watch the clips. To have a clip watched, use the video review in Project work, Filming.</p>}
          </>
        )}
        {reviews.map((review) => (
          <div key={review.by} className="space-y-2 border-t border-line pt-3">
            <p className="text-xs text-fg-muted">{review.by === 'rules' ? 'Check by rules' : 'Text model'}, {formatDayTime(review.at)}: {review.problems.length ? `${review.problems.length} ${review.problems.length === 1 ? 'problem' : 'problems'}` : 'nothing found'}</p>
            {review.problems.map((problem) => (
              <article key={problem.id} className="rounded-lg border border-line bg-surface p-3 text-xs text-fg">
                <p className="font-semibold"><span className={LEVEL_CLASS[problem.level]}>{LEVEL_NAMES[problem.level]}</span>: {problem.place}</p>
                <dl className="mt-1 space-y-1">
                  <div><dt className="inline text-fg-muted">Evidence: </dt><dd className="inline" dir="auto">{problem.quoteMissing ? <span className="text-warn">The line the text model named is not in the text, so it is not shown. Check this one yourself.</span> : problem.evidence}</dd></div>
                  {problem.effect && <div><dt className="inline text-fg-muted">Effect: </dt><dd className="inline">{problem.effect}</dd></div>}
                  {problem.fix && <div><dt className="inline text-fg-muted">Fix: </dt><dd className="inline">{problem.fix}</dd></div>}
                </dl>
                <div className="mt-2 flex flex-wrap gap-2">
                  {problem.addName && problem.shot !== undefined && isOpen && <button type="button" className="app-button app-secondary" onClick={() => fix(problem)}>Apply fix</button>}
                  {setReviewData && isOpen && <button type="button" className="app-button app-secondary" disabled={problem.sent} onClick={() => send(problem)}>{problem.sent ? 'In Requests' : 'Add to Requests'}</button>}
                  <button type="button" className="app-button app-quiet" onClick={() => { void patch(problem.id, null); }}>Done, take it out</button>
                </div>
              </article>
            ))}
          </div>
        ))}
      </Panel>
    </div>
  );
};
