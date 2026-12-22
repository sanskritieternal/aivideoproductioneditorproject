/** Live view: the script as sections and beats that are edited in place. Every edit changes the script text itself (liveEdit.ts). */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addBeat, addBlock, deleteStep, mergeWithPrevious, moveBeat, moveStep, setBlockBody, setStepText, splitStep, type EditResult } from '../liveEdit.ts';
import { parseAuteurScript } from '../grammarParser.ts';
import type { MacroBlock, MacroState, SubState } from '../types.ts';
import { TagBadge } from './parts';
import type { AuteurStudio } from './useAuteurStudio';

const SECTION_NAMES = ['INTENT', 'LOGIC', 'AESTHETIC', 'OPENING', 'CONTINUITY PROTOCOL', 'PROP', 'NOTES'];
const CHANGED = 'The script was changed somewhere else while you typed, so these words were not saved: ';

/** The words of a beat or step as the script has them now, or undefined when the line is something else. */
const wordsAt = (text: string, line: number): string | undefined => {
  for (const state of parseAuteurScript(text).executionStates) {
    if (state.firstLine.lineNumber === line) return state.firstLine.rawLine;
    const sub = state.subStates.find((entry) => entry.lineNumber === line);
    if (sub) return sub.rawLine;
  }
  return undefined;
};

const useGrow = (value: string) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
    fit();
    // A narrower window wraps the words onto more lines. Only the width counts: the height is set here.
    let width = el.clientWidth;
    const watch = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; fit(); } });
    watch.observe(el);
    return () => watch.disconnect();
  }, [value]);
  return ref;
};

type Place = { beat: number; step: number; steps: number; beats: number };

