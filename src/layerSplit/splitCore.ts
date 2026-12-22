/**
 * Splitting one flat picture into layers whose sum is the picture again (plan 103, ADD-21). Pure pixel work, no canvas.
 *
 * A cut-out alone is not enough: its soft edge still carries colours of what was behind it, so it does not match once the gap is filled with something new.
 * Here the background is the picture itself outside the hole and the filled picture inside it. Then every layer is solved from the bottom to the top: the colour
 * that, laid over what is below, gives the original. Where no such colour exists the layer is made a little less see-through until there is one.
 */
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
export type Box = { x: number; y: number; width: number; height: number };
export type SplitLayer = { id: string; box: Box; pixels: Pixels };

const NOISE = 8;

export const clampBox = (box: Box, width: number, height: number): Box => {
  const x = Math.min(width - 1, Math.max(0, Math.floor(box.x)));
  const y = Math.min(height - 1, Math.max(0, Math.floor(box.y)));
  return { x, y, width: Math.max(1, Math.min(width - x, Math.ceil(box.width))), height: Math.max(1, Math.min(height - y, Math.ceil(box.height))) };
};

export const cropPixels = (source: Pixels, box: Box): Pixels => {
  const data = new Uint8ClampedArray(box.width * box.height * 4);
  for (let row = 0; row < box.height; row += 1) {
    const from = ((box.y + row) * source.width + box.x) * 4;
    data.set(source.data.subarray(from, from + box.width * 4), row * box.width * 4);
  }
  return { data, width: box.width, height: box.height };
};

/** Puts the see-through values of a cut-out crop back in their place in the picture. */
export const alphaInPicture = (cut: Pixels, box: Box, width: number, height: number): Uint8ClampedArray => {
  const out = new Uint8ClampedArray(width * height);
  for (let row = 0; row < box.height; row += 1) for (let col = 0; col < box.width; col += 1) out[(box.y + row) * width + box.x + col] = cut.data[(row * box.width + col) * 4 + 3];
  return out;
};

/** The masks front to back: what a layer in front already holds is taken off the ones behind it. */
export const separateMasks = (masks: Uint8ClampedArray[]): Uint8ClampedArray[] => {
  if (!masks.length) return [];
  const free = new Float32Array(masks[0].length).fill(1);
  return masks.map((mask) => {
    const out = new Uint8ClampedArray(mask.length);
    for (let i = 0; i < mask.length; i += 1) {
      const own = mask[i] < NOISE ? 0 : mask[i] > 255 - NOISE ? 255 : mask[i];
      const value = Math.round(own * free[i]);
      out[i] = value < NOISE ? 0 : value;
      free[i] *= 1 - out[i] / 255;
    }
    return out;
  });
};

/** Every pixel within `radius` of a covered one. */
export const growMask = (mask: ArrayLike<number>, width: number, height: number, radius: number): Uint8Array => {
  const rows = new Uint8Array(width * height);
  const out = new Uint8Array(width * height);
  const pass = (from: ArrayLike<number>, to: Uint8Array, lines: number, length: number, line: number, step: number) => {
    for (let l = 0; l < lines; l += 1) {
      let last = -Infinity;
      for (let i = 0; i < length; i += 1) { const p = l * line + i * step; if (from[p]) last = i; if (i - last <= radius) to[p] = 1; }
      last = Infinity;
      for (let i = length - 1; i >= 0; i -= 1) { const p = l * line + i * step; if (from[p]) last = i; if (last - i <= radius) to[p] = 1; }
    }
  };
  pass(mask, rows, height, width, width, 1);
  pass(rows, out, width, height, 1, width);
  return out;
};

export const edgeWidth = (width: number, height: number): number => Math.max(2, Math.round(Math.min(width, height) / 250));

/** Which part of the picture the background needs new pixels for. */
export const holeOf = (masks: Uint8ClampedArray[], width: number, height: number): Uint8Array => {
  const union = new Uint8Array(width * height);
  for (const mask of masks) for (let i = 0; i < mask.length; i += 1) if (mask[i]) union[i] = 1;
  return growMask(union, width, height, edgeWidth(width, height));
};

