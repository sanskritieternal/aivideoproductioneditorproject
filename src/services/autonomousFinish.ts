// The finishing steps of an Autonomous run (plan 100 follow-up): record the narration, assemble the rough cut. They do what the
// Narrator panel's "Record narrator" and "Assemble rough cut" buttons do, without the questions, and report a problem instead of
// carrying on when something is missing, so the run can wait for the person.

import { withVoiceover } from '../utils/shotTakes.ts';
import { screenOrder } from '../utils/shotOrder.ts';
import type { MediaItem, ReferenceItem, ShotPrompt, StoryBible } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import { characterLinesNote, isNarratorVoice, shotsToRecord, type NarratorVoice } from './narratorVoice.ts';
import { checkSpend, recordSpend } from './spendGuard.ts';
import { placeSounds, shotSpans } from './cueTimeline.ts';
import { exportLength } from '../series/timelineBridge.ts';
import { exportTargetSize, type ExportTargetId } from './projectSetup.ts';
import { dispatchExportCommand, getExportState } from '../workspaces/export-pro/exportStore.ts';
import { projectChanged, projectStartPatch } from '../workspaces/export-pro/projectReset.ts';
import { invokeLiveCommand } from '../mcp/liveCommands.ts';

type Setter<T> = (update: (previous: T) => T) => void;

export type FinishDeps = {
  shots: ShotPrompt[];
  storyBible: StoryBible;
  references: ReferenceItem[];
  setShotPrompts: Setter<ShotPrompt[]>;
  setMediaItems: Setter<MediaItem[]>;
  setStoryBible: Setter<StoryBible>;
  context?: StudioToolContext;
  /** The saved file of a clip held as video data (the exporter reads files, not data). */
  clipSourceUrl?: (shot: ShotPrompt) => string | undefined;
  /** The export target chosen on Project Setup: its picture size is set on the Export page before the final render. */
  exportTarget?: ExportTargetId;
};

export type FinishAnswer = { pending: number; detail?: string; problem?: string };

const DEFAULT_NARRATOR: NarratorVoice = { provider: 'gemini', voice: 'Kore' };

const narratorOf = (deps: FinishDeps): NarratorVoice => (isNarratorVoice(deps.storyBible.narratorVoice) ? deps.storyBible.narratorVoice : DEFAULT_NARRATOR);
const resolvedNarrator = async (deps: FinishDeps) => {
  // Loaded when needed: the voice engines pull in browser-only code that the checks below do not use.
  const [{ resolveVoice }, { settingsVoiceDefault }] = await Promise.all([import('./resolveVoice.ts'), import('./speakResolved.ts')]);
  return resolveVoice({ characters: deps.references.filter((reference) => reference.type === 'character'), narrator: narratorOf(deps), defaults: settingsVoiceDefault() });
};

/** The "Voice" setting that means the editor does not record at all: the video model speaks, or there is no voice. */
const recordsNarration = (storyBible: StoryBible): boolean => storyBible.voiceSource !== 'model' && storyBible.voiceSource !== 'none';

export const narrationStatus = (deps: FinishDeps): FinishAnswer => {
  const lines = shotsToRecord(deps.shots);
  if (lines.length === 0) return { pending: 0, detail: 'no spoken line is waiting for a recording' };
  if (!recordsNarration(deps.storyBible)) return { pending: 0, detail: `the Voice setting is "${deps.storyBible.voiceSource === 'none' ? 'No voice' : 'Video model speaks'}", so nothing is recorded` };
  return { pending: lines.length };
};