const StepEditor: React.FC<{ studio: AuteurStudio; entry: SubState; at: Place }> = ({ studio, entry, at }) => {
  // null = nothing typed since the last save. The ref is read on blur, which can come before the next render.
  const [draft, setDraftState] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const was = useRef('');
  const setDraft = (next: string | null) => { if (draftRef.current === null) was.current = entry.rawLine; draftRef.current = next; setDraftState(next); };
  const value = draft ?? entry.rawLine;
  const ref = useGrow(value);
  const { focus } = studio;

  useEffect(() => {
    if (focus?.line !== entry.lineNumber || !ref.current) return;
    ref.current.focus();
    ref.current.setSelectionRange(0, 0);
    studio.clearFocus();
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Saves the typed words, then does `next` on the result, as one edit. */
  const save = (next?: (text: string) => EditResult): boolean => {
    const typed = draftRef.current;
    if (typed === null && !next) return true;
    const ok = studio.edit((text) => {
      let now: EditResult = { text };
      if (typed !== null && typed !== was.current) {
        if (wordsAt(text, entry.lineNumber) !== was.current) return { text, error: CHANGED + typed };
        now = setStepText(text, entry.lineNumber, typed);
      }
      if (now.error || !next) return { text: now.text, error: now.error };
      const out = next(now.text);
      return out.error ? { text, error: out.error } : out;
    });
    if (ok) setDraft(null);
    return ok;
  };

  const cut = (words: string, offset: number, as: 'step' | 'beat') => {
    const lead = words.length - words.trimStart().length;
    save((text) => splitStep(text, entry.lineNumber, offset - lead, as));
  };

  const keys = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const box = event.currentTarget;
    const key = event.key.toLowerCase();
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); cut(value, box.selectionStart, event.shiftKey ? 'beat' : 'step'); }
    else if (event.key === 'Backspace' && box.selectionStart === 0 && box.selectionEnd === 0 && !(at.beat === 1 && at.step === 0)) { event.preventDefault(); save((text) => mergeWithPrevious(text, entry.lineNumber)); }
    else if (event.key === 'Escape' && draft !== null) { event.stopPropagation(); setDraft(null); }
    else if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) { event.preventDefault(); move(event.key === 'ArrowUp' ? -1 : 1); }
    else if ((event.ctrlKey || event.metaKey) && draft === null && (key === 'z' || key === 'y')) { event.preventDefault(); if (key === 'y' || event.shiftKey) studio.redo(); else studio.undo(); }
  };

  const move = (by: -1 | 1) => {
    if (at.step === 0) { if (at.beat + by >= 1 && at.beat + by <= at.beats) save((text) => moveBeat(text, at.beat, at.beat + by)); return; }
    if (at.step + by >= 1 && at.step + by <= at.steps) save((text) => moveStep(text, entry.lineNumber, at.beat, at.step + by));
    else if (at.beat + by >= 1 && at.beat + by <= at.beats) save((text) => moveStep(text, entry.lineNumber, at.beat + by, by < 0 ? 999 : 1));
  };

  const change = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const words = event.target.value.replace(/\r\n|\r|\n/g, ' ');
    const caret = event.target.selectionStart;
    // Typing "->" starts a new step at that place.
    if (caret >= 2 && words.length === value.length + 1 && words.slice(caret - 2, caret) === '->') {
      const rest = words.slice(0, caret - 2) + words.slice(caret);
      setDraft(rest);
      cut(rest, caret - 2, 'step');
      return;
    }
    setDraft(words);
  };

  const name = at.step === 0 ? `Beat ${at.beat}` : `Beat ${at.beat}, step ${at.step}`;
  return (
    <div className="flex items-start gap-1">
      <span
        draggable title={`Drag to move ${name}`} aria-hidden="true" className="mt-1.5 cursor-grab select-none px-1 text-fg-subtle"
        onDragStart={(event) => { event.dataTransfer.setData('text/x-auteur-line', JSON.stringify({ line: entry.lineNumber, beat: at.beat, step: at.step })); event.dataTransfer.effectAllowed = 'move'; }}
      >⋮⋮</span>
      <div className="min-w-0 flex-1">
        <textarea ref={ref} rows={1} value={value} aria-label={name} spellCheck={false} onChange={change} onKeyDown={keys} onBlur={() => save()} placeholder={at.step ? 'What happens in this step' : 'What happens in this beat'} className={`app-textarea w-full resize-none overflow-hidden px-2 py-1.5 text-sm text-fg ${at.step ? '' : 'font-semibold'}`} />
        {entry.tags.map((tag, i) => <TagBadge key={i} tag={tag} />)}
      </div>
      <span className="mt-1 flex shrink-0 gap-0.5">
        <button type="button" className="app-button app-quiet px-1.5" aria-label={`Move ${name} up`} title="Move up (Alt + arrow up)" onClick={() => move(-1)}>↑</button>
        <button type="button" className="app-button app-quiet px-1.5" aria-label={`Move ${name} down`} title="Move down (Alt + arrow down)" onClick={() => move(1)}>↓</button>
        <button type="button" className="app-button app-quiet px-1.5" aria-label={`Delete ${name}`} title={at.step ? 'Delete this step' : 'Delete this beat with its steps'} onClick={() => { setDraft(null); studio.edit((text) => deleteStep(text, entry.lineNumber)); }}>✕</button>
      </span>
    </div>
  );
};

type Dragged = { line: number; beat: number; step: number };
const readDrag = (event: React.DragEvent): Dragged | null => { try { return JSON.parse(event.dataTransfer.getData('text/x-auteur-line')); } catch { return null; } };

const Beat: React.FC<{ studio: AuteurStudio; state: MacroState; beats: number }> = ({ studio, state, beats }) => {
  const [over, setOver] = useState(-1);
  const steps = state.subStates.length;
  const drop = (step: number) => ({
    onDragOver: (event: React.DragEvent) => { if (event.dataTransfer.types.includes('text/x-auteur-line')) { event.preventDefault(); event.stopPropagation(); setOver(step); } },
    onDragLeave: () => setOver(-1),
    onDrop: (event: React.DragEvent) => {
      const from = readDrag(event);
      setOver(-1);
      if (!from) return;
      event.preventDefault(); event.stopPropagation();
      if (from.step === 0) studio.edit((text) => moveBeat(text, from.beat, state.index));
      else studio.edit((text) => moveStep(text, from.line, state.index, step || 999));
    },
  });
  return (
    <div className={`rounded-lg border bg-card p-3 ${over === 0 ? 'border-accent' : 'border-line'}`} {...drop(0)}>
      <div className="mb-1 text-xs font-semibold text-fg-muted">Beat {state.index}</div>
      <StepEditor key={state.firstLine.lineNumber} studio={studio} entry={state.firstLine} at={{ beat: state.index, step: 0, steps, beats }} />
      <div className="ml-4 mt-2 space-y-2 border-l-2 border-line pl-3">
        {state.subStates.map((sub, i) => (
          <div key={sub.lineNumber} className={over === i + 1 ? 'rounded border-t-2 border-accent' : ''} {...drop(i + 1)}>
            <StepEditor studio={studio} entry={sub} at={{ beat: state.index, step: i + 1, steps, beats }} />
          </div>
        ))}
      </div>
    </div>
  );
};

