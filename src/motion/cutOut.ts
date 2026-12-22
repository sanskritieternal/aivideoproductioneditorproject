/**
 * Takes away the plain background of a drawn picture, so it can lie on paper as a cut-out. Starts at the edges and goes on while the colour is that of
 * the background, so white inside the subject stays. Changes `data` (RGBA). Returns the share of the picture taken away; when the background is not
 * plain, or nearly all would go, nothing is changed and the answer is 0.
 */
export const cutOut = (data: Uint8ClampedArray, width: number, height: number, tolerance = 26): number => {
  const at = (x: number, y: number) => (y * width + x) * 4;
  const corners = [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)].map((i) => [data[i], data[i + 1], data[i + 2], data[i + 3]]);
  if (corners.some((c) => c[3] < 250)) return 0; // already cut out
  const back = [0, 1, 2].map((k) => corners.reduce((sum, c) => sum + c[k], 0) / 4);
  const far = (i: number) => Math.max(Math.abs(data[i] - back[0]), Math.abs(data[i + 1] - back[1]), Math.abs(data[i + 2] - back[2]));
  if ([at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)].some((i) => far(i) > tolerance)) return 0;
  const gone = new Uint8Array(width * height);
  const queue: number[] = [];
  const visit = (x: number, y: number) => { const p = y * width + x; if (!gone[p] && far(p * 4) <= tolerance) { gone[p] = 1; queue.push(p); } };
  for (let x = 0; x < width; x += 1) { visit(x, 0); visit(x, height - 1); }
  for (let y = 0; y < height; y += 1) { visit(0, y); visit(width - 1, y); }
  let count = 0;
  while (queue.length) {
    const p = queue.pop() as number;
    count += 1;
    const x = p % width;
    const y = (p - x) / width;
    if (x > 0) visit(x - 1, y);
    if (x < width - 1) visit(x + 1, y);
    if (y > 0) visit(x, y - 1);
    if (y < height - 1) visit(x, y + 1);
  }
  const share = count / (width * height);
  if (share < 0.05 || share > 0.985) return 0;
  for (let p = 0; p < gone.length; p += 1) {
    if (gone[p]) { data[p * 4 + 3] = 0; continue; }
    // The outermost row of the subject is mixed with the background: soften it.
    const x = p % width;
    if ((x > 0 && gone[p - 1]) || (x < width - 1 && gone[p + 1]) || gone[p - width] || gone[p + width]) data[p * 4 + 3] = Math.min(255, Math.round((far(p * 4) / (tolerance * 3)) * 255));
  }
  return share;
};

/** The part of a cut-out picture that is not clear. */
export const boundsOf = (data: Uint8ClampedArray, width: number, height: number): { x: number; y: number; w: number; h: number } | null => {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (data[(y * width + x) * 4 + 3] > 24) { left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y; }
  return right < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
};
