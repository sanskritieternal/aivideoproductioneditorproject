/**
 * What an AI model changed about a person in a clip, and who agreed to it (plan 103, ADD-11). Lip sync and character swap ask one question
 * before they run; the answer is saved on the new clip and is written into the exported file. Pure code, so it runs under node's test runner.
 */
import type { AiChangeKind, AiChangeRecord, MediaItem, TimelineClip } from '../types';

export type LikenessAnswer = 'own' | 'agreed' | 'synthetic' | 'not-agreed';

export const LIKENESS_ANSWERS: Array<{ id: LikenessAnswer; label: string; detail: string }> = [
  { id: 'own', label: 'It is me', detail: 'I am the person in the video.' },
  { id: 'agreed', label: 'The person agreed to this', detail: 'They know how their picture will be changed, and said yes. Write their name below.' },
  { id: 'synthetic', label: 'It is an AI-made or drawn character', detail: 'No real person is shown, and it is not made to look like one.' },
  { id: 'not-agreed', label: 'They have not agreed, or I am not sure', detail: 'Then the video must not be changed.' },
];

export type LikenessConsent = NonNullable<AiChangeRecord['consent']>;
export type LikenessCheck = { ok: boolean; consent?: LikenessConsent; message?: string };

/** Nothing is sent to a model until this says ok. */
export const checkLikeness = (answer: LikenessAnswer | '' | null | undefined, person: string, now: string = new Date().toISOString()): LikenessCheck => {
  if (!answer) return { ok: false, message: 'Say who is in the video first.' };
  if (answer === 'not-agreed') return { ok: false, message: 'A real person is only changed with their agreement. Ask them first, or use a different clip.' };
  const name = String(person || '').trim().replace(/\s+/g, ' ');
  if (answer === 'agreed' && name.length < 2) return { ok: false, message: 'Write the name of the person who agreed.' };
  return { ok: true, consent: { basis: answer, ...(answer === 'agreed' ? { person: name.slice(0, 80) } : {}), at: now } };
};

const KIND_TEXT: Record<AiChangeKind, string> = { 'lip-sync': 'mouth movement', 'character-swap': 'person', 'ad-presenter': 'presenter', 'moment-edit': 'part of the picture' };
export const AI_LABEL_TEXT = 'AI-generated content';

/** The clips of a timeline (or of the part that is exported) that carry an AI change. Disabled clips are not in the film. */
export const aiChangesInFilm = (clips: TimelineClip[], media: MediaItem[], range?: { start: number; end: number | null } | null): AiChangeRecord[] => {
  const byId = new Map(media.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const found: AiChangeRecord[] = [];
  for (const clip of clips) {
    if (clip.disabled) continue;
    if (range && (clip.end <= range.start || (range.end !== null && clip.start >= range.end))) continue;
    const record = byId.get(clip.mediaId)?.aiChange;
    if (!record || seen.has(clip.mediaId)) continue;
    seen.add(clip.mediaId);
    found.push(record);
  }
  return found;
};

/**
 * One line for the file's comment field. It never holds the name of the person who agreed: the file is made to be shared, and the name stays
 * in the project.
 */
export const aiChangeComment = (changes: AiChangeRecord[]): string => {
  if (!changes.length) return '';
  const kinds = [...new Set(changes.map((change) => KIND_TEXT[change.kind]))].join(' and ');
  const models = [...new Set(changes.map((change) => change.model).filter(Boolean))].join(', ');
  return `${AI_LABEL_TEXT}: ${kinds} ${changes.some((change) => change.kind === 'ad-presenter') ? 'made or ' : ''}changed by AI${models ? ` (${models})` : ''} in ${changes.length} clip${changes.length === 1 ? '' : 's'}.`;
};

/** The file's comment: what the user wrote, then what AI changed. */
export const withAiComment = (comment: string, changes: AiChangeRecord[]): string => [comment.trim(), aiChangeComment(changes)].filter(Boolean).join(' ');

/** The label is on when the film has such a clip, unless the user turned it off; a user who wants it on every film can turn it on. */
export const aiLabelIsOn = (choice: 'auto' | 'on' | 'off' | undefined, changes: AiChangeRecord[]): boolean => (choice === 'on' ? true : choice === 'off' ? false : changes.length > 0);
