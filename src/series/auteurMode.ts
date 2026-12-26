/** Auteur-only mode (plan 108, stage 16): every episode of the series is an Auteur Script, one text. Pure: a model call is a function that is passed in. */
import { BLUEPRINT_SCHEMA, GRAMMAR, makeBlueprint, readBlueprint } from './blueprint.ts';
import { scriptPrompt } from './seriesAi.ts';
import type { Ask } from './scriptChecklist.ts';
import { estimateAuteurParts, syncParts } from './parts.ts';
import { changeEpisode, findEpisode } from './series.ts';
import type { ScriptMode, Series } from './types.ts';

export const isAuteurMode = (series: Pick<Series, 'scriptMode'>): boolean => series.scriptMode === 'auteur';

/** The question for writing an episode straight as an Auteur Script (the writer of Auteur-only mode). */
export const auteurWriteQuestion = (series: Series, episodeId: string): { prompt: string; schema: Record<string, unknown> } => ({
  schema: BLUEPRINT_SCHEMA,
  prompt: `${scriptPrompt(series, episodeId).replace(/\nAnswer with the field script only\.\s*$/, '')}
Write it as an Auteur Script (a shot plan), not as a screenplay. Keep every name, fact and look unchanged.
${GRAMMAR}
Do not write a [CONTINUITY PROTOCOL] block: the app adds it.
Answer with the whole Auteur Script as the value "blueprint".`,
});

/** Writes one episode as an Auteur Script. The text must pass the Auteur linter; otherwise the messages come back and nothing is changed. */
export const writeAuteurEpisode = async (series: Series, episodeId: string, ask: Ask): Promise<{ ok: true; script: string } | { ok: false; messages: string[] }> => {
  const { prompt, schema } = auteurWriteQuestion(series, episodeId);
  const result = readBlueprint(await ask(prompt, schema));
  return result.ok ? { ok: true, script: result.text } : { ok: false, messages: result.messages.length ? result.messages : ['The model did not give an Auteur Script.'] };
};

export type EpisodeConversion = { ok: true; series: Series; changed: boolean } | { ok: false; error: string };

/**
 * Moves one episode to or from Auteur text. The plain text is kept as `plainBackup` when it goes to Auteur, and comes back from it.
 * Parts go with it: to Auteur each part marker becomes an anchor in front of the beat at the same share of the script (an estimate), and back to
 * plain the markers are the ones of the kept plain text.
 */
export const convertEpisode = async (series: Series, episodeId: string, to: 'auteur' | 'plain', ask: Ask, now: string): Promise<EpisodeConversion> => {
  const found = findEpisode(series, episodeId);
  if (!found) return { ok: false, error: 'This episode is not in the series any more.' };
  const { episode } = found;
  if (to === 'auteur') {
    if (!episode.script.trim()) return { ok: true, series, changed: false };
    const made = await makeBlueprint(series, episodeId, ask);
    if (!made.ok) return { ok: false, error: `Episode ${found.number}: ${made.messages.join(' ')}` };
    return { ok: true, changed: true, series: changeEpisode(series, episodeId, (entry) => syncParts({ ...entry, plainBackup: { text: entry.script, at: now }, script: made.text, blueprint: undefined, auteurParts: estimateAuteurParts(entry.script, made.text) })) };
  }
  if (episode.plainBackup) return { ok: true, changed: true, series: changeEpisode(series, episodeId, (entry) => syncParts({ ...entry, script: entry.plainBackup!.text, plainBackup: undefined, auteurParts: undefined })) };
  if (!episode.script.trim()) return { ok: true, series, changed: false };
  return { ok: false, error: `Episode ${found.number} has no plain version kept. Write it again as a plain script first, or keep the Auteur mode.` };
};

export type SeriesConversion = { ok: true; series: Series; converted: number } | { ok: false; errors: string[]; converted: number };

/**
 * Changes the script mode of the whole series. Between the two plain modes only the mode changes. To or from Auteur every episode with a script is converted first;
 * if one cannot be, nothing changes (one series uses one format).
 */
export const convertSeriesMode = async (series: Series, to: ScriptMode, ask: Ask, now: string, progress: (done: number, total: number) => void = () => {}): Promise<SeriesConversion> => {
  if (to === series.scriptMode) return { ok: true, series, converted: 0 };
  const toAuteur = to === 'auteur';
  const fromAuteur = series.scriptMode === 'auteur';
  if (!toAuteur && !fromAuteur) return { ok: true, series: { ...series, scriptMode: to }, converted: 0 };
  const ids = series.seasons.flatMap((season) => season.episodes.filter((episode) => episode.script.trim() || episode.plainBackup).map((episode) => episode.id));
  let next = series;
  const errors: string[] = [];
  let converted = 0;
  for (const [at, id] of ids.entries()) {
    progress(at, ids.length);
    const result = await convertEpisode(next, id, toAuteur ? 'auteur' : 'plain', ask, now);
    if (result.ok === false) { errors.push(result.error); continue; }
    if (result.changed) converted += 1;
    next = result.series;
  }
  progress(ids.length, ids.length);
  return errors.length ? { ok: false, errors, converted } : { ok: true, series: { ...next, scriptMode: to }, converted };
};
