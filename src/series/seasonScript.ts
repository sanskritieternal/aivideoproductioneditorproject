/** The season run's script step (plan 108, stage 11), outside the panel so that it can be tested. */
import { readScript, scriptPrompt, SCRIPT_SCHEMA } from './seriesAi.ts';
import type { StepResult } from './seasonRun.ts';
import type { Series } from './types.ts';

export const SCRIPT_COST = 0.06;
type Ask = (prompt: string, schema: typeof SCRIPT_SCHEMA) => Promise<string>;

export const writeEpisodeScript = async (
  series: Series, episodeId: string, current: string,
  run: (label: string, job: (ask: Ask) => Promise<void>) => Promise<unknown>,
  change: (update: (entry: Series) => Series) => Promise<unknown>,
): Promise<StepResult> => {
  if (current.trim()) return { cost: 0, ok: true, message: 'The script is there.' };
  let written = '';
  await run('Write the script', async (ask) => { written = readScript(await ask(scriptPrompt(series, episodeId), SCRIPT_SCHEMA)); });
  if (!written.trim()) return { cost: 0, ok: false, message: 'The text model did not give a script.' };
  await change((entry) => ({ ...entry, seasons: entry.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => (episode.id === episodeId ? { ...episode, script: written } : episode)) })) }));
  return { cost: SCRIPT_COST, ok: true };
};
