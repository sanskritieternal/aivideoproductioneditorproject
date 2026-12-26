/** Time skips: the stages of each cast member (plan 108, stage 13). A stage changes age, words, looks and face from a season or an episode on. */
import React from 'react';
import { notify } from '../services/appDialogs';
import type { StepProps } from './SeriesBuilder';
import { Field, Panel } from './seriesUi';
import { addCastStage, patchCastStage, removeCastStage, startLabel, startPatch, startValue } from './castTimeOps';
import { findEpisode } from './series';
import { ageWords, positionOf, stageInForce, stageStart, stageTimeline } from './timeSkips';
import type { CastMember, CastStage } from './types';

const readPicture = (file: File): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error('That file could not be read.'));
  reader.readAsDataURL(file);
});

const StageRow: React.FC<{ member: CastMember; stage: CastStage; props: StepProps; inForce: boolean }> = ({ member, stage, props, inForce }) => {
  const { series, change } = props;
  const patch = (next: Partial<CastStage>) => { void change((entry) => patchCastStage(entry, member.id, stage.id, next)); };
  const picture = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { notify('Choose a picture file.', { tone: 'warning' }); return; }
    if (file.size > 3 * 1024 * 1024) { notify('This picture is over 3 MB. Use a smaller one so the series stays light.', { tone: 'warning' }); return; }
    try { patch({ imageUrl: await readPicture(file) }); } catch (problem) { notify(problem instanceof Error ? problem.message : String(problem), { tone: 'error' }); }
  };
  const looks = stage.lookIds ?? [];
  return (
    <div className={`space-y-2 rounded-lg border p-3 ${inForce ? 'border-accent bg-accent/5' : 'border-line'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-fg">{startLabel(series, stage)}{inForce && <span className="ml-2 font-normal text-accent">in force in the episode you picked</span>}</span>
        <button type="button" className="app-button app-quiet text-danger" onClick={() => { void change((entry) => removeCastStage(entry, member.id, stage.id)); }}>Remove stage</button>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="block text-xs text-fg-muted">Starts at
          <select className="app-select mt-1 w-full text-sm text-fg" value={startValue(stage)} onChange={(event) => patch(startPatch(event.target.value))}>
            <option value="">The first episode</option>
            {series.seasons.map((season) => <option key={season.id} value={`s:${season.id}`}>Season: {season.title}</option>)}
            {series.seasons.flatMap((season) => season.episodes.map((episode) => <option key={episode.id} value={`e:${episode.id}`}>Episode {findEpisode(series, episode.id)?.number}: {episode.title || 'Untitled'}</option>))}
          </select>
        </label>
        <Field label="Age (a number or words)" value={stage.age ?? ''} placeholder="40 or as an old man" onSave={(age) => patch({ age: age.trim() || undefined })} hint={stage.age ? `In prompts: ${ageWords(stage.age)}` : undefined} />
        <label className="block text-xs text-fg-muted">Face picture for this stage
          <span className="mt-1 flex items-center gap-2">
            {stage.imageUrl ? <img src={stage.imageUrl} alt="" className="h-10 w-10 rounded object-cover" /> : <span className="text-[11px]">None: the main picture is used.</span>}
            <input type="file" accept="image/*" aria-label="Face picture file" className="min-w-0 text-[11px]" onChange={(event) => { void picture(event.target.files?.[0]); event.target.value = ''; }} />
            {stage.imageUrl && <button type="button" className="app-button app-quiet" onClick={() => patch({ imageUrl: undefined })}>Remove</button>}
          </span>
        </label>
      </div>
      <Field label="Words added to the description" rows={2} value={stage.descriptionAdd ?? ''} placeholder="grey beard, a scar over the left eye" onSave={(descriptionAdd) => patch({ descriptionAdd: descriptionAdd.trim() || undefined })} />
      <fieldset className="text-xs text-fg-muted"><legend>Looks that belong to this stage {looks.length ? '' : '(none chosen: all looks)'}</legend>
        <div className="mt-1 flex flex-wrap gap-3">
          {member.looks.length === 0 && <span>This person has no looks yet.</span>}
          {member.looks.map((look) => <label key={look.id} className="inline-flex items-center gap-1 text-fg"><input type="checkbox" checked={looks.includes(look.id)} onChange={(event) => { const next = event.target.checked ? [...looks, look.id] : looks.filter((id) => id !== look.id); patch({ lookIds: next.length ? next : undefined }); }} />{look.name}</label>)}
        </div>
      </fieldset>
    </div>
  );
};

export const StagesTable: React.FC<StepProps> = (props) => {
  const { series, change, episodeId } = props;
  const position = positionOf(series, episodeId);
  const people = series.cast.filter((member) => member.kind === 'character');
  if (!people.length) return <Panel title="Time skips"><p className="text-xs text-fg-muted">Add a character to the cast first. A time skip changes how a character looks from a season or an episode on.</p></Panel>;
  return (
    <div className="space-y-4">
      <p className="text-xs text-fg-muted">A later stage wins. The locks and the look carry-over use the stage that holds in each episode. {position ? `Marked below: what holds in episode ${position.number}.` : ''}</p>
      {people.map((member) => {
        const force = position ? stageInForce(series, member, position) : null;
        const rows = stageTimeline(series, member);
        return (
          <Panel key={member.id} title={member.name || 'Unnamed'} end={<button type="button" className="app-button app-secondary" onClick={() => { void change((entry) => addCastStage(entry, member.id, position ? { fromEpisodeId: episodeId } : {})); }}>Add a stage</button>}>
            {rows.length === 0 ? <p className="text-xs text-fg-muted">No stages: this person is the same in every episode.</p> : (
              <div className="space-y-2">
                <p className="text-xs text-fg-muted">{force ? `In episode ${position?.number}: ${force.age ? ageWords(force.age) : 'a stage without an age'}${force.descriptionAdd ? `, ${force.descriptionAdd}` : ''}.` : `In episode ${position?.number ?? '?'}: no stage has started yet, so the first description holds.`}</p>
                {rows.map(({ stage, start }) => <StageRow key={stage.id} member={member} stage={stage} props={props} inForce={force?.id === stage.id && Number.isFinite(stageStart(series, stage)) && start !== null} />)}
              </div>
            )}
          </Panel>
        );
      })}
    </div>
  );
};
