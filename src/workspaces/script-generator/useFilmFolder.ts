import { useEffect, useRef } from 'react';
import { confirmAction, notify } from '../../services/appDialogs';
import { writeFilmFiles } from '../../scriptgen/filmFolder.ts';
import { packageFiles } from '../../scriptgen/package.ts';
import { folderBridge } from '../../scriptgen/packageView.ts';
import type { Run } from '../../scriptgen/types.ts';
import { getScriptGenStore, notifyLibraryChanged, type Library } from './useLibrary';
import type { RunChange } from './runUpdate';

/**
 * Keeps the film's folder up to date (GEN-064): each time a step is approved the files of the approved steps are written into
 * `<master folder>/<film>/script/`. The master folder is asked once, the first time a film needs it. Desktop only; on the web build nothing happens.
 */
export const useFilmFolder = (run: Run | null, library: Library, commit: (next: RunChange, immediate?: boolean) => void): void => {
  const lastWritten = useRef('');
  const asking = useRef(false);
  const key = run ? `${run.id}:${run.approved.join(',')}` : '';
  useEffect(() => {
    const bridge = folderBridge();
    if (!run || !bridge || run.approved.length === 0 || lastWritten.current === key || asking.current || !library.loaded) return;
    const store = getScriptGenStore();
    void (async () => {
      asking.current = true;
      try {
        let master = library.settings.masterFolder || '';
        if (!master) {
          const ok = await confirmAction('Choose one folder for all your films. Each film gets its own folder inside it, with its script files now and its pictures, clips and audio after the import. You are asked this once; you can change it in Generator settings.', { title: 'Master folder for your films', confirmLabel: 'Choose the folder', cancelLabel: 'Not now' });
          if (!ok) { lastWritten.current = key; return; }
          const picked = await bridge.selectFolder();
          if (!picked) { lastWritten.current = key; return; }
          master = picked;
          const settings = await store.getSettings();
          await store.saveSettings({ ...settings, masterFolder: master });
          notifyLibraryChanged();
        }
        const written = await writeFilmFiles(run, packageFiles(run, library.settings.presetAliases, library.extras), master, bridge);
        lastWritten.current = key;
        // The write took a while: put the folder on the newest run, not on the copy this effect started with (GEN-087).
        if (run.folder !== written.folder) commit((current) => (current.folder === written.folder ? current : { ...current, folder: written.folder }), true);
        if (written.written.length) notify(`Wrote ${written.written.length} script file${written.written.length === 1 ? '' : 's'} to ${written.folder}${String.fromCharCode(92)}script.`, { tone: 'info' });
      } catch (error) {
        notify(error instanceof Error ? error.message : String(error), { tone: 'error' });
        lastWritten.current = key;
      } finally {
        asking.current = false;
      }
    })();
  }, [key, library.loaded]); // eslint-disable-line react-hooks/exhaustive-deps
};
