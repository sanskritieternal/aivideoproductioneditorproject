import React, { useState } from 'react';
import { confirmAction, notify, promptText } from '../../services/appDialogs';
import { setRunRules, type RunLibrary } from '../../scriptgen/brief.ts';
import { applyRunRules, isStructureLine, nicheFromRules, PROTECTED_SECTIONS, rulesOf, rulesSummary } from '../../scriptgen/runRules.ts';
import { NICHE_SECTIONS, type NicheSectionKey, type Run, type RunRules } from '../../scriptgen/types.ts';
import { getScriptGenStore, notifyLibraryChanged, type Library } from './useLibrary';

const MODES: Array<{ id: RunRules['mode']; label: string; help: string }> = [
  { id: 'niche', label: "Use the niche's rules", help: 'The rules of the niche as they are in the Library.' },
  { id: 'choose', label: 'Choose the rules', help: 'Tick the niche rules this film needs and add rules of your own. The Library niche is not changed.' },
  { id: 'none', label: 'No niche rules', help: 'The film follows no niche rules, and the niche checks (disclaimers, camera bans) are off too.' },
];

const runLibraryOf = (library: Library): RunLibrary => ({ niches: library.niches, structures: library.structures, styles: library.styles, frameRules: library.settings.frameRules });

/** "Rules for this film": the niche's rules with a checkbox each, and rules of your own for this film only. Step 0, under Setup. */
export const RulesCard: React.FC<{ run: Run; library: Library; locked: boolean; commit: (next: Run) => void }> = ({ run, library, locked, commit }) => {
  const rules = rulesOf(run);
  const base = library.niches.find((niche) => niche.id.toLowerCase() === (run.brief.niche ?? '').trim().toLowerCase()) ?? null;
  const [drafts, setDrafts] = useState<Partial<Record<NicheSectionKey, string>>>({});
  const summary = rulesSummary(run.rules);
  const change = (next: RunRules) => commit(setRunRules(run, next, runLibraryOf(library)));

  const chooseMode = async (mode: RunRules['mode']) => {
    if (mode === rules.mode) return;
    if (mode === 'none' && !(await confirmAction('This film will follow no niche rules, and the niche checks (disclaimers, camera bans) will be off too. You can switch back at any time.', { title: 'No niche rules', confirmLabel: 'Use no rules', danger: true }))) return;
    change({ ...rules, mode });
  };
  const toggle = async (key: NicheSectionKey, line: string, on: boolean) => {
    const off = new Set(rules.off[key] ?? []);
    if (on) off.delete(line);
    else {
      if (PROTECTED_SECTIONS.includes(key) && !(await confirmAction(`This niche says: "${line}". Turn this rule off for this film?`, { title: key === 'never' ? 'A "never" rule' : 'A disclaimer', confirmLabel: 'Turn it off', danger: true }))) return;
      off.add(line);
    }
    change({ ...rules, off: { ...rules.off, [key]: [...off] } });
  };
  const add = (key: NicheSectionKey) => {
    const text = (drafts[key] ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    change({ ...rules, added: { ...rules.added, [key]: [...(rules.added[key] ?? []), text] } });
    setDrafts({ ...drafts, [key]: '' });
  };
  const removeAdded = (key: NicheSectionKey, index: number) => change({ ...rules, added: { ...rules.added, [key]: (rules.added[key] ?? []).filter((_, at) => at !== index) } });
  const reset = () => change({ mode: 'niche', off: {}, added: {} });
  const saveAsNiche = async () => {
    const applied = applyRunRules(base, rules);
    if (!applied) { notify('There are no rules to save yet.', { tone: 'error' }); return; }
    const name = (await promptText('Name of the new niche', { title: 'Save these rules as a niche', placeholder: `${base?.name ?? 'My'} for this film` }))?.trim();
    if (!name) return;
    const store = getScriptGenStore();
    const id = await store.niches.freeId(name);
    await store.niches.put(nicheFromRules(applied, id, name));
    notifyLibraryChanged();
    notify(`Saved the niche ${name} in the Library.`, { tone: 'info' });
  };

  return (
    <section className="sg-card" aria-label="Rules for this film">
      <div className="sg-editor__head">
        <h2>Rules for this film</h2>
        <div className="sg-actions">
          <button type="button" className="app-button app-secondary" disabled={locked || (rules.mode === 'niche' && !summary.off && !summary.added)} onClick={reset}>Reset to the niche</button>
          <button type="button" className="app-button app-secondary" disabled={locked || rules.mode === 'niche'} onClick={() => { void saveAsNiche(); }}>Save as a new niche</button>
        </div>
      </div>
      <p className="sg-hint">The rules this film works from ({base ? base.name : 'no niche in the Library'}). They apply to the research, the bible, the script, the shots and the checks. The niche in the Library is never changed.{rules.mode === 'choose' ? ` ${summary.off} turned off, ${summary.added} added.` : ''}</p>
      <fieldset className="sg-field" disabled={locked}>
        <legend className="sg-field__label">Rules</legend>
        {MODES.map((mode) => (
          <label key={mode.id} className="sg-chip" title={mode.help}><input type="radio" name="rules-mode" checked={rules.mode === mode.id} onChange={() => { void chooseMode(mode.id); }} /> {mode.label}</label>
        ))}
      </fieldset>
      {rules.mode === 'choose' && NICHE_SECTIONS.filter((info) => info.key !== 'useWhen').map((info) => {
        const lines = base?.sections[info.key] ?? [];
        const own = rules.added[info.key] ?? [];
        return (
          <div key={info.key} className="sg-field">
            <h3>{info.label}</h3>
            <p className="sg-hint">{info.help}</p>
            <ul className="sg-checks">
              {lines.map((line, index) => {
                const fixed = isStructureLine(line);
                return (
                  <li key={`${index}-${line.slice(0, 20)}`}>
                    <label title={fixed ? 'The niche names its default structure here; it stays.' : ''}>
                      <input type="checkbox" disabled={locked || fixed} checked={fixed || !(rules.off[info.key] ?? []).includes(line.replace(/\s+/g, ' ').trim())} onChange={(event) => { void toggle(info.key, line.replace(/\s+/g, ' ').trim(), event.target.checked); }} /> {line}
                    </label>
                  </li>
                );
              })}
              {own.map((line, index) => (
                <li key={`own-${index}`}>
                  <span>{line} <em className="sg-hint">(this film only)</em></span>{' '}
                  <button type="button" className="sg-link" disabled={locked} onClick={() => removeAdded(info.key, index)}>Remove</button>
                </li>
              ))}
              {lines.length === 0 && own.length === 0 && <li className="sg-hint">No rules here yet.</li>}
            </ul>
            <div className="sg-actions">
              <input className="app-input" aria-label={`Add a rule to ${info.label}`} placeholder="Add a rule for this film" disabled={locked} value={drafts[info.key] ?? ''} onChange={(event) => setDrafts({ ...drafts, [info.key]: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter') add(info.key); }} />
              <button type="button" className="app-button app-secondary" disabled={locked || !(drafts[info.key] ?? '').trim()} onClick={() => add(info.key)}>Add a rule</button>
            </div>
          </div>
        );
      })}
    </section>
  );
};

export default RulesCard;
