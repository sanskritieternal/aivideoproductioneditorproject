/** The Microdrama page's three parts and the project script (plan 103, FIX-06). Pure. */
import type { ScriptRevision, StoryBible } from '../types';

export type MicrodramaParts = { hook: string; escalation: string; freeze: string };
export const EMPTY_PARTS: MicrodramaParts = { hook: '', escalation: '', freeze: '' };

const HEADS = ['=== PHASE 1: THE HOOK (0-15s) ===', '=== PHASE 2: THE ESCALATION (15-60s) ===', '=== PHASE 3: THE FREEZE (60-90s) ==='];

export const hasText = (parts: MicrodramaParts): boolean => Boolean(parts.hook.trim() || parts.escalation.trim() || parts.freeze.trim());
export const partsToScript = (parts: MicrodramaParts): string => [parts.hook, parts.escalation, parts.freeze].map((text, index) => `${HEADS[index]}\n${text}`).join('\n\n');

/** The parts of a script this page wrote. Null for any other script: it is never cut into pieces by length. */
export const scriptToParts = (script: string): MicrodramaParts | null => {
  const text = (script || '').replace(/\r\n/g, '\n');
  const at = HEADS.map((head) => text.indexOf(head));
  if (at[0] < 0 || text.slice(0, at[0]).trim() || at[1] < at[0] || at[2] < at[1]) return null;
  const part = (index: number) => text.slice(at[index] + HEADS[index].length, at[index + 1]).trim();
  return { hook: part(0), escalation: part(1), freeze: part(2) };
};

/** What the page shows: its own saved parts, else the parts of a script it wrote before 4.0.3, else nothing. */
export const pageParts = (bible: Pick<StoryBible, 'script' | 'microdrama'>): MicrodramaParts => bible.microdrama ?? scriptToParts(bible.script) ?? EMPTY_PARTS;

const plain = (text: string) => (text || '').replace(/\r\n/g, '\n').trim();
/** The project has a script that would be lost from view: ask first. */
export const replacesOtherScript = (script: string, parts: MicrodramaParts): boolean => Boolean(plain(script)) && plain(script) !== plain(partsToScript(parts));

/** Puts the parts in as the project script. The script that was there is kept as a version. */
export const putAsProjectScript = (bible: StoryBible, parts: MicrodramaParts, now: Date = new Date()): StoryBible => {
  const next: StoryBible = { ...bible, microdrama: parts, script: partsToScript(parts), projectType: 'micro-drama' };
  if (!replacesOtherScript(bible.script, parts)) return next;
  const revisions = bible.scriptRevisions ?? [];
  if (revisions.some((revision) => plain(revision.script) === plain(bible.script))) return next;
  const kept: ScriptRevision = { id: `rev-${now.getTime()}-microdrama`, label: 'Before Microdrama', createdAt: now.toISOString(), script: bible.script };
  return { ...next, scriptRevisions: [...revisions, kept] };
};

export const wordCount = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;