/** The original with the filled pixels in the hole. A fill model often shifts all colours a little; the shift seen around the hole is taken out. */
export const buildBackground = (original: Pixels, filled: Pixels, hole: Uint8Array): Pixels => {
  const { width, height } = original;
  if (filled.width !== width || filled.height !== height) throw new Error('The filled picture has another size.');
  const around = growMask(hole, width, height, edgeWidth(width, height) * 4);
  const shift = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < hole.length; i += 1) {
    if (hole[i] || !around[i]) continue;
    count += 1;
    for (let c = 0; c < 3; c += 1) shift[c] += original.data[i * 4 + c] - filled.data[i * 4 + c];
  }
  const data = new Uint8ClampedArray(original.data);
  for (let i = 0; i < hole.length; i += 1) {
    if (hole[i]) for (let c = 0; c < 3; c += 1) data[i * 4 + c] = filled.data[i * 4 + c] + Math.max(-40, Math.min(40, count ? shift[c] / count : 0));
    data[i * 4 + 3] = 255;
  }
  return { data, width, height };
};

const over = (below: number, colour: number, alpha: number) => Math.round(colour * alpha + below * (1 - alpha));

/** Solves the layers. `masks` go front to back, and so do the layers that come out. A mask with nothing in it gives no layer. */
export const solveLayers = (original: Pixels, background: Pixels, entries: Array<{ id: string; mask: Uint8ClampedArray }>): SplitLayer[] => {
  const { width, height } = original;
  const total = width * height;
  const edge = edgeWidth(width, height);
  // An uncovered pixel of the hole belongs to the front layer it lies next to.
  const owner = new Int16Array(total).fill(-1);
  entries.forEach((entry, index) => { const near = growMask(entry.mask, width, height, edge); for (let i = 0; i < total; i += 1) if (near[i] && owner[i] < 0) owner[i] = index; });
  const covered = new Uint8Array(total);
  for (const { mask } of entries) for (let i = 0; i < total; i += 1) if (mask[i]) covered[i] = 1;

  const below = new Uint8ClampedArray(background.data);
  const layers: SplitLayer[] = [];
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const { id, mask } = entries[index];
    const full = new Uint8ClampedArray(total * 4);
    let [left, top, right, bottom] = [width, height, -1, -1];
    for (let i = 0; i < total; i += 1) {
      if (!mask[i] && (covered[i] || owner[i] !== index)) continue;
      const p = i * 4;
      let alpha = mask[i] / 255;
      for (let c = 0; c < 3; c += 1) {
        const difference = original.data[p + c] - below[p + c];
        if (difference > 0) alpha = Math.max(alpha, difference / (255 - below[p + c]));
        else if (difference < 0) alpha = Math.max(alpha, -difference / below[p + c]);
      }
      const stored = Math.ceil(alpha * 255 - 1e-6);
      if (!stored) continue;
      alpha = stored / 255;
      for (let c = 0; c < 3; c += 1) {
        const colour = Math.max(0, Math.min(255, Math.round((original.data[p + c] - below[p + c] * (1 - alpha)) / alpha)));
        full[p + c] = colour;
        below[p + c] = over(below[p + c], colour, alpha);
      }
      full[p + 3] = stored;
      const x = i % width;
      const y = (i - x) / width;
      if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
    }
    if (right < 0) continue;
    const box = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
    layers.unshift({ id, box, pixels: cropPixels({ data: full, width, height }, box) });
  }
  return layers;
};

/** Lays the layers (front to back) over the background; `move` shifts single layers. */
export const composeLayers = (background: Pixels, layers: SplitLayer[], move: Record<string, { x: number; y: number }> = {}): Pixels => {
  const data = new Uint8ClampedArray(background.data);
  const { width, height } = background;
  for (const layer of [...layers].reverse()) {
    const by = move[layer.id] ?? { x: 0, y: 0 };
    for (let row = 0; row < layer.box.height; row += 1) for (let col = 0; col < layer.box.width; col += 1) {
      const x = layer.box.x + col + by.x;
      const y = layer.box.y + row + by.y;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const from = (row * layer.box.width + col) * 4;
      const to = (y * width + x) * 4;
      const alpha = layer.pixels.data[from + 3] / 255;
      if (alpha) for (let c = 0; c < 3; c += 1) data[to + c] = over(data[to + c], layer.pixels.data[from + c], alpha);
    }
  }
  return { data, width, height };
};

/** The largest difference of any colour value, 0 to 255. */
export const largestDifference = (a: Pixels, b: Pixels): number => {
  if (a.width !== b.width || a.height !== b.height) return 255;
  let most = 0;
  for (let i = 0; i < a.data.length; i += 1) if (i % 4 !== 3) most = Math.max(most, Math.abs(a.data[i] - b.data[i]));
  return most;
};
