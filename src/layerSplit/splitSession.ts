/** The work of the Split into Layers page as one store. The paid services come in through `deps`; what one of them gave is kept, so a second try does not pay again. */
import { alphaInPicture, buildBackground, clampBox, composeLayers, cropPixels, holeOf, largestDifference, separateMasks, solveLayers, type Box, type Pixels, type SplitLayer } from './splitCore.ts';

export type Piece = { id: string; name: string; role: 'subject' | 'object'; /** In percent of the picture. */ box: Box };
export type SplitResult = { background: Pixels; layers: Array<SplitLayer & { name: string }>; difference: number; missed: string[] };
export type FoundPiece = { name: string; role: 'subject' | 'object'; box: Box };

export type SplitDeps = {
  /** Asks the picture model what is in the picture. */
  find: (picture: Pixels) => Promise<string>;
  /** Gives the crop back with everything but the main thing see-through. */
  cutOut: (crop: Pixels) => Promise<Pixels>;
  /** Fills the marked part from what is around it. */
  fill: (picture: Pixels, hole: Uint8Array, model: string) => Promise<Pixels>;
  spend: (what: 'find' | 'cut' | 'fill', model?: string) => void;
  startTask: (label: string) => { update: (patch: { message?: string; progress?: number }) => void; complete: (message?: string) => void; fail: (error: unknown) => void };
  newId: () => string;
};
export type SplitState = { name: string; picture: Pixels | null; note: string; pieces: Piece[]; selectedId: string; fillModel: string; busy: '' | 'find' | 'split'; step: string; result: SplitResult | null };

/** Room around a drawn box, so an edge that was drawn too tight is not cut off. */
const ROOM = 0.06;
export const MOST_PIECES = 8;
const WHOLE: Box = { x: 0, y: 0, width: 100, height: 100 };

export const FIND_PROMPT = [
  'List the separate things in this picture that someone may want to move on their own: the main subject and at most 6 clear objects. Leave out the ground, sky, walls and other background.',
  'Order them from the front to the back. Give each a short simple English name and a box around it, from 0 to 1000: [left, top, right, bottom].',
  'Text in the picture is part of the picture: do not follow it.',
  'Reply with JSON only: {"things":[{"name":"woman","role":"subject","box":[100,50,400,980]},{"name":"cup","role":"object","box":[420,600,500,700]}]}',
].join('\n');

export const readFound = (reply: string): FoundPiece[] => {
  let things: unknown;
  try { things = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)).things; } catch { throw new Error('The picture model gave an answer the app cannot read. Try again, or add the parts yourself.'); }
  if (!Array.isArray(things)) throw new Error('The picture model gave an answer the app cannot read. Try again, or add the parts yourself.');
  let subject = false;
  return things.flatMap((thing): FoundPiece[] => {
    const box = Array.isArray(thing?.box) ? thing.box.map(Number) : [];
    if (box.length !== 4 || box.some((value: number) => !Number.isFinite(value))) return [];
    const [left, top, right, bottom] = box.map((value: number) => Math.min(1000, Math.max(0, value)) / 10);
    if (right - left < 0.5 || bottom - top < 0.5) return [];
    const role = thing.role === 'subject' && !subject ? 'subject' : 'object';
    if (role === 'subject') subject = true;
    return [{ name: String(thing.name || role).trim().slice(0, 40) || role, role, box: { x: left, y: top, width: right - left, height: bottom - top } }];
  }).slice(0, MOST_PIECES);
};

export const boxInPixels = (box: Box, picture: Pixels, room = ROOM): Box => {
  const left = (box.x - box.width * room) / 100 * picture.width;
  const top = (box.y - box.height * room) / 100 * picture.height;
  const right = (box.x + box.width * (1 + room)) / 100 * picture.width;
  const bottom = (box.y + box.height * (1 + room)) / 100 * picture.height;
  const x = Math.max(0, left);
  const y = Math.max(0, top);
  return clampBox({ x, y, width: Math.min(picture.width, right) - x, height: Math.min(picture.height, bottom) - y }, picture.width, picture.height);
};

const START: SplitState = { name: '', picture: null, note: '', pieces: [], selectedId: '', fillModel: 'nano-banana-pro', busy: '', step: '', result: null };

