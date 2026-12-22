/** Gear list of the plan, without repeats, and the lighting PDF and CSV. */
import type { StageState } from '../scene/stageModel.ts';
import { fixtureById, headOf, shaperById } from '../scene/lightFixtures.ts';
import { POWER_NOTE, readPower } from '../scene/lightMeter.ts';
import { csvCell } from './exporters.ts';
import { lightPrims } from './lightingOverlay.ts';
import { readLighting } from './lightingRead.ts';
import { fitText, PdfDoc, wrapText, type PdfPage } from './pdfWriter.ts';
import { buildPlanScene, planBounds, type PlanBounds } from './planScene.ts';
import type { StageHost } from './planModel.ts';
import { orderedShots } from './shotList.ts';

type Host = StageHost & { stage: StageState };
export type GearRow = { group: string; item: string; count: number; note: string };

export const gearList = (host: Host): GearRow[] => {
  const rows = new Map<string, GearRow>();
  const add = (group: string, item: string, note = '') => { const key = `${group}|${item}`; const row = rows.get(key); if (row) row.count += 1; else rows.set(key, { group, item, count: 1, note }); };
  const lit = (host.lights ?? []).filter((light) => !light.hidden).flatMap((light) => { const gear = host.stage.plan?.lighting?.gear?.[light.id]; const fixture = fixtureById(gear?.model); return gear && fixture ? [{ gear, fixture }] : []; });
  for (const { fixture } of lit) add('Lights', fixture.label, `${fixture.watts} W${fixture.estimate ? ', estimated figures' : ''}`);
  for (const { gear, fixture } of lit) if (fixture.heads.length > 1) add('Reflectors', `${headOf(fixture, gear.head).label} for ${fixture.label}`);
  for (const { gear } of lit) if (gear.shaper) add('Shapers', shaperById(gear.shaper)!.label);
  for (const { gear, fixture } of lit) { if (fixture.kind !== 'practical') add('Stands', 'Light stand'); if (gear.shaper === 'flag' || gear.shaper === 'diffusion') add('Stands', 'Stand with arm for flag or cloth'); }
  for (const camera of host.stage.cameras.filter((entry) => !entry.hidden)) add('Cameras', `Camera, sensor ${Number(camera.sensorWidthMm.toFixed(1))} mm wide`);
  const lenses = new Set([...host.stage.cameras.filter((entry) => !entry.hidden).map((entry) => entry.focalLengthMm), ...host.stage.shots.map((shot) => shot.lensOverrideMm)].filter((mm): mm is number => typeof mm === 'number').map(Math.round));
  // One lens of each length is enough: the list says what to bring, not what is used at once.
  for (const mm of [...lenses].sort((a, b) => a - b)) add('Lenses', `${mm} mm`);
  return [...rows.values()];
};

