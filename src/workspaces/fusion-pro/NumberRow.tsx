import React from 'react';
import { NumberBox } from '../../components/DraftBoxes';
import { clampNumber } from '../fusion-shared/paramSchema';

const fmt = (value: number, step: number) => (step >= 1 ? String(Math.round(value)) : value.toFixed(step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3));

export const NumberRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange(value: number): void;
  keyState?: 'none' | 'animated' | 'key';
  onKey?(): void;
  onPrevKey?(): void;
  onNextKey?(): void;
  automationId: string;
}> = ({ label, value, min, max, step, unit, onChange, keyState, onKey, onPrevKey, onNextKey, automationId }) => {
  const scrub = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const start = value;
    const range = max - min;
    const move = (ev: PointerEvent) => {
      const delta = ((ev.clientX - startX) / 300) * Math.min(range, step * 200) * (ev.shiftKey ? 0.1 : 1);
      onChange(clampNumber(Math.round((start + delta) / step) * step, min, max));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div className="pe-row" data-automation-id={automationId}>
      {onKey ? (
        <button type="button" className={`pe-key pe-key--${keyState ?? 'none'}`} onClick={onKey} title={keyState === 'key' ? 'Remove keyframe' : 'Set keyframe'} data-automation-id={`${automationId}-key`}>
          <span />
        </button>
      ) : (
        <span className="pe-key pe-key--off" />
      )}
      <span className="pe-label" onPointerDown={scrub} title="Drag to change (Shift = fine)">
        {label}
      </span>
      <input
        className="pe-slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={clampNumber(value, min, max)}
        onChange={(event) => onChange(Number(event.target.value))}
        data-automation-id={`${automationId}-slider`}
      />
      <NumberBox
        key={automationId}
        className="pe-number"
        step={step}
        min={min}
        max={max}
        keepOutside
        value={value}
        format={(entry) => fmt(entry, step)}
        onChange={(next) => { if (next !== undefined) onChange(next); }}
        data-automation-id={`${automationId}-input`}
      />
      {unit && <span className="pe-unit">{unit}</span>}
      {keyState && keyState !== 'none' && (
        <span className="pe-keynav">
          <button type="button" onClick={onPrevKey} title="Previous keyframe" data-automation-id={`${automationId}-prev`}>‹</button>
          <button type="button" onClick={onNextKey} title="Next keyframe" data-automation-id={`${automationId}-next`}>›</button>
        </span>
      )}
    </div>
  );
};