/** Records every spoken line with the one narrator voice. Stops at the first error and says so as a problem. */
export const recordNarrationForRun = async (deps: FinishDeps, cancelled: () => boolean = () => false): Promise<{ detail: string; problem?: string }> => {
  const lines = shotsToRecord(deps.shots);
  if (lines.length === 0) return { detail: 'every spoken line already has a recording' };
  const resolved = await resolvedNarrator(deps);
  const [{ speakResolved }, { describeVoiceUsed }] = await Promise.all([import('./speakResolved.ts'), import('./resolveVoice.ts')]);
  const decision = checkSpend({ items: lines.length, provider: 'voice' });
  if (!decision.ok) return { detail: 'not started', problem: decision.reason || 'The spending limit stops the narration.' };
  let made = 0;
  let lastError = '';
  for (const line of lines) {
    if (cancelled()) break;
    try {
      const item = await speakResolved(String(line.voiceoverText).trim(), resolved);
      const named = { ...item, name: `Shot ${line.shot} Narrator` };
      deps.setMediaItems((previous) => [...previous, named]);
      deps.setShotPrompts((previous) => previous.map((shot) => (shot.shot === line.shot ? { ...shot, ...withVoiceover(shot, named.url) } : shot)));
      recordSpend({ provider: 'voice' });
      made += 1;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      break;
    }
  }
  if (made > 0) deps.setStoryBible((previous) => ({ ...previous, voiceSource: 'provider' }));
  const left = characterLinesNote(deps.shots);
  const detail = `${made} of ${lines.length} recorded with ${describeVoiceUsed(resolved)}${left ? `. ${left}` : ''}`;
  return lastError ? { detail, problem: `${made} of ${lines.length} lines were recorded, then it stopped: ${lastError}` } : { detail };
};


/** Shots whose recording is not on the Timeline yet (the recording was made after the rough cut was assembled). */
const unplacedRecordings = (deps: FinishDeps): ShotPrompt[] => {
  const context = deps.context;
  if (!context) return [];
  const state = context.getState();
  const placed = new Set(state.timelineClips.map((clip) => state.mediaItems.find((item) => item.id === clip.mediaId)?.url).filter(Boolean));
  return deps.shots.filter((shot) => shot.voiceoverUrl && !placed.has(shot.voiceoverUrl));
};

/** The rough cut is "done" once every filmed shot has a clip on the Timeline and every recording is placed. */
export const roughCutStatus = (deps: FinishDeps): FinishAnswer => {
  if (!deps.context) return { pending: 0, problem: 'The Timeline is not available here, so the rough cut cannot be assembled.' };
  const filmed = deps.shots.filter((shot) => shot.videoUrl);
  if (filmed.length === 0) return { pending: 0, detail: 'no shot has a clip yet' };
  const spans = shotSpans(deps.context.getState(), filmed);
  if (!filmed.every((shot) => spans.has(shot.shot))) return { pending: 1 };
  return unplacedRecordings(deps).length > 0 ? { pending: 1, detail: 'the recordings are not on the Timeline yet' } : { pending: 0, detail: 'every filmed shot and recording is already on the Timeline' };
};

/** Filmed shots, their recordings and subtitles, in shot order, after what is on the Timeline (the same as "Assemble rough cut"). */
export const assembleRoughCutForRun = async (deps: FinishDeps): Promise<{ detail: string; problem?: string }> => {
  const context = deps.context;
  if (!context) return { detail: 'not started', problem: 'The Timeline is not available here, so the rough cut cannot be assembled.' };
  // The clips are already there (an earlier rough cut), but the narration was recorded afterwards: only the recordings are placed, each at the start of its shot.
  {
    const filmed = deps.shots.filter((shot) => shot.videoUrl);
    const spans = shotSpans(context.getState(), filmed);
    if (filmed.length > 0 && filmed.every((shot) => spans.has(shot.shot))) {
      const state = context.getState();
      const placed = unplacedRecordings(deps)
        .filter((shot) => spans.has(shot.shot))
        .map((shot) => ({ media: state.mediaItems.find((item) => item.url === shot.voiceoverUrl), start: spans.get(shot.shot)!.start, kind: 'voice' as const }))
        .filter((entry): entry is { media: MediaItem; start: number; kind: 'voice' } => Boolean(entry.media));
      const result = placeSounds(context, placed);
      return { detail: `${result.placed} narration recording${result.placed === 1 ? '' : 's'} placed on the Timeline, each at the start of its shot` };
    }
  }
  const { applyRoughCut, describeResult, makeTransparentTextMedia, musicMixOptions, planRoughCut, shotClipMedia, timelineEnd, withMeasuredDurations } = await import('./roughCut.ts');
  const state = context.getState();
  const byUrl = (url?: string | null) => (url ? state.mediaItems.find((item) => item.url === url) || null : null);
  const ordered = screenOrder(deps.shots);
  const pieces = ordered
    .map((shot) => ({ label: `Shot ${shot.shot}`, text: String(shot.voiceoverText || '').trim(), video: byUrl(shot.videoUrl) || shotClipMedia(shot, deps.clipSourceUrl?.(shot)), voice: byUrl(shot.voiceoverUrl) }))
    .filter((piece) => piece.video || piece.voice);
  if (!pieces.length) return { detail: 'no shot has a filmed clip or a recording yet' };
  const narrationUrls = new Set(deps.shots.map((shot) => shot.voiceoverUrl).filter(Boolean));
  const music = state.mediaItems.filter((item) => item.type === 'audio' && !narrationUrls.has(item.url) && !/narrator|voiceover/i.test(item.name || ''));
  const musicItem = music.find((item) => /music|soundtrack|score/i.test(item.name || '')) || music[0];
  const withMusic = deps.shots.some((shot) => shot.musicCue?.trim()) && Boolean(musicItem);
  const options = { clips: true, voice: true, subtitles: true, crossFade: 0.5, ...(withMusic && musicItem ? { music: musicItem, ...musicMixOptions(deps.storyBible.musicMix) } : {}) };
  const { getVideoDuration } = await import('../utils/helpers');
  const measured = await withMeasuredDurations(pieces, (url) => getVideoDuration(url));
  const plan = planRoughCut(measured, options, timelineEnd(context.getState().timelineClips));
  const result = applyRoughCut(context, plan, options, makeTransparentTextMedia);
  return { detail: `${describeResult(result)}${result.warnings.length ? ` (${result.warnings.slice(0, 2).join('; ')})` : ''}` };
};

