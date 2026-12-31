/** The side panel of one episode: its continuity locks, how the open project uses them, and what to do next. */
import React from 'react';
import { changeEpisode, findEpisode } from './series';
import { checkLocks, episodeLocks, lockUse, phrasesOf } from './continuityLocks';
import { castForEpisode } from './episodeCast';
import { changedSinceSend } from './sendEpisode';
import type { StepProps } from './SeriesBuilder';
import { LEVEL_NAMES } from './reviews';

export const EpisodePanel: React.FC<StepProps & { isOpen: boolean }> = ({ series, episodeId, change, actions, sending, storyBible, shotPrompts, isOpen, goTo, project }) => {
  const found = findEpisode(series, episodeId);
  if (!found) return null;
  const { episode, number } = found;
  const link = isOpen ? storyBible.seriesEpisode : undefined;
  const seen = castForEpisode(series, episodeId);
  const locks = link?.locks ?? episodeLocks(seen.cast, seen.episode);
  const missing = link ? checkLocks(shotPrompts, link).filter((problem) => problem.what !== 'no-words').length : 0;
  const last = episode.sends[episode.sends.length - 1];
  const problems = (episode.reviews ?? []).flatMap((review) => review.problems);
  return (
    <aside className="min-w-0 space-y-3 rounded-xl border border-line bg-panel p-4" aria-label={`Episode ${number}`}>
      <h3 className="text-sm font-semibold text-fg">Episode {number}: continuity locks</h3>
      {!locks.length && <p className="text-xs text-fg-muted">No cast yet. Add people, places and things in step 2.</p>}
      {locks.map((lock) => {
        const phrases = phrasesOf(lock);
        const use = link ? lockUse(lock, shotPrompts, link) : null;
        return (
          <div key={`${lock.id}-${lock.fromScene}`} className="rounded-lg border border-line bg-surface p-2 text-xs">
            <p className="font-semibold text-fg">{lock.name}, {lock.state}{lock.fromScene > 1 ? `, from scene ${lock.fromScene}` : ''}</p>
            <p className={phrases.length ? 'text-fg-muted' : 'text-warn'}>{phrases.join('; ') || 'No fixed words yet.'}</p>
            {use && use.needed > 0 && <p className={use.used === use.needed ? 'text-success' : 'text-warn'}>Used unchanged in {use.used} of {use.needed} {use.needed === 1 ? 'shot' : 'shots'}</p>}
          </div>
        );
      })}
      {link && missing > 0 && <p className="text-xs text-warn">{missing} {missing === 1 ? 'shot needs' : 'shots need'} a look. See the storyboard review in step 5.</p>}
      {problems.slice(0, 2).map((problem) => <div key={problem.id} className="rounded-lg border border-line p-2 text-xs"><p className="font-semibold text-fg">{LEVEL_NAMES[problem.level]}: {problem.place}</p><p className="text-fg-muted">{problem.fix}</p></div>)}
      {problems.length > 2 && <button type="button" className="app-button app-quiet" onClick={() => goTo('review')}>All {problems.length} problems</button>}
      <div className="space-y-2 border-t border-line pt-3">
        {!last && <p className="text-xs text-fg-muted">Not sent yet. Sending makes a new project in the series folder, with the Setup of the series.</p>}
        {last && <p className="break-words text-xs text-fg-muted">Project: {last.projectName}{isOpen ? ' (open now)' : ''}. {last.stage === 'final' ? 'Final.' : '480p draft.'}{episode.sends.length > 1 ? ` ${episode.sends.length - 1} older ${episode.sends.length === 2 ? 'version stays' : 'versions stay'} on the disk.` : ''}</p>}
        {last && changedSinceSend(series, episode) && <p className="text-xs text-warn">The series has changed since this episode was sent.</p>}
        {isOpen && <button type="button" className="app-button app-secondary w-full justify-center" onClick={() => { void actions.updateOpen(); }}>Update the open project</button>}
        {isOpen && link?.stage === 'draft' && <button type="button" className="app-button app-secondary w-full justify-center" onClick={() => { void actions.makeFinal(); }}>Make the final</button>}
        {last && !isOpen && <button type="button" className="app-button app-secondary w-full justify-center" disabled={!project?.open} onClick={() => { void actions.openLast(episodeId); }}>Open its project</button>}
        {last && <button type="button" className="app-button app-quiet w-full justify-center" disabled={sending} onClick={() => { void actions.send(episodeId); }}>Remake only this episode</button>}
        {last && <label className="flex items-center gap-2 text-xs text-fg"><input type="checkbox" checked={Boolean(episode.finished)} onChange={(event) => { const finished = event.target.checked; void change((entry) => changeEpisode(entry, episodeId, { finished })); }} /> This episode is finished</label>}
      </div>
    </aside>
  );
};
