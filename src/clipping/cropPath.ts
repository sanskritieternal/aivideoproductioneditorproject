/**
 * The crop of a clip: which part of the picture stays. The path is made of points (see CropPoint): inside one shot the frame glides from point to
 * point, and at a cut it jumps, because a glide over a cut looks like a mistake.
 */
import { clamp, round3, type ClipShape, CLIP_SHAPES, type CropPoint, type VideoClip } from './clipTypes.ts';

export type ClipShot = { index: number; start: number; end: number };

/** The shots inside a clip. A sliver at the edge that is shorter than two frames is not a shot of its own. */
export const shotsInClip = (clip: Pick<VideoClip, 'start' | 'end'>, cuts: number[]): ClipShot[] => {
  const inside = cuts.filter((cut) => cut > clip.start + 0.08 && cut < clip.end - 0.08).sort((a, b) => a - b);
  const edges = [clip.start, ...inside, clip.end];
  return edges.slice(0, -1).map((start, index) => ({ index, start, end: edges[index + 1] }));
};

const TINY = 0.02;
/** The points of one shot, in time order. A point on a cut belongs to the shot that begins there. */
export const pointsInShot = (points: CropPoint[], shot: ClipShot): CropPoint[] =>
  points.filter((point) => point.time >= shot.start - TINY && point.time < shot.end - TINY).sort((a, b) => a.time - b.time);

/** Slow at both ends. */
export const ease = (t: number): number => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };

export const CENTRE = { x: 0.5, y: 0.5 };

/** The middle of the subject at a time, in shares of the picture. A shot without points stays in the middle. */
export const cropAt = (points: CropPoint[], shots: ClipShot[], time: number): { x: number; y: number } => {
  const shot = shots.find((entry) => time < entry.end) ?? shots[shots.length - 1];
  if (!shot) return CENTRE;
  const own = pointsInShot(points, shot);
  if (!own.length) return CENTRE;
  const after = own.findIndex((point) => point.time > time);
  if (after < 0) return { x: own[own.length - 1].x, y: own[own.length - 1].y };
  if (after === 0) return { x: own[0].x, y: own[0].y };
  const a = own[after - 1];
  const b = own[after];
  const k = ease((time - a.time) / (b.time - a.time));
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
};

/** The kept part of the picture as shares of it: how wide and high the frame is, and the direction it can move in. */
export const cropSize = (width: number, height: number, shape: ClipShape): { w: number; h: number; axis: 'x' | 'y' | 'none' } => {
  if (!(width > 0 && height > 0)) return { w: 1, h: 1, axis: 'none' };
  const target = CLIP_SHAPES[shape].width / CLIP_SHAPES[shape].height;
  const own = width / height;
  if (Math.abs(own / target - 1) < 0.01) return { w: 1, h: 1, axis: 'none' };
  return own > target ? { w: target / own, h: 1, axis: 'x' } : { w: 1, h: own / target, axis: 'y' };
};

/** The left top corner of the frame for a subject, kept inside the picture. */
export const cropBox = (centre: { x: number; y: number }, size: { w: number; h: number }): { left: number; top: number; w: number; h: number } => ({
  left: clamp(centre.x - size.w / 2, 0, 1 - size.w), top: clamp(centre.y - size.h / 2, 0, 1 - size.h), w: size.w, h: size.h,
});

/** CSS object-position for a picture that is drawn with object-fit: cover in the shape of the clip. */
export const objectPosition = (centre: { x: number; y: number }, size: { w: number; h: number }): string => {
  const box = cropBox(centre, size);
  const part = (at: number, share: number) => (share >= 0.999 ? 50 : Math.round((at / (1 - share)) * 1000) / 10);
  return `${part(box.left, box.w)}% ${part(box.top, box.h)}%`;
};

const SAME_TIME = 0.12;
/** Puts a point in the list. A point at the same moment in the same shot is replaced. */
export const setCropPoint = (points: CropPoint[], shots: ClipShot[], point: CropPoint): CropPoint[] => {
  const shot = shots.find((entry) => point.time < entry.end) ?? shots[shots.length - 1];
  const clean: CropPoint = { ...point, x: round3(clamp(point.x, 0, 1)), y: round3(clamp(point.y, 0, 1)), time: round3(shot ? clamp(point.time, shot.start, Math.max(shot.start, shot.end - 0.03)) : point.time) };
  const kept = points.filter((entry) => !(Math.abs(entry.time - clean.time) < SAME_TIME && (!shot || pointsInShot([entry], shot).length)));
  return [...kept, clean].sort((a, b) => a.time - b.time);
};

