/** A change in words to one scene (plan 103, ADD-04): the model answers with a list of changes to the scene's data, which is checked, applied and named. */
import { validatePromoTemplate } from '../promo/promoSchema.ts';
import { PROMO_EASES, PROMO_MOVES } from '../promo/promoMotion.ts';
import type { PromoField, PromoLayer } from '../promo/promoTypes.ts';
import { clampSeconds } from './film.ts';
import { readJson } from './plan.ts';

export type SceneData = { seconds: number; background: string; layers: PromoLayer[] };
/** `fixedSeconds`: the voice or the talking video decides how long the scene is. */
export type SceneFrame = { aspect: '16:9' | '9:16'; fields: PromoField[]; fixedSeconds?: boolean };

export const buildChangePrompt = (scene: SceneData, frame: SceneFrame, request: string, problems: string[] = []): string => `You change one scene of a motion graphic. The scene is data; you never write code.
The picture is ${frame.aspect}. Boxes (x, y, w, h) are in percent of the picture, between 0 and 100. Letter sizes are in percent of its shorter side. Times are seconds from the start of the scene. Colours are #RRGGBB.
Kinds of layers: text, shape (a filled box; radius rounds its corners, "mask":{"shape":"circle"} makes it round), image (src is one of: ${frame.fields.map((field) => `{{${field.id}}}`).join(', ') || 'none here'}), counter (to, prefix, suffix, decimals, seconds), chart (chart: bars, line or pie; values, labels, colors, showValues).
Movement: "enter" and "exit" {"move": ${PROMO_MOVES.join(' | ')}, "seconds", "ease"}; "keys" [{"at","x","y","scale","rotate","alpha","ease"}]; "letters" {"by": letter | word | line, "each", "move": type | rise | pop | fade} for text; "mask" {"shape": box | circle, "reveal": {"from": left | right | top | bottom | middle, "seconds"}}. Ease: ${PROMO_EASES.join(', ')}.

The scene now:
${JSON.stringify(scene)}

The user asks: "${request.trim().slice(0, 1000)}"

Change only what is asked and keep all other values. Text must stay readable on what is behind it (contrast 4.5 to 1). Never change a figure or a word unless the user asks for it.
Answer with JSON only:
{"changes": [
 {"layer": "<id>", "set": {"color": "#D4AF37"}},
 {"layer": "<id>", "remove": true},
 {"add": {a whole layer with its own new "id" and "name"}, "before": "<id, or leave out to put it on top>"},
 {"scene": {"background": "#...", "seconds": 5}}
]}
A value of null inside "set" takes that value away. If the scene's data cannot do what is asked, answer {"changes": [], "reason": "one short sentence"}.${problems.length ? `\n\nYour last answer could not be used:\n${problems.map((problem) => `- ${problem}`).join('\n')}` : ''}`;

const NAMES: Record<string, string> = {
  x: 'place', y: 'place', w: 'width', h: 'height', color: 'colour', colors: 'colours', labelColor: 'colour of the labels', background: 'background', text: 'words', size: 'size', weight: 'thickness', align: 'side', valign: 'height in the box', lineHeight: 'space between lines',
  enter: 'way in', exit: 'way out', keys: 'movement', letters: 'letters', mask: 'mask', paper: 'paper', rotate: 'turn', start: 'start', end: 'end', seconds: 'seconds to grow', ease: 'speed curve', values: 'values', labels: 'labels', chart: 'kind of chart', showValues: 'values shown',
  to: 'number', from: 'first number', prefix: 'text before', suffix: 'text after', decimals: 'decimals', grouping: 'digit groups', radius: 'corners', shape: 'shape', fit: 'fit', src: 'picture', name: 'name', animation: 'fade',
};
const say = (value: unknown): string => {
  if (value === undefined || value === null) return 'nothing';
  if (typeof value === 'object' && !Array.isArray(value) && typeof (value as { move?: unknown }).move === 'string') { const move = value as { move: string; seconds?: number }; return `${move.move}${move.seconds !== undefined ? `, ${move.seconds} s` : ''}`; }
  const words = typeof value === 'string' ? value : JSON.stringify(value);
  return words.length > 40 ? `${words.slice(0, 38)}…` : words;
};
export const layerName = (layer: PromoLayer): string => layer.name || layer.id || layer.kind;
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** What is different between two versions of a scene, one short line for each thing. */
export const describeChange = (before: SceneData, after: SceneData): string[] => {
  const lines: string[] = [];
  if (before.background !== after.background) lines.push(`Background: ${before.background} to ${after.background}`);
  if (before.seconds !== after.seconds) lines.push(`Scene: ${before.seconds} s to ${after.seconds} s`);
  const old = new Map(before.layers.map((layer) => [layer.id, layer]));
  const now = new Set(after.layers.map((layer) => layer.id));
  for (const layer of before.layers) if (!now.has(layer.id)) lines.push(`${layerName(layer)}: removed`);
  for (const layer of after.layers) {
    const was = old.get(layer.id);
    if (!was) { lines.push(`${layerName(layer)}: added`); continue; }
    const [a, b] = [was as unknown as Record<string, unknown>, layer as unknown as Record<string, unknown>];
    const done = new Set<string>();
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (same(a[key], b[key])) continue;
      const name = NAMES[key] ?? key;
      if (done.has(name)) continue;
      done.add(name);
      lines.push(name === 'place' || (typeof (b[key] ?? a[key]) === 'object' && !(b[key] as { move?: unknown } | undefined)?.move) ? `${layerName(layer)}: ${name} changed` : `${layerName(layer)}: ${name} ${say(a[key])} to ${say(b[key])}`);
    }
  }
  const order = (layers: PromoLayer[], other: Set<string | undefined>) => layers.map((layer) => layer.id).filter((id) => other.has(id)).join();
  if (order(before.layers, now) !== order(after.layers, new Set(old.keys()))) lines.push('Order of the layers changed');
  return lines;
};

