import { useEffect, useRef } from 'react';
import { notify } from '../../services/appDialogs';
import { folderBridge } from '../../scriptgen/packageView.ts';
import { kitIsOutOfDate, writeKitToFolder } from './kitWriter';
import { notifyLibraryChanged, useLibrary } from './useLibrary';

/**
 * Keeps the Script Format kit folder current: when the app or the Library changed since the kit was written, it is written again by itself, once for
 * each change (desktop app, a kit folder chosen, and "write it again by itself" not switched off). A file you edited by hand is kept as it is. Renders nothing.
 */
export const KitAutoWriter: React.FC = () => {
  const library = useLibrary();
  const busy = useRef(false);
  const lastTried = useRef('');
  useEffect(() => {
    const folder = library.settings.kitFolder;
    if (!library.loaded || !folder || library.settings.kitAutoWrite === false || busy.current || !folderBridge()) return;
    let stale = false;
    try { stale = kitIsOutOfDate(library); } catch { return; }
    // A failed write is not tried again until something changes, so a missing drive does not cause a loop.
    const key = `${folder}|${library.settings.kitWritten?.hash ?? ''}|${library.niches.length}|${library.extras.length}|${library.structures.length}|${library.styles.length}`;
    if (!stale || lastTried.current === key) return;
    lastTried.current = key;
    busy.current = true;
    void writeKitToFolder(library, folder)
      .then((result) => {
        notifyLibraryChanged();
        notify(`The Script Format kit in ${folder} was updated (${result.written} file${result.written === 1 ? '' : 's'} written${result.kept.length ? `, ${result.kept.length} you edited kept as they are` : ''}).`, { tone: 'info' });
      })
      .catch((error) => notify(`The Script Format kit could not be updated: ${error instanceof Error ? error.message : String(error)}`, { tone: 'error' }))
      .finally(() => { busy.current = false; });
  }, [library]);
  return null;
};

export default KitAutoWriter;
