// Promo templates (APP-156, slice B2): what a template file must look like. A template is a JSON file in src/promo/templates/; this checks one and says,
// for every mistake, where it is ("scenes[1].layers[0].x") and what is wrong, so a person adding a template without code can fix it in one go.
import type { PromoAspect, PromoCategory, PromoFieldKind, PromoTemplate } from './promoTypes.ts';
import { PROMO_EASES, PROMO_MOVES } from './promoMotion.ts';
import { captionEdgePercent, MIN_CAPTION_EDGE_PERCENT } from './promoCaptions.ts';

const CAPTION_POSITIONS = ['top', 'middle', 'bottom'];

export const PROMO_CATEGORIES: PromoCategory[] = ['agency', 'business', 'ecommerce', 'apps', 'personal', 'saas'];
export const PROMO_ASPECTS: PromoAspect[] = ['9:16', '16:9'];
export const PROMO_FIELD_KINDS: PromoFieldKind[] = ['text', 'longtext', 'color', 'image', 'price', 'list'];
const WEIGHTS = [400, 600, 700, 800];
const ALIGNS = ['left', 'center', 'right'];
const VALIGNS = ['top', 'middle', 'bottom'];

/** The longest a promo can be; the plan's longest example is 44 s. */
export const PROMO_MAX_SECONDS = 90;
/** The longest motion graphic or collage explainer. */
export const MOTION_MAX_SECONDS = 300;

export type PromoProblem = { path: string; message: string };

const FIELD_REF = /\{\{\s*([A-Za-z0-9_-]+)\s*\}\}/g;
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** A colour a template may hold: #rgb, #rrggbb or #rrggbbaa. Names and functions are not accepted, so a colour is the same in every renderer. */
export const isColour = (value: unknown): value is string => typeof value === 'string' && HEX.test(value.trim());

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const refsIn = (text: string): string[] => Array.from(text.matchAll(FIELD_REF), (match) => match[1]);

type Check = { problems: PromoProblem[]; fields: Map<string, PromoFieldKind> };

const add = (check: Check, path: string, message: string) => { check.problems.push({ path, message }); };

/** A colour is a literal colour, or one {{field}} that is a colour field. */
const checkColourValue = (check: Check, path: string, value: unknown) => {
  if (typeof value !== 'string' || !value.trim()) return add(check, path, 'needs a colour such as #1B2430, or {{field}} of a colour field');
  const refs = refsIn(value);
  if (refs.length === 0) { if (!isColour(value)) add(check, path, `"${value}" is not a colour; write it as #rgb, #rrggbb or #rrggbbaa`); return; }
  if (refs.length > 1 || value.trim().replace(FIELD_REF, '') !== '') return add(check, path, 'a colour is one colour or one {{field}}, not a mix');
  const kind = check.fields.get(refs[0]);
  if (!kind) add(check, path, `uses {{${refs[0]}}} but the template has no field "${refs[0]}"`);
  else if (kind !== 'color') add(check, path, `uses {{${refs[0]}}}, which is a ${kind} field, not a colour field`);
};

const checkNumber = (check: Check, path: string, value: unknown, min: number, max: number, what: string, minExclusive = false) => {
  if (!isNumber(value)) return add(check, path, `${what} must be a number`);
  if (minExclusive ? value <= min : value < min) add(check, path, `${what} must be ${minExclusive ? 'more than' : 'at least'} ${min}`);
  else if (value > max) add(check, path, `${what} must be at most ${max}`);
};

const checkAnimation = (check: Check, path: string, value: unknown, sceneLength: number) => {
  if (value === undefined) return;
  if (!isObject(value) || value.type !== 'fade') return add(check, path, 'the only animation so far is {"type":"fade","enter":seconds,"exit":seconds}');
  for (const key of ['enter', 'exit'] as const) {
    if (value[key] === undefined) continue;
    if (!isNumber(value[key]) || (value[key] as number) < 0) add(check, `${path}.${key}`, `${key} must be a number of seconds, 0 or more`);
    else if ((value[key] as number) > sceneLength) add(check, `${path}.${key}`, `${key} is longer than the scene (${sceneLength} s)`);
  }
};

const LAYER_KINDS = ['text', 'shape', 'image', 'counter', 'chart'];
const checkOneOf = (check: Check, path: string, value: unknown, allowed: readonly string[], what: string) => {
  if (value !== undefined && !allowed.includes(value as string)) add(check, path, `${what} must be one of ${allowed.join(', ')}`);
};