// ---------------------------------------------------------------------------------------------------------------------------------
// The final video: the Export page's own render queue, with the settings and destination the person has set there (the "Media" file
// destination by default). The page does the rendering, so the run opens it and waits for the job to finish.

export const FINAL_RENDER_POLL_MS = 2000;
/** The key the Export page keeps the project its settings were last used with under. */
const EXPORT_PROJECT_KEY = 'avpe.exportPage.project.v1';
/** A render that has not finished after this long is reported as a problem instead of waited for for ever. */
export const FINAL_RENDER_TIMEOUT_MS = 60 * 60 * 1000;

const timelineLength = (context: StudioToolContext): number => context.getState().timelineClips.reduce((max, clip) => Math.max(max, Number(clip.end) || 0), 0);
const timelineLabel = (context: StudioToolContext): string => {
  const path = context.getState().projectPath;
  const base = path ? path.replace(/[/\\]+$/, '').split(/[/\\]/).pop() : '';
  return base || 'Sequence';
};

/**
 * A finished render covers the timeline when it is as long as the saved timeline, or longer by what the series adds around an episode (its recap,
 * intro and end card, never more than two minutes). A shorter one, or a much longer one, does not (APP-1152).
 */
export const RENDER_EXTRA_SECONDS = 120;
export const isRenderOfLength = (duration: number | undefined, length: number): boolean =>
  typeof duration === 'number' && duration >= length - 0.5 && duration <= length + RENDER_EXTRA_SECONDS;

/** Pending until a finished Media render of this timeline (same name, same length) is in the queue. */
type ExportJob = ReturnType<typeof getExportState>['queue'][number];

export const finalRenderStatus = (deps: FinishDeps): FinishAnswer => {
  const context = deps.context;
  if (!context) return { pending: 0, problem: 'The Timeline is not available here, so the final video cannot be rendered.' };
  const length = timelineLength(context);
  if (length <= 0) return { pending: 0, detail: 'the Timeline is empty, so there is nothing to render' };
  const name = timelineLabel(context);
  const folder = String(context.getState().projectPath || '').replace(/[\\/]+$/, '').replace(/\\/g, '/').toLowerCase();
  // Same timeline name and length is not enough: another project can have the same folder name. When the project has a folder, the file must be inside it.
  const inside = (job: ExportJob) => !folder || String(job.outputPath || '').replace(/\\/g, '/').toLowerCase().startsWith(`${folder}/`);
  const done = getExportState().queue.some((job) => job.kind === 'media' && job.status === 'done' && job.timelineName === name && inside(job) && isRenderOfLength(job.range?.duration, length));
  return done ? { pending: 0, detail: 'this timeline was already rendered' } : { pending: 1 };
};

