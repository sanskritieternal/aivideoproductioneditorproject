/**
 * The video prompt of the Microdrama page (plan 103, IMP-01): it says what the user wrote about the scene, person, place and mood, in the words
 * the chosen model reads best. Weather, tears and other events are never added. Pure.
 */
import { compilePrompt } from '../services/promptCompiler.ts';

export type SceneInput = {
  modelId: string;
  character: string;
  action: string;
  place?: string;
  mood?: string;
  /** Style, light and colours of the chosen kind of story. Empty = nothing is added. */
  look?: { style?: string; lighting?: string; palette?: string } | null;
  focalLength?: string;
};

const PARAMETER = /(?:^|\s)--(?:ar|aspect|v|version|style|quality|q|s|stylize|chaos|c|weird|w|seed|sref|sw|cref|cw|oref|ow|niji|raw|tile|iw|profile|p|no|stop|video|motion|draft|fast|relax|turbo|exp)\b(?:\s+(?!--)[^\s-][^\s]*)?/gi;
/** Takes Midjourney parameters out of a text. A "no" list ends at the next parameter or at the end of the line. */
export const withoutPictureParameters = (text: string): string => String(text || '')
  .replace(/(?:^|\s)--no\s+[^\n]*?(?=\s--|\n|$)/gi, '')
  .replace(PARAMETER, '').replace(/[ \t]{2,}/g, ' ').trim();

const sentence = (text: string): string => { const clean = text.trim().replace(/[\s,;]+$/, ''); return clean ? (/[.!?\u0964\u2026"\u201D]$/u.test(clean) ? clean : `${clean}.`) : ''; };
const framing = (focalLength?: string): string => {
  const mm = Number.parseInt(focalLength || '', 10);
  if (!Number.isFinite(mm)) return '';
  return `${mm >= 70 ? 'Close-up' : mm >= 40 ? 'Medium close-up' : mm >= 24 ? 'Medium shot' : 'Wide shot'}, ${mm}mm lens`;
};

export const buildScenePrompt = (input: SceneInput): string => {
  const clean = (text?: string) => withoutPictureParameters(text || '');
  const action = clean(input.action);
  const character = clean(input.character);
  if (!action && !character) return '';
  const raw = [
    sentence([character, action].filter(Boolean).join(': ')),
    clean(input.place) ? sentence(`Place: ${clean(input.place)}`) : '',
    clean(input.mood) ? sentence(`Mood: ${clean(input.mood)}`) : '',
    sentence(framing(input.focalLength)),
    input.look?.lighting ? sentence(`Lighting: ${input.look.lighting}`) : '',
    [input.look?.style && `Style: ${input.look.style}`, input.look?.palette && `colours: ${input.look.palette}`].filter(Boolean).map((part) => sentence(String(part))).join(' '),
  ].filter(Boolean).join(' ');
  return compilePrompt({ modelId: input.modelId, brief: raw, structure: false, ctx: { kind: 'video', aspectRatio: '9:16' } }).prompt;
};
