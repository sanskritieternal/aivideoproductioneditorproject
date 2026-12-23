import React, { useState } from 'react';
import ExtrasTab from './ExtrasTab';
import MusicTab from './MusicTab';
import KitTab from './KitTab';
import WordRulesTab from './WordRulesTab';
import NichesTab from './NichesTab';
import PresetsTab from './PresetsTab';
import ReimportCard from './ReimportCard';
import StructuresTab from './StructuresTab';
import StylesTab from './StylesTab';
import { setCurrentRunId } from './currentRun';
import { useLibrary } from './useLibrary';
import { StatusLine } from './StatusLine';
import { ActionBar } from '../../components/calm/CalmParts';
import '../generatorsCalm.css';
import '../calmBodiesH.css';
import { REIMPORT_KINDS, type ReimportKind } from '../../scriptgen/folderReimport.ts';

type TabKey = 'niches' | 'structures' | 'styles' | 'presets' | 'music' | 'extras' | 'words' | 'kit';

const ScriptGeneratorLibraryWorkspace: React.FC<{ onOpenWizard?: () => void }> = ({ onOpenWizard }) => {
  const library = useLibrary();
  const openRun = (id: string) => { setCurrentRunId(id); onOpenWizard?.(); };
  const [tab, setTab] = useState<TabKey>('niches');
  const [importOpen, setImportOpen] = useState(false);
  const importKind = REIMPORT_KINDS.find((entry) => entry.kind === tab)?.kind as ReimportKind | undefined;
  const tabs: Array<{ key: TabKey; label: string; count?: number }> = [
    { key: 'niches', label: 'Niches', count: library.niches.length },
    { key: 'structures', label: 'Structures', count: library.structures.length },
    { key: 'styles', label: 'Visual styles', count: library.styles.length },
    { key: 'presets', label: 'Shot presets' },
    { key: 'music', label: 'Music styles', count: library.music.length },
    { key: 'extras', label: 'Extras', count: library.extras.length },
    { key: 'words', label: 'Word rules' },
    { key: 'kit', label: 'Generator kit' },
  ];
  const empty = library.loaded && library.niches.length + library.structures.length + library.styles.length + library.extras.length === 0;
  return (
    <div className="sg-page">
      <ActionBar title="Script Generator Library" hint="The rules the generator works from. Everything here is kept in the app on this computer; nothing is read from files while you work.">
        <div className="sg-tabs" role="tablist" aria-label="Library">
          {tabs.map((entry) => (
            <button key={entry.key} type="button" role="tab" aria-selected={tab === entry.key} className={`sg-tab ${tab === entry.key ? 'is-active' : ''}`} onClick={() => { setTab(entry.key); setImportOpen(false); }}>
              {entry.label}{entry.count !== undefined && library.loaded ? ` (${entry.count})` : ''}
            </button>
          ))}
        </div>
        {importKind && <button type="button" className="app-button app-secondary" aria-expanded={importOpen} onClick={() => setImportOpen((open) => !open)}>Import from D:</button>}
      </ActionBar>
      {library.error && <p className="sg-warning" role="alert">The Library could not be read: {library.error}</p>}
      {empty && <p className="sg-notice" role="status">The Library is empty. Use <strong>Generator settings</strong> to import the old generator folder once, or add items here by hand.</p>}
      <div className="sg-page__body">
        {importOpen && importKind && <ReimportCard key={importKind} kind={importKind} library={library} onClose={() => setImportOpen(false)} />}
        {tab === 'niches' && <NichesTab library={library} onOpenRun={openRun} />}
        {tab === 'structures' && <StructuresTab library={library} onOpenRun={openRun} />}
        {tab === 'styles' && <StylesTab library={library} onOpenRun={openRun} />}
        {tab === 'presets' && <PresetsTab library={library} />}
        {tab === 'music' && <MusicTab library={library} />}
        {tab === 'extras' && <ExtrasTab library={library} />}
        {tab === 'words' && <WordRulesTab />}
        {tab === 'kit' && <KitTab library={library} />}
      </div>
      <StatusLine library={library} />
    </div>
  );
};

export default ScriptGeneratorLibraryWorkspace;
