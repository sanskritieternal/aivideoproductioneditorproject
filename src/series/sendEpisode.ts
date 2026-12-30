/** An episode as a project of its own (plan 103, ADD-05): the 480p draft, the final, and remaking one episode alone. Pure; App makes the project. */
import type { ReferenceItem, ShotPrompt, StoryBible } from '../types';
import { profileFields } from './castProfile.ts';
import { castRefId, episodeLocks, lookOutfitId, phrasesOf } from './continuityLocks.ts';
import { usesCount, worldMark, worldSlice } from './worldbook.ts';
import { resolveSetup, setupIsEmpty, setupToProject, type ProjectFromSetup } from './setupMap.ts';
import { changeEpisode, findEpisode, looksInEpisode } from './series.ts';
import { castForEpisode } from './episodeCast.ts';
import { seriesShape } from './seriesShape.ts';
import { partsForLink } from './parts.ts';
import { storySoFarText } from './storyState.ts';
import { textMark } from './textMatch.ts';
import type { CastKind, EpisodeSend, EpisodeStage, Series, SeriesEpisode, SeriesEpisodeLink } from './types.ts';

export const DRAFT_SIZE = '480p' as const;
export const FINAL_SIZE = '1080p' as const;
const REF_TYPE: Record<CastKind, ReferenceItem['type']> = { character: 'character', place: 'environment', prop: 'prop' };

export const episodeReferences = (series: Series, episodeId: string): ReferenceItem[] => {
  const { cast, episode } = castForEpisode(series, episodeId);
  return cast.map((member) => {
  const looks = looksInEpisode(member, episode);
  const words = member.kind === 'character' ? '' : phrasesOf(looks[0]?.look ?? {}).join('; ');
  return {
    ...profileFields(member),
    id: castRefId(member.id),
    type: REF_TYPE[member.kind],
    name: member.name,
    description: member.description,
    prompt: [member.imagePrompt || member.description, words].filter(Boolean).join('. '),
    imageUrl: member.imageUrl || '',
    isGenerating: false,
    ...(member.voice ?? {}),
    ...(member.kind === 'character' ? { outfits: [...new Map(looks.map(({ look }) => [look.id, { id: lookOutfitId(look.id), name: look.name, prompt: phrasesOf(look).join('; ') }])).values()] } : {}),
  } as ReferenceItem;
  });
};

/** Everything of the series that goes into this episode. When it changes, the project made from it is out of date. */
export const episodeFingerprint = (series: Series, episode: SeriesEpisode): string => {
  const seen = castForEpisode(series, episode.id);
  return textMark(JSON.stringify([...[
  episode.script, episode.goal, episode.hook, episode.turn, episode.payoff, episode.cliffhanger, episode.openSecrets,
  series.world, series.style ?? '', series.language, series.episodeSeconds,
  seen.cast.map((member) => [member.name, member.description, member.imagePrompt ?? '', member.facts ?? '', member.imageUrl ? textMark(member.imageUrl) : '', member.voice ?? null, member.profile ? textMark(JSON.stringify(member.profile)) : null]),
  episodeLocks(seen.cast, seen.episode),
], ...(worldMark(series, episode) ? [worldMark(series, episode)] : [])]));
};

export const episodeLink = (series: Series, episodeId: string, stage: EpisodeStage, now: string): SeriesEpisodeLink => {
  const found = findEpisode(series, episodeId);
  if (!found) throw new Error('This episode is not in the series any more.');
  const seen = castForEpisode(series, episodeId);
  return { seriesId: series.id, seriesTitle: series.title, episodeId, episodeNumber: found.number, episodeSeconds: series.episodeSeconds, stage, sentAt: now, locks: episodeLocks(seen.cast, seen.episode),
    ...(usesCount(found.episode.uses) ? { worldSlice: worldSlice(series, found.episode) } : {}),
    ...(setupIsEmpty(resolveSetup(series, found.episode)) ? {} : { setup: resolveSetup(series, found.episode) }),
    ...(storySoFarText(series, episodeId).trim() ? { storySoFar: storySoFarText(series, episodeId) } : {}),
    ...(partsForLink(series, found.episode).length ? { parts: partsForLink(series, found.episode) } : {}) };
};

export const episodeProjectName = (series: Series, episodeId: string): string => {
  const found = findEpisode(series, episodeId);
  const again = found?.episode.sends.length ?? 0;
  return `${series.title} - Episode ${found?.number ?? 1}${again ? ` (remake ${again})` : ''}`.replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim();
};