/** The parts that move a layer: when it is on, how it comes and goes, key frames, masks and paper. */
const checkMotion = (check: Check, path: string, layer: Record<string, unknown>, sceneLength: number) => {
  for (const key of ['id', 'name'] as const) if (layer[key] !== undefined && (typeof layer[key] !== 'string' || (layer[key] as string).length > 60)) add(check, `${path}.${key}`, `${key} must be text of at most 60 characters`);
  for (const key of ['start', 'end'] as const) if (layer[key] !== undefined) checkNumber(check, `${path}.${key}`, layer[key], 0, Number.isFinite(sceneLength) ? sceneLength + 0.001 : 600, `${key} (seconds from the start of the scene)`);
  if (isNumber(layer.end) && layer.end <= (isNumber(layer.start) ? layer.start : 0)) add(check, `${path}.end`, 'end must be after start');
  if (layer.rotate !== undefined) checkNumber(check, `${path}.rotate`, layer.rotate, -360, 360, 'rotate');
  for (const key of ['enter', 'exit'] as const) {
    const move = layer[key];
    if (move === undefined) continue;
    if (!isObject(move)) { add(check, `${path}.${key}`, `${key} must be an object such as {"move":"slide-up","seconds":0.5}`); continue; }
    if (!PROMO_MOVES.includes(move.move as never)) add(check, `${path}.${key}.move`, `move must be one of ${PROMO_MOVES.join(', ')}`);
    checkNumber(check, `${path}.${key}.seconds`, move.seconds, 0, 10, 'seconds');
    checkOneOf(check, `${path}.${key}.ease`, move.ease, PROMO_EASES, 'ease');
  }
  if (layer.keys !== undefined) {
    if (!Array.isArray(layer.keys) || layer.keys.length > 40) add(check, `${path}.keys`, 'keys must be a list of at most 40 key frames');
    else layer.keys.forEach((key, i) => {
      const at = `${path}.keys[${i}]`;
      if (!isObject(key)) return add(check, at, 'a key frame must be an object');
      checkNumber(check, `${at}.at`, key.at, -600, 600, 'at');
      for (const [name, min, max] of [['x', -200, 200], ['y', -200, 200], ['scale', 0, 10], ['rotate', -3600, 3600], ['alpha', 0, 1]] as const) if (key[name] !== undefined) checkNumber(check, `${at}.${name}`, key[name], min, max, name);
      checkOneOf(check, `${at}.ease`, key.ease, PROMO_EASES, 'ease');
    });
  }
  if (layer.mask !== undefined) {
    const mask = layer.mask;
    if (!isObject(mask)) add(check, `${path}.mask`, 'mask must be an object');
    else {
      checkOneOf(check, `${path}.mask.shape`, mask.shape, ['box', 'circle'], 'shape');
      if (mask.reveal !== undefined) {
        if (!isObject(mask.reveal)) add(check, `${path}.mask.reveal`, 'reveal must be an object');
        else {
          if (!['left', 'right', 'top', 'bottom', 'middle'].includes(mask.reveal.from as string)) add(check, `${path}.mask.reveal.from`, 'from must be one of left, right, top, bottom, middle');
          checkNumber(check, `${path}.mask.reveal.seconds`, mask.reveal.seconds, 0, 10, 'seconds');
          if (mask.reveal.delay !== undefined) checkNumber(check, `${path}.mask.reveal.delay`, mask.reveal.delay, 0, 60, 'delay');
          checkOneOf(check, `${path}.mask.reveal.ease`, mask.reveal.ease, PROMO_EASES, 'ease');
        }
      }
    }
  }
  if (layer.paper !== undefined) {
    const paper = layer.paper;
    if (!isObject(paper)) add(check, `${path}.paper`, 'paper must be an object');
    else {
      if (!['cut', 'torn', 'cutout'].includes(paper.edge as string)) add(check, `${path}.paper.edge`, 'edge must be one of cut, torn, cutout');
      if (paper.color !== undefined) checkColourValue(check, `${path}.paper.color`, paper.color);
      if (paper.border !== undefined) checkNumber(check, `${path}.paper.border`, paper.border, 0, 10, 'border');
      if (paper.seed !== undefined) checkNumber(check, `${path}.paper.seed`, paper.seed, 0, 1e9, 'seed');
      if (paper.shadow !== undefined && typeof paper.shadow !== 'boolean') add(check, `${path}.paper.shadow`, 'shadow must be true or false');
    }
  }
};

