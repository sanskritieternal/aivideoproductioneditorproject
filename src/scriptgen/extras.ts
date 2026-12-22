// Step 6, the extras: the YouTube metadata (Extras/YouTube_Metadata.md in the generator's layout). The chapters are calculated from the script and
// the shots, the links come from the bible's sources, the rest is written by the model or by you. The checks are the generator's own checker on
// the package with this file added. Plain functions only (they run under node's test runner).

import { bibleOf, sourcesForBible } from './bible.ts';
import { wantedExtraIds } from './extraIds.ts';
import { checkProject, type CheckContext, type ProjectFiles } from './checker/index.ts';
import { parseNumber } from './brief.ts';
import { numberWord, staleLimitsText } from './extraLimits.ts';
import { researchModeOf, researchOf } from './research.ts';
import { scriptOf } from './script.ts';
import { marketingRows, packageOf, shotPlan, thumbnailShotOf } from './shots.ts';
import { DEFAULT_YOUTUBE_LIMITS, type Niche, type Run, type YoutubeExtra, type YoutubeLimits } from './types.ts';

/** The brief asks for it, or you started writing it. */
export const youtubeWanted = (run: Run): boolean => wantedExtraIds(run.brief.extras).includes('youtube') || Boolean(run.extras?.youtube);

export const emptyYoutube = (): YoutubeExtra => ({
  titles: ['', '', ''], recommended: 1, reason: '', intro: '', covers: [], caution: '', aiLine: 'Visuals in this video were made with AI.', hashtags: [], tags: [],
  thumbnailShot: 0, thumbnailRefs: [], thumbnailText: '', thumbnailPrompt: '', pinnedComment: '', videoLanguage: '', category: '', madeForKids: 'no', madeForKidsReason: '',
  aiDisclosure: 'required', aiDisclosureReason: '', byHand: [],
});

const KIDS_REASON = 'The channel makes films for children.';
/** The form before anything is written: the film's language, and "made for kids" when its channel is for children. */
export const freshYoutube = (run: Run): YoutubeExtra => ({
  ...emptyYoutube(), videoLanguage: (run.brief.narrationLanguage || '').split(/[\s(]/)[0],
  ...(run.channel?.madeForKids ? { madeForKids: 'yes' as const, madeForKidsReason: KIDS_REASON } : {}),
});

export const youtubeOf = (run: Run): YoutubeExtra => run.extras?.youtube ?? freshYoutube(run);
/** True when the user or the model has written anything into the YouTube extra (an empty form that was only started does not count). */
export const youtubeHasText = (y: YoutubeExtra | null | undefined): boolean => Boolean(y && (
  y.titles.some((t) => t.trim()) || y.reason.trim() || y.intro.trim() || y.covers.length || y.caution.trim() || y.hashtags.length || y.tags.length
  || y.thumbnailText.trim() || y.thumbnailPrompt.trim() || y.pinnedComment.trim() || y.category.trim() || (y.madeForKidsReason.trim() && y.madeForKidsReason !== KIDS_REASON) || y.aiDisclosureReason.trim() || y.byHand.length));

export const withYoutube = (run: Run, youtube: YoutubeExtra, now: string = new Date().toISOString()): Run => ({ ...run, extras: { ...(run.extras ?? { youtube: null }), youtube }, updatedAt: now });

// ---- the chapters and the description ---------------------------------------------------------------------------------------

const mmss = (seconds: number): string => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.trunc(seconds) % 60).padStart(2, '0')}`;

/** One line for each chapter of the bible's section 13: its start is the seconds of every shot before its first scene. */
export const chapterLines = (run: Run): Array<{ start: number; time: string; title: string }> => {
  const script = scriptOf(run);
  const plan = shotPlan(run);
  const sceneSeconds = new Map<number, number>();
  for (const shot of plan) sceneSeconds.set(shot.scene, (sceneSeconds.get(shot.scene) ?? 0) + shot.seconds);
  const out: Array<{ start: number; time: string; title: string }> = [];
  script.chapters.forEach((chapter, index) => {
    const first = script.scenes.findIndex((scene) => scene.chapter === index);
    if (first < 0) return;
    let start = 0;
    for (let n = 1; n <= first; n += 1) start += sceneSeconds.get(n) ?? 0;
    out.push({ start, time: mmss(start), title: (chapter.title || chapter.beat || `Part ${index + 1}`).replace(/^chapter\s*\d+\s*[:.-]\s*/i, '').trim() });
  });
  return out;
};

export const sourceUrls = (run: Run): string[] => sourcesForBible(researchOf(run), researchModeOf(run)).map((s) => s.url.trim()).filter(Boolean).slice(0, 10);

const hashtagLine = (tags: string[]): string => tags.join(' ');

/** The description, ready to paste, in the generator's order. */
export const descriptionOf = (run: Run, y: YoutubeExtra): string => {
  const parts: string[] = [];
  if (y.intro.trim()) parts.push(y.intro.trim());
  const covers = y.covers.map((c) => c.trim()).filter(Boolean);
  if (covers.length) parts.push(['In this story:', ...covers.map((c) => `- ${c}`)].join('\n'));
  const chapters = chapterLines(run);
  if (chapters.length) parts.push(['Chapters:', ...chapters.map((c) => `${c.time} ${c.title}`)].join('\n'));
  if (y.caution.trim()) parts.push(y.caution.trim());
  const urls = sourceUrls(run);
  if (urls.length) parts.push(['Sources:', ...urls].join('\n'));
  if (y.aiLine.trim()) parts.push(y.aiLine.trim());
  if (y.hashtags.length) parts.push(hashtagLine(y.hashtags));
  return parts.join('\n\n');
};

// ---- the text ---------------------------------------------------------------------------------------------------------------

const fenced = (body: string): string[] => ['```', body.replace(/```/g, "'''"), '```'];
const one = (text: string): string => text.replace(/\s*\n\s*/g, ' ').trim();