export const sceneFaults = (scene: SceneData, frame: SceneFrame): string[] => {
  const checked = validatePromoTemplate({ id: 'scene', name: 'Scene', category: 'business', aspect: frame.aspect, durationSec: Math.max(1, scene.seconds), background: scene.background, fields: frame.fields, scenes: [{ start: 0, end: Math.max(1, scene.seconds), layers: scene.layers }] });
  return checked.ok ? [] : checked.problems.map((problem) => `${problem.path.replace(/^scenes\[0\]\.?/, '') || 'scene'}: ${problem.message}`);
};

/** Applies the model's list. Throws with the reason when nothing can be done; returns faults when the outcome is not a valid scene. */
export const applyChanges = (scene: SceneData, frame: SceneFrame, reply: string): { scene: SceneData; faults: string[] } => {
  const raw = readJson(reply);
  const changes = Array.isArray(raw.changes) ? raw.changes : [];
  if (!changes.length) throw new Error(typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason.trim().slice(0, 300) : 'The model found nothing to change. Say it in another way.');
  const next: SceneData = structuredClone(scene);
  const faults: string[] = [];
  const at = (id: unknown): number => next.layers.findIndex((layer) => layer.id === id);
  for (const entry of changes) {
    if (!entry || typeof entry !== 'object') continue;
    const change = entry as { layer?: unknown; set?: Record<string, unknown>; remove?: unknown; add?: Record<string, unknown>; before?: unknown; scene?: Record<string, unknown> };
    if (change.scene && typeof change.scene === 'object') {
      if (typeof change.scene.background === 'string') next.background = change.scene.background;
      if (change.scene.seconds !== undefined) { if (frame.fixedSeconds) faults.push('The length of this scene follows its voice and cannot be changed.'); else next.seconds = clampSeconds(Number(change.scene.seconds)); }
    } else if (change.add && typeof change.add === 'object') {
      let id = typeof change.add.id === 'string' && change.add.id.trim() ? change.add.id.trim() : `layer-${next.layers.length + 1}`;
      while (at(id) >= 0) id += '-2';
      const place = at(change.before);
      next.layers.splice(place < 0 ? next.layers.length : place, 0, { ...change.add, id } as unknown as PromoLayer);
    } else {
      const index = at(change.layer);
      if (index < 0) { faults.push(`There is no layer "${String(change.layer)}".`); continue; }
      if (change.remove === true) { next.layers.splice(index, 1); continue; }
      const layer = { ...next.layers[index] } as unknown as Record<string, unknown>;
      for (const [key, value] of Object.entries(change.set ?? {})) { if (key === 'id' || key === 'kind') continue; if (value === null) delete layer[key]; else layer[key] = value; }
      next.layers[index] = layer as unknown as PromoLayer;
    }
  }
  return { scene: next, faults: [...faults, ...sceneFaults(next, frame)] };
};

/** Asks for the change, and once more with the mistakes named when the first answer is not usable. */
export const changeByWords = async (scene: SceneData, frame: SceneFrame, request: string, ask: (prompt: string) => Promise<string>): Promise<{ scene: SceneData; changed: string[] }> => {
  let faults: string[] = [];
  for (let round = 0; round < 2; round += 1) {
    const answer = applyChanges(scene, frame, await ask(buildChangePrompt(scene, frame, request, faults)));
    faults = answer.faults;
    if (faults.length) continue;
    const changed = describeChange(scene, answer.scene);
    if (!changed.length) throw new Error('Nothing in the scene changed. Say it in another way.');
    return { scene: answer.scene, changed };
  }
  throw new Error(`The change could not be used: ${faults.slice(0, 2).join('; ')}. The scene is as it was.`);
};