/** One position for a whole shot: every other point of that shot goes. */
export const setShotCrop = (points: CropPoint[], shot: ClipShot, at: { x: number; y: number }, source: CropPoint['source']): CropPoint[] =>
  setCropPoint(points.filter((point) => !pointsInShot([point], shot).length), [shot], { time: shot.start, ...at, source });

export const shotsWithoutCrop = (clip: VideoClip, cuts: number[]): ClipShot[] => shotsInClip(clip, cuts).filter((shot) => !pointsInShot(clip.crop, shot).length);

/** True when the clip is cropped and nobody, person or model, has looked at every shot yet. */
export const needsCropCheck = (clip: VideoClip, cuts: number[], axis: 'x' | 'y' | 'none'): boolean => axis !== 'none' && shotsWithoutCrop(clip, cuts).length > 0;

const num = (value: number): string => String(Math.round(value * 10000) / 10000);

/**
 * The path as an ffmpeg expression of `t`, with 0 at the start of the clip: a sum of one term for each stretch, so a clip with many shots does not
 * nest deeper than ffmpeg allows. The value is the middle of the subject as a share of the picture.
 */
export const cropExpression = (points: CropPoint[], shots: ClipShot[], clipStart: number, axis: 'x' | 'y'): string => {
  const terms: string[] = [];
  const add = (from: number, to: number, value: string) => {
    const a = from <= clipStart ? null : `gte(t,${num(from - clipStart)})`;
    const b = to === Infinity ? null : `lt(t,${num(to - clipStart)})`;
    terms.push([a, b, value].filter(Boolean).join('*'));
  };
  shots.forEach((shot, i) => {
    // A hair before the cut: the time of a frame can round to just under it, and that frame already shows the new shot.
    const start = i === 0 ? clipStart : shot.start - 0.01;
    const end = i === shots.length - 1 ? Infinity : shot.end - 0.01;
    const own = pointsInShot(points, shot);
    if (!own.length) { add(start, end, num(CENTRE[axis])); return; }
    let from = start;
    own.forEach((point, k) => {
      const next = own[k + 1];
      if (k === 0 && point.time - start > 0.02) { add(from, point.time, num(point[axis])); from = point.time; }
      if (!next) { add(from, end, num(point[axis])); return; }
      if (Math.abs(next[axis] - point[axis]) < 0.0005) add(from, next.time, num(point[axis]));
      else {
        const u = `((t-${num(point.time - clipStart)})/${num(next.time - point.time)})`;
        add(from, next.time, `(${num(point[axis])}+${num(next[axis] - point[axis])}*${u}*${u}*(3-2*${u}))`.replace('+-', '-'));
      }
      from = next.time;
    });
  });
  return terms.join('+') || num(CENTRE[axis]);
};

export const PICTURES_PER_REQUEST = 6;

export const buildSpeakerPrompt = (count: number): string => [
  `You see ${count} ${count === 1 ? 'picture' : 'pictures'}, each from another shot of a video. For a tall crop we need to know where the main person is.`,
  'For each picture give the middle of the face of the person who is speaking. If nobody is clearly speaking, take the person who matters most; without people, the main object.',
  'x is 0 at the left edge and 100 at the right edge, y is 0 at the top and 100 at the bottom. Do not say who a person is.',
  'Use null for x and y when you cannot tell.',
  'Reply with JSON only: {"shots":[{"picture":1,"x":42,"y":35}]}',
].join('\n');

/** The model's places, one for each picture; null where it gave none that can be used. */
export const parseSpeakerReply = (reply: string, count: number): Array<{ x: number; y: number } | null> => {
  const out: Array<{ x: number; y: number } | null> = Array.from({ length: count }, () => null);
  const text = String(reply || '');
  let data: unknown;
  try { data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { throw new Error('The picture model gave an answer that could not be read. Try again, or drag the frame yourself.'); }
  const list = (data as { shots?: unknown }).shots;
  if (!Array.isArray(list)) throw new Error('The picture model gave an answer that could not be read. Try again, or drag the frame yourself.');
  for (const entry of list as Array<Record<string, unknown>>) {
    const place = Number(entry?.picture) - 1;
    if (entry?.x === null || entry?.x === undefined || !Number.isInteger(place) || place < 0 || place >= count) continue;
    const x = Number(entry.x);
    const y = entry.y === null || entry.y === undefined ? 50 : Number(entry.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) continue;
    out[place] = { x: x / 100, y: y / 100 };
  }
  return out;
};