/** Adds a Media job to the Export queue, has the Export page render it, and waits for it to finish. A failed or cancelled render is a problem. */
export const renderFinalForRun = async (
  deps: FinishDeps,
  options: { cancelled?: () => boolean; wait?: (ms: number) => Promise<void>; timeoutMs?: number; /** How long the Export page has to answer the request to add the job (tests shorten it). */ pageTimeoutMs?: number } = {},
): Promise<{ detail: string; problem?: string }> => {
  const context = deps.context;
  if (!context) return { detail: 'not started', problem: 'The Timeline is not available here, so the final video cannot be rendered.' };
  const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  // The Export page names the file and sets the range for a project when it is opened, but the run can make the video before the page was ever
  // open for this project: then the page still holds the name of the project it was last used with (APP-1151).
  const projectPath = String(context.getState().projectPath || '');
  let lastProject: string | null = null;
  try { lastProject = globalThis.localStorage?.getItem(EXPORT_PROJECT_KEY) ?? null; } catch { /* no storage */ }
  if (projectPath && projectChanged(lastProject, projectPath)) {
    dispatchExportCommand('export.settings.patch', { section: 'root', patch: projectStartPatch(deps.storyBible.title, timelineLabel(context)) });
    dispatchExportCommand('export.range.set', { mode: 'full', inPoint: null, outPoint: null });
    try { globalThis.localStorage?.setItem(EXPORT_PROJECT_KEY, projectPath); } catch { /* no storage */ }
  }
  // The target chosen on Project Setup sets the picture size of the render; the other Export settings stay as they are.
  const size = exportTargetSize(deps.exportTarget);
  if (size) dispatchExportCommand('export.settings.patch', { section: 'video', patch: { width: size.width, height: size.height } });
  const before = new Set(getExportState().queue.map((job) => job.id));
  // The Export page adds the job with its own clips and length, which include the series intro and end card; the run's saved timeline does not (APP-1152).
  // If the page cannot be opened or does not answer, the job is added here, as long as the saved timeline with the intro and end card around it.
  try {
    await invokeLiveCommand('export.queue.add', { kinds: ['media'] }, { openWorkspace: () => context.actions.setActiveWorkspace('EXPORT'), workspace: 'EXPORT', timeoutMs: options.pageTimeoutMs });
  } catch { /* fall back below */ }
  if (!getExportState().queue.some((entry) => !before.has(entry.id))) {
    const length = await exportLength(deps.storyBible.seriesEpisode, context.getState().timelineClips, context.getState().mediaItems);
    dispatchExportCommand('export.queue.add', { kinds: ['media'] }, { timelineDuration: length, stillTime: context.getState().playheadPosition, timelineName: timelineLabel(context) });
  }
  const job = getExportState().queue.find((entry) => !before.has(entry.id));
  if (!job) return { detail: 'not started', problem: 'The Export page has no file destination switched on. Switch on Media on the Export page, then press Resume.' };
  await invokeLiveCommand('export.queue.renderJob', { jobId: job.id }, { openWorkspace: () => context.actions.setActiveWorkspace('EXPORT'), workspace: 'EXPORT' });
  const limit = Date.now() + (options.timeoutMs ?? FINAL_RENDER_TIMEOUT_MS);
  for (;;) {
    const now: ExportJob | undefined = getExportState().queue.find((entry) => entry.id === job.id);
    if (!now) return { detail: 'the render job was removed', problem: 'The render job was removed from the Export queue before it finished.' };
    if (now.status === 'done') return { detail: `rendered ${now.outputPath || now.fileName}` };
    if (now.status === 'error') return { detail: 'the render failed', problem: `The final render failed: ${now.detail || 'no reason was given'}. Fix it on the Export page, then press Resume.` };
    if (now.status === 'cancelled') return { detail: 'the render was cancelled', problem: 'The final render was cancelled. Press Resume to render it again.' };
    if (options.cancelled?.()) return { detail: 'stopped' };
    if (Date.now() > limit) return { detail: 'the render is taking too long', problem: 'The final render has not finished after an hour. Check the Export page, then press Resume.' };
    await wait(FINAL_RENDER_POLL_MS);
  }
};

