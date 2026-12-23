/** What the Lighting view and the agent tools do with the plan beyond the commands: AI shots and files. */
import { bytesToBase64, svgDataUrl, svgToPng } from './raster.ts';
import { safeFileName } from './exportService.ts';
import { gearCsv, lightingPdf } from './lightingExport.ts';
import { applyLightSend, lightingFrameSvg, planLightSend, takeLightOut } from './lightingRead.ts';
import { getBridge, getHost } from './session.ts';
import type { ShotPrompt } from '../types';

export const lightingFrameUrl = async (shotId: string | null, widthPx = 960): Promise<string | null> => {
  const frame = lightingFrameSvg(getHost(), shotId, widthPx);
  return frame ? (await svgToPng(frame.svg, frame.width, frame.height)) || svgDataUrl(frame.svg) : null;
};

/** Writes the light words and the reference frame into the linked Storyboard shots. Makes no AI picture. Returns the shots before and after, for undo. */
export const putLightInShots = async (shotIds: string[] | undefined, withFrames: boolean) => {
  const bridge = getBridge();
  if (!bridge?.getShotPrompts || !bridge.setShotPrompts) throw new Error('The Storyboard is not connected.');
  const { send, skipped } = planLightSend(getHost(), bridge.getShotPrompts(), shotIds);
  if (!send.length) throw new Error(`No shot could get the light. ${skipped.map((entry) => `${entry.code}: ${entry.reason}`).join('; ')}`);
  const frames: Record<string, string> = {};
  if (withFrames) for (const item of send) { const url = await lightingFrameUrl(item.shotId); if (url) frames[item.shotId] = url; }
  const now = bridge.getShotPrompts();
  const before: ShotPrompt[] = now.filter((entry) => send.some((item) => item.storyboardShot === entry.shot));
  const lit = applyLightSend(now, send, frames);
  bridge.setShotPrompts(lit);
  return { sent: send, skipped, before: { shots: before, lit: lit.filter((entry) => before.some((old) => old.shot === entry.shot)) } };
};
export type LightUndo = { shots: ShotPrompt[]; lit: ShotPrompt[] };
export const undoLightInShots = (before: LightUndo): void => {
  const bridge = getBridge();
  if (!bridge?.getShotPrompts || !bridge.setShotPrompts) return;
  bridge.setShotPrompts(takeLightOut(bridge.getShotPrompts(), before.shots, before.lit));
};

export const lightingFile = (format: 'pdf' | 'csv', title: string): { fileName: string; mime: string; data: Uint8Array | string } => {
  const base = safeFileName(title);
  return format === 'pdf' ? { fileName: `${base}-lighting-plan.pdf`, mime: 'application/pdf', data: lightingPdf(getHost(), title) } : { fileName: `${base}-gear-list.csv`, mime: 'text/csv;charset=utf-8', data: gearCsv(getHost()) };
};
export const fileForAgent = (file: ReturnType<typeof lightingFile>) => ({ fileName: file.fileName, ...(typeof file.data === 'string' ? { text: file.data } : { base64: bytesToBase64(file.data) }) });
