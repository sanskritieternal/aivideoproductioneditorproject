/** Contact sheet: one picture for each shot of the score on one page. The layout is plain numbers; the drawing needs a canvas. */
import { readCameraMove } from './cameraMove.ts';
import type { ChoreographyScore, ChoreographyShotScore } from './types.ts';

export type SheetCell = { x: number; y: number; width: number; height: number; imageHeight: number };
export type SheetLayout = { width: number; height: number; cells: SheetCell[] };
const GAP = 24;
const HEAD = 70;
const CAPTION = 96;
export const MAX_SHEET_SHOTS = 60;

export const sheetLayout = (count: number, columns = count <= 4 ? 2 : count <= 9 ? 3 : 4, cellWidth = 480): SheetLayout => {
  const cols = Math.max(1, Math.min(columns, Math.max(1, count)));
  const imageHeight = Math.round((cellWidth * 9) / 16);
  const rows = Math.ceil(count / cols);
  return {
    width: GAP + cols * (cellWidth + GAP), height: HEAD + rows * (imageHeight + CAPTION + GAP) + GAP,
    cells: Array.from({ length: count }, (_v, i) => ({ x: GAP + (i % cols) * (cellWidth + GAP), y: HEAD + Math.floor(i / cols) * (imageHeight + CAPTION + GAP), width: cellWidth, height: imageHeight + CAPTION, imageHeight })),
  };
};

export const sheetShots = (score: ChoreographyScore): ChoreographyShotScore[] => [...score.shots].sort((a, b) => a.startSec - b.startSec).slice(0, MAX_SHEET_SHOTS);
/** A little after the start, so a dolly already stands clear of the shot before it. */
export const sheetTime = (shot: ChoreographyShotScore): number => shot.startSec + Math.min(shot.durationSec / 2, 0.5);

export const sheetCaption = (score: ChoreographyScore, shot: ChoreographyShotScore, number: number): string[] => [
  `${number}. ${shot.label || shot.id}`,
  `${shot.startSec.toFixed(1)} s, ${shot.durationSec.toFixed(1)} s long, ${shot.focalLengthMm} mm, f/${shot.apertureStop}`,
  readCameraMove(score, shot).words,
];

const wrap = (ctx: CanvasRenderingContext2D, text: string, width: number, lines: number): string[] => {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && ctx.measureText(`${line} ${word}`).width > width) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  out.push(line);
  return out.length > lines ? [...out.slice(0, lines - 1), `${out[lines - 1]}...`] : out;
};

/** Draws the sheet as a PNG data URL. `frames` are the pictures in the order of `sheetShots`. */
export const drawContactSheet = async (score: ChoreographyScore, frames: string[], title: string): Promise<string> => {
  const shots = sheetShots(score);
  const layout = sheetLayout(shots.length);
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The sheet could not be drawn.');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'black';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(title, GAP, 44, layout.width - GAP * 2);
  for (const [i, cell] of layout.cells.entries()) {
    const image = new Image();
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('A picture of the sheet could not be read.')); image.src = frames[i]; });
    ctx.drawImage(image, cell.x, cell.y, cell.width, cell.imageHeight);
    const [name, facts, words] = sheetCaption(score, shots[i], i + 1);
    ctx.fillStyle = 'black';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(name, cell.x, cell.y + cell.imageHeight + 24, cell.width);
    ctx.font = '15px sans-serif';
    ctx.fillText(facts, cell.x, cell.y + cell.imageHeight + 46, cell.width);
    wrap(ctx, words, cell.width, 2).forEach((line, k) => ctx.fillText(line, cell.x, cell.y + cell.imageHeight + 67 + k * 19, cell.width));
  }
  return canvas.toDataURL('image/png');
};