const checkWriting = (check: Check, path: string, layer: Record<string, unknown>) => {
  for (const key of ['prefix', 'suffix'] as const) if (layer[key] !== undefined && (typeof layer[key] !== 'string' || (layer[key] as string).length > 20)) add(check, `${path}.${key}`, `${key} must be text of at most 20 characters`);
  checkOneOf(check, `${path}.grouping`, layer.grouping, ['western', 'indian', 'none'], 'grouping');
  checkOneOf(check, `${path}.ease`, layer.ease, PROMO_EASES, 'ease');
  if (layer.seconds !== undefined) checkNumber(check, `${path}.seconds`, layer.seconds, 0, 60, 'seconds');
};

const checkLayer = (check: Check, path: string, layer: unknown, sceneLength: number) => {
  if (!isObject(layer)) return add(check, path, 'a layer must be an object');
  if (!LAYER_KINDS.includes(layer.kind as string)) return add(check, `${path}.kind`, `kind must be one of ${LAYER_KINDS.join(', ')}`);
  for (const key of ['x', 'y'] as const) checkNumber(check, `${path}.${key}`, layer[key], 0, 100, `${key} (percent of the picture)`);
  for (const key of ['w', 'h'] as const) checkNumber(check, `${path}.${key}`, layer[key], 0, 100, `${key} (percent of the picture)`, true);
  if (isNumber(layer.x) && isNumber(layer.w) && layer.x + layer.w > 100.001) add(check, `${path}.w`, 'the layer runs past the right edge (x + w is more than 100)');
  if (isNumber(layer.y) && isNumber(layer.h) && layer.y + layer.h > 100.001) add(check, `${path}.h`, 'the layer runs past the bottom edge (y + h is more than 100)');
  checkAnimation(check, `${path}.animation`, layer.animation, sceneLength);
  checkMotion(check, path, layer, sceneLength);
  if (layer.kind === 'image') {
    const refs = typeof layer.src === 'string' ? refsIn(layer.src) : [];
    if (typeof layer.src !== 'string' || refs.length !== 1 || layer.src.trim().replace(FIELD_REF, '') !== '') add(check, `${path}.src`, 'src must be one {{field}} of an image field');
    else if (!check.fields.has(refs[0])) add(check, `${path}.src`, `uses {{${refs[0]}}} but the template has no field "${refs[0]}"`);
    else if (check.fields.get(refs[0]) !== 'image') add(check, `${path}.src`, `uses {{${refs[0]}}}, which is a ${check.fields.get(refs[0])} field, not an image field`);
    if (layer.fit !== undefined && layer.fit !== 'cover' && layer.fit !== 'contain') add(check, `${path}.fit`, 'fit must be cover or contain');
    if (layer.radius !== undefined) checkNumber(check, `${path}.radius`, layer.radius, 0, 50, 'radius');
    return;
  }
  checkColourValue(check, `${path}.color`, layer.color);
  if (layer.kind === 'shape') {
    if (layer.radius !== undefined) checkNumber(check, `${path}.radius`, layer.radius, 0, 50, 'radius');
    return;
  }
  if (layer.kind === 'counter') {
    checkWriting(check, path, layer);
    checkNumber(check, `${path}.to`, layer.to, -1e12, 1e12, 'to');
    if (layer.from !== undefined) checkNumber(check, `${path}.from`, layer.from, -1e12, 1e12, 'from');
    if (layer.decimals !== undefined && ![0, 1, 2, 3].includes(layer.decimals as number)) add(check, `${path}.decimals`, 'decimals must be 0, 1, 2 or 3');
  } else if (layer.kind === 'chart') {
    checkWriting(check, path, layer);
    checkOneOf(check, `${path}.chart`, layer.chart ?? '', ['bars', 'line', 'pie'], 'chart');
    if (!Array.isArray(layer.values) || !layer.values.length || layer.values.length > 24 || !layer.values.every(isNumber)) add(check, `${path}.values`, 'values must be a list of 1 to 24 numbers');
    else if (layer.chart === 'pie' && (layer.values.some((value) => value < 0) || !layer.values.some((value) => value > 0))) add(check, `${path}.values`, 'the parts of a pie must be 0 or more, and one of them more than 0');
    if (layer.labels !== undefined && (!Array.isArray(layer.labels) || !layer.labels.every((label) => typeof label === 'string' && label.length <= 60))) add(check, `${path}.labels`, 'labels must be a list of short texts');
    if (layer.colors !== undefined) { if (!Array.isArray(layer.colors)) add(check, `${path}.colors`, 'colors must be a list'); else layer.colors.forEach((colour, i) => checkColourValue(check, `${path}.colors[${i}]`, colour)); }
    if (layer.labelColor !== undefined) checkColourValue(check, `${path}.labelColor`, layer.labelColor);
    if (layer.showValues !== undefined && typeof layer.showValues !== 'boolean') add(check, `${path}.showValues`, 'showValues must be true or false');
    if (layer.size !== undefined) checkNumber(check, `${path}.size`, layer.size, 0, 20, 'size', true);
    return;
  } else if (typeof layer.text !== 'string' || !layer.text.trim()) add(check, `${path}.text`, 'a text layer needs text');
  else {
    for (const id of refsIn(layer.text)) {
      const kind = check.fields.get(id);
      if (!kind) add(check, `${path}.text`, `uses {{${id}}} but the template has no field "${id}"`);
      else if (kind === 'color' || kind === 'image') add(check, `${path}.text`, `uses {{${id}}}, which is a ${kind} field and cannot be written as text`);
    }
  }
  checkNumber(check, `${path}.size`, layer.size, 0, 50, 'size (percent of the shorter side)', true);
  if (layer.weight !== undefined && !WEIGHTS.includes(layer.weight as number)) add(check, `${path}.weight`, `weight must be one of ${WEIGHTS.join(', ')}`);
  if (layer.align !== undefined && !ALIGNS.includes(layer.align as string)) add(check, `${path}.align`, `align must be one of ${ALIGNS.join(', ')}`);
  if (layer.valign !== undefined && !VALIGNS.includes(layer.valign as string)) add(check, `${path}.valign`, `valign must be one of ${VALIGNS.join(', ')}`);
  if (layer.letters !== undefined) {
    const letters = layer.letters;
    if (!isObject(letters)) add(check, `${path}.letters`, 'letters must be an object such as {"by":"letter","each":0.05,"move":"rise"}');
    else {
      if (!['letter', 'word', 'line'].includes(letters.by as string)) add(check, `${path}.letters.by`, 'by must be one of letter, word, line');
      checkNumber(check, `${path}.letters.each`, letters.each, 0, 5, 'each');
      if (!['type', 'rise', 'pop', 'fade'].includes(letters.move as string)) add(check, `${path}.letters.move`, 'move must be one of type, rise, pop, fade');
    }
  }
  if (layer.lineHeight !== undefined) checkNumber(check, `${path}.lineHeight`, layer.lineHeight, 0.8, 3, 'lineHeight');
};

