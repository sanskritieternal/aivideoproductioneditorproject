/** The draft of a YouTube upload: what the form shows, what an agent may prepare, and how a finished upload is written into the project's plan. Pure. */
import type { PublishDetails } from '../services/publishDetails.ts';
import { entryFor, updateEntry, type PublishPlan } from '../services/publishPlan.ts';
import { currentRevision, markUploaded } from '../services/publishRevision.ts';
import type { YouTubeDraft, YouTubeUpload } from './youtubeTypes.ts';

export const TITLE_MAX = 100;
export const DESCRIPTION_MAX_BYTES = 5000;
export const TAGS_MAX = 500;
export const emptyDraft = (): YouTubeDraft => ({ filePath: '', title: '', description: '', tags: [], madeForKids: null, syntheticMedia: null, thumbnailPath: '' });

const yesNo = (value: string | undefined): boolean | null => (/^(yes|true)\b/i.test(value?.trim() ?? '') ? true : /^(no|false)\b/i.test(value?.trim() ?? '') ? false : null);
/** The script package writes "required", "not required" or "decide at upload". */
const disclosure = (value: string | undefined): boolean | null => (/^not required\b/i.test(value?.trim() ?? '') ? false : /^required\b/i.test(value?.trim() ?? '') ? true : yesNo(value));

/** The form filled from the project's Publishing step. What the project does not say stays open. */
export const draftFromProject = (details: PublishDetails | undefined, plan: PublishPlan | undefined): YouTubeDraft => ({
  filePath: entryFor(plan, 'youtube').videoPath ?? '',
  title: (details?.chosenTitle || details?.titles[0] || '').trim(),
  description: (details?.description || '').trim(),
  tags: details?.tags ?? [],
  madeForKids: yesNo(details?.settings.madeForKids),
  syntheticMedia: disclosure(details?.settings.aiDisclosure),
  thumbnailPath: '',
});

export const tagsLength = (tags: string[]): number => tags.reduce((sum, tag) => sum + tag.length + (/\s/.test(tag) ? 2 : 0), 0) + Math.max(0, tags.length - 1);
export const tagsFromText = (text: string): string[] => [...new Set(text.split(',').map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean))];

/** What still stops the upload, in the order of the form. The main process checks the same again. */
export const draftProblems = (draft: YouTubeDraft): string[] => [
  !draft.filePath && 'Choose the finished video.',
  !draft.title.trim() && 'Write a title.',
  Array.from(draft.title.trim()).length > TITLE_MAX && `The title has ${Array.from(draft.title.trim()).length} characters. YouTube allows ${TITLE_MAX}.`,
  /[<>]/.test(draft.title + draft.description) && 'Take the signs < and > out of the title and the description. YouTube does not allow them.',
  new TextEncoder().encode(draft.description).length > DESCRIPTION_MAX_BYTES && 'The description is too long. YouTube allows about 5,000 letters (fewer in Hindi or Gujarati).',
  tagsLength(draft.tags) > TAGS_MAX && `The tags have ${tagsLength(draft.tags)} characters together. YouTube allows ${TAGS_MAX}.`,
  draft.madeForKids === null && 'Say if the video is made for kids.',
  draft.syntheticMedia === null && 'Say if it has realistic AI-made or changed content.',
].filter((line): line is string => Boolean(line));

export const uploadPercent = (upload: Pick<YouTubeUpload, 'bytes' | 'sent'>): number => (upload.bytes > 0 ? Math.min(100, Math.floor((upload.sent / upload.bytes) * 100)) : 0);

/**
 * Writes a finished upload into the project's plan, once: a user who later takes the "uploaded" mark away is not overruled. Returns the same plan when there is
 * nothing to write.
 */
export const recordUpload = (plan: PublishPlan | undefined, details: PublishDetails | undefined, upload: YouTubeUpload): PublishPlan | undefined => {
  const entry = entryFor(plan, 'youtube');
  if (upload.status !== 'done' || !upload.videoId || !upload.finishedAt) return plan;
  if (entry.post && (entry.post.uploadId === upload.id || entry.post.at >= upload.finishedAt)) return plan;
  const marked = markUploaded(plan, 'youtube', currentRevision('youtube', entry, details), upload.finishedAt);
  return updateEntry(marked, 'youtube', { chosen: true, post: { uploadId: upload.id, videoId: upload.videoId, url: upload.url, privacy: upload.privacy, at: upload.finishedAt } });
};

/** The newest upload of a project that worked, for the Distribution list. */
export const uploadOfProject = (uploads: YouTubeUpload[], projectPath: string): YouTubeUpload | undefined =>
  uploads.filter((upload) => upload.status === 'done' && projectPath && upload.projectPath === projectPath).sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))[0];