export const DEFAULT_FOLDER_PATTERN = 'S{season}E{episode} - {title}';
const clean = (text: string) => text.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
/** Whether a folder pattern gives each episode a folder of its own. */
export const patternSeparatesEpisodes = (pattern: string): boolean => /\{(season|episode|title)\}/.test(pattern);
/** The folder name of an episode project: S01E03 - Title by default. */
export const episodeFolderName = (series: Series, episodeId: string): string => {
  const found = findEpisode(series, episodeId);
  const seasonNumber = found ? series.seasons.findIndex((season) => season.id === found.season.id) + 1 : 1;
  const inSeason = found ? found.season.episodes.findIndex((episode) => episode.id === episodeId) + 1 : 1;
  const pad = (value: number) => String(value).padStart(2, '0');
  const again = found?.episode.sends.length ?? 0;
  const given = series.folderPattern?.trim() || DEFAULT_FOLDER_PATTERN;
  // A name with no {season}, {episode} or {title} would give every episode the same folder, and the second would meet the first one's project (APP-1139).
  const pattern = patternSeparatesEpisodes(given) ? given : `${given} - S{season}E{episode}`;
  const name = pattern
    .replace('{season}', pad(seasonNumber)).replace('{episode}', pad(inSeason)).replace('{title}', found?.episode.title?.trim() || `Episode ${found?.number ?? 1}`);
  return clean(`${name}${again ? ` (remake ${again})` : ''}`) || `Episode ${found?.number ?? 1}`;
};
/** The folder an episode project goes to inside the series folder, or '' when the series has no folder yet. */
export const episodeFolderPath = (series: Series, episodeId: string): string => {
  const base = series.folder?.trim().replace(/[\\/]+$/, '');
  if (!base) return '';
  return `${base}${base.includes('\\') || /^[A-Za-z]:/.test(base) ? '\\' : '/'}${episodeFolderName(series, episodeId)}`;
};

/**
 * Where an episode project goes. A series with no folder asks for the series folder, which the caller saves, and the episode gets its own folder
 * inside it (audit F-0074). `other` puts this one episode into a folder the owner picks. Null = the folder window was closed.
 */
export const chooseEpisodeFolder = async (series: Series, episodeId: string, pick: () => Promise<string | null | undefined>, options: { other?: boolean } = {}): Promise<{ folder: string; seriesFolder?: string } | null> => {
  const planned = options.other ? '' : episodeFolderPath(series, episodeId);
  if (planned) return { folder: planned };
  const picked = (await pick())?.trim();
  if (!picked) return null;
  if (options.other) return { folder: picked };
  return { folder: episodeFolderPath({ ...series, folder: picked }, episodeId) || picked, seriesFolder: picked };
};

const line = (label: string, text: string): string => (text.trim() ? `${label}: ${text.trim()}` : '');
const beats = (episode: SeriesEpisode): string => [
  line('Goal', episode.goal), line('Hook', episode.hook), line('Turn', episode.turn), line('Payoff', episode.payoff), line('Cliffhanger', episode.cliffhanger),
  episode.openSecrets.length ? `Secrets that stay open: ${episode.openSecrets.join('; ')}` : '',
].filter(Boolean).join('\n');

/** What stops an episode from being sent, in words for the user. */
export const sendProblem = (series: Series, episodeId: string): string => {
  const found = findEpisode(series, episodeId);
  if (!found) return 'Choose an episode first.';
  if (!found.episode.script.trim()) return `Episode ${found.number} has no script yet. Write it in step 4 first.`;
  return '';
};

/**
 * The world of a new episode project. An episode that uses world entries gets exactly those, in the project's own shape (plan 108, stage 3); the
 * facts that are true in the whole series go into the rules. An episode that uses none keeps the version 1 behaviour: the world text is added to the history.
 */
export const worldForProject = (series: Series, episode: SeriesEpisode, empty: NonNullable<StoryBible['worldbuilding']>, facts: string[]): NonNullable<StoryBible['worldbuilding']> => {
  const rules = (base: string) => [base, facts.length ? `True in the whole series:\n${facts.join('\n')}` : ''].filter(Boolean).join('\n\n');
  if (!usesCount(episode.uses)) return { ...empty, universeName: series.worldbook.universeName || series.title, history: [empty.history, series.world].filter(Boolean).join('\n\n'), rules: rules(empty.rules) };
  const slice = worldSlice(series, episode);
  return { ...empty, ...slice, rules: rules([empty.rules, slice.rules].filter(Boolean).join('\n\n')) };
};

