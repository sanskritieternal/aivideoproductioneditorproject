import React, { useMemo, useState } from 'react';
import { confirmAction, notify, promptText } from '../../services/appDialogs';
import { combineLookLine } from '../../scriptgen/beatChecks.ts';
import { runsUsing, variationOptions } from '../../scriptgen/libraryUse.ts';
import { copyName, filterStyles, offeredBy } from '../../scriptgen/libraryEdit.ts';
import { friendlyImageError, keepStoredPictures, pictureOf, routeForImageModel, samplePrompt, withPicture } from '../../scriptgen/stylePictures.ts';
import { slugify, type StyleVariation, type VisualStyle } from '../../scriptgen/types.ts';
import { StylePicture } from './StylePicture';
import { cleanCommas, commasText, Field, MasterDetail, OriginNote, UsedByRuns, useDraft } from './ui';
import { DraftInput } from '../../components/DraftBoxes';
import { getScriptGenStore, notifyLibraryChanged, type Library } from './useLibrary';

const VariationTypes: React.FC<{ variations: StyleVariation[]; styles: VisualStyle[] }> = ({ variations, styles }) => {
  const [draft, setDraft] = useState<StyleVariation[]>(variations);
  const [dirty, setDirty] = useState(false);
  React.useEffect(() => { setDraft(variations); setDirty(false); }, [variations]);
  const store = getScriptGenStore();
  const change = (id: string, patch: Partial<StyleVariation>) => { setDraft((list) => list.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry))); setDirty(true); };
  const add = async () => {
    const name = (await promptText('Name of the new variation', { title: 'New variation', placeholder: 'For example Autumn Gold' }))?.trim();
    if (!name) return;
    let id = slugify(name);
    while (draft.some((entry) => entry.id === id)) id = `${id}-2`;
    setDraft((list) => [...list, { id, name, changes: '', words: '' }]);
    setDirty(true);
  };
  const save = async () => {
    const settings = await store.getSettings();
    await store.saveSettings({ ...settings, variations: draft });
    notifyLibraryChanged();
    notify('Saved the variations.', { tone: 'info' });
  };
  return (
    <section className="sg-card">
      <div className="sg-editor__head">
        <h3>Variation types (edited once, offered by the styles that list them)</h3>
        <div className="sg-actions">
          <button type="button" className="app-button app-secondary" onClick={() => { void add(); }}>Add variation</button>
          <button type="button" className="app-button app-primary" disabled={!dirty} onClick={() => { void save(); }}>Save</button>
        </div>
      </div>
      <p className="sg-hint">A variation adds words to a style's look line (Dawn Pastel, Golden Dusk ...). Each style chooses which ones it offers.</p>
      <div className="sg-table-wrap">
        <table className="sg-table">
          <thead><tr><th>Variation</th><th>What it changes</th><th>Words it adds</th><th>Offered by</th></tr></thead>
          <tbody>
            {draft.map((variation) => (
              <tr key={variation.id}>
                <td><input className="sg-input" value={variation.name} onChange={(event) => change(variation.id, { name: event.target.value })} /></td>
                <td><input className="sg-input" value={variation.changes} onChange={(event) => change(variation.id, { changes: event.target.value })} /></td>
                <td><input className="sg-input" value={variation.words} onChange={(event) => change(variation.id, { words: event.target.value })} /></td>
                <td className="sg-hint" title={offeredBy(styles, variation.id).join(', ')}>{(() => { const names = offeredBy(styles, variation.id); return names.length ? `${names.length} style${names.length === 1 ? '' : 's'}: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ' ...' : ''}` : 'no style yet'; })()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export const StylesTab: React.FC<{ library: Library; onOpenRun?: (runId: string) => void }> = ({ library, onOpenRun }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showVariations, setShowVariations] = useState(false);
  const [previewVariation, setPreviewVariation] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  // By id (VS-01, VS-02 ... VS-100), not by name, so the list reads in the order of the catalogue.
  const styles = useMemo(() => filterStyles([...library.styles], { group: groupFilter, mineOnly }).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' })), [library.styles, groupFilter, mineOnly]);
  const selected = styles.find((style) => style.id === selectedId) ?? styles[0] ?? null;
  const [draft, patch, dirty, reset] = useDraft(selected);
  const store = getScriptGenStore();
  const groups = useMemo(() => [...new Set(library.styles.map((style) => style.group))].sort(), [library.styles]);

  const create = async () => {
    const name = (await promptText('Name of the new style', { title: 'New visual style', placeholder: 'For example Chalk Board' }))?.trim();
    if (!name) return;
    const id = await store.styles.freeId(name);
    const stamp = new Date().toISOString();
    await store.styles.put({ id, name, origin: 'user', edited: false, createdAt: stamp, updatedAt: stamp, group: 'My styles', summary: '', line: '', avoid: '', details: {}, suitsNiches: [], watchOut: '', variationIds: [] });
    setSelectedId(id);
    notifyLibraryChanged();
  };
  const save = async () => {
    if (!draft) return;
    // Pictures are saved on their own, so a save of the text never loses or brings back one.
    await store.styles.saveEdit(keepStoredPictures(draft, await store.styles.get(draft.id)));
    notifyLibraryChanged();
    notify(`Saved ${draft.name}.`, { tone: 'info' });
  };
  const duplicate = async () => {
    if (!draft) return;
    const name = copyName(draft.name, library.styles.map((style) => style.name));
    const id = await store.styles.freeId(name);
    const stamp = new Date().toISOString();
    await store.styles.put({ ...keepStoredPictures(draft, await store.styles.get(draft.id)), id, name, origin: 'user', edited: false, sourceName: undefined, createdAt: stamp, updatedAt: stamp });
    setSelectedId(id);
    notifyLibraryChanged();
    notify(`Made ${name}.`, { tone: 'info' });
  };
  const remove = async () => {
    if (!draft) return;
    if (!await confirmAction(`Delete the style "${draft.name}"? Runs already made keep their own copy.`, { title: 'Delete style', confirmLabel: 'Delete', danger: true })) return;
    await store.styles.remove(draft.id);
    setSelectedId(null);
    notifyLibraryChanged();
  };

  /** Saves one picture straight away (the style's own, or a variation's); an empty url removes it. */
  const savePicture = async (variationId: string, url: string) => {
    if (!draft) return;
    const stored = await store.styles.get(draft.id);
    if (!stored) return;
    await store.styles.put(withPicture(stored, variationId, url));
    notifyLibraryChanged();
  };
  /** Makes one picture with the app's image model. Only called when the user presses Generate. */
  const makePicture = async (lookLine: string): Promise<string> => {
    const { generateImageWithNano } = await import('../../services/geminiService');
    try {
      // The picture follows the image model chosen for the whole app when it has a single-picture route (for example VEO Studio); otherwise the Gemini picture call is used.
      const { getDefaultImageModel } = await import('../../services/aiProviderDefaults.ts');
      const { getBulkRoute, routesFor } = await import('../../services/bulkQueueRoutes.ts');
      const routeId = routeForImageModel(getDefaultImageModel(), routesFor('image').map((entry) => entry.id));
      const route = routeId ? getBulkRoute(routeId) : undefined;
      if (route) {
        const reason = route.unavailableReason();
        if (reason) throw new Error(reason);
        const made = await route.generate({ prompt: samplePrompt(lookLine), aspectRatio: '16:9', seconds: 0 });
        return made.url;
      }
      const item = await generateImageWithNano(samplePrompt(lookLine), { aspectRatio: '16:9', imageSize: '1K' });
      return item.url;
    } catch (error) { throw new Error(friendlyImageError(error)); }
  };

  const options = draft ? variationOptions(draft, library.settings.variations) : [];
  const chosen = options.find((option) => option.id === previewVariation);
  const toggleVariation = (id: string) => { if (draft) patch({ variationIds: draft.variationIds.includes(id) ? draft.variationIds.filter((entry) => entry !== id) : [...draft.variationIds, id] }); };

  return (
    <MasterDetail
      title="Visual styles"
      listHeader={(
        <div className="sg-actions">
          <select className="sg-input" aria-label="Group" value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}>
            <option value="">All groups</option>
            {groups.map((group) => <option key={group} value={group}>{group}</option>)}
          </select>
          <label className="sg-chip"><input type="checkbox" checked={mineOnly} onChange={(event) => setMineOnly(event.target.checked)} /> Mine only</label>
        </div>
      )}
      entries={styles.map((style) => ({ id: style.id, label: `${style.id} ${style.name}`, group: style.group, thumb: pictureOf(style) || undefined }))}
      selectedId={selected?.id ?? null}
      onSelect={(id) => { setSelectedId(id); setShowVariations(false); setPreviewVariation(''); }}
      onNew={() => { void create(); }}
      newLabel="New style"
      empty="No styles yet. Add one, or import them from the old folder in Generator settings."
      listFooter={<button type="button" className={`app-button ${showVariations ? 'app-primary' : 'app-secondary'}`} onClick={() => setShowVariations((open) => !open)}>Variation types ({library.settings.variations.length})</button>}
    >
      {showVariations ? <VariationTypes variations={library.settings.variations} styles={library.styles} /> : !draft ? <p className="sg-hint">Choose a style on the left, or add a new one.</p> : (
        <>
          <div className="sg-editor__head">
            <h2>{draft.name}</h2>
            <div className="sg-actions">
              <button type="button" className="app-button app-secondary" onClick={() => { void duplicate(); }}>Duplicate</button>
              <button type="button" className="app-button app-secondary" onClick={() => { void remove(); }}>Delete</button>
              <button type="button" className="app-button app-secondary" disabled={!dirty} onClick={reset}>Undo changes</button>
              <button type="button" className="app-button app-primary" disabled={!dirty} onClick={() => { void save(); }}>Save</button>
            </div>
          </div>
          <OriginNote origin={draft.origin} edited={draft.edited} sourceName={draft.sourceName} />
          <div className="sg-grid">
            <Field label="Name"><input className="sg-input" value={draft.name} onChange={(event) => patch({ name: event.target.value })} /></Field>
            <Field label="Id"><input className="sg-input" value={draft.id} readOnly /></Field>
            <Field label="Group" hint="The tab it sits under.">
              <input className="sg-input" list="sg-style-groups" value={draft.group} onChange={(event) => patch({ group: event.target.value })} />
              <datalist id="sg-style-groups">{groups.map((group) => <option key={group} value={group} />)}</datalist>
            </Field>
          </div>
          <Field label="About this style" wide><textarea className="sg-input sg-textarea" rows={2} value={draft.summary} onChange={(event) => patch({ summary: event.target.value })} /></Field>
          <Field label="Look line" hint="Goes into the brief, the bible and every shot prompt. Describe line, texture and light; name no studio, artist, film, game or brand." wide>
            <textarea className="sg-input sg-textarea" rows={3} value={draft.line} onChange={(event) => patch({ line: event.target.value })} />
          </Field>
          <Field label="Keep out of the picture (comma separated)" wide><input className="sg-input" value={draft.avoid} onChange={(event) => patch({ avoid: event.target.value })} /></Field>
          <div className="sg-grid">
            <Field label="Suits these niches (comma separated)"><DraftInput key={draft.id} className="sg-input" value={draft.suitsNiches} format={commasText} parse={cleanCommas} onChange={(suitsNiches) => patch({ suitsNiches })} /></Field>
            <Field label="Watch out for"><input className="sg-input" value={draft.watchOut} onChange={(event) => patch({ watchOut: event.target.value })} /></Field>
          </div>
          {Object.keys(draft.details).length > 0 && (
            <div className="sg-card">
              <h3>Notes</h3>
              <dl className="sg-details">
                {Object.entries(draft.details).filter(([key]) => key !== 'Suits these niches' && key !== 'Watch out for').map(([key, value]) => (
                  <React.Fragment key={key}><dt>{key}</dt><dd>{value}</dd></React.Fragment>
                ))}
              </dl>
            </div>
          )}
          <div className="sg-card">
            <h3>Sample picture</h3>
            <StylePicture key={draft.id} label={draft.name} picture={pictureOf(selected ?? {})} canGenerate={Boolean(draft.line.trim())} onPicture={(url) => savePicture('', url)} onGenerate={() => makePicture(draft.line)} />
          </div>
          <div className="sg-card">
            <h3>Variations this style offers</h3>
            {library.settings.variations.length === 0 ? <p className="sg-hint">No variation types yet. Import them, or add some under Variation types.</p> : (
              <div className="sg-chips">
                {library.settings.variations.map((variation) => (
                  <label key={variation.id} className="sg-chip">
                    <input type="checkbox" checked={draft.variationIds.includes(variation.id)} onChange={() => toggleVariation(variation.id)} /> {variation.name}
                  </label>
                ))}
              </div>
            )}
            <Field label="Preview with a variation" wide>
              <select className="sg-input" value={previewVariation} onChange={(event) => setPreviewVariation(event.target.value)}>
                <option value="">None (the style as it is)</option>
                {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </Field>
            <p className="sg-preview"><strong>Look line as it would be used:</strong> {(chosen ? chosen.line : combineLookLine(draft.line, '')) || '(empty)'}</p>
            {options.length > 0 && (
              <div className="sg-table-wrap">
                <table className="sg-table" aria-label="Variation options and their look lines">
                  <thead><tr><th>Option</th><th>What it changes</th><th>Look line with it</th><th>Sample picture</th></tr></thead>
                  <tbody>
                    {options.map((option) => (
                      <tr key={option.id}><td>{option.name}</td><td>{option.changes}</td><td>{option.line}{!option.written && <span className="sg-hint"> (base line plus the variation's words)</span>}</td>
                        <td><StylePicture key={`${draft.id}-${option.id}`} compact label={`${draft.name}, ${option.name}`} picture={pictureOf(selected ?? {}, option.id)} canGenerate={Boolean(option.line.trim())} onPicture={(url) => savePicture(option.id, url)} onGenerate={() => makePicture(option.line)} /></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <UsedByRuns uses={runsUsing(library.runs, 'style', draft.id)} onOpen={(id) => onOpenRun?.(id)} />
          <p className="sg-hint">The style picker on the Look page does not read this list yet; that link comes in a following step.</p>
        </>
      )}
    </MasterDetail>
  );
};

export default StylesTab;