const SectionEditor: React.FC<{ studio: AuteurStudio; block: MacroBlock; index: number }> = ({ studio, block, index }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const was = useRef('');
  const ref = useGrow(draft ?? block.bodyText);
  const name = block.kind === 'CUSTOM' ? block.customName || 'Section' : block.kind.replace(/_/g, ' ');
  const save = () => {
    if (draft === null) return;
    const ok = studio.edit((text) => (parseAuteurScript(text).blocks[index]?.bodyText === was.current ? { text: setBlockBody(text, index, draft).text, error: setBlockBody(text, index, draft).error } : { text, error: CHANGED + draft }));
    if (ok) setDraft(null);
  };
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-fg-muted">{name}</span>
      <textarea ref={ref} rows={2} className="app-textarea w-full resize-none overflow-hidden px-2 py-1.5 text-sm text-fg" value={draft ?? block.bodyText} placeholder="Empty section"
        onChange={(event) => { if (draft === null) was.current = block.bodyText; setDraft(event.target.value); }} onBlur={save} onKeyDown={(event) => { if (event.key === 'Escape') setDraft(null); }} />
    </label>
  );
};

export const LiveView: React.FC<{ studio: AuteurStudio }> = ({ studio }) => {
  const { parsed } = studio;
  const [section, setSection] = useState('');
  const present = new Set(parsed.blocks.map((block) => (block.kind === 'CUSTOM' ? block.customName ?? '' : block.kind.replace(/_/g, ' ')).toUpperCase()));
  const beats = parsed.executionStates.length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
        <button type="button" className="app-button app-secondary" disabled={!studio.canUndo} onClick={studio.undo}>Undo</button>
        <button type="button" className="app-button app-secondary" disabled={!studio.canRedo} onClick={studio.redo}>Redo</button>
        <span>Enter or -&gt; makes a new step. Shift + Enter makes a new beat. Backspace at the start joins two lines. Tags: [CAM 01], Name says (tone) {'{words}'}, &lt;sound&gt;, (music), [[on-screen: text]].</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(260px,1fr)_minmax(0,2fr)]">
        <section aria-label="Sections" className="min-w-0 space-y-3">
          <h2 className="text-sm font-semibold text-fg">Sections</h2>
          {parsed.blocks.map((block, i) => (block.kind === 'EXECUTION' ? null : <SectionEditor key={`${i}-${block.kind}`} studio={studio} block={block} index={i} />))}
          <div className="flex gap-2">
            <select className="app-select min-w-0 flex-1 text-sm" aria-label="Section to add" value={section} onChange={(event) => setSection(event.target.value)}>
              <option value="">Choose a section</option>
              {SECTION_NAMES.filter((name) => name === 'PROP' || !present.has(name)).map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <button type="button" className="app-button app-secondary" disabled={!section} onClick={() => { studio.edit((text) => ({ text: addBlock(text, section).text, error: addBlock(text, section).error })); setSection(''); }}>Add section</button>
          </div>
        </section>
        <section aria-label="Beats" className="min-w-0 space-y-3">
          <h2 className="text-sm font-semibold text-fg">Beats</h2>
          {beats === 0 ? <p className="text-sm text-fg-muted">No beats yet. Add the first one.</p> : null}
          {parsed.executionStates.map((state) => <Beat key={state.index} studio={studio} state={state} beats={beats} />)}
          <button type="button" className="app-button app-secondary" onClick={() => studio.edit((text) => addBeat(text, beats))}>Add a beat</button>
        </section>
      </div>
    </div>
  );
};