/** `captions` says where burned-in captions go: a position and, for the top or the bottom, how far to move it from the Reel Maker's place. */
const checkCaptions = (check: Check, path: string, value: unknown, aspect: unknown) => {
  if (!isObject(value)) return add(check, path, 'captions must be an object such as { "position": "bottom", "offset": -17 }');
  if (!CAPTION_POSITIONS.includes(value.position as string)) return add(check, `${path}.position`, `position must be one of ${CAPTION_POSITIONS.join(', ')}`);
  if (value.offset === undefined) return;
  if (!isNumber(value.offset)) return add(check, `${path}.offset`, 'offset must be a number: percent of the picture height, more than 0 moves the captions towards the centre');
  if (value.position === 'middle') return add(check, `${path}.offset`, 'a caption in the middle has no edge to move from, so it takes no offset');
  checkNumber(check, `${path}.offset`, value.offset, -20, 40, 'offset');
  if (PROMO_ASPECTS.includes(aspect as PromoAspect)) {
    const edge = captionEdgePercent(aspect as PromoAspect, { position: value.position as 'top' | 'bottom', offset: value.offset });
    if (edge < MIN_CAPTION_EDGE_PERCENT) add(check, `${path}.offset`, `this puts the captions ${edge.toFixed(1)}% from the edge of the picture; keep them at least ${MIN_CAPTION_EDGE_PERCENT}% away`);
  }
};