/** The text of Extras/YouTube_Metadata.md. */
export const youtubeToText = (run: Run): string => {
  const y = youtubeOf(run);
  const title = bibleOf(run).basics.title || run.name;
  const plan = shotPlan(run);
  const thumb = y.thumbnailShot || thumbnailShotOf(run)?.number || 0;
  const hand = [`The chapter times are calculated from the plan (${plan.length} shots at ${parseNumber(run.brief.secondsPerShot ?? '') || 8} seconds each); if the edited film runs differently, redo them.`, ...y.byHand.map(one).filter(Boolean)];
  const out: string[] = [`# YouTube metadata — ${one(title)}`, '', '## Titles', ''];
  out.push(...fenced(y.titles.map((t, i) => `${i + 1}. ${one(t)}`).join('\n')), '', `recommended: ${y.recommended}`, `reason: ${one(y.reason)}`, '');
  out.push('## Description', '', ...fenced(descriptionOf(run, y)), '');
  out.push('## Tags', '', ...fenced(y.tags.map(one).filter(Boolean).join(', ')), '');
  out.push('## Thumbnail', '', ...fenced([`basedOnShot: ${thumb || ''}`, `references: ${y.thumbnailRefs.join(', ')}`, `thumbnailText: ${one(y.thumbnailText)}`, `thumbnailPrompt: ${one(y.thumbnailPrompt)}`].join('\n')), '');
  out.push('## Pinned comment', '', ...fenced(y.pinnedComment.trim()), '');
  out.push('## Upload settings', '', ...fenced([`videoLanguage: ${one(y.videoLanguage)}`, `category: ${one(y.category)}`, `madeForKids: ${y.madeForKids}`, `madeForKidsReason: ${one(y.madeForKidsReason)}`, `aiDisclosure: ${y.aiDisclosure}`, `aiDisclosureReason: ${one(y.aiDisclosureReason)}`].join('\n')), '');
  out.push('## To decide by hand', '', ...hand.map((line) => `- ${line}`));
  return `${out.join('\n')}\n`;
};

/** The package with the YouTube file added when the brief asks for it. */
export const packageWithExtras = (run: Run): ProjectFiles => ({ ...packageOf(run), ...(youtubeWanted(run) && run.extras?.youtube ? { youtube: youtubeToText(run) } : {}) });

// ---- the checks -------------------------------------------------------------------------------------------------------------

export type ExtraIssue = { level: 'error' | 'warning'; text: string };

const CHAPTER_RULE = /^Extras\/YouTube_Metadata\.md: description needs at least \w+ chapter lines/;

