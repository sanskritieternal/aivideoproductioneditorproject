/** Export: three fixed recipes, own recipes with an optional rewrite for a video model, and recipe files to share. */
import React, { useMemo, useState } from 'react';
import { triggerDownload } from '../../utils/helpers.ts';
import { countText, MAX_RECIPE_FILE_BYTES, newRecipe, RECIPE_PARTS, recipeFromFile, recipeToFile, REWRITE_MODELS, saveRecipe, type CustomRecipe } from '../customRecipes.ts';
import { exportAuteurScript, type ExportRecipe } from '../exportRecipes.ts';
import { TextModelButton } from './parts';
import type { AuteurStudio } from './useAuteurStudio';

const FIXED: { id: ExportRecipe; label: string }[] = [{ id: 'shot-list', label: 'Shot list' }, { id: 'split-by-type', label: 'Split by type' }, { id: 'chronological', label: 'In order of time' }];

const download = (name: string, text: string, type = 'text/plain;charset=utf-8') => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  triggerDownload(url, name);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
};
const fileName = (name: string) => name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'recipe';

const Piece: React.FC<{ title: string; text: string; onChange?: (text: string) => void }> = ({ title, text, onChange }) => {
  const [copied, setCopied] = useState('');
  const count = countText(text);
  return (
    <div className="rounded-lg border border-line bg-card p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-fg">{title}</span>
        <span className="text-xs text-fg-muted">{count.words} words, about {count.tokens} tokens (estimate)</span>
        <button type="button" className="app-button app-secondary" onClick={() => { navigator.clipboard.writeText(text).then(() => setCopied('Copied'), () => setCopied('Copy failed')); window.setTimeout(() => setCopied(''), 1500); }}>{copied || 'Copy'}</button>
      </div>
      <textarea className="app-textarea w-full text-sm text-fg" aria-label={title} rows={Math.min(14, text.split('\n').length + 1)} value={text} readOnly={!onChange} onChange={(event) => onChange?.(event.target.value)} />
    </div>
  );
};

