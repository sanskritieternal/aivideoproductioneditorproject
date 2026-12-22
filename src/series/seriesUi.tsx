/** Small parts shared by the series pages. */
import React, { useEffect, useRef, useState } from 'react';
import { PriceLine } from '../components/PriceLine';
import { notify } from '../services/appDialogs';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { getResolvedPipelineTextSelection } from '../services/pipelineTextService';
import type { Ask } from './scriptChecklist';
import { textModelName, textModelPrice } from './textModelPrice';

type FieldProps = { label: string; value: string; onSave: (value: string) => void; rows?: number; placeholder?: string; hint?: string; type?: 'text' | 'number'; id?: string };
/** A text field that keeps its own text while the user types and saves when they pause or leave it. */
export const Field: React.FC<FieldProps> = ({ label, value, onSave, rows, placeholder, hint, type = 'text', id }) => {
  const [text, setText] = useState(value);
  const saved = useRef(value);
  const now = useRef(value);
  const save = useRef(onSave);
  save.current = onSave;
  useEffect(() => { if (value !== saved.current) { if (now.current === saved.current) { now.current = value; setText(value); } saved.current = value; } }, [value]);
  const commit = () => { if (now.current !== saved.current) { saved.current = now.current; save.current(now.current); } };
  const wait = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => { clearTimeout(wait.current); commit(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (next: string) => { now.current = next; setText(next); clearTimeout(wait.current); wait.current = setTimeout(commit, 700); };
  const shared = { id, value: text, placeholder, onBlur: () => { clearTimeout(wait.current); commit(); } };
  return (
    <label className="block min-w-0 text-xs text-fg-muted">
      <span className="mb-1 block">{label}</span>
      {rows
        ? <textarea {...shared} rows={rows} className="app-textarea w-full text-sm text-fg" onChange={(event) => change(event.target.value)} />
        : <input {...shared} type={type} className="app-input w-full text-sm text-fg" onChange={(event) => change(event.target.value)} />}
      {hint && <span className="mt-1 block text-[11px] text-fg-muted">{hint}</span>}
    </label>
  );
};

/** One question at a time to the chosen text model, with the spending limit checked first. Errors are shown; nothing is changed then. */
export const useTextModel = () => {
  const [busy, setBusy] = useState('');
  const run = async (name: string, work: (ask: Ask) => Promise<void>): Promise<void> => {
    if (busy) return;
    setBusy(name);
    try {
      const paid = getResolvedPipelineTextSelection().selection.providerId === 'gemini-api';
      const { askStructuredJson } = await import('../services/geminiService');
      await work(async (prompt, schema) => {
        if (paid) {
          const room = checkSpend({ provider: 'gemini' });
          if (!room.ok) throw new Error(room.reason || 'The spending limit is reached.');
          recordSpend({ provider: 'gemini' });
        }
        return askStructuredJson(prompt, schema);
      });
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), { tone: 'error' });
    } finally { setBusy(''); }
  };
  return { busy, run };
};

/** A button that asks the text model, with the model's name and the price beside it. */
export const AiButton: React.FC<{ name: string; busy: string; onClick: () => void; disabled?: boolean; primary?: boolean }> = ({ name, busy, onClick, disabled, primary }) => (
  <span className="inline-flex flex-wrap items-center gap-2">
    <button type="button" className={`app-button ${primary ? 'app-primary' : 'app-secondary'}`} disabled={disabled || Boolean(busy)} onClick={onClick}>{busy === name ? 'Working...' : `${name} with ${textModelName()}`}</button>
    <PriceLine ask={textModelPrice()} />
  </span>
);

export const Panel: React.FC<{ title: string; children: React.ReactNode; end?: React.ReactNode }> = ({ title, children, end }) => (
  <section className="min-w-0 rounded-xl border border-line bg-panel p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-fg">{title}</h3>{end}</div>
    <div className="space-y-3">{children}</div>
  </section>
);

export const saveFile = (name: string, text: string): void => {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
