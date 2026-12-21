/**
 * Ready-made extras for the social platforms (step 6 of a run): short video (TikTok, Instagram Reels, YouTube Shorts), posts (Facebook, X, LinkedIn,
 * Threads), Pinterest and a blog article, a newsletter and the two messengers (WhatsApp, Telegram). They are ordinary extras made from sections, so
 * they can be edited in Library → Extras like an extra of your own. The limits are the platforms' published limits as the app knew them; they are not
 * re-checked by the app (checkedOn is empty), so look at the platform before you post.
 */
import type { ExtraDefinition, ExtraKind, ExtraLimit, ExtraSection, Origin } from './types.ts';

const WHEN = '2026-12-21T00:00:00.000Z';
const SOURCE = "The platform's help centre (not re-checked by the app)";

const limit = (item: string, text: string): ExtraLimit => ({ item, limit: text, source: SOURCE });

type SectionSpec = { name: string; kind: ExtraKind; rules: string; max?: number; count?: number; choices?: string[]; optional?: boolean };

const section = (spec: SectionSpec): ExtraSection => {
  const out: ExtraSection = { name: spec.name, rules: spec.rules, kind: spec.kind };
  if (spec.kind === 'text' || spec.kind === 'list' || spec.kind === 'options') { out.max = spec.max ?? 300; out.checks = ['length', 'leftover']; }
  if (spec.kind === 'choice') { out.choices = spec.choices; out.checks = ['leftover']; }
  if (spec.count) out.count = spec.count;
  if (spec.optional) out.optional = true;
  return out;
};

const text = (name: string, max: number, rules: string, optional = false): SectionSpec => ({ name, kind: 'text', max, rules, optional });
const list = (name: string, max: number, count: number, rules: string, optional = false): SectionSpec => ({ name, kind: 'list', max, count, rules, optional });
const options = (name: string, max: number, count: number, rules: string): SectionSpec => ({ name, kind: 'options', max, count, rules });
const choice = (name: string, choices: string[], rules: string): SectionSpec => ({ name, kind: 'choice', choices, rules });

const definition = (id: string, name: string, purpose: string, limits: ExtraLimit[], sections: SectionSpec[], notes: string): ExtraDefinition => ({
  id, name, origin: 'import' as Origin, edited: false, sourceName: 'built-in social extras', createdAt: WHEN, updatedAt: WHEN,
  purpose, checkedOn: '', limits, sections: sections.map(section),
  form: '', checkNotes: notes,
});

const HASHTAG_RULE = 'Hashtags start with #, have no spaces, and fit the film. Mix a few broad tags with a few specific ones.';
const AI_RULE = 'Say yes when the platform asks for a label on content made or changed with AI (this film uses AI pictures and voice), no when it does not apply, or decide at upload.';
const HOOK_RULE = 'One line that makes a viewer stay for the first three seconds. It states the promise of the brief or asks its question. No clickbait the film does not deliver.';

