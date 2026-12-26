/** Step 8: recap, teaser and packaging of one episode (plan 108, stage 10). */
import React, { useMemo } from 'react';
import { confirmAction, notify } from '../services/appDialogs';
import { PackagingPanel } from './PackagingPanel';
import type { StepProps } from './SeriesBuilder';
import { AiButton, Field, Panel, useTextModel } from './seriesUi';
import { applyPackaging, packagingPlan, type PackClip } from './packaging';
import { askRecap, buildTeaser, fitRecap, pickRecapClips, RECAP_SECONDS, recapLength } from './recap';
import { clock, KIND_NAME, recapShots, shotKey, shotName, stripWidths } from './recapUi';
import { extrasOf } from './projectExtras';
import { changeEpisode, findEpisode } from './series';
import { storySoFarText } from './storyState';

const TONE: Record<string, string> = { recap: 'bg-warn/30', intro: 'bg-accent/30', episode: 'bg-success/30', endcard: 'bg-accent/30' };

export const RecapStep: React.FC<StepProps> = (props) => {
  const { series, change, episodeId, storyBible, shotPrompts, actions, project } = props;
  const found = findEpisode(series, episodeId);
  const { busy, run } = useTextModel();
  const all = useMemo(() => series.seasons.flatMap((season) => season.episodes), [series]);
  if (!found) return <Panel title="Recap and packaging"><p className="text-xs text-fg-muted">Add an episode to the season grid first.</p></Panel>;
  const { episode, number } = found;
  const previous = all[number - 2];
  const recapText = episode.recap?.text ?? '';
  const length = recapLength(recapText);
  const clipIds = episode.recap?.clipIds ?? [];
  const setEpisode = (patch: (old: typeof episode) => typeof episode) => { void change((entry) => changeEpisode(entry, episode.id, patch)); };
  const saveRecap = (text: string, ids: string[] = clipIds) => setEpisode((old) => ({ ...old, recap: { text, clipIds: ids, at: new Date().toISOString() } }));

  // The filmed shots exist only in the project of that episode, and only when it is the open one.
  const openId = storyBible.seriesEpisode?.seriesId === series.id ? storyBible.seriesEpisode.episodeId : '';
  const shotsReachable = Boolean(previous) && openId === previous?.id;
  const shots = shotsReachable ? shotPrompts : [];
  const filmed = shots.filter((shot) => shot.videoUrl);
  const write = () => run('Write the recap', async (ask) => {
    const result = await askRecap(series, episode.id, storySoFarText(series, episode.id), ask);
    saveRecap(result.text);
    notify(result.trimmed ? `The recap was cut to ${result.words} words so it fits in ${RECAP_SECONDS} seconds.` : `Recap written: ${result.words} words, about ${result.seconds} seconds.`, { tone: 'success' });
  });
  const toggleClip = (id: string) => saveRecap(recapText, clipIds.includes(id) ? clipIds.filter((entry) => entry !== id) : [...clipIds, id]);
  const teaserText = episode.teaser?.text ?? '';
  const suggested = buildTeaser(episode);
  const plan = packagingPlan(series, episode, { episodeSeconds: series.episodeSeconds });
  const strip = stripWidths(plan);
  const extras = extrasOf(project);
  const isOpen = openId === episode.id;

  const makeTimeline = async () => {
    if (!plan.automatic) { notify('Packaging is set to manual, so the app adds nothing. Turn on "Added when the final cut is made" below.', { tone: 'warning' }); return; }
    const timeline = extras.timeline;
    if (!timeline || !isOpen) {
      notify('The plan is saved with the series. The app adds the recap, intro and end card when the final cut of this episode is made. This page cannot change the timeline of a project that is not open here.', { tone: 'info' });
      return;
    }
    if (!(await confirmAction('Put the intro and end card on the timeline of the open project? Clips made earlier by this button are replaced, not doubled. The recap only keeps room: its clips come from the previous episode.', { confirmLabel: 'Make the draft timeline' }))) return;
    timeline.apply(applyPackaging<PackClip>(timeline.clips, plan, timeline.make ?? ((_item, base) => base)));
    notify('The draft timeline has the intro and end card. Press Make again after a new cut; it does not double them.', { tone: 'success' });
  };

  return (
    <div className="space-y-4">
      <Panel title={`Recap: "Previously on..." for episode ${number}`} end={<span className={`text-xs ${length.tooLong ? 'text-danger' : 'text-fg-muted'}`}>{length.words} words, about {length.seconds} s of {RECAP_SECONDS} s</span>}>
        {!previous ? <p className="text-xs text-fg-muted">Episode 1 has no recap. The first episode starts the story.</p> : (
          <>
            <Field label="Recap text (spoken, at most 20 seconds)" rows={4} value={recapText} onSave={(text) => saveRecap(text)} hint="It tells only what the viewer has seen: the story so far, in the narrator's voice." />
            {length.tooLong && <p className="text-xs text-danger">This is too long for {RECAP_SECONDS} seconds. <button type="button" className="underline" onClick={() => saveRecap(fitRecap(recapText))}>Cut it to fit</button></p>}
            <div className="flex flex-wrap items-center gap-2"><AiButton name="Write the recap" busy={busy} onClick={write} primary /></div>
            <div>
              <h4 className="mb-1 text-xs font-semibold text-fg">Clips from episode {number - 1}</h4>
              {!shotsReachable && (
                <p className="text-xs text-fg-muted">The filmed shots of episode {number - 1} are in its own project, and it is not the open one. Open that project, then come back to choose clips. {previous.sends.length ? <button type="button" className="app-button app-quiet" onClick={() => { void actions.openLast(previous.id); }}>Open its project</button> : 'It was not sent to Project work yet.'}</p>
              )}
              {shotsReachable && filmed.length === 0 && <p className="text-xs text-fg-muted">No shot of episode {number - 1} has a clip yet.</p>}
              {filmed.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2"><button type="button" className="app-button app-secondary" onClick={() => saveRecap(recapText, pickRecapClips(recapShots(shots, previous.id), 6, previous.id))}>Pick key clips for me (up to 6)</button><button type="button" className="app-button app-quiet" disabled={!clipIds.length} onClick={() => saveRecap(recapText, [])}>Clear</button></div>
                  <ul className="grid gap-1 sm:grid-cols-2">{filmed.map((shot) => (
                    <li key={shotKey(shot)}><label className="flex items-center gap-2 text-xs text-fg"><input type="checkbox" checked={clipIds.includes(shotKey(shot))} onChange={() => toggleClip(shotKey(shot))} />{shotName(shot)}</label></li>))}
                  </ul>
                </div>
              )}
              <p className="mt-1 text-[11px] text-fg-muted">{clipIds.length} clip{clipIds.length === 1 ? '' : 's'} chosen. They are existing clips: nothing new is made, so nothing is charged.</p>
            </div>
          </>
        )}
      </Panel>

      <Panel title="Teaser" end={<span className="text-xs text-fg-muted">From the cliffhanger and the open secrets. No model needed.</span>}>
        <Field label={`Teaser at the end of episode ${number}`} rows={2} value={teaserText} onSave={(text) => setEpisode((old) => ({ ...old, teaser: text.trim() ? { text: text.trim(), at: new Date().toISOString() } : undefined }))} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="app-button app-secondary" disabled={!suggested} onClick={() => setEpisode((old) => ({ ...old, teaser: { text: suggested, at: new Date().toISOString() } }))}>Make it from the cliffhanger</button>
          {!suggested && <span className="text-xs text-fg-muted">This episode has no cliffhanger or open secret yet. Add one in the season grid.</span>}
          {suggested && suggested !== teaserText && <span className="text-xs text-fg-muted">Suggestion: {suggested}</span>}
        </div>
      </Panel>

      <Panel title="The strip of this episode" end={<span className="text-xs text-fg-muted">{clock(plan.totalSeconds)} in all</span>}>
        <div className="flex h-12 overflow-hidden rounded-lg border border-line text-xs" role="img" aria-label={plan.items.map((item) => `${KIND_NAME[item.kind]} ${clock(item.seconds)}`).join(', ')}>
          {strip.map((block) => <div key={block.kind} className={`flex min-w-0 flex-col items-center justify-center border-r border-line px-1 text-fg last:border-r-0 ${TONE[block.kind]}`} style={{ width: `${block.percent}%` }}><span className="truncate">{KIND_NAME[block.kind]}</span><span className="text-fg-muted">{clock(block.seconds)}</span></div>)}
        </div>
        <p className="text-xs text-fg-muted">{plan.automatic ? 'The app adds these around the episode when the final cut is made.' : 'Manual: this strip is only a guide.'} {!plan.items.some((item) => item.kind === 'recap') && number > 1 ? 'There is no recap text yet, so no recap block.' : ''}</p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="app-button app-secondary" onClick={() => { void makeTimeline(); }}>Make the draft timeline</button>
          <span className="text-xs text-fg-muted">{extras.timeline && isOpen ? 'Changes the timeline of the open project.' : 'The open project\'s timeline is not reachable from here: this saves the plan and the final cut adds it.'}</span>
        </div>
      </Panel>
      <PackagingPanel series={series} change={change} />
    </div>
  );
};