/** YouTube shows chapters only from three lines on (the Library's number); a film with fewer chapters cannot have them, so that checker error is only a warning (the generator's wording is shared with the Python checker, so the app changes the level, not the text). */
export const chapterRuleLevel = (run: Run, text: string, minLines: number = DEFAULT_YOUTUBE_LIMITS.chaptersMin): 'error' | 'warning' => (CHAPTER_RULE.test(text) && chapterLines(run).length < minLines ? 'warning' : 'error');

export const extrasIssues = (run: Run, ctx: CheckContext, today: Date = new Date()): ExtraIssue[] => {
  const issues: ExtraIssue[] = [];
  const y = youtubeOf(run);
  const filled = y.titles.filter((t) => t.trim()).length;
  if (!run.extras?.youtube) return [{ level: 'error', text: 'The YouTube metadata is not written yet. Draft it with AI or fill the form.' }];
  const result = checkProject({ ...packageOf(run), youtube: youtubeToText(run) }, ctx);
  const mine = (text: string): boolean => text.startsWith('Extras/YouTube_Metadata.md');
  for (const text of result.errors) if (mine(text)) issues.push({ level: chapterRuleLevel(run, text, ctx.youtubeLimits?.chaptersMin), text });
  for (const text of result.warnings) if (mine(text)) issues.push({ level: 'warning', text });
  if (filled < 3) issues.push({ level: 'error', text: 'Write all three titles.' });
  if (filled === 3 && ![1, 2, 3].includes(y.recommended)) issues.push({ level: 'error', text: 'Choose which of the three titles you recommend.' });
  const stale = staleLimitsText(ctx.youtubeLimitsCheckedOn ?? '', today);
  if (stale) issues.push({ level: 'warning', text: stale });
  return issues;
};

// ---- asking the model -------------------------------------------------------------------------------------------------------

export type ExtrasAiContext = { niche: Pick<Niche, 'name' | 'sections'> | null; /** The numbers the check will apply (the Library's YouTube extra); without them the generator's own. */ limits?: YoutubeLimits };

const str = { type: 'STRING' };
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'OBJECT', properties, required });
const arr = (items: unknown) => ({ type: 'ARRAY', items });

export const buildYoutubePrompt = (run: Run, context: ExtrasAiContext): string => {
  const bible = bibleOf(run);
  const research = researchOf(run);
  const script = scriptOf(run);
  const plan = shotPlan(run);
  const chapters = chapterLines(run);
  const limits = context.limits ?? DEFAULT_YOUTUBE_LIMITS;
  const candidates = plan.filter((s) => s.kind === 'narrated').slice(0, 40).map((s) => `shot ${s.number}: ${script.scenes[s.sceneIndex].action.slice(0, 80)} [${script.scenes[s.sceneIndex].characters.join(', ') || 'no characters'}]`);
  return [
    'You are writing the YouTube upload material for a finished short film. Return only the JSON asked for. Write single lines of plain text.',
    'Rules: say only what the film says; no new facts; nothing from the do-not-claim list; no "shocking", "secret", "must watch", no all-capitals titles.',
    '', `Title of the film: ${bible.basics.title || run.name}`, `Topic: ${run.brief.topic}`, `Promise: ${run.brief.promise}`, `Audience: ${run.brief.audience}`,
    `Narration language: ${run.brief.narrationLanguage}. Look: ${run.brief.visualStyle}.`,
    context.niche ? `Niche: ${context.niche.name}.` : '',
    `Facts the film states: ${research.facts.map((f) => f.fact).join(' | ')}`,
    research.doNotClaim.length ? `Do not claim: ${research.doNotClaim.join(' | ')}` : '',
    `Chapters (already timed, do not write them): ${chapters.map((c) => `${c.time} ${c.title}`).join('; ')}`,
    `Codes you may name as thumbnail references: ${[...bible.characters.filter((c) => c.id !== 'CH-NARRATOR').map((c) => c.id), ...bible.props.map((p) => p.id)].join(', ') || '(none)'}`,
    `Shots the thumbnail may be based on: ${candidates.join(' | ')}`,
    '',
    `- titles: exactly three options in the narration language; one may add a short English phrase for search; ${limits.titleWarn} characters or fewer, never over ${limits.titleMax}; promise only what the film delivers. recommended: 1, 2 or 3; reason: one line.`,
    '- intro: two lines that say what the viewer will learn (search words first). covers: three to five short lines on what the film covers. caution: a caution the script itself gives, in its words, or an empty string.',
    `- hashtags: ${numberWord(3)} to ${numberWord(limits.hashtagsWarnOver)}, each starting with #, no spaces. tags: ${numberWord(limits.tagsAimMin)} to ${numberWord(limits.tagsAimMax)}, most specific first (topic, named people and texts, then the niche).`,
    '- thumbnailShot: the shot number; thumbnailRefs: the codes to use; thumbnailText: two to four words; thumbnailPrompt: an image prompt that leaves room for the text and ends with the look of the film.',
    run.channel?.madeForKids ? '- The channel is made for kids: madeForKids is yes.' : '',
    '- pinnedComment: one question that invites viewers to answer from their own experience; no link, no fact.',
    '- videoLanguage, category (a YouTube category), madeForKids (yes or no) with madeForKidsReason, aiDisclosure (required, not required or decide at upload) with aiDisclosureReason. byHand: anything the user must choose or confirm.',
  ].filter((l) => l !== '').join('\n');
};