/** Checks one template. Every mistake is reported, not only the first. `maxSeconds`: motion graphics and explainers may be longer than a promo. */
export const validatePromoTemplate = (data: unknown, maxSeconds = PROMO_MAX_SECONDS): { ok: true; template: PromoTemplate; problems: [] } | { ok: false; problems: PromoProblem[] } => {
  const check: Check = { problems: [], fields: new Map() };
  if (!isObject(data)) return { ok: false, problems: [{ path: '', message: 'a template must be a JSON object' }] };
  if (typeof data.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.id)) add(check, 'id', 'id must be lower-case letters, digits and single dashes, such as product-drop');
  if (typeof data.name !== 'string' || !data.name.trim()) add(check, 'name', 'name is required');
  if (!PROMO_CATEGORIES.includes(data.category as PromoCategory)) add(check, 'category', `category must be one of ${PROMO_CATEGORIES.join(', ')}`);
  if (!PROMO_ASPECTS.includes(data.aspect as PromoAspect)) add(check, 'aspect', `aspect must be one of ${PROMO_ASPECTS.join(', ')}`);
  checkNumber(check, 'durationSec', data.durationSec, 1, maxSeconds, 'durationSec');
  if (data.summary !== undefined && (typeof data.summary !== 'string' || data.summary.length > 140)) add(check, 'summary', 'summary is one line of text, at most 140 characters');
  if (data.stepFps !== undefined) checkNumber(check, 'stepFps', data.stepFps, 2, 30, 'stepFps');
  if (data.grain !== undefined && typeof data.grain !== 'boolean') add(check, 'grain', 'grain must be true or false');
  if (data.captions !== undefined) checkCaptions(check, 'captions', data.captions, data.aspect);

  if (!Array.isArray(data.fields)) add(check, 'fields', 'fields must be a list (it may be empty)');
  else data.fields.forEach((field, i) => {
    const path = `fields[${i}]`;
    if (!isObject(field)) return add(check, path, 'a field must be an object');
    if (typeof field.id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(field.id)) add(check, `${path}.id`, 'id may hold letters, digits, _ and - only');
    else if (check.fields.has(field.id)) add(check, `${path}.id`, `two fields are called "${field.id}"`);
    if (!PROMO_FIELD_KINDS.includes(field.kind as PromoFieldKind)) add(check, `${path}.kind`, `kind must be one of ${PROMO_FIELD_KINDS.join(', ')}`);
    if (typeof field.label !== 'string' || !field.label.trim()) add(check, `${path}.label`, 'label is required: it is what the form shows');
    if (field.example !== undefined && typeof field.example !== 'string') add(check, `${path}.example`, 'example must be text');
    if (field.kind === 'color' && typeof field.example === 'string' && field.example && !isColour(field.example)) add(check, `${path}.example`, `"${field.example}" is not a colour`);
    if (typeof field.id === 'string' && PROMO_FIELD_KINDS.includes(field.kind as PromoFieldKind) && !check.fields.has(field.id)) check.fields.set(field.id, field.kind as PromoFieldKind);
  });

  checkColourValue(check, 'background', data.background);

  const duration = isNumber(data.durationSec) ? data.durationSec : Infinity;
  if (!Array.isArray(data.scenes) || data.scenes.length === 0) add(check, 'scenes', 'a template needs at least one scene');
  else data.scenes.forEach((scene, i) => {
    const path = `scenes[${i}]`;
    if (!isObject(scene)) return add(check, path, 'a scene must be an object');
    const startOk = isNumber(scene.start) && scene.start >= 0;
    const endOk = isNumber(scene.end);
    if (!startOk) add(check, `${path}.start`, 'start must be a number of seconds, 0 or more');
    if (!endOk) add(check, `${path}.end`, 'end must be a number of seconds');
    if (startOk && endOk && (scene.end as number) <= (scene.start as number)) add(check, `${path}.end`, 'end must be after start');
    else if (endOk && (scene.end as number) > duration) add(check, `${path}.end`, `the scene ends after the template does (${data.durationSec} s)`);
    if (scene.background !== undefined) checkColourValue(check, `${path}.background`, scene.background);
    if (!Array.isArray(scene.layers)) return add(check, `${path}.layers`, 'layers must be a list');
    const length = startOk && endOk ? (scene.end as number) - (scene.start as number) : Infinity;
    scene.layers.forEach((layer, k) => checkLayer(check, `${path}.layers[${k}]`, layer, length));
  });

  // The video has to be filled: every moment from 0 to the end belongs to some scene.
  if (check.problems.length === 0) {
    const scenes = (data.scenes as Array<{ start: number; end: number }>).slice().sort((a, b) => a.start - b.start);
    let covered = 0;
    for (const scene of scenes) {
      if (scene.start > covered + 0.001) { add(check, 'scenes', `no scene covers ${covered.toFixed(1)} s to ${scene.start.toFixed(1)} s, so the video would show only the background there`); covered = Math.max(covered, scene.end); continue; }
      covered = Math.max(covered, scene.end);
    }
    if (covered < duration - 0.001) add(check, 'scenes', `no scene covers ${covered.toFixed(1)} s to ${duration.toFixed(1)} s, so the video would show only the background there`);
  }

  if (check.problems.length > 0) return { ok: false, problems: check.problems };
  return { ok: true, template: data as unknown as PromoTemplate, problems: [] };
};
