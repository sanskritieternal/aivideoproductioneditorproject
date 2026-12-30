import React from 'react';
import { NumberBox } from './DraftBoxes';
import type { ShotPrompt } from '../types';
import { knowledgeConflicts, listKnowledge, type KnowledgeKind } from '../knowledge/registry';

type Patch = Partial<Pick<ShotPrompt, 'compositionPresetId' | 'weatherPresetId' | 'eyelinePresetId' | 'screenSideId' | 'focalLengthMm' | 'apertureStop' | 'focusDistanceM'>>;

const selectClass = 'w-full bg-panel text-fg text-xs p-2 rounded border border-line-strong focus:border-accent';
const labelClass = 'text-[10px] uppercase tracking-wide text-fg-subtle';

const KindSelect: React.FC<{ kind: KnowledgeKind; label: string; value?: string; onChange: (id: string | undefined) => void; automationId: string }> = ({ kind, label, value, onChange, automationId }) => (
  <div>
    <label className={labelClass}>{label}</label>
    <select aria-label={label} data-automation-id={automationId} className={selectClass} value={value || ''} onChange={(event) => onChange(event.target.value || undefined)}>
      <option value="">None</option>
      {listKnowledge(kind).map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
    </select>
  </div>
);

const NumberField: React.FC<{ boxKey: number; label: string; value?: number; min: number; max: number; step: number; placeholder: string; onChange: (value: number | undefined) => void; automationId: string }> = ({ boxKey, label, value, min, max, step, placeholder, onChange, automationId }) => (
  <div>
    <label className={labelClass}>{label}</label>
    <NumberBox key={boxKey} allowEmpty aria-label={label} data-automation-id={automationId} className={selectClass} min={min} max={max} step={step} placeholder={placeholder} value={value} onChange={onChange} />
  </div>
);

/**
 * How the frame is built and what the camera does with focus, for one shot: composition, weather, eyeline, screen side, focal length,
 * aperture and focus distance. The choices that work against each other (a fisheye lens on a close-up, a rack focus in deep focus) are listed
 * under the controls, the same checks the agent tools run. The words go into the picture prompt; image models follow them loosely.
 */
const ShotLookPanel: React.FC<{ shot: ShotPrompt; onChange: (patch: Patch) => void }> = ({ shot, onChange }) => {
  const conflicts = knowledgeConflicts({
    shotType: shot.shotTypePresetId, lighting: shot.lightingPresetId, lens: shot.lensPresetId, movement: shot.cameraMovementPreset,
    composition: shot.compositionPresetId, weather: shot.weatherPresetId, eyeline: shot.eyelinePresetId, screenSide: shot.screenSideId,
  });
  const id = (part: string) => `shot.${shot.shot}.look.${part}`;
  return (
    <div className="col-span-2 space-y-2" data-automation-id={id('panel')}>
      <div className="grid grid-cols-2 gap-2">
        <KindSelect kind="composition" label="Composition" value={shot.compositionPresetId} onChange={(value) => onChange({ compositionPresetId: value })} automationId={id('composition')} />
        <KindSelect kind="weather" label="Weather" value={shot.weatherPresetId} onChange={(value) => onChange({ weatherPresetId: value })} automationId={id('weather')} />
        <KindSelect kind="eyeline" label="Eyeline" value={shot.eyelinePresetId} onChange={(value) => onChange({ eyelinePresetId: value })} automationId={id('eyeline')} />
        <KindSelect kind="screenSide" label="Screen side" value={shot.screenSideId} onChange={(value) => onChange({ screenSideId: value })} automationId={id('screenSide')} />
        <NumberField boxKey={shot.shot} label="Focal length (mm)" value={shot.focalLengthMm} min={8} max={800} step={1} placeholder="from the lens" onChange={(value) => onChange({ focalLengthMm: value })} automationId={id('focal')} />
        <NumberField boxKey={shot.shot} label="Aperture (f-stop)" value={shot.apertureStop} min={0.95} max={32} step={0.1} placeholder="e.g. 2.8" onChange={(value) => onChange({ apertureStop: value })} automationId={id('aperture')} />
        <NumberField boxKey={shot.shot} label="Focus distance (m)" value={shot.focusDistanceM} min={0.1} max={1000} step={0.1} placeholder="e.g. 2" onChange={(value) => onChange({ focusDistanceM: value })} automationId={id('focus')} />
      </div>
      {conflicts.length > 0 ? (
        <ul className="space-y-1" data-automation-id={id('conflicts')}>
          {conflicts.map((conflict) => (
            <li key={conflict.id} className={`text-[11px] rounded border px-2 py-1 ${conflict.severity === 'avoid' ? 'border-danger/40 text-danger' : 'border-line text-fg-muted'}`}>
              <strong>{conflict.severity === 'avoid' ? 'Avoid: ' : 'Check: '}</strong>{conflict.message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

export default ShotLookPanel;