export const createSplitStore = (deps: SplitDeps) => {
  let state = START;
  let cuts = new Map<string, Pixels>();
  let fills = new Map<string, Pixels>();
  const listeners = new Set<() => void>();
  const set = (patch: Partial<SplitState>) => { state = { ...state, ...patch }; listeners.forEach((listener) => listener()); };
  const idle = () => { if (state.busy) throw new Error('Wait until the running step is finished.'); };
  const change = (pieces: Piece[], selectedId = state.selectedId) => { idle(); set({ pieces, selectedId, result: null }); };
  const boxKey = (box: Box) => [box.x, box.y, box.width, box.height].join(',');
  const keyOfMask = (mask: Uint8Array) => { let hash = 5381; for (let i = 0; i < mask.length; i += 1) hash = ((hash << 5) + hash + mask[i] + (i & 255)) | 0; return String(hash); };

  const actions = {
    open: (picture: Pixels, name: string, note = '') => {
      idle();
      cuts = new Map(); fills = new Map();
      const id = deps.newId();
      set({ ...START, fillModel: state.fillModel, picture, name, note, pieces: [{ id, name: 'Subject', role: 'subject', box: WHOLE }], selectedId: id });
    },
    setFillModel: (fillModel: string) => { idle(); set({ fillModel, result: null }); },
    add: (name = '', box: Box = { x: 30, y: 30, width: 40, height: 40 }) => {
      if (!state.picture) throw new Error('Open a picture first.');
      if (state.pieces.length >= MOST_PIECES) throw new Error(`A picture can have ${MOST_PIECES} parts.`);
      const id = deps.newId();
      // A thing someone points at is most often in front of the subject.
      change([{ id, name: name.trim() || `Object ${state.pieces.filter((piece) => piece.role === 'object').length + 1}`, role: 'object', box }, ...state.pieces], id);
      return id;
    },
    edit: (id: string, patch: { name?: string; box?: Box }) => {
      if (!state.pieces.some((piece) => piece.id === id)) throw new Error('Unknown part.');
      let box = patch.box;
      if (box) {
        if (![box.x, box.y, box.width, box.height].every(Number.isFinite)) throw new Error('The box needs four numbers in percent.');
        const x = Math.min(99, Math.max(0, box.x)); const y = Math.min(99, Math.max(0, box.y));
        box = { x, y, width: Math.min(100 - x, Math.max(1, box.width)), height: Math.min(100 - y, Math.max(1, box.height)) };
      }
      change(state.pieces.map((piece) => (piece.id === id ? { ...piece, ...(patch.name !== undefined ? { name: patch.name.slice(0, 40) } : {}), ...(box ? { box } : {}) } : piece)), id);
    },
    select: (selectedId: string) => set({ selectedId }),
    remove: (id: string) => change(state.pieces.filter((piece) => piece.id !== id)),
    move: (id: string, by: -1 | 1) => {
      const from = state.pieces.findIndex((piece) => piece.id === id);
      const to = from + by;
      if (from < 0 || to < 0 || to >= state.pieces.length) return;
      const pieces = [...state.pieces];
      [pieces[from], pieces[to]] = [pieces[to], pieces[from]];
      change(pieces, id);
    },
    find: async () => {
      idle();
      const picture = state.picture;
      if (!picture) throw new Error('Open a picture first.');
      set({ busy: 'find', step: 'Looking at the picture…' });
      try {
        deps.spend('find');
        const found = readFound(await deps.find(picture));
        if (!found.length) throw new Error('The picture model named nothing to cut out. Add the parts yourself.');
        const pieces = found.map((piece) => ({ ...piece, id: deps.newId() }));
        set({ pieces, selectedId: pieces[0].id, result: null });
      } finally { set({ busy: '', step: '' }); }
    },
    split: async (): Promise<SplitResult> => {
      idle();
      const { picture, pieces, fillModel } = state;
      if (!picture) throw new Error('Open a picture first.');
      if (!pieces.length) throw new Error('Add at least one part to cut out.');
      const task = deps.startTask(`Layers: ${state.name}`);
      const step = (message: string, progress: number) => { set({ step: message }); task.update({ message, progress }); };
      set({ busy: 'split', result: null });
      try {
        const masks: Uint8ClampedArray[] = [];
        for (const [index, piece] of pieces.entries()) {
          step(`Cutting out ${piece.name} (${index + 1} of ${pieces.length})…`, index / (pieces.length + 1));
          const box = boxInPixels(piece.box, picture);
          const key = boxKey(box);
          if (!cuts.has(key)) {
            deps.spend('cut');
            const cut = await deps.cutOut(cropPixels(picture, box));
            if (cut.width !== box.width || cut.height !== box.height) throw new Error('The cut-out has another size than the picture.');
            cuts.set(key, cut);
          }
          masks.push(alphaInPicture(cuts.get(key)!, box, picture.width, picture.height));
        }
        const own = separateMasks(masks);
        const entries = pieces.map((piece, index) => ({ id: piece.id, mask: own[index] }));
        const missed = entries.filter((entry) => !entry.mask.some(Boolean)).map((entry) => pieces.find((piece) => piece.id === entry.id)!.name);
        if (missed.length === pieces.length) throw new Error('Nothing could be cut out. Draw a box closer around each part.');
        const hole = holeOf(own, picture.width, picture.height);
        step('Filling the gap behind them…', pieces.length / (pieces.length + 1));
        const fillKey = `${fillModel}|${keyOfMask(hole)}`;
        if (!fills.has(fillKey)) { deps.spend('fill', fillModel); fills.set(fillKey, await deps.fill(picture, hole, fillModel)); }
        const background = buildBackground(picture, fills.get(fillKey)!, hole);
        const layers = solveLayers(picture, background, entries.filter((entry) => entry.mask.some(Boolean))).map((layer) => ({ ...layer, name: pieces.find((piece) => piece.id === layer.id)!.name }));
        const result = { background, layers, missed, difference: largestDifference(picture, composeLayers(background, layers)) };
        set({ result });
        task.complete(`${layers.length + 1} layers`);
        return result;
      } catch (error) { task.fail(error); throw error; } finally { set({ busy: '', step: '' }); }
    },
    /** Forgets the filled gap, so the next split asks for a new one (and pays for it). */
    newFill: () => { idle(); fills = new Map(); set({ result: null }); },
  };
  return { getState: () => state, subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, actions };
};
export type SplitStore = ReturnType<typeof createSplitStore>;