export const SOCIAL_EXTRAS: ExtraDefinition[] = [
  // ---- short video ----
  definition('tiktok', 'TikTok post', 'What to paste when you upload the film as a TikTok: a caption, the hook, hashtags, the cover text and the AI label.',
    [limit('Caption', '2,200 characters'), limit('Hashtags', 'Count toward the caption; five or fewer read best'), limit('Video', 'Vertical 9:16 works best; the cover text sits in the middle of the frame')],
    [text('Caption', 300, 'The caption in the narration language: two or three short lines that say what the film is and invite a comment. Put the hashtags in their own section, not here.'),
      text('Hook', 100, HOOK_RULE),
      list('Hashtags', 30, 5, HASHTAG_RULE),
      text('Cover text', 60, 'Two to six words for the cover frame. Large, plain words that read on a phone.'),
      choice('AI label', ['yes', 'no', 'decide at upload'], AI_RULE),
      text('Posting notes', 300, 'Anything to do by hand: a sound to pick, a time to post, a link to add.', true)],
    'Errors: a missing section; a caption over 2,200 characters; a hashtag with a space or without #; a leftover <...>.'),
  definition('instagram-reels', 'Instagram Reels post', 'What to paste when you upload the film as an Instagram Reel: caption, hook, hashtags, cover text and notes.',
    [limit('Caption', '2,200 characters'), limit('Hashtags', 'Up to 30 on a post; a handful read best'), limit('Reel', 'Vertical 9:16; keep key words inside the centre of the frame')],
    [text('Caption', 400, 'The caption in the narration language. The first line shows before "more", so it carries the hook. End with a question or a call to save or share.'),
      text('Hook', 100, HOOK_RULE),
      list('Hashtags', 30, 5, HASHTAG_RULE),
      text('Cover text', 60, 'Two to six words for the cover frame.'),
      choice('AI label', ['yes', 'no', 'decide at upload'], AI_RULE),
      text('Posting notes', 300, 'Audio to pick, collaborators to tag, a time to post.', true)],
    'Errors: a missing section; a caption over 2,200 characters; more than 30 hashtags; a leftover <...>.'),
  definition('youtube-shorts', 'YouTube Shorts', 'What to paste when you upload the film as a YouTube Short: three titles, a short description, hashtags and a pinned comment.',
    [limit('Title', '100 characters'), limit('Description', '5,000 characters; a Short needs far fewer'), limit('Hashtags', 'Up to three show above the title; over 60 and YouTube ignores all of them'), limit('Length', 'Up to three minutes, vertical or square')],
    [options('Titles', 100, 3, 'Three options in the narration language, 70 characters or fewer, each promising only what the film delivers.'),
      text('Description', 500, 'Two lines that say what the viewer sees, then the hashtags on the last line.'),
      list('Hashtags', 30, 3, HASHTAG_RULE + ' Three is enough.'),
      text('Pinned comment', 150, 'One question that makes people answer.'),
      choice('AI disclosure', ['required', 'not required', 'decide at upload'], 'Required when content that looks realistic was made or changed with AI.')],
    'Errors: a missing section; not exactly three titles; a title over 100 characters; more than 60 hashtags; a leftover <...>.'),
  // ---- posts ----
  definition('facebook-post', 'Facebook post', 'A Facebook post to announce the film, with a link line, hashtags and the picture caption.',
    [limit('Post', '63,206 characters; only the first lines show before "See more"'), limit('Hashtags', 'A few read best; they are optional')],
    [text('Post', 500, 'Friendly, in the narration language: what the film is, why it is worth watching, one question. The first two lines carry the point.'),
      text('Link line', 100, 'One line that sits above the link to the film, such as "Watch the full film:".', true),
      list('Hashtags', 30, 3, HASHTAG_RULE, true),
      text('Picture caption', 125, 'A caption for the picture or thumbnail that goes with the post.', true)],
    'Errors: a missing section; a leftover <...>.'),
  definition('x-post', 'X (Twitter) post', 'Three single posts and an optional thread to announce the film.',
    [limit('Post', '280 characters on a free account; a link counts as 23'), limit('Thread', 'Each post up to 280 characters')],
    [options('Posts', 280, 3, 'Three different single posts, each one complete on its own and at most 280 characters including the hashtags. No more than two hashtags.'),
      list('Thread', 280, 5, 'The thread, one post per line, each at most 280 characters. The first post is the hook; the last has the link or the call to action.', true),
      list('Hashtags', 30, 2, HASHTAG_RULE)],
    'Errors: a missing section; a post over 280 characters; a leftover <...>.'),
  definition('linkedin-post', 'LinkedIn post', 'A LinkedIn post that tells the story behind the film in a professional voice.',
    [limit('Post', '3,000 characters; the first three lines show before "see more"'), limit('Hashtags', 'Three to five read best')],
    [text('Hook', 140, 'The first line: one clear, specific sentence. No clickbait.'),
      text('Post', 1500, 'In the narration language: the hook, then short paragraphs (one idea each), then a question for the reader. Plain words, no jargon the audience does not use.'),
      list('Hashtags', 30, 5, HASHTAG_RULE)],
    'Errors: a missing section; a post over 3,000 characters; a leftover <...>.'),
  definition('threads-post', 'Threads post', 'Three short Threads posts and a reply to keep the conversation going.',
    [limit('Post', '500 characters'), limit('Reply', '500 characters')],
    [options('Posts', 500, 3, 'Three different posts, each complete on its own and at most 500 characters. Conversational, one idea, no more than one hashtag.'),
      text('Reply', 500, 'A reply to your own post with the link or a follow-up question.', true)],
    'Errors: a missing section; a post over 500 characters; a leftover <...>.'),
  // ---- pinterest and blog ----
  definition('pinterest', 'Pinterest pin', 'A Pinterest pin for the film: titles, a description made of search words, the picture description and boards.',
    [limit('Title', '100 characters; about 40 show in the feed'), limit('Description', '800 characters; the first 50 to 60 show in the feed'), limit('Alt text', '500 characters')],
    [options('Titles', 100, 3, 'Three options. Say what the pin gives (a how-to, an idea, a story) in plain search words. Put the main words first.'),
      text('Description', 500, 'Natural sentences that use the search words a person would type. End with a call to save or visit. No hashtag lists.'),
      text('Alt text', 300, 'What is in the picture, for a person who cannot see it.'),
      list('Keywords', 30, 8, 'Search words and short phrases for the topic, one per line.'),
      list('Boards', 40, 3, 'Names of boards the pin fits.', true)],
    'Errors: a missing section; a title over 100 characters; a description over 800 characters; a leftover <...>.'),
  definition('blog-article', 'Blog article (SEO)', 'A blog post or show notes built from the script, with the SEO title, meta description, headings and questions.',
    [limit('SEO title', 'About 60 characters before it is cut off in search results'), limit('Meta description', 'About 155 characters before it is cut off'), limit('Slug', 'Short, lower case, words joined by hyphens')],
    [text('SEO title', 60, 'The title for search results: the main words first, under 60 characters.'),
      text('Meta description', 155, 'One or two sentences that say what the reader gets. Under 155 characters.'),
      text('Slug', 60, 'Lower-case words joined by hyphens, no stop words, no dates.'),
      list('Headings', 80, 6, 'The headings of the article in order, one per line, from the chapters of the script.'),
      text('Article', 4000, 'The article in the narration language: an opening that states the promise, one short section for each heading, a closing with the takeaway. Facts only from the research; no claim the research does not support.'),
      list('Questions', 250, 4, 'Four questions a reader might ask, each followed by a short answer on the same line after " - ".'),
      list('Keywords', 30, 8, 'Search words and short phrases, one per line.')],
    'Errors: a missing section; an SEO title over 60 characters; a meta description over 160 characters; a leftover <...>.'),
  // ---- newsletter and messengers ----
  definition('newsletter', 'Newsletter blurb', 'A newsletter item for the film: three subject lines, preview text, a short body and a call to action.',
    [limit('Subject line', 'About 60 characters show on a phone'), limit('Preview text', 'About 110 characters show after the subject')],
    [options('Subject lines', 60, 3, 'Three options in the narration language, each under 60 characters and honest about the film.'),
      text('Preview text', 110, 'One line that adds to the subject instead of repeating it.'),
      text('Body', 1200, 'Short paragraphs: what the film is, the one thing the reader will take from it, why now. Warm and direct.'),
      text('Call to action', 80, 'One line with one action, such as "Watch the film".')],
    'Errors: a missing section; a subject line over 60 characters; a leftover <...>.'),
  definition('whatsapp', 'WhatsApp message', 'A short broadcast message that shares the film with a group or a channel.',
    [limit('Message', '4,096 characters; keep it to a few lines'), limit('Channel update', 'Short messages are read; long ones are skipped')],
    [text('Message', 600, 'A friendly message in the narration language: what the film is, in two or three lines, then the link line. Light use of emoji only if the audience uses them.'),
      text('Call to action', 100, 'One line that asks the person to watch or forward.')],
    'Errors: a missing section; a leftover <...>.'),
  definition('telegram', 'Telegram post', 'A post for a Telegram channel that announces the film.',
    [limit('Post', '4,096 characters for text; 1,024 for a picture or video caption')],
    [text('Post', 900, 'The post in the narration language: a bold first line (wrap it in **), two or three short lines, then the link line. Stay under 1,000 characters so it also works as a caption.'),
      text('Pinned line', 200, 'A line to pin at the top of the channel.', true)],
    'Errors: a missing section; a post over 4,096 characters; a leftover <...>.'),
];

export const SOCIAL_EXTRA_GROUPS: Array<{ title: string; ids: string[] }> = [
  { title: 'Short video', ids: ['tiktok', 'instagram-reels', 'youtube-shorts'] },
  { title: 'Posts', ids: ['facebook-post', 'x-post', 'linkedin-post', 'threads-post'] },
  { title: 'Pinterest and blog', ids: ['pinterest', 'blog-article'] },
  { title: 'Newsletter and messengers', ids: ['newsletter', 'whatsapp', 'telegram'] },
];
