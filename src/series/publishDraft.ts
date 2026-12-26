/** The YouTube title, description and chapters of one episode from the series settings (plan 108, stage 12). Pure. */
import { chapterParts, chaptersFromParts, formatChapters } from './fidelity.ts';
import { DEFAULT_DESCRIPTION_TEMPLATE, DEFAULT_TITLE_PATTERN, renderDescription, titlesFor } from './publish.ts';
import { findEpisode } from './series.ts';
import type { Series } from './types.ts';

export type EpisodeDraft = { title: string; description: string; chapterNote: string; hasChapters: boolean; next: string };

export const draftFor = (series: Series, episodeId: string): EpisodeDraft | null => {
  const found = findEpisode(series, episodeId);
  if (!found) return null;
  const titles = titlesFor(series);
  const at = titles.findIndex((item) => item.episodeId === episodeId);
  const { episode } = found;
  const wantChapters = series.publish?.chapters !== false;
  let chapters = '';
  let chapterNote = wantChapters ? '' : 'Chapters are switched off for this series.';
  if (wantChapters) {
    if (!episode.chapters?.length) chapterNote = 'No chapters yet: the time of each part is set after filming (the footage check).';
    else {
      const result = chaptersFromParts(chapterParts(episode), episode.chapters);
      if (result.chapters.length) chapters = formatChapters(result.chapters, chapterParts(episode));
      else chapterNote = result.reason ?? 'The chapters do not follow the YouTube rules.';
    }
  }
  const next = at >= 0 && titles[at + 1] ? titles[at + 1].youtubeTitle : '';
  const description = renderDescription(series.publish?.descriptionTemplate ?? '', { summary: episode.hook || episode.goal || episode.payoff, chapters, next });
  return { title: at >= 0 ? titles[at].youtubeTitle : episode.title, description, chapterNote, hasChapters: Boolean(chapters), next };
};

export { DEFAULT_DESCRIPTION_TEMPLATE, DEFAULT_TITLE_PATTERN };
