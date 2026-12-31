/** The story so far for one episode: folded facts, the looks carried in, and the check against them (plan 108, stage 5). */
import React, { useState } from 'react';
import { notify } from '../services/appDialogs';
import { addChangeRequest } from '../services/reviewLogic';
import { LEVEL_NAMES, problemToRequest } from './reviews';
import { changeEpisode, findEpisode, setEpisodeLook } from './series';
import type { StepProps } from './SeriesBuilder';
import { isOpenEpisode } from './sendEpisode';
import { Panel } from './seriesUi';
import { carriedLookFor } from './episodeCast';
import { checkAgainstStory, storySoFar } from './storyState';
import type { ReviewProblem } from './types';

const LEVEL_CLASS = { must: 'text-danger', should: 'text-warn', small: 'text-fg-muted' } as const;

export const StorySoFarPanel: React.FC<Pick<StepProps, 'series' | 'change' | 'episodeId' | 'setReviewData' | 'shotPrompts' | 'storyBible'>> = ({ series, change, episodeId, setReviewData, shotPrompts, storyBible }) => {
  const [problems, setProblems] = useState<ReviewProblem[] | null>(null);
  const found = findEpisode(series, episodeId);
  if (!found) return null;
  const { episode, number } = found;
  const facts = storySoFar(series, episodeId);
  const members = series.cast.filter((member) => member.kind !== 'place' && member.looks.length > 0);
  const chosenLook = (castId: string) => episode.looks.find((look) => look.castId === castId && (look.fromScene ?? 1) === 1)?.lookId;
  const setLook = (castId: string, lookId: string) => { if (lookId) void change((old) => changeEpisode(old, episodeId, (now) => setEpisodeLook(now, { castId, lookId, fromScene: 1 }))); };
  const run = () => {
    const found_ = checkAgainstStory(series, episodeId);
    setProblems(found_);
    notify(found_.length ? `${found_.length} ${found_.length === 1 ? 'problem' : 'problems'} against the story so far.` : 'Nothing in the script goes against the story so far.', { tone: found_.length ? 'warning' : 'success' });
  };
  const send = (problem: ReviewProblem) => {
    setReviewData?.((data) => addChangeRequest(data, problemToRequest(problem, `Episode ${number}, story so far`), shotPrompts).data);
    setProblems((list) => list?.map((entry) => (entry.id === problem.id ? { ...entry, sent: true } : entry)) ?? null);
    notify('Added to the Requests of the open project.', { tone: 'success' });
  };
  return (
    <Panel title={`Story so far, before episode ${number}`} end={<button type="button" className="app-button app-secondary" disabled={!episode.script.trim()} onClick={run}>Check against story so far</button>}>
      {!facts.length && <p className="text-xs text-fg-muted">Nothing is known yet. After you finish an earlier episode, step 7 folds what happened in it into this list.</p>}
      <div className="grid gap-2 md:grid-cols-2">
        {facts.map((fact) => (
          <article key={`${fact.episodeId}-${fact.id}`} className="rounded-lg border border-line bg-surface p-2 text-xs">
            <p className="font-semibold text-fg">{fact.subject.label} <span className="font-normal text-fg-muted">({fact.kind}{fact.ends ? ', for good' : ''})</span></p>
            <p className="text-fg" dir="auto">{fact.text}</p>
            {fact.unconfirmed && <p className="text-warn">Unconfirmed: you have not checked the facts of that episode.</p>}
          </article>
        ))}
      </div>
      {members.length > 0 && (
        <div className="space-y-1 border-t border-line pt-3">
          <p className="text-xs font-semibold text-fg">Looks they start this episode with</p>
          <div className="grid gap-2 md:grid-cols-2">
            {members.map((member) => {
              const carried = carriedLookFor(series, episodeId, member.id);
              const chosen = chosenLook(member.id);
              const name = (id?: string) => member.looks.find((look) => look.id === id)?.name;
              return (
                <label key={member.id} className="text-xs text-fg-muted">
                  <span className="mb-1 block">{member.name}: {chosen ? `you chose ${name(chosen)}` : carried ? `carried from the story: ${name(carried)}` : 'no look carried'}</span>
                  <select className="app-select w-full text-sm" value={chosen ?? ''} onChange={(event) => setLook(member.id, event.target.value)}>
                    <option value="">{carried ? `Carried: ${name(carried)}` : `First look (${member.looks[0].name})`}</option>
                    {member.looks.map((look) => <option key={look.id} value={look.id}>{look.name}</option>)}
                  </select>
                </label>
              );
            })}
          </div>
        </div>
      )}
      {problems && (
        <div className="space-y-2 border-t border-line pt-3">
          {!problems.length && <p className="text-xs text-success">Nothing found.</p>}
          {problems.map((problem) => (
            <article key={problem.id} className="rounded-lg border border-line bg-surface p-3 text-xs text-fg">
              <p className="font-semibold"><span className={LEVEL_CLASS[problem.level]}>{LEVEL_NAMES[problem.level]}</span>: {problem.place}</p>
              <dl className="mt-1 space-y-1">
                <div><dt className="inline text-fg-muted">Evidence: </dt><dd className="inline" dir="auto">{problem.evidence}</dd></div>
                {problem.effect && <div><dt className="inline text-fg-muted">Effect: </dt><dd className="inline">{problem.effect}</dd></div>}
                {problem.fix && <div><dt className="inline text-fg-muted">Fix: </dt><dd className="inline">{problem.fix}</dd></div>}
              </dl>
              <div className="mt-2 flex flex-wrap gap-2">
                {setReviewData && isOpenEpisode(storyBible, series, episodeId) && <button type="button" className="app-button app-secondary" disabled={problem.sent} onClick={() => send(problem)}>{problem.sent ? 'In Requests' : 'Add to Requests'}</button>}
                <button type="button" className="app-button app-quiet" onClick={() => setProblems((list) => list?.filter((entry) => entry.id !== problem.id) ?? null)}>Done, take it out</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </Panel>
  );
};
