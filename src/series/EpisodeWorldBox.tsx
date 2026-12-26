/** "World for this episode": the world entries of the season this episode uses (plan 108, stage 3). */
import React from 'react';
import { changeEpisode, findEpisode } from './series';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';
import { allowedUses, setUse, suggestUses, USE_KEYS, usesCount, visibleEntries } from './worldbook';
import type { UseKey } from './worldbook';

export const USE_NAMES: Record<UseKey, string> = { regions: 'Places on the map', factions: 'Factions', environments: 'Environments', glossary: 'Words of the world' };

export const EpisodeWorldBox: React.FC<Pick<StepProps, 'series' | 'change' | 'episodeId'>> = ({ series, change, episodeId }) => {
  const found = findEpisode(series, episodeId);
  if (!found) return null;
  const { episode, season } = found;
  const visible = visibleEntries(series, season.id);
  const total = USE_KEYS.reduce((sum, key) => sum + visible[key].length, 0);
  const used = usesCount(allowedUses(series, season.id, episode.uses));
  const toggle = (key: UseKey, id: string, on: boolean) => { void change((old) => changeEpisode(old, episodeId, (now) => setUse(now, key, id, on))); };
  const suggest = () => { void change((old) => changeEpisode(old, episodeId, (now) => ({ ...now, uses: suggestUses(old, season.id, now.script) }))); };
  return (
    <Panel title="World for this episode" end={<span className="text-xs text-fg-muted" aria-live="polite">Used here: {used} of {total}</span>}>
      {!total && <p className="text-xs text-fg-muted">The world book has no entries for this season yet. Add places, factions and words in step 3.</p>}
      {total > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="app-button app-secondary" onClick={suggest}>Suggest from the script</button>
            <span className="text-[11px] text-fg-muted">Free. It ticks every entry whose name is in the script. Entries you tick are sent to the project of this episode. With none ticked, the episode keeps the plain world text.</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {USE_KEYS.filter((key) => visible[key].length).map((key) => (
              <fieldset key={key} className="min-w-0 text-xs">
                <legend className="mb-1 text-fg-muted">{USE_NAMES[key]}</legend>
                {visible[key].map((entry) => (
                  <label key={entry.id} className="flex items-start gap-2 py-0.5 text-fg" title={entry.summary}>
                    <input type="checkbox" className="mt-0.5" checked={Boolean(episode.uses?.[key]?.includes(entry.id))} onChange={(event) => toggle(key, entry.id, event.target.checked)} />
                    <span className="min-w-0 break-words">{entry.name || 'No name'}</span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
};
