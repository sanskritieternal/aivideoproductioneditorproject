/**
 * Checks a .glb file the user picked, before it is loaded or saved.
 *
 * Only a file that carries everything inside itself is taken. An address in the file (http, a path, a file name) would make the
 * loader fetch something else, so such a file is refused. Packed formats that need an extra decoder are refused with a reason.
 */
import type { ChoreographyModel } from './types.ts';

export const MAX_MODEL_BYTES = 5 * 1024 * 1024;
export const MAX_MODELS = 6;
/** All models of a project together: they are saved with it on every automatic save. */
export const MAX_ALL_MODEL_BYTES = 15 * 1024 * 1024;
const mb = (bytes: number): string => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Extensions three's loader can read without a decoder of its own. */
const KNOWN_REQUIRED = /^KHR_(materials_|texture_transform|mesh_quantization|lights_punctual)/;

export const glbProblem = (bytes: Uint8Array): string => {
  if (bytes.byteLength > MAX_MODEL_BYTES) return `This model is ${mb(bytes.byteLength)}. The limit is ${mb(MAX_MODEL_BYTES)}. Make it smaller in a 3D program first.`;
  if (bytes.byteLength < 20) return 'This is not a GLB file.';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) return 'This is not a GLB file.';
  if (view.getUint32(4, true) !== 2) return 'Only GLB version 2 can be used.';
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(8, true) > bytes.byteLength || view.getUint32(16, true) !== 0x4e4f534a || 20 + jsonLength > bytes.byteLength) return 'This GLB file is damaged.';
  let doc: Record<string, unknown>;
  try { doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(20, 20 + jsonLength))); } catch { return 'This GLB file is damaged.'; }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return 'This GLB file is damaged.';
  let address = '';
  const walk = (value: unknown, depth: number): void => {
    if (address || depth > 60 || !value || typeof value !== 'object') return;
    for (const [key, entry] of Object.entries(value)) {
      if (key.toLowerCase() === 'uri' && !(typeof entry === 'string' && /^data:/i.test(entry))) { address = String(entry).slice(0, 80) || 'an empty address'; return; }
      walk(entry, depth + 1);
    }
  };
  walk(doc, 0);
  if (address) return `This model needs another file or an internet address (${address}). Export it again with everything inside the GLB.`;
  const required = Array.isArray(doc.extensionsRequired) ? doc.extensionsRequired.map(String) : [];
  const unknown = required.find((name) => !KNOWN_REQUIRED.test(name));
  if (unknown) return `This model uses "${unknown}", which this page cannot read. Export it again without compression.`;
  if (!Array.isArray(doc.meshes) || !doc.meshes.length) return 'This GLB file has no 3D shape in it.';
  return '';
};

/** The word used in the score: `model=chair`. Letters of every script stay. */
export const modelWord = (fileName: string, taken: string[]): string => {
  const base = fileName.replace(/\.glb$/i, '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'model';
  let word = base;
  for (let i = 2; taken.includes(word); i += 1) word = `${base}_${i}`;
  return word;
};

const toBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};
export const modelBytes = (model: ChoreographyModel): Uint8Array => Uint8Array.from(atob(model.dataBase64), (char) => char.charCodeAt(0));

export const addModel = (models: ChoreographyModel[] | undefined, fileName: string, bytes: Uint8Array): ChoreographyModel[] => {
  const all = models ?? [];
  if (all.length >= MAX_MODELS) throw new Error(`A project can have ${MAX_MODELS} models here. Delete one first.`);
  if (all.reduce((sum, entry) => sum + entry.bytes, bytes.byteLength) > MAX_ALL_MODEL_BYTES) throw new Error(`All models together can be ${mb(MAX_ALL_MODEL_BYTES)}. Delete one first.`);
  const problem = glbProblem(bytes);
  if (problem) throw new Error(problem);
  return [...all, { id: modelWord(fileName, all.map((entry) => entry.id)), fileName, bytes: bytes.byteLength, dataBase64: toBase64(bytes) }];
};
