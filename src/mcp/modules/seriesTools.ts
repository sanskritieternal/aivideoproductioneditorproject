/**
 * Agent tools of the micro drama series builder (plan 103, ADD-05): read and fill a series, find and move episode breaks, check the
 * continuity locks and the reviews, and ask the chosen text model. Making a project from an episode stays with the person: it needs a folder.
 */
import type { ShotPrompt, StoryBible } from '../../types.ts';
import { getExtra } from '../projectExtras.ts';
import { guardPaidTools } from '../paidGuard.ts';
import { createServiceLoader } from '../serviceLoader.ts';
import { makeUniverseTools } from './seriesUniverseTools.ts';
import { numArg, registerStudioToolModule, str, type JsonSchema, type StudioToolContext, type StudioToolModule } from '../toolModules.ts';
import { checkLocks, lockUse } from '../../series/continuityLocks.ts';
import { episodesFromText, lengthBreaks, moveBreak, namedBreaks, putEpisodes, roughEpisodeCount, splitParagraphs } from '../../series/episodeBreaks.ts';
import { GENRE_CARDS } from '../../series/genreCards.ts';
import { askReview, reviewCut, reviewScript, reviewStoryboard, saveReview } from '../../series/reviews.ts';
import { checkScript, type Ask } from '../../series/scriptChecklist.ts';
import { askBreaks, askReport, BREAKS_SCHEMA, ideaPrompt, readIdeaPlan, readScript, scriptPrompt, SCRIPT_SCHEMA, SERIES_LANGUAGES } from '../../series/seriesAi.ts';
import { changeEpisode, episodeState, findEpisode, newEpisode, newId, newMember, newSeries } from '../../series/series.ts';
import { isOpenEpisode } from '../../series/sendEpisode.ts';
import type { SeriesStore } from '../../series/store.ts';
import type { CastKind, CastMember, ReviewKind, Series, SeriesEpisode, StorySource } from '../../series/types.ts';

type Host = { store: SeriesStore; changed: () => void; ask: Ask };
/** The series store of this window and the chosen text model (tests swap both). */
export const seriesHost = createServiceLoader<Host>(async () => {
  const hook = await import('../../series/useSeries.ts');
  const text = await import('../../services/geminiService.ts');
  return { store: hook.getSeriesStore(), changed: hook.notifySeriesChanged, ask: (prompt, schema) => text.askStructuredJson(prompt, schema) };
});

const ID = { type: 'string', description: 'The seriesId of series_list.' } as const;
const EPISODE = { type: 'string', description: 'The episodeId of series_get.' } as const;
const KIND: JsonSchema = { type: 'string', enum: ['script', 'storyboard', 'cut'], description: 'storyboard and cut read the shots of the open project, so the project of this episode must be open.' };
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], key: string): T => {
  if (allowed.includes(value as T)) return value as T;
  throw new Error(`Parameter "${key}" must be one of: ${allowed.join(', ')}.`);
};
const load = async (store: SeriesStore, args: Record<string, unknown>): Promise<Series> => {
  const id = str(args, 'seriesId');
  const series = await store.get(id);
  if (!series) throw new Error(`There is no series "${id}". Use series_list.`);
  return series;
};
const episodeOf = (series: Series, args: Record<string, unknown>): SeriesEpisode => {
  const id = str(args, 'episodeId');
  const found = findEpisode(series, id);
  if (!found) throw new Error(`There is no episode "${id}" in this series. Use series_get.`);
  return found.episode;
};
const change = async (series: Series, work: (series: Series) => Series): Promise<Series> => {
  const { store, changed } = await seriesHost.get();
  const saved = await store.update(series.id, work);
  changed();
  return saved;
};
const bibleOf = (ctx: StudioToolContext) => (getExtra(ctx, 'storyBible') ?? {}) as StoryBible;
const shotsOf = (ctx: StudioToolContext): ShotPrompt[] => (getExtra(ctx, 'shotPrompts') ?? []) as ShotPrompt[];
const needOpen = (ctx: StudioToolContext, series: Series, episode: SeriesEpisode, kind: ReviewKind) => {
  if (kind !== 'script' && !isOpenEpisode(bibleOf(ctx), series, episode.id)) throw new Error('The project of this episode is not open. Ask the user to open it on the Microdrama page, Series builder.');
};
const texts = <T extends string>(args: Record<string, unknown>, keys: readonly T[]): Partial<Record<T, string>> => Object.fromEntries(keys.filter((key) => typeof args[key] === 'string').map((key) => [key, args[key]])) as Partial<Record<T, string>>;
/** Pictures are left out: they are long and an agent cannot read them as text. */
const brief = (member: CastMember) => ({ ...member, imageUrl: undefined, hasPicture: Boolean(member.imageUrl), voice: member.voice ? { voiceType: member.voice.voiceType, voiceNotes: member.voice.voiceNotes } : undefined });
const outline = (series: Series) => series.seasons.map((season) => ({ seasonId: season.id, title: season.title, goal: season.goal, paywallAfterEpisodeId: season.paywallAfterEpisodeId, episodes: season.episodes.map((episode) => ({ episodeId: episode.id, number: findEpisode(series, episode.id)?.number, title: episode.title, goal: episode.goal, hook: episode.hook, turn: episode.turn, payoff: episode.payoff, cliffhanger: episode.cliffhanger, openSecrets: episode.openSecrets, looks: episode.looks, state: episodeState(episode) })) }));

