import React, { useMemo, useState } from 'react';
import { formatDayTime } from '../../utils/formatDay';
import { APP_VERSION } from '../../config/appVersion';
import { notify } from '../../services/appDialogs';
import { claudeSkillZip, skillFileText, type KitLibrary } from '../../scriptgen/kit/kit.ts';
import { kitDocs } from '../../scriptgen/kit/kitDocs.ts';
import { FORMAT_KIT_FOLDER } from '../../scriptgen/kit/scriptFormatKit.ts';
import { folderBridge } from '../../scriptgen/packageView.ts';
import { kitInputs, kitIsOutOfDate, writeKitToFolder } from './kitWriter';
import { getScriptGenStore, notifyLibraryChanged, type Library } from './useLibrary';

const save = (name: string, data: BlobPart, type: string) => {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * "Generator kit": the Script Format kit. The app writes one clean folder (named like `ai-video-production-editor-Script-Format`) with the rules, the workflow,
 * the Library, example films, checklists, a checker and the skill files, and keeps it current. The skill file and the Claude skill can also be downloaded.
 */
export const KitTab: React.FC<{ library: Library }> = ({ library }) => {
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = chosen ?? library.niches.map((niche) => niche.id);
  const kitLibrary: KitLibrary = useMemo(() => kitInputs(library).kitLibrary, [library]);
  const meta = () => ({ appVersion: APP_VERSION, generatedOn: new Date().toISOString().slice(0, 10) });
  const bridge = folderBridge();
  const folder = library.settings.kitFolder ?? '';
  const written = library.settings.kitWritten;
  const outOfDate = library.loaded && kitIsOutOfDate(library);
  const autoOn = library.settings.kitAutoWrite !== false;

  const toggle = (id: string) => setChosen(ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]);
  const downloadSkill = () => { const text = skillFileText(kitDocs(), kitLibrary, meta(), { nicheIds: ids }); save('production-bible-script-generator-skill.md', text, 'text/markdown;charset=utf-8'); notify(`Skill file made (${Math.round(text.length / 1024)} KB, ${ids.length} niches).`, { tone: 'info' }); };
  const downloadZip = () => { const zip = claudeSkillZip(kitDocs(), kitLibrary, meta(), { nicheIds: ids }); save('production-bible-script-generator.zip', zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer, 'application/zip'); notify(`Claude skill made (${Math.round(zip.length / 1024)} KB, ${ids.length} niches).`, { tone: 'info' }); };

  const chooseFolder = async () => {
    if (!bridge) return;
    const picked = await bridge.selectFolder();
    if (!picked) return;
    const store = getScriptGenStore();
    await store.saveSettings({ ...(await store.getSettings()), kitFolder: picked });
    notifyLibraryChanged();
  };
  const writeNow = async () => {
    if (!bridge || !folder) return;
    setBusy(true);
    try {
      const result = await writeKitToFolder(library, folder);
      notifyLibraryChanged();
      notify(`Script Format kit written to ${folder}: ${result.written} file${result.written === 1 ? '' : 's'} written, ${result.same} already current${result.kept.length ? `, ${result.kept.length} you edited kept as they are (${result.kept.slice(0, 3).join(', ')}${result.kept.length > 3 ? ', ...' : ''})` : ''}.`, { tone: 'info' });
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const setAuto = async (on: boolean) => {
    const store = getScriptGenStore();
    await store.saveSettings({ ...(await store.getSettings()), kitAutoWrite: on });
    notifyLibraryChanged();
  };

  return (
    <section className="sg-card" aria-label="Generator kit">
      <h2>Script Format kit</h2>
      <p className="sg-hint">The app writes one clean folder that teaches an agent or a chat tool to write projects the app imports: the rules and workflow, the Library (niches, structures, styles, presets, extras), example films, checklists, a ready-to-run checker and the skill files. The app is the master, so the kit follows it. The old generator folder is not used or changed.</p>
      {!bridge && <p className="sg-notice" role="status">Writing the kit folder needs the desktop app. You can still download the skill file and the Claude skill below.</p>}
      {bridge && (
        <>
          <p><strong>Kit folder:</strong> {folder || 'not chosen yet'}{!folder && <span className="sg-hint"> (for example <code>F:\{FORMAT_KIT_FOLDER}</code>)</span>}</p>
          {folder && <p className="sg-hint">{written ? `Last written by app version ${written.appVersion} on ${formatDayTime(written.at)}.` : 'Nothing written yet.'} {outOfDate ? (written ? 'It is out of date: the app or the Library changed since.' : 'Press "Write the kit now".') : 'It is up to date.'}</p>}
          <div className="sg-actions">
            <button type="button" className="app-button app-secondary" disabled={busy} onClick={() => { void chooseFolder(); }}>{folder ? 'Change the kit folder…' : 'Choose the kit folder…'}</button>
            <button type="button" className="app-button app-primary" disabled={!folder || busy} onClick={() => { void writeNow(); }}>{busy ? 'Writing…' : 'Write the kit now'}</button>
          </div>
          <label className="sg-chip"><input type="checkbox" checked={autoOn} onChange={(event) => { void setAuto(event.target.checked); }} /> Write the kit again by itself when the app or the Library changes</label>
          <p className="sg-hint">The kit is written straight into the folder you choose. A file you edit there is kept as you left it, and the app tells you so. Only files that changed are written.</p>
        </>
      )}
      <details>
        <summary>Niches in the skill file ({ids.length} of {library.niches.length})</summary>
        <ul className="sg-checks">
          {library.niches.map((niche) => (
            <li key={niche.id}><label><input type="checkbox" checked={ids.includes(niche.id)} onChange={() => toggle(niche.id)} /> {niche.name}</label></li>
          ))}
        </ul>
      </details>
      <div className="sg-actions">
        <button type="button" className="app-button app-secondary" onClick={downloadSkill}>Download skill file (.md)</button>
        <button type="button" className="app-button app-secondary" onClick={downloadZip}>Download Claude skill (.zip)</button>
      </div>
      <p className="sg-hint">The skill file is for ChatGPT, Claude or Gemini chats: give it to the chat and it follows the generator's steps. The Claude skill is the same knowledge as a zip to upload as a skill. Both are also in the kit folder (skill/).</p>
    </section>
  );
};

export default KitTab;
