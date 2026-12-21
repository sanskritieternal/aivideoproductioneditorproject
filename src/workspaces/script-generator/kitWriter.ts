// Writes the Script Format kit into its folder (the desktop app only): what the app would write now, compared with what is on disk, so only changed
// files are written and a file the owner edited by hand is kept. Used by the Generator kit page (the button) and by KitAutoWriter (after an app update).
import { APP_VERSION } from '../../config/appVersion';
import { contextFromLibrary } from '../../scriptgen/checker/index.ts';
import type { KitFile, KitLibrary } from '../../scriptgen/kit/kit.ts';
import { kitDocs } from '../../scriptgen/kit/kitDocs.ts';
import { formatKitFiles, kitFingerprint, kitIsStale, planKitWrite, writtenRecordOf, type WrittenRecord } from '../../scriptgen/kit/scriptFormatKit.ts';
import { crc32 } from '../../scriptgen/kit/zip.ts';
import { folderBridge } from '../../scriptgen/packageView.ts';
import { getScriptGenStore } from './useLibrary';
import type { ScriptGenSettings } from '../../scriptgen/types.ts';

type LibraryLike = { niches: KitLibrary['niches']; structures: KitLibrary['structures']; styles: KitLibrary['styles']; extras: NonNullable<KitLibrary['extras']>; settings: ScriptGenSettings };

export const kitInputs = (library: LibraryLike) => {
  const kitLibrary: KitLibrary = { niches: library.niches, structures: library.structures, styles: library.styles, extras: library.extras };
  const context = contextFromLibrary({ niches: library.niches, structures: library.structures, settings: library.settings, extras: library.extras });
  return { kitLibrary, context };
};

/** The fingerprint of the kit the app would write now. */
export const currentKitFingerprint = (library: LibraryLike): string => {
  const { kitLibrary, context } = kitInputs(library);
  return kitFingerprint(kitDocs(), kitLibrary, context, APP_VERSION);
};

export const kitFilesNow = (library: LibraryLike): KitFile[] => {
  const { kitLibrary, context } = kitInputs(library);
  return formatKitFiles(kitDocs(), kitLibrary, context, { appVersion: APP_VERSION, generatedOn: new Date().toISOString().slice(0, 10) });
};

export type KitWriteResult = { written: number; kept: string[]; same: number; folder: string };

const hex = (value: number): string => value.toString(16).padStart(8, '0');

const toBase64 = (data: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(binary);
};

/** Writes the kit into `folder`. Throws a readable message when the folder cannot be written. */
export const writeKitToFolder = async (library: LibraryLike, folder: string): Promise<KitWriteResult> => {
  const bridge = folderBridge();
  if (!bridge) throw new Error('Writing the kit needs the desktop app.');
  const files = kitFilesNow(library);
  const fingerprint = currentKitFingerprint(library);
  const onDisk: Record<string, string> = {};
  if (bridge.readProjectFile) {
    for (const file of files) {
      const data = await bridge.readProjectFile({ folderPath: folder, relativePath: file.path });
      if (!data) continue;
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data as ArrayBuffer);
      // A base64 file (the zip) is compared by its base64 text, as the kit checksums it.
      onDisk[file.path] = hex(crc32(file.encoding === 'base64' ? new TextEncoder().encode(toBase64(bytes)) : bytes));
    }
  }
  const store = getScriptGenStore();
  const settings = await store.getSettings();
  const previous: WrittenRecord | null = settings.kitWritten ?? null;
  const plan = planKitWrite(files, previous?.files ?? null, onDisk);
  for (const file of plan.write) {
    const result = await bridge.writeProjectFile({ folderPath: folder, relativePath: file.path, data: file.text, encoding: file.encoding ?? 'utf8' });
    if (!result?.ok) throw new Error(`Could not write ${file.path}.`);
  }
  const record = writtenRecordOf(files, { appVersion: APP_VERSION, generatedOn: '' }, fingerprint, plan.kept, previous, onDisk);
  await store.saveSettings({ ...(await store.getSettings()), kitFolder: folder, kitWritten: record });
  return { written: plan.write.length, kept: plan.kept, same: plan.same, folder };
};

export const kitIsOutOfDate = (library: LibraryLike): boolean => !library.settings.kitFolder || kitIsStale(library.settings.kitWritten, currentKitFingerprint(library));
