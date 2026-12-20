import React from 'react';
import { notify } from '../../services/appDialogs';
import { folderBridge } from '../../scriptgen/packageView.ts';
import { getScriptGenStore, notifyLibraryChanged, type Library } from './useLibrary';

/** The master folder for your films: each film gets its own folder inside it, with the script files and, after the import, the editor project. */
export const MasterFolderCard: React.FC<{ library: Library }> = ({ library }) => {
  const bridge = folderBridge();
  const master = library.settings.masterFolder || '';
  const set = async (value: string) => {
    const store = getScriptGenStore();
    const settings = await store.getSettings();
    await store.saveSettings({ ...settings, masterFolder: value || undefined });
    notifyLibraryChanged();
  };
  const choose = async () => {
    if (!bridge) return;
    try {
      const picked = await bridge.selectFolder();
      if (picked) { await set(picked); notify('The master folder is set. Films made from now on go in it.', { tone: 'info' }); }
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { tone: 'error' });
    }
  };
  return (
    <section className="sg-card" aria-label="Master folder">
      <h2>Master folder for your films</h2>
      <p className="sg-hint">Each film gets its own folder inside it. The script files (brief, research, bible, script, shots, extras) are written into its <strong>script</strong> folder every time you approve a step, and the editor project is made in the same folder when you import, so the pictures, clips, audio and exports of a film sit beside its script.</p>
      <p>{master ? <strong>{master}</strong> : <span className="sg-hint">Not chosen yet. You are asked the first time a film needs it.</span>}</p>
      <div className="sg-actions">
        <button type="button" className="app-button app-secondary" disabled={!bridge} onClick={() => { void choose(); }}>{master ? 'Change the folder…' : 'Choose the folder…'}</button>
        <button type="button" className="app-button app-secondary" disabled={!master} onClick={() => { void set(''); }}>Clear</button>
      </div>
      {!bridge && <p className="sg-hint">Folders need the desktop app.</p>}
      <p className="sg-hint">Changing it does not move films that already have a folder.</p>
    </section>
  );
};

export default MasterFolderCard;