/** The new project: `empty` is the bible of an empty project. */
export const buildEpisodeProject = (series: Series, episodeId: string, empty: StoryBible, now: string): { storyBible: StoryBible; references: ReferenceItem[]; shotPrompts: ShotPrompt[]; setup: ProjectFromSetup } => {
  const problem = sendProblem(series, episodeId);
  if (problem) throw new Error(problem);
  const { episode, number } = findEpisode(series, episodeId)!;
  const facts = series.cast.filter((member) => member.facts?.trim()).map((member) => `${member.name}: ${member.facts!.trim()}`);
  const setupFrom = setupToProject(resolveSetup(series, episode));
  const shape = seriesShape(series, episode);
  return {
    storyBible: {
      ...empty,
      title: episodeProjectName(series, episodeId),
      logline: episode.goal || series.idea,
      script: episode.script,
      plotBeats: [beats(episode), storySoFarText(series, episodeId).trim() ? `Story so far:\n${storySoFarText(series, episodeId).trim()}` : ''].filter(Boolean).join('\n\n'),
      // The Microdrama format is 9:16. Any other picture format gets no format preset, so nothing turns it upright (audit F-0073).
      ...(shape.vertical ? { productionFormat: 'microdrama' as const, projectType: 'micro-drama' as const } : { productionFormat: undefined, projectType: series.episodeSeconds >= 2400 ? 'feature' as const : 'short' as const }),
      projectLanguage: series.language,
      videoResolution: DRAFT_SIZE,
      ...(series.style ? { selectedStyle: series.style } : {}),
      productionGuidelines: [empty.productionGuidelines, `Episode ${number} of "${series.title}". ${shape.words}, about ${series.episodeSeconds} seconds. Film a 480p draft first.`, setupFrom.narratorRule].filter(Boolean).join('\n\n'),
      ...(empty.worldbuilding ? { worldbuilding: worldForProject(series, episode, empty.worldbuilding, facts) } : {}),
      ...setupFrom.bible,
      seriesEpisode: episodeLink(series, episodeId, 'draft', now),
    },
    references: episodeReferences(series, episodeId),
    shotPrompts: [],
    setup: setupFrom,
  };
};

/** Notes that the episode was sent. The other episodes and the older projects stay as they are. */
export const recordSend = (series: Series, episodeId: string, project: { path: string; name: string }, now: string): Series => changeEpisode(series, episodeId, (episode) => {
  const send: EpisodeSend = { at: now, stage: 'draft', projectPath: project.path, projectName: project.name, fingerprint: episodeFingerprint(series, episode) };
  return { ...episode, finished: false, sends: [...episode.sends, send] };
});

export const changedSinceSend = (series: Series, episode: SeriesEpisode): boolean => {
  const last = episode.sends[episode.sends.length - 1];
  return Boolean(last) && last.fingerprint !== episodeFingerprint(series, episode);
};

/** The open project belongs to this episode. */
export const isOpenEpisode = (bible: Pick<StoryBible, 'seriesEpisode'>, series: Pick<Series, 'id'>, episodeId: string): boolean => bible.seriesEpisode?.seriesId === series.id && bible.seriesEpisode.episodeId === episodeId;

/** The draft becomes the final: only the clip size and the stage change. Clips filmed after this are new takes; the draft takes stay. */
export const makeFinal = (bible: StoryBible, size: NonNullable<StoryBible['videoResolution']> = FINAL_SIZE): StoryBible => (bible.seriesEpisode ? { ...bible, videoResolution: size, seriesEpisode: { ...bible.seriesEpisode, stage: 'final' } } : bible);
export const recordFinal = (series: Series, episodeId: string): Series => changeEpisode(series, episodeId, (episode) => ({ ...episode, sends: episode.sends.map((send, index) => (index === episode.sends.length - 1 ? { ...send, stage: 'final' as const } : send)) }));

/** Brings changed fixed words into the open episode project. Script, shots, pictures and clips are not touched. */
export const refreshLocks = (bible: StoryBible, references: ReferenceItem[], series: Series): { storyBible: StoryBible; references: ReferenceItem[] } => {
  const link = bible.seriesEpisode;
  const found = link && link.seriesId === series.id ? findEpisode(series, link.episodeId) : null;
  if (!link || !found) return { storyBible: bible, references };
  const planned = episodeReferences(series, link.episodeId);
  const known = new Set(references.map((reference) => reference.id));
  return {
    storyBible: { ...bible, seriesEpisode: episodeLink(series, link.episodeId, link.stage, link.sentAt) },
    references: [
      ...references.map((reference) => {
        const outfits = planned.find((entry) => entry.id === reference.id)?.outfits;
        if (!outfits) return reference;
        const own = reference.outfits ?? [];
        return { ...reference, outfits: [...own.map((outfit) => { const next = outfits.find((entry) => entry.id === outfit.id); return next ? { ...outfit, name: next.name, prompt: next.prompt } : outfit; }), ...outfits.filter((outfit) => !own.some((entry) => entry.id === outfit.id))] };
      }),
      ...planned.filter((reference) => !known.has(reference.id)),
    ],
  };
};
