import React, { useMemo, useState } from 'react';
import { APP_VERSION } from '../../config/appVersion';
import { notify } from '../../services/appDialogs';
import { claudeSkillZip, kitFiles, skillFileText, type KitLibrary } from '../../scriptgen/kit/kit.ts';
import { kitDocs } from '../../scriptgen/kit/kitDocs.ts';
import { folderBridge } from '../../scriptgen/packageView.ts';
import type { Library } from './useLibrary';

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

/** "Generator kit": the same generator knowledge as a skill file for ChatGPT, Claude or Gemini, a Claude skill and the files of the generator folder, all made from the app. */
export const KitTab: React.FC<{ library: Library }> = ({ library }) => {
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = chosen ?? library.niches.map((niche) => niche.id);
  const kitLibrary: KitLibrary = useMemo(() => ({ niches: library.niches, structures: library.structures, styles: library.styles }), [library.niches, library.structures, library.styles]);
  const meta = () => ({ appVersion: APP_VERSION, generatedOn: new Date().toISOString().slice(0, 10) });
  const bridge = folderBridge();

  const toggle = (id: string) => setChosen(ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]);
  const downloadSkill = () => { const text = skillFileText(kitDocs(), kitLibrary, meta(), { nicheIds: ids }); save('production-bible-script-generator-skill.md', text, 'text/markdown;charset=utf-8'); notify(`Skill file made (${Math.round(text.length / 1024)} KB, ${ids.length} niches).`, { tone: 'info' }); };
  const downloadZip = () => { const zip = claudeSkillZip(kitDocs(), kitLibrary, meta(), { nicheIds: ids }); save('production-bible-script-generator.zip', zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer, 'application/zip'); notify('Claude skill made. In Claude, open Settings, then Skills, and upload this zip.', { tone: 'info' }); };
  const writeFolder = async () => {
    if (!bridge) return;
    setBusy(true);
    try {
      const parent = await bridge.selectFolder();
      if (!parent) return;
      const folderPath = `${parent.replace(/[\\/]+$/, '')}${parent.includes('\\') ? '\\' : '/'}generated`;
      const files = kitFiles(kitDocs(), kitLibrary, meta());
      for (const file of files) await bridge.writeProjectFile({ folderPath, relativePath: file.path, data: file.text });
      notify(`Wrote ${files.length} files to ${folderPath}. Nothing outside that folder was changed.`, { tone: 'info' });
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sg-card" aria-label="Generator kit">
      <h2>Generator kit</h2>
      <p className="sg-hint">The app is the master. Make the skill file for ChatGPT, Claude or Gemini, the Claude skill, and the files of the generator folder from it, so the three always say the same. Make them again after you change a niche, a structure or a style.</p>
      <details>
        <summary>Niches in the skill file ({ids.length} of {library.niches.length})</summary>
        <ul className="sg-checks">
          {library.niches.map((niche) => (
            <li key={niche.id}><label><input type="checkbox" checked={ids.includes(niche.id)} onChange={() => toggle(niche.id)} /> {niche.name}</label></li>
          ))}
        </ul>
      </details>
      <div className="sg-actions">
        <button type="button" className="app-button app-primary" onClick={downloadSkill}>Download skill file (.md)</button>
        <button type="button" className="app-button app-secondary" onClick={downloadZip}>Download Claude skill (.zip)</button>
        <button type="button" className="app-button app-secondary" disabled={!bridge || busy} onClick={() => void writeFolder()}>Write generator folder files…</button>
      </div>
      <p className="sg-hint">The folder files go into a new <strong>generated</strong> folder inside the folder you pick. Nothing already in your generator folder is changed. {bridge ? '' : 'Writing a folder needs the desktop app.'}</p>
    </section>
  );
};

export default KitTab;