export const youtubeJsonSchema = (): Record<string, unknown> => obj({
  titles: arr(str), recommended: { type: 'NUMBER' }, reason: str, intro: str, covers: arr(str), caution: str, hashtags: arr(str), tags: arr(str),
  thumbnailShot: { type: 'NUMBER' }, thumbnailRefs: arr(str), thumbnailText: str, thumbnailPrompt: str, pinnedComment: str,
  videoLanguage: str, category: str, madeForKids: str, madeForKidsReason: str, aiDisclosure: str, aiDisclosureReason: str, byHand: arr(str),
}, ['titles', 'intro', 'tags']);

const text = (value: unknown, max = 600): string => (typeof value === 'string' ? value.replace(/\s*\n\s*/g, ' ').trim().slice(0, max) : '');
const list = (value: unknown, max: number, each = 200): string[] => (Array.isArray(value) ? value.map((v) => text(v, each)).filter(Boolean).slice(0, max) : []);

export type YoutubeMerge = { youtube: YoutubeExtra; ignored: string[] };

/** Reads the model's answer: three titles or none, hashtags in form, only codes and shots that exist, yes/no and the disclosure from their lists. */
export const mergeAiYoutube = (run: Run, answer: unknown, limits: YoutubeLimits = DEFAULT_YOUTUBE_LIMITS): YoutubeMerge => {
  const data = (answer && typeof answer === 'object' ? answer : {}) as Record<string, any>;
  const prev = youtubeOf(run);
  const bible = bibleOf(run);
  const ignored: string[] = [];
  const next: YoutubeExtra = { ...prev };
  const titles = list(data.titles, 3, 150).map((t) => t.replace(/^\d+\.\s*/, ''));
  if (titles.length === 3) next.titles = titles; else if (titles.length) ignored.push(`the answer had ${titles.length} titles instead of three, so the titles were left as they were`);
  const rec = Math.round(Number(data.recommended));
  if ([1, 2, 3].includes(rec)) next.recommended = rec;
  if (text(data.reason, 300)) next.reason = text(data.reason, 300);
  if (text(data.intro, 600)) next.intro = text(data.intro, 600);
  const covers = list(data.covers, 6, 120); if (covers.length) next.covers = covers;
  next.caution = text(data.caution, 400);
  const hashtags = list(data.hashtags, 8, 40).map((h) => (h.startsWith('#') ? h : `#${h}`).replace(/\s+/g, ''));
  if (hashtags.length) next.hashtags = [...new Set(hashtags)].slice(0, Math.max(1, limits.hashtagsWarnOver));
  const tags = list(data.tags, Math.max(20, limits.tagsAimMax), 60).map((t) => t.replace(/^#/, '').toLowerCase());
  if (tags.length) next.tags = [...new Set(tags)];
  const shots = new Set(shotPlan(run).map((s) => s.number));
  const shot = Math.round(Number(data.thumbnailShot));
  if (shots.has(shot)) next.thumbnailShot = shot; else if (data.thumbnailShot !== undefined) ignored.push(`thumbnail shot ${text(data.thumbnailShot, 10)} is not a shot of the film, so the automatic one is used`);
  const codes = new Set([...bible.characters.map((c) => c.id), ...bible.props.map((p) => p.id)]);
  const refs = list(data.thumbnailRefs, 6, 40).map((r) => r.toUpperCase());
  const okRefs = refs.filter((r) => codes.has(r));
  if (okRefs.length !== refs.length) ignored.push(`${refs.filter((r) => !codes.has(r)).join(', ')} not in the bible, so removed from the thumbnail references`);
  if (refs.length) next.thumbnailRefs = okRefs;
  if (text(data.thumbnailText, 60)) next.thumbnailText = text(data.thumbnailText, 60);
  if (text(data.thumbnailPrompt, 900)) next.thumbnailPrompt = text(data.thumbnailPrompt, 900);
  if (text(data.pinnedComment, 300)) next.pinnedComment = text(data.pinnedComment, 300);
  if (text(data.videoLanguage, 40)) next.videoLanguage = text(data.videoLanguage, 40);
  if (text(data.category, 60)) next.category = text(data.category, 60);
  const kids = text(data.madeForKids, 10).toLowerCase();
  // The channel decides this one: a model that thinks otherwise does not change it.
  const decided = Boolean(run.channel?.madeForKids);
  if (decided) { if (kids === 'no') ignored.push('madeForKids "no": the channel is set as made for kids, so it stayed as it was'); } else if (kids === 'yes' || kids === 'no') next.madeForKids = kids; else if (kids) ignored.push(`madeForKids "${kids}" is not yes or no, so it was left as it was`);
  if (text(data.madeForKidsReason, 300) && !(decided && kids !== 'yes')) next.madeForKidsReason = text(data.madeForKidsReason, 300);
  const disclosure = text(data.aiDisclosure, 30).toLowerCase();
  if (disclosure === 'required' || disclosure === 'not required' || disclosure === 'decide at upload') next.aiDisclosure = disclosure; else if (disclosure) ignored.push(`aiDisclosure "${disclosure}" is not one of the three answers, so it was left as it was`);
  if (text(data.aiDisclosureReason, 300)) next.aiDisclosureReason = text(data.aiDisclosureReason, 300);
  next.byHand = list(data.byHand, 8, 200);
  return { youtube: next, ignored };
};

export type AskStructured = (prompt: string, schema: Record<string, unknown>) => Promise<string>;
const parseJson = (reply: string): unknown => {
  const cleaned = reply.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
};

export const draftYoutubeWithAi = async (ask: AskStructured, run: Run, context: ExtrasAiContext): Promise<YoutubeMerge> => {
  const answer = parseJson(await ask(buildYoutubePrompt(run, context), youtubeJsonSchema()));
  if (!answer || typeof answer !== 'object') throw new Error('The model did not return JSON, so the YouTube metadata was not changed. Try again, or choose another text model in Settings.');
  const result = mergeAiYoutube(run, answer, context.limits);
  if (JSON.stringify(result.youtube) === JSON.stringify(youtubeOf(run))) throw new Error('The answer changed nothing, so the YouTube metadata was not changed.');
  return result;
};

// ---- the run ----------------------------------------------------------------------------------------------------------------

/** The thumbnail shot and references to start from: the bible's marketing row. */
export const thumbnailDefaults = (run: Run): { shot: number; refs: string[] } => {
  const row = marketingRows(run)[0];
  return { shot: row ? Number(row.shots) : 0, refs: row ? row.concepts.split(',').map((c) => c.trim()).filter(Boolean) : [] };
};

/** Step 6 is approved after step 5, and with no error in the YouTube file when the brief asks for it. */
export const approveExtras = (run: Run, ctx: CheckContext, now: string = new Date().toISOString()): Run => {
  if (![1, 2, 3, 4, 5].every((step) => run.approved.includes(step))) throw new Error('Approve steps 1 to 5 first.');
  if (youtubeWanted(run) && extrasIssues(run, ctx).some((issue) => issue.level === 'error')) throw new Error('The YouTube metadata still has errors.');
  return { ...run, approved: [...new Set([...run.approved, 6])].sort((a, b) => a - b), step: Math.max(run.step, 6), updatedAt: now };
};

export const reopenExtras = (run: Run, now: string = new Date().toISOString()): Run => ({ ...run, approved: run.approved.filter((step) => step < 6), updatedAt: now });