const EPISODE_TEXTS = ['title', 'goal', 'hook', 'turn', 'payoff', 'cliffhanger', 'script'] as const;
const SERIES_TEXTS = ['title', 'idea', 'world', 'style'] as const;
const LOOK_PARTS = ['clothes', 'hair', 'props', 'place'] as const;

export const SERIES_TOOL_MODULE: StudioToolModule = {
  id: 'series',
  label: 'Micro drama series',
  tools: [
    { name: 'series_list', description: 'List the micro drama series saved on this computer.', parameters: { type: 'object', properties: {} },
      handler: async () => ({ series: (await (await seriesHost.get()).store.list()).map((entry) => ({ seriesId: entry.id, title: entry.title, language: entry.language, episodes: entry.seasons.flatMap((season) => season.episodes).length, updatedAt: entry.updatedAt })), genres: GENRE_CARDS.map((card) => ({ id: card.id, name: card.name })) }) },
    { name: 'series_get', description: 'Read a series: its cast with looks and fixed words, and the season grid. With episodeId it also returns the script and reviews of that episode.', parameters: { type: 'object', properties: { seriesId: ID, episodeId: EPISODE }, required: ['seriesId'] },
      handler: async (args) => {
        const series = await load((await seriesHost.get()).store, args);
        const episode = args.episodeId ? episodeOf(series, args) : null;
        return { seriesId: series.id, title: series.title, genreId: series.genreId, language: series.language, episodeSeconds: series.episodeSeconds, idea: series.idea, world: series.world, style: series.style, story: series.source ? { name: series.source.name, kind: series.source.kind, words: series.source.words } : null, report: series.report, cast: series.cast.map(brief), seasons: outline(series), ...(episode ? { episode: { episodeId: episode.id, script: episode.script, source: episode.source, reviews: episode.reviews ?? [], projects: episode.sends.map((send) => ({ at: send.at, stage: send.stage, name: send.projectName })) } } : {}) };
      } },
    { name: 'series_save', description: 'Make a series (without seriesId, title needed) or change its fields. storyText puts in the text of a story, script or idea.', writes: true,
      parameters: { type: 'object', properties: { seriesId: ID, title: { type: 'string' }, idea: { type: 'string' }, world: { type: 'string', description: 'Where the series plays and what is true there.' }, style: { type: 'string', description: 'Art style.' }, genreId: { type: 'string', enum: GENRE_CARDS.map((card) => card.id) }, language: { type: 'string', enum: SERIES_LANGUAGES }, episodeSeconds: { type: 'number', minimum: 15, maximum: 600 }, storyText: { type: 'string' }, storyKind: { type: 'string', enum: ['idea', 'script', 'story'] }, replaceStory: { type: 'boolean', description: 'Needed to replace a story text that is already there.' } } },
      handler: async (args) => {
        const { store, changed } = await seriesHost.get();
        const next: Partial<Series> = texts(args, SERIES_TEXTS);
        if (next.title !== undefined && !next.title.trim()) throw new Error('The title is empty.');
        if (args.genreId !== undefined) next.genreId = oneOf(args.genreId, GENRE_CARDS.map((card) => card.id), 'genreId');
        if (args.language !== undefined) next.language = oneOf(args.language, SERIES_LANGUAGES, 'language');
        if (args.episodeSeconds !== undefined) next.episodeSeconds = Math.min(600, Math.max(15, Math.round(numArg(args, 'episodeSeconds', 90))));
        if (typeof args.storyText === 'string' && args.storyText.trim()) next.source = { name: 'From an agent', kind: oneOf<StorySource['kind']>(args.storyKind ?? 'story', ['idea', 'script', 'story'], 'storyKind'), text: args.storyText, words: args.storyText.trim().split(/\s+/).length };
        if (!args.seriesId) { const made = await store.save(newSeries(str(args, 'title'), next)); changed(); return { seriesId: made.id }; }
        const series = await load(store, args);
        if (next.source && series.source && args.replaceStory !== true) throw new Error('This series already has a story text. Ask the user, then call again with replaceStory: true.');
        return { seriesId: (await change(series, (entry) => ({ ...entry, ...next, ...(next.source ? { report: undefined } : {}) }))).id };
      } },
    { name: 'series_save_cast', description: 'Add or change one person, place or thing of the series, and one of its looks. The fixed words (clothes, hair, props, place) go into every picture and video prompt unchanged, so write them short, exact and in English.', writes: true,
      parameters: { type: 'object', properties: { seriesId: ID, kind: { type: 'string', enum: ['character', 'place', 'prop'] }, name: { type: 'string', description: 'As written in the script. A known name is changed, a new one is added.' }, description: { type: 'string', description: 'Face, age and body, or what it is.' }, facts: { type: 'string', description: 'What is true in the whole story. Not sent to picture models.' }, lookName: { type: 'string', description: 'For example Everyday, Injured, At night. Left out = the first look.' }, clothes: { type: 'string' }, hair: { type: 'string' }, props: { type: 'string' }, place: { type: 'string', description: 'The look of a place or thing.' } }, required: ['seriesId', 'kind', 'name'] },
      handler: async (args) => {
        const series = await load((await seriesHost.get()).store, args);
        const kind = oneOf<CastKind>(args.kind, ['character', 'place', 'prop'], 'kind');
        const name = str(args, 'name').trim();
        const saved = await change(series, (entry) => {
          const known = entry.cast.find((member) => member.kind === kind && member.name.trim().toLowerCase() === name.toLowerCase());
          const member = known ?? newMember(kind, name);
          const lookName = typeof args.lookName === 'string' ? args.lookName.trim() : '';
          const at = lookName ? member.looks.findIndex((look) => look.name.toLowerCase() === lookName.toLowerCase()) : 0;
          const parts = texts(args, LOOK_PARTS);
          const looks = at >= 0 ? member.looks.map((look, index) => (index === at ? { ...look, ...parts } : look)) : [...(known ? member.looks : []), { id: newId('look'), name: lookName, ...parts }];
          const next: CastMember = { ...member, ...texts(args, ['description', 'facts'] as const), looks };
          return { ...entry, cast: known ? entry.cast.map((other) => (other.id === known.id ? next : other)) : [...entry.cast, next] };
        });
        return { cast: saved.cast.map(brief) };
      } },
    { name: 'series_save_episode', description: 'Change the plan or script of one episode, or add an episode at the end (without episodeId). A script that is there is replaced only with replaceScript: true.', writes: true,
      parameters: { type: 'object', properties: { seriesId: ID, episodeId: EPISODE, ...Object.fromEntries(EPISODE_TEXTS.map((key) => [key, { type: 'string' as const }])), openSecrets: { type: 'array', items: { type: 'string' } }, replaceScript: { type: 'boolean' } }, required: ['seriesId'] },
      handler: async (args) => {
        const series = await load((await seriesHost.get()).store, args);
        const next: Partial<SeriesEpisode> = { ...texts(args, EPISODE_TEXTS), ...(Array.isArray(args.openSecrets) ? { openSecrets: args.openSecrets.map(String).filter((line) => line.trim()) } : {}) };
        if (!args.episodeId) {
          const made = newEpisode(next);
          await change(series, (entry) => (entry.seasons.length ? { ...entry, seasons: entry.seasons.map((season, index) => (index === entry.seasons.length - 1 ? { ...season, episodes: [...season.episodes, made] } : season)) } : putEpisodes(entry, [made])));
          return { episodeId: made.id };
        }
        const episode = episodeOf(series, args);
        if (next.script !== undefined && episode.script.trim() && next.script !== episode.script && args.replaceScript !== true) throw new Error('This episode already has a script. Ask the user, then call again with replaceScript: true.');
        await change(series, (entry) => changeEpisode(entry, episode.id, next));
        return { episodeId: episode.id };
      } },
    { name: 'series_find_breaks', description: 'Cut the story text of the series into episodes without AI: by its own episode headings, or by length into count episodes. Episodes that already have work stay; the new ones become a new season then.', writes: true, parameters: { type: 'object', properties: { seriesId: ID, count: { type: 'number', minimum: 1, maximum: 120 } }, required: ['seriesId'] },
      handler: async (args) => {
        const series = await load((await seriesHost.get()).store, args);
        const source = series.source;
        if (!source || source.kind === 'idea') throw new Error('The series has no story or script text. Put it in with series_save, or plan from the idea with series_ask.');
        const paragraphs = splitParagraphs(source.text);
        const named = args.count === undefined ? namedBreaks(paragraphs) : [];
        const starts = named.length ? named : lengthBreaks(paragraphs, Math.round(numArg(args, 'count', roughEpisodeCount(source.text, series.episodeSeconds, source.kind))));
        return { seasons: outline(await change(series, (entry) => putEpisodes(entry, episodesFromText(source.text, source.kind, starts)))) };
      } },
    { name: 'series_move_break', description: 'Move the break after an episode by paragraphs: minus = earlier, plus = later. No text is lost.', writes: true, parameters: { type: 'object', properties: { seriesId: ID, episodeId: EPISODE, paragraphs: { type: 'number' } }, required: ['seriesId', 'episodeId', 'paragraphs'] },
      handler: async (args) => {
        const series = await load((await seriesHost.get()).store, args);
        const { season, episode } = findEpisode(series, episodeOf(series, args).id)!;
        let result = { moved: false, scriptsKept: false };
        await change(series, (entry) => { const next = moveBreak(entry, season.id, season.episodes.findIndex((item) => item.id === episode.id), Math.round(numArg(args, 'paragraphs', 0))); result = next; return next.series; });
        return { moved: result.moved, note: result.scriptsKept ? 'The story text moved. The scripts were already changed, so they stay as they are.' : undefined };
      } },
    { name: 'series_check_locks', description: 'Check the open project of an episode: which shots use the fixed words of the series unchanged and which shots miss a look.', parameters: { type: 'object', properties: {} },
      handler: (_args, ctx) => {
        const link = bibleOf(ctx).seriesEpisode;
        if (!link) return { linked: false, note: 'The open project does not belong to a series.' };
        const shots = shotsOf(ctx);
        return { linked: true, seriesId: link.seriesId, episodeId: link.episodeId, locks: link.locks.map((lock) => ({ name: lock.name, look: lock.state, fromScene: lock.fromScene, ...lockUse(lock, shots, link) })), problems: checkLocks(shots, link) };
      } },
    { name: 'series_review', description: 'Review an episode by fixed rules (free): level, place, evidence, effect and fix of each problem. The result is saved with the episode.', writes: true, parameters: { type: 'object', properties: { seriesId: ID, episodeId: EPISODE, kind: KIND }, required: ['seriesId', 'episodeId', 'kind'] },
      handler: async (args, ctx) => {
        const series = await load((await seriesHost.get()).store, args);
        const episode = episodeOf(series, args);
        const kind = oneOf<ReviewKind>(args.kind, ['script', 'storyboard', 'cut'], 'kind');
        needOpen(ctx, series, episode, kind);
        const problems = kind === 'script' ? reviewScript(series, episode) : (kind === 'storyboard' ? reviewStoryboard : reviewCut)(series, bibleOf(ctx), shotsOf(ctx));
        await change(series, (entry) => changeEpisode(entry, episode.id, (now) => saveReview(now, { kind, by: 'rules', at: new Date().toISOString(), problems })));
        return { problems };
      } },
    { name: 'series_ask', description: 'Ask the text model chosen in Settings: report (does the story suit a micro drama), breaks (find episode breaks in the story), plan (episodes from the idea), script (write one episode), checklist (hook, turn, cliffhanger with the line behind each), review. A quote that is not in the text is not returned as proof.', writes: true, cost: 'paid',
      parameters: { type: 'object', properties: { seriesId: ID, what: { type: 'string', enum: ['report', 'breaks', 'plan', 'script', 'checklist', 'review'] }, episodeId: EPISODE, count: { type: 'number', minimum: 1, maximum: 120, description: 'Number of episodes for breaks and plan.' }, kind: KIND, replaceScript: { type: 'boolean' } }, required: ['seriesId', 'what'] },
      handler: async (args, ctx) => {
        const { store, ask } = await seriesHost.get();
        const series = await load(store, args);
        const what = oneOf(args.what, ['report', 'breaks', 'plan', 'script', 'checklist', 'review'] as const, 'what');
        const source = series.source;
        if ((what === 'report' || what === 'breaks') && !source) throw new Error('The series has no story text. Put it in with series_save.');
        const count = Math.min(120, Math.max(1, Math.round(numArg(args, 'count', series.report?.episodes ?? (source ? roughEpisodeCount(source.text, series.episodeSeconds, source.kind) : 5)))));
        if (what === 'report') { const report = await askReport(series, ask, new Date().toISOString()); await change(series, (entry) => ({ ...entry, report })); return { report }; }
        if (what === 'breaks') { const found = await askBreaks(series, count, ask); return { seasons: outline(await change(series, (entry) => putEpisodes(entry, episodesFromText(source!.text, source!.kind, found.starts, found.plans)))) }; }
        if (what === 'plan') { const plans = readIdeaPlan(await ask(ideaPrompt(series, count), BREAKS_SCHEMA)); return { seasons: outline(await change(series, (entry) => putEpisodes(entry, plans.map((plan) => newEpisode(plan))))) }; }
        const episode = episodeOf(series, args);
        if (what === 'script') {
          if (episode.script.trim() && args.replaceScript !== true) throw new Error('This episode already has a script. Ask the user, then call again with replaceScript: true.');
          const script = readScript(await ask(scriptPrompt(series, episode.id), SCRIPT_SCHEMA));
          await change(series, (entry) => changeEpisode(entry, episode.id, { script }));
          return { script };
        }
        if (what === 'checklist') return { checks: (await checkScript(episode.script, ask, series.episodeSeconds, series.setup?.format)).items };
        const kind = oneOf<ReviewKind>(args.kind ?? 'script', ['script', 'storyboard', 'cut'], 'kind');
        needOpen(ctx, series, episode, kind);
        const problems = await askReview(kind, series, episode, shotsOf(ctx), ask);
        await change(series, (entry) => changeEpisode(entry, episode.id, (now) => saveReview(now, { kind, by: 'model', at: new Date().toISOString(), problems })));
        return { problems };
      } },
    ...makeUniverseTools(async () => { const { store, changed } = await seriesHost.get(); return { store, changed }; }),
  ],
};

registerStudioToolModule(guardPaidTools(SERIES_TOOL_MODULE));
