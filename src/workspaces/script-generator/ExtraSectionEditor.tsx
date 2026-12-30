import React, { useEffect, useState } from 'react';
import { DraftTextarea } from '../../components/DraftBoxes';
import { cleanLines, linesText } from './ui';
import { EXTRA_CHECKS, EXTRA_KINDS, DEFAULT_OPTIONS_COUNT, checksFor, limitText, withKind } from '../../scriptgen/extraBuilder.ts';
import type { ExtraCheck, ExtraKind, ExtraSection } from '../../scriptgen/types.ts';

/** A whole number in a box. It keeps what you type until you leave the box, and only a whole number inside the range reaches the section ("empty" where that is allowed). */
const SectionNumber: React.FC<{ label: string; hint: string; value: number | undefined; min: number; max: number; allowEmpty?: boolean; onChange: (value: number | undefined) => void }> = ({ label, hint, value, min, max, allowEmpty, onChange }) => {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => { setText(null); }, [value]);
  const shown = text ?? (value === undefined ? '' : String(value));
  const empty = shown.trim() === '';
  const parsed = empty ? Number.NaN : Number(shown);
  const valid = empty ? Boolean(allowEmpty) : Number.isInteger(parsed) && parsed >= min && parsed <= max;
  return (
    <label className="sg-field">
      <span className="sg-field__label">{label}</span>
      <input className="sg-input sg-num sg-num--limit" type="number" min={min} max={max} step={1} aria-label={label} aria-invalid={!valid} value={shown}
        onChange={(event) => {
          setText(event.target.value);
          const raw = event.target.value.trim();
          if (raw === '') { if (allowEmpty) onChange(undefined); return; }
          const n = Number(raw);
          if (Number.isInteger(n) && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => setText(null)} />
      <span className="sg-hint">{hint}</span>
      {!valid && <span className="sg-warning" role="alert">A whole number from {min} to {max}{allowEmpty ? ', or empty' : ''}.</span>}
    </label>
  );
};

type Props = {
  section: ExtraSection;
  index: number;
  total: number;
  onChange: (next: ExtraSection) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
};

/**
 * One section of an extra in the Library's builder (mockup 10e, the Add-section dialog): its name, its kind, its limit, its rules and the checks from the
 * fixed menu. A section with no kind is only rules (what the old folder had); choosing a kind makes it a place in the step 6 form.
 */
export const ExtraSectionEditor: React.FC<Props> = ({ section, index, total, onChange, onRemove, onMove }) => {
  const kind = section.kind;
  const checks = new Set<ExtraCheck>(section.checks ?? []);
  const offered = kind ? checksFor(kind) : [];
  const toggle = (check: ExtraCheck, on: boolean) => onChange({ ...section, checks: EXTRA_CHECKS.map((entry) => entry.check).filter((entry) => (entry === check ? on : checks.has(entry))) });
  return (
    <div className="sg-card" data-section={section.name}>
      <div className="sg-editor__head">
        <strong>Section {index + 1}{kind ? <span className="sg-hint"> · {limitText(section)}</span> : <span className="sg-hint"> · rules only (not in the form)</span>}</strong>
        <div className="sg-actions">
          <button type="button" className="app-button app-secondary" disabled={index === 0} aria-label={`Move section ${index + 1} up`} onClick={() => onMove(-1)}>↑</button>
          <button type="button" className="app-button app-secondary" disabled={index === total - 1} aria-label={`Move section ${index + 1} down`} onClick={() => onMove(1)}>↓</button>
          <button type="button" className="app-button app-secondary" aria-label={`Remove section ${index + 1}`} onClick={onRemove}>Remove</button>
        </div>
      </div>
      <div className="sg-grid">
        <label className="sg-field"><span className="sg-field__label">Name</span>
          <input className="sg-input" aria-label={`Section ${index + 1} name`} value={section.name} onChange={(event) => onChange({ ...section, name: event.target.value })} /></label>
        <label className="sg-field"><span className="sg-field__label">Kind</span>
          <select className="sg-input" aria-label={`Section ${index + 1} kind`} value={kind ?? ''} onChange={(event) => onChange(withKind(section, (event.target.value || undefined) as ExtraKind | undefined))}>
            <option value="">Rules only (not in the form)</option>
            {EXTRA_KINDS.map((entry) => <option key={entry.kind} value={entry.kind}>{entry.label}</option>)}
          </select>
          {kind && <span className="sg-hint">{EXTRA_KINDS.find((entry) => entry.kind === kind)?.help}</span>}</label>
      </div>
      {(kind === 'text' || kind === 'list' || kind === 'options') && (
        <div className="sg-limit-grid">
          {kind === 'list' && <SectionNumber label={`Section ${index + 1} most lines`} hint="lines (empty: any number)" value={section.count} min={1} max={50} allowEmpty onChange={(count) => onChange({ ...section, count })} />}
          {kind === 'options' && <SectionNumber label={`Section ${index + 1} number of options`} hint={`options to write (2 to 6; ${DEFAULT_OPTIONS_COUNT} when empty)`} value={section.count} min={2} max={6} allowEmpty onChange={(count) => onChange({ ...section, count })} />}
          <SectionNumber label={`Section ${index + 1} most characters`} hint={kind === 'text' ? 'characters in all (empty: no limit)' : 'characters in one item (empty: no limit)'} value={section.max} min={1} max={5000} allowEmpty onChange={(max) => onChange({ ...section, max })} />
        </div>
      )}
      {kind === 'choice' && (
        <label className="sg-field"><span className="sg-field__label">Answers (one per line; empty means yes and no)</span>
          <DraftTextarea className="sg-input sg-textarea" rows={3} aria-label={`Section ${index + 1} answers`} value={section.choices ?? []} format={linesText} parse={cleanLines}
            onChange={(choices) => onChange({ ...section, choices })} /></label>
      )}
      <label className="sg-field"><span className="sg-field__label">Rules (what the writer, human or model, must follow)</span>
        <textarea className="sg-input sg-textarea" rows={3} aria-label={`Section ${index + 1} rules`} value={section.rules} onChange={(event) => onChange({ ...section, rules: event.target.value })} /></label>
      {kind && (
        <fieldset className="sg-field">
          <legend className="sg-field__label">Checks</legend>
          <div className="sg-chips">
            {EXTRA_CHECKS.filter((entry) => offered.includes(entry.check)).map((entry) => (
              <label key={entry.check} className="sg-chip" title={entry.help}><input type="checkbox" aria-label={`Section ${index + 1} check: ${entry.label}`} checked={checks.has(entry.check)} onChange={(event) => toggle(entry.check, event.target.checked)} /> {entry.label}</label>
            ))}
            {kind !== 'chapters' && <label className="sg-chip"><input type="checkbox" aria-label={`Section ${index + 1} may be left empty`} checked={Boolean(section.optional)} onChange={(event) => onChange({ ...section, optional: event.target.checked || undefined })} /> May be left empty</label>}
            {offered.length === 0 && kind === 'chapters' && <span className="sg-hint">The chapters are worked out from the shots, so there is nothing to check.</span>}
          </div>
        </fieldset>
      )}
    </div>
  );
};

export default ExtraSectionEditor;