const RecipeForm: React.FC<{ recipe: CustomRecipe; sections: string[]; onChange: (next: CustomRecipe) => void }> = ({ recipe, sections, onChange }) => {
  const set = (part: Partial<CustomRecipe>) => onChange({ ...recipe, ...part });
  const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item]);
  const check = 'flex items-center gap-1.5 text-sm text-fg';
  return (
    <div className="space-y-3">
      <label className="block text-xs text-fg-muted">Name<input className="app-input mt-1 w-full text-sm text-fg" maxLength={60} value={recipe.name} onChange={(event) => set({ name: event.target.value })} /></label>
      <fieldset><legend className="mb-1 text-xs text-fg-muted">What goes in, from the beats</legend>
        <div className="flex flex-wrap gap-3">{RECIPE_PARTS.map((part) => <label key={part.id} className={check}><input type="checkbox" checked={recipe.parts.includes(part.id)} onChange={() => set({ parts: toggle(recipe.parts, part.id) })} />{part.label}</label>)}</div>
      </fieldset>
      {sections.length ? (
        <fieldset><legend className="mb-1 text-xs text-fg-muted">Sections that go first</legend>
          <div className="flex flex-wrap gap-3">{sections.map((name) => <label key={name} className={check}><input type="checkbox" checked={recipe.sections.includes(name)} onChange={() => set({ sections: toggle(recipe.sections, name) })} />{name}</label>)}</div>
        </fieldset>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <label className="text-xs text-fg-muted">Order<select className="app-select mt-1 block text-sm text-fg" value={recipe.order} onChange={(event) => set({ order: event.target.value as CustomRecipe['order'], ...(event.target.value === 'type' ? { onePerBeat: false } : {}) })}><option value="story">Like the story</option><option value="type">By kind (all camera, all speech ...)</option></select></label>
        <label className={`${check} mt-5`}><input type="checkbox" disabled={recipe.order === 'type'} checked={recipe.onePerBeat} onChange={(event) => set({ onePerBeat: event.target.checked })} />One text for each beat</label>
        <label className={`${check} mt-5`}><input type="checkbox" checked={recipe.labels} onChange={(event) => set({ labels: event.target.checked })} />Write labels</label>
      </div>
      <div className="grid gap-3 md:grid-cols-[200px_1fr]">
        <label className="text-xs text-fg-muted">Rewrite for<select className="app-select mt-1 block w-full text-sm text-fg" value={recipe.modelId} onChange={(event) => set({ modelId: event.target.value })}><option value="">No rewrite</option>{REWRITE_MODELS.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}</select></label>
        <label className="text-xs text-fg-muted">Extra wish for the rewrite<input className="app-input mt-1 w-full text-sm text-fg" maxLength={500} disabled={!recipe.modelId} value={recipe.rewrite} onChange={(event) => set({ rewrite: event.target.value })} placeholder="Short sentences, old film look" /></label>
      </div>
    </div>
  );
};

export const ExportView: React.FC<{ studio: AuteurStudio }> = ({ studio }) => {
  const { state, parsed, exported } = studio;
  const recipes = state.recipes ?? [];
  const [chosen, setChosen] = useState<string>('shot-list');
  const [draft, setDraft] = useState<CustomRecipe | null>(null);
  const recipe = draft && draft.id === chosen ? draft : recipes.find((entry) => entry.id === chosen) ?? null;
  const saved = recipe ? recipes.find((entry) => entry.id === recipe.id) : undefined;
  const changed = Boolean(recipe && JSON.stringify(saved) !== JSON.stringify(recipe));
  const fixed = FIXED.find((entry) => entry.id === chosen);
  const fixedText = useMemo(() => (fixed ? exportAuteurScript(parsed, state.scriptText, fixed.id) : ''), [fixed, parsed, state.scriptText]);
  const sections = [...new Set(parsed.blocks.filter((block) => block.kind !== 'EXECUTION').map((block) => (block.kind === 'CUSTOM' ? block.customName ?? '' : block.kind.replace(/_/g, ' ')).toUpperCase()).filter(Boolean))];
  const out = recipe && exported?.recipeId === recipe.id ? exported : null;

  const readFile = (file: File | undefined) => studio.say(async () => {
    if (!file) return;
    if (file.size > MAX_RECIPE_FILE_BYTES * 3) throw new Error('This file is too large for a recipe.');
    const next = recipeFromFile(await file.text());
    studio.commit({ ...studio.latest.current, recipes: saveRecipe(studio.latest.current.recipes, next) });
    setChosen(next.id);
  });
  const start = () => { const next = newRecipe(); setDraft(next); setChosen(next.id); };
  const all = out ? out.pieces.map((piece) => (out.pieces.length > 1 ? `${piece.title}\n\n${piece.text}` : piece.text)).join('\n\n---\n\n') : fixedText;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-fg-muted">Recipe
          <select className="app-select mt-1 block min-w-[200px] text-sm text-fg" value={chosen} onChange={(event) => setChosen(event.target.value)}>
            <optgroup label="Ready to use">{FIXED.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</optgroup>
            {recipes.length || draft ? <optgroup label="Your recipes">{recipes.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}{draft && !recipes.some((entry) => entry.id === draft.id) ? <option value={draft.id}>{draft.name} (not saved)</option> : null}</optgroup> : null}
          </select>
        </label>
        <button type="button" className="app-button app-secondary" onClick={start}>New recipe</button>
        <label className="app-button app-secondary cursor-pointer focus-within:ring-2">Open a recipe file<input type="file" accept=".json,application/json" className="sr-only" onChange={(event) => { readFile(event.target.files?.[0]); event.target.value = ''; }} /></label>
      </div>

      {recipe ? (
        <section aria-label="Recipe" className="space-y-3 rounded-xl border border-line bg-panel p-4">
          <RecipeForm recipe={recipe} sections={sections} onChange={(next) => { setDraft(next); setChosen(next.id); }} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="app-button app-primary" onClick={() => studio.say(() => studio.doExport(recipe))}>Make the text</button>
            <button type="button" className="app-button app-secondary" disabled={!changed || !recipe.name.trim() || (!recipe.parts.length && !recipe.sections.length)} onClick={() => { studio.commit({ ...studio.latest.current, recipes: saveRecipe(studio.latest.current.recipes, recipe) }); setDraft(null); }}>Save recipe</button>
            <button type="button" className="app-button app-secondary" onClick={() => download(`${fileName(recipe.name)}.auteur-recipe.json`, recipeToFile(recipe), 'application/json')}>Save as a file</button>
            {saved ? <button type="button" className="app-button app-quiet" onClick={() => { studio.commit({ ...studio.latest.current, recipes: recipes.filter((entry) => entry.id !== recipe.id) }); setDraft(null); setChosen('shot-list'); }}>Delete recipe</button> : null}
          </div>
          {recipe.modelId ? <div><TextModelButton label="Make and rewrite" busy={studio.busy} onClick={() => studio.say(() => studio.doRewrite(recipe))} /><p className="mt-1 text-xs text-fg-muted">The rewrite changes only the exported text, never your script.</p></div> : null}
        </section>
      ) : null}

      {out ? (
        <div className="space-y-3">
          <p className="text-xs text-fg-muted">{out.rewritten ? 'Rewritten by the text model. Read it before you use it.' : 'Straight from your script.'}{out.missed.length ? ` The model gave no text for ${out.missed.join(', ')}: the first text is kept there.` : ''}</p>
          {out.pieces.map((piece, i) => <Piece key={`${piece.title}-${i}`} title={piece.title} text={piece.text} onChange={(text) => studio.setExported({ ...out, pieces: out.pieces.map((entry, k) => (k === i ? { ...entry, text } : entry)) })} />)}
        </div>
      ) : fixed ? <Piece title={fixed.label} text={fixedText} /> : null}
      <button type="button" className="app-button app-secondary" disabled={!all} onClick={() => download(`${fileName(recipe?.name ?? fixed?.label ?? 'export')}.txt`, all)}>Save all as a text file</button>
    </div>
  );
};
