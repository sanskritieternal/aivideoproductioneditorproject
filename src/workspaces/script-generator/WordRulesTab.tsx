import React, { useEffect, useMemo, useState } from 'react';
import { confirmAction, notify } from '../../services/appDialogs';
import { mergeRows, STARTER_ROWS, type ModelWordList, type WordRow } from '../../services/wordRules.ts';
import { readWordLists, readWriterChoice, restoreWordLists, saveWordList, saveWriterChoice, subscribeWordLists, wordListFor } from '../../services/wordRulesStore.ts';
import { filmingModelOptions, referenceModelOptions } from '../project-hub/modelCatalogs';
import { MasterDetail } from './ui';

type Model = { id: string; label: string; kind: 'Image' | 'Video' };

const allModels = (): Model[] => {
  const list: Model[] = [
    ...referenceModelOptions().map((option) => ({ id: option.id as string, label: option.label, kind: 'Image' as const })),
    ...filmingModelOptions().map((option) => ({ id: option.id as string, label: option.label, kind: 'Video' as const })),
  ];
  return list.filter((model, index) => model.id !== 'auto' && list.findIndex((other) => other.id === model.id) === index);
};

/** One word list for each image or video model (plan 105). Changes are saved as you type. */
export const WordRulesTab: React.FC = () => {
  const [models] = useState(allModels);
  const [, setVersion] = useState(0);
  useEffect(() => { void restoreWordLists(); return subscribeWordLists(() => setVersion((value) => value + 1)); }, []);
  const lists = readWordLists();
  const [selectedId, setSelectedId] = useState<string>(() => models.find((model) => wordListFor(model.id).rows.length)?.id ?? models[0]?.id ?? '');
  const selected = models.find((model) => model.id === selectedId) ?? models[0];
  const list = wordListFor(selected?.id);
  const others = useMemo(() => models.filter((model) => model.id !== selected?.id && wordListFor(model.id).rows.length > 0), [models, selected?.id, lists]);
  if (!selected) return null;
  const writer = readWriterChoice();
  const writerSelect = (kind: 'Image' | 'Video', value: string, set: (id: string) => void) => (
    <label className="sg-field">
      <span className="sg-field__label">{kind} model list</span>
      <select className="sg-input" value={value} onChange={(event) => set(event.target.value)}>
        <option value="">None</option>
        {models.filter((model) => model.kind === kind && wordListFor(model.id).rows.length > 0).map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
      </select>
    </label>
  );
  const put = (next: ModelWordList) => saveWordList(selected.id, next);
  const patchRow = (at: number, patch: Partial<WordRow>) => put({ ...list, rows: list.rows.map((row, index) => (index === at ? { ...row, ...patch } : row)) });
  const clear = async () => {
    if (!await confirmAction(`Remove all ${list.rows.length} words from "${selected.label}"?`, { title: 'Clear word list', confirmLabel: 'Clear', danger: true })) return;
    put({ rows: [], writingRules: list.writingRules });
  };

  return (
    <>
    <section className="sg-card word-rules__writer">
      <h3>Give these rules to the Script Generator's writer</h3>
      <p className="sg-hint">The writer is told the words of the lists chosen here, in every step it writes. Text already written is not rewritten.</p>
      <div className="word-rules__actions">
        {writerSelect('Image', writer.image, (image) => saveWriterChoice({ ...writer, image }))}
        {writerSelect('Video', writer.video, (video) => saveWriterChoice({ ...writer, video }))}
      </div>
    </section>
    <MasterDetail
      title="Models"
      empty="No models."
      entries={models.map((model) => ({ id: model.id, label: model.label, group: model.kind, sub: wordListFor(model.id).rows.length ? `${wordListFor(model.id).rows.length} words` : 'no rules' }))}
      selectedId={selected.id}
      onSelect={setSelectedId}
    >
      <h2>{selected.label}</h2>
      <p className="sg-hint">A model with an empty list receives your prompt unchanged. Whole words only, any case. An empty "Send instead" only points the word out. A list cannot make a model accept something its provider refuses.</p>
      <table className="word-rules__table">
        <thead><tr><th>When the prompt says</th><th>Send instead</th><th>Group</th><th><span className="sr-only">Remove</span></th></tr></thead>
        <tbody>
          {list.rows.map((row, at) => (
            <tr key={at}>
              <td><input className="sg-input" aria-label={`Word ${at + 1}`} value={row.find} onChange={(event) => patchRow(at, { find: event.target.value })} /></td>
              <td><input className="sg-input" aria-label={`Replacement ${at + 1}`} placeholder="only point it out" value={row.replace} onChange={(event) => patchRow(at, { replace: event.target.value })} /></td>
              <td><input className="sg-input" aria-label={`Group ${at + 1}`} value={row.group} onChange={(event) => patchRow(at, { group: event.target.value })} /></td>
              <td><button type="button" className="app-button app-secondary" onClick={() => put({ ...list, rows: list.rows.filter((_, index) => index !== at) })}>Remove</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="word-rules__actions">
        <button type="button" className="app-button app-secondary" onClick={() => put({ ...list, rows: [...list.rows, { find: '', replace: '', group: '' }] })}>+ Add a word</button>
        <button type="button" className="app-button app-secondary" onClick={() => { const rows = mergeRows(list.rows, STARTER_ROWS); notify(`${rows.length - list.rows.length} words added.`, { tone: 'info' }); put({ ...list, rows }); }}>Add the starter list</button>
        {others.length > 0 && (
          <select className="sg-input word-rules__copy" aria-label="Copy from another model" value="" onChange={(event) => { if (event.target.value) put({ ...list, rows: mergeRows(list.rows, wordListFor(event.target.value).rows) }); }}>
            <option value="">Copy from another model…</option>
            {others.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
          </select>
        )}
        {list.rows.length > 0 && <button type="button" className="app-button app-secondary" onClick={() => { void clear(); }}>Clear</button>}
      </div>
      <label className="sg-field sg-field--wide">
        <span className="sg-field__label">Extra rules for the writing AI</span>
        <textarea className="sg-input sg-textarea" rows={3} value={list.writingRules} placeholder="One rule per line, for example: Show danger as suspense, not injury." onChange={(event) => put({ ...list, writingRules: event.target.value })} />
        <span className="sg-hint">Used only when a film applies word rules while writing.</span>
      </label>
    </MasterDetail>
    </>
  );
};

export default WordRulesTab;