export const gearCsv = (host: Host): string => {
  const power = readPower(host.lights, host.stage.plan?.lighting);
  const rows: (string | number)[][] = [['Group', 'Item', 'Count', 'Note'], ...gearList(host).map((row) => [row.group, row.item, row.count, row.note]), ['Power', 'Highest load in W', Math.round(power.watts), `Limit ${power.limitWatts} W. ${POWER_NOTE}`]];
  return `${String.fromCharCode(0xfeff)}${rows.map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
};

/** The plan with every light and meter inside. */
export const lightingBounds = (host: Host): PlanBounds => {
  const b = planBounds(host);
  const points = [...(host.lights ?? []).filter((light) => light.type === 'spot' || light.type === 'area' || light.type === 'point').map((light) => light.position), ...(host.stage.plan?.lighting?.meters ?? [])].filter((p): p is { x: number; y: number; z: number } => Boolean(p));
  return { minX: Math.min(b.minX, ...points.map((p) => p.x - 1)), maxX: Math.max(b.maxX, ...points.map((p) => p.x + 1)), minZ: Math.min(b.minZ, ...points.map((p) => p.z - 1)), maxZ: Math.max(b.maxZ, ...points.map((p) => p.z + 1)) };
};

const M = 36;
const drawPlan = (page: PdfPage, host: Host, shotId: string | null, x: number, y: number, width: number, height: number) => {
  const b = lightingBounds(host);
  const s = Math.min(width / (b.maxX - b.minX), height / (b.maxZ - b.minZ));
  const X = (v: number) => x + (v - b.minX) * s; const Y = (v: number) => y + (v - b.minZ) * s;
  const px = s * 1.4;
  page.pushClip(x, y, width, height);
  for (const p of [...buildPlanScene(host, { timeS: host.stage.shots.find((shot) => shot.id === shotId)?.startS ?? 0, pxPerM: px, view: b, theme: 'light', showFrames: false, showPaths: false }).prims, ...lightPrims(host, readLighting(host, shotId), 1 / px, 'light')]) {
    if (p.t === 'poly') page.poly(p.pts.map(([a, c]) => [X(a), Y(c)]), p.closed, { fill: p.fill, stroke: p.stroke, lineWidth: (p.sw || 0) * s, dash: p.dash?.map((d) => d * s), opacity: p.opacity });
    else if (p.t === 'circle') page.circle(X(p.cx), Y(p.cy), p.r * s, { fill: p.fill, stroke: p.stroke, lineWidth: (p.sw || 0) * s, opacity: p.opacity });
    else if (p.t === 'text') page.text(X(p.x), Y(p.y), p.text, { size: p.size * s, bold: (p.weight || 400) >= 600, color: p.fill, anchor: p.anchor, opacity: p.opacity });
  }
  page.popClip();
};

export const lightingPdf = (host: Host, title: string): Uint8Array => {
  const doc = new PdfDoc();
  doc.title = title;
  const dark = '#1d232a'; const soft = '#5f6b77';
  const plan = host.stage.plan?.lighting;
  // One page for each setup, and one for the lights as they stand when a shot uses them.
  const shots = orderedShots(host.stage);
  const free = shots.filter((shot) => !plan?.setups?.some((setup) => setup.shotIds.includes(shot.id)));
  const pages = [...(free.length || !plan?.setups?.length ? [{ name: 'Lights as they stand', shots: free }] : []), ...(plan?.setups ?? []).filter((setup) => setup.shotIds.length).map((setup) => ({ name: setup.name, shots: shots.filter((shot) => setup.shotIds.includes(shot.id)) }))];
  for (const entry of pages) {
    const page = doc.addPage();
    const shotId = entry.shots[0]?.id ?? null;
    const reading = readLighting(host, shotId);
    const width = page.width - 2 * M;
    page.text(M, M, fitText(`${title}: ${entry.name}`, 16, width, true), { size: 16, bold: true, color: dark });
    page.text(M, M + 16, fitText(entry.shots.length ? `Shots ${entry.shots.map((shot) => `${shot.number}${shot.version}`).join(', ')}. Readings for the first one.` : 'No shots yet.', 10, width), { size: 10, color: soft });
    drawPlan(page, host, shotId, M, M + 28, width, page.height - M * 2 - 90);
    const facts = [reading.faceLux === null ? 'No reading on a face.' : `On ${reading.subject?.name}: ${Math.round(reading.faceLux)} lux, ${reading.stop}, contrast ${reading.ratio ?? 'not known'}.`, ...reading.meters.map((meter) => `${meter.name}: ${Math.round(meter.lux)} lux, ${meter.stop}.`)].join(' ');
    [...wrapText(facts, 10, width, 2), ...wrapText(reading.notes.join(' '), 9, width, 2)].forEach((line, i) => page.text(M, page.height - M - 40 + i * 13, line, { size: 10, color: dark }));
  }
  const power = readPower(host.lights, plan);
  let page = doc.addPage();
  let y = M;
  page.text(M, y, 'Gear list', { size: 16, bold: true, color: dark });
  y += 26;
  let group = '';
  for (const row of gearList(host)) {
    if (y > page.height - M - 60) { page = doc.addPage(); y = M; }
    if (row.group !== group) { group = row.group; y += 6; page.text(M, y, group, { size: 11, bold: true, color: dark }); y += 15; }
    page.text(M + 10, y, fitText(`${row.count} x ${row.item}${row.note ? ` (${row.note})` : ''}`, 10, page.width - 2 * M), { size: 10, color: dark });
    y += 14;
  }
  y += 12;
  page.text(M, y, `Power: ${Math.round(power.watts)} W of ${Math.round(power.limitWatts)} W${power.state === 'overload' ? '. TOO MUCH for this breaker.' : power.state === 'close' ? '. Close to the limit.' : '.'}`, { size: 11, bold: true, color: dark });
  page.text(M, y + 14, POWER_NOTE, { size: 10, color: dark });
  return doc.build();
};
