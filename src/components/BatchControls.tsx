import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AUTONOMOUS_LOCK_REASON, isAutonomousLocked, subscribeAutonomousLock } from '../services/autonomousLock';
import { createPortal } from 'react-dom';
import type { BatchItem } from '../services/batchRun';
import type { BatchRunController } from '../hooks/useBatchRun';
import { PauseIcon, PlayIcon, RedoIcon, XIcon } from './icons';
import { useGenerationLanes } from '../hooks/useGenerationLanes';
import { GENERATION_LANES_MAX, GENERATION_LANES_MIN, setGenerationLanes, type GenerationLaneKind } from '../services/generationLanes';
import { readEndpointKey, readEndpoints } from '../services/customEndpoints';
import { fetchPlanLimit, pickPlanEndpoint } from '../services/veoStudioPlanLimit';
import { notify } from '../services/appDialogs';
import { ProviderErrorText } from './ProviderErrorText';

type Props = {
  batch: BatchRunController;
  items: BatchItem[];
  /** Verb on the start button, e.g. "Generate" or "Film". */
  verb: string;
  /** Which kind of work this page makes: pictures (Concept, Storyboard) or clips (Filming). Each has its own "at once" number; Project Setup shows both. */
  laneKind?: GenerationLaneKind;
  /** Extra words after the count, e.g. "in scene 3". */
  scope?: string;
  disabled?: boolean;
  disabledReason?: string;
};

type PickerMode = 'selected' | 'from';

/** How many pictures or clips of one kind are made at the same time. One number for Concept, Storyboard and Filming; take it from the provider plan. */
const LanesControl: React.FC<{ kind?: GenerationLaneKind }> = ({ kind }) => {
  const [lanes, setLanes] = useGenerationLanes(kind);
  const [reading, setReading] = useState(false);
  // With a key saved for a VEO Studio endpoint, the number can be read from the plan instead of typed.
  const planEndpoint = pickPlanEndpoint(readEndpoints(), (id) => Boolean(readEndpointKey(id)));
  const readPlan = async () => {
    if (!planEndpoint || reading) return;
    setReading(true);
    const result = await fetchPlanLimit({ baseUrl: planEndpoint.baseUrl, apiKey: readEndpointKey(planEndpoint.id) });
    setReading(false);
    if (result.ok) {
      // The plan counts pictures and clips separately but gives the same number to both, so this sets both kinds.
      setGenerationLanes(result.limit);
      notify(`Your VEO Studio plan${result.plan ? ` (${result.plan})` : ''} allows ${result.limit} at the same time. The number is set to ${result.limit}.`, { tone: 'info' });
    } else {
      notify(`Could not read your VEO Studio plan: ${'error' in result ? result.error : 'no answer'}`, { tone: 'warning' });
    }
  };
  return (
    <>
      <label className="batch-controls__lanes" title="How many pictures, and how many clips, are made at the same time (each kind has its own places, as at VEO Studio). Set it to what your provider plan allows (VEO Studio: 4, 8, 12, 16, 20). It is the most that the Concept, Storyboard and Filming batches make together of one kind. Shots that start from the end of the clip before them still go in order. If the provider says too many, the batch lowers it for a while by itself. Applies to the next batch.">
        <span>{kind === 'image' ? 'Pictures at once' : kind === 'video' ? 'Clips at once' : 'At the same time'}</span>
        <input
          type="number" className="app-input" min={GENERATION_LANES_MIN} max={GENERATION_LANES_MAX} value={lanes}
          aria-label="Generations at the same time"
          onChange={(event) => { if (event.target.value !== '') setLanes(Number(event.target.value)); }}
        />
      </label>
      {planEndpoint && (
        <button type="button" className="app-button app-secondary text-xs" disabled={reading} onClick={() => { void readPlan(); }} title="Ask your VEO Studio account how many may run at the same time and set the number to that">
          {reading ? 'Reading…' : 'From my plan'}
        </button>
      )}
    </>
  );
};

const Menu: React.FC<{ label: React.ReactNode; className: string; title?: string; disabled?: boolean; children: (close: () => void) => React.ReactNode }> = ({ label, className, title, disabled, children }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="batch-menu" ref={ref}>
      <button type="button" className={className} title={title} disabled={disabled} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {label}
      </button>
      {open && <div className="batch-menu__list" role="menu">{children(() => setOpen(false))}</div>}
    </div>
  );
};

const MenuItem: React.FC<{ onSelect: () => void; disabled?: boolean; hint?: string; children: React.ReactNode }> = ({ onSelect, disabled, hint, children }) => (
  <button type="button" role="menuitem" className="batch-menu__item" disabled={disabled} onClick={onSelect}>
    <span>{children}</span>
    {hint && <span className="batch-menu__hint">{hint}</span>}
  </button>
);

const BatchPicker: React.FC<{
  mode: PickerMode;
  items: BatchItem[];
  failedIds: string[];
  nounMany: string;
  verb: string;
  onClose: () => void;
  onRunSelected: (ids: string[]) => void;
  onRunFrom: (id: string, redoDone: boolean) => void;
}> = ({ mode, items, failedIds, nounMany, verb, onClose, onRunSelected, onRunFrom }) => {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [fromId, setFromId] = useState<string>('');
  const [redoDone, setRedoDone] = useState(false);
  const [search, setSearch] = useState('');
  const failed = useMemo(() => new Set(failedIds), [failedIds]);
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? items.filter((item) => `${item.label} ${item.group || ''}`.toLowerCase().includes(term)) : items;
  }, [items, search]);
  const groups = useMemo(() => {
    const map = new Map<string, BatchItem[]>();
    for (const item of shown) map.set(item.group || '', [...(map.get(item.group || '') || []), item]);
    return [...map.entries()];
  }, [shown]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const runnable = (list: BatchItem[]) => list.filter((item) => !item.blocked);
  const setMany = (list: BatchItem[], on: boolean) => setPicked((previous) => {
    const next = new Set(previous);
    for (const item of runnable(list)) { if (on) next.add(item.id); else next.delete(item.id); }
    return next;
  });
  const fromIndex = items.findIndex((item) => item.id === fromId);
  const fromCount = fromIndex < 0 ? 0 : items.slice(fromIndex).filter((item) => !item.blocked && (redoDone || !item.done)).length;
  const pickedCount = items.filter((item) => picked.has(item.id) && !item.blocked).length;

  // The page header that holds the controls clips fixed children, so the dialog is drawn on the body.
  return createPortal(
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="batch-picker" role="dialog" aria-modal="true" aria-labelledby="batch-picker-title">
        <div className="batch-picker__head">
          <h2 id="batch-picker-title" className="app-confirm__title">{mode === 'selected' ? `Choose ${nounMany} to regenerate` : 'Choose where to start'}</h2>
          <button type="button" className="app-notice__close" aria-label="Close" onClick={onClose}><XIcon className="w-3.5 h-3.5" /></button>
        </div>
        <p className="batch-picker__lead">
          {mode === 'selected'
            ? 'Each chosen item gets a new version. The current one stays in its version list.'
            : 'The batch runs from the item you pick to the last one, in order.'}
        </p>
        <div className="batch-picker__tools">
          <input className="app-confirm__input" type="search" placeholder="Search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search items" />
          {mode === 'selected' && (
            <div className="batch-picker__quick">
              <button type="button" className="app-button app-secondary text-xs" onClick={() => setMany(shown, true)}>All</button>
              <button type="button" className="app-button app-secondary text-xs" onClick={() => setPicked(new Set())}>None</button>
              <button type="button" className="app-button app-secondary text-xs" onClick={() => setPicked(new Set(runnable(shown).filter((item) => item.done).map((item) => item.id)))}>With a result</button>
              <button type="button" className="app-button app-secondary text-xs" onClick={() => setPicked(new Set(runnable(shown).filter((item) => !item.done).map((item) => item.id)))}>Without a result</button>
              {failedIds.length > 0 && <button type="button" className="app-button app-secondary text-xs" onClick={() => setPicked(new Set(runnable(shown).filter((item) => failed.has(item.id)).map((item) => item.id)))}>Failed last time</button>}
            </div>
          )}
        </div>
        <div className="batch-picker__list">
          {groups.length === 0 && <p className="batch-picker__empty">Nothing matches.</p>}
          {groups.map(([group, list]) => {
            const open = runnable(list);
            const allOn = open.length > 0 && open.every((item) => picked.has(item.id));
            return (
              <section key={group || 'all'} className="batch-picker__group">
                {group && (
                  <header className="batch-picker__group-head">
                    <span>{group}</span>
                    {mode === 'selected' && open.length > 1 && (
                      <button type="button" className="batch-picker__group-toggle" onClick={() => setMany(list, !allOn)}>{allOn ? 'Clear' : 'Select'} {open.length}</button>
                    )}
                  </header>
                )}
                {list.map((item) => (
                  <label key={item.id} className={`batch-picker__row ${item.blocked ? 'batch-picker__row--blocked' : ''}`} title={item.blocked || undefined}>
                    {mode === 'selected'
                      ? <input type="checkbox" checked={picked.has(item.id)} disabled={Boolean(item.blocked)} onChange={(event) => setMany([item], event.target.checked)} />
                      : <input type="radio" name="batch-from" checked={fromId === item.id} disabled={Boolean(item.blocked)} onChange={() => setFromId(item.id)} />}
                    <span className="batch-picker__label">{item.label}</span>
                    <span className={`batch-picker__state ${item.blocked ? 'is-blocked' : failed.has(item.id) ? 'is-failed' : item.done ? 'is-done' : ''}`}>
                      {item.blocked ? item.blocked : failed.has(item.id) ? 'Failed last time' : item.done ? 'Has a result' : 'Not made yet'}
                    </span>
                  </label>
                ))}
              </section>
            );
          })}
        </div>
        {mode === 'from' && (
          <label className="batch-picker__option">
            <input type="checkbox" checked={redoDone} onChange={(event) => setRedoDone(event.target.checked)} />
            <span>Also redo items that already have a result (a new version is added)</span>
          </label>
        )}
        <div className="app-confirm__actions">
          <button type="button" className="app-button app-secondary" onClick={onClose}>Cancel</button>
          {mode === 'selected'
            ? <button type="button" className="app-button app-primary" disabled={pickedCount === 0} onClick={() => onRunSelected(items.filter((item) => picked.has(item.id)).map((item) => item.id))}>Regenerate {pickedCount} selected</button>
            : <button type="button" className="app-button app-primary" disabled={fromCount === 0} onClick={() => onRunFrom(fromId, redoDone)}>{verb} {fromCount} from here</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
};

const PriceDialog: React.FC<{ provider: string; current: number | null; onSave: (value: number | null) => void; onClose: () => void }> = ({ provider, current, onSave, onClose }) => {
  const [text, setText] = useState(current === null ? '' : String(current));
  const parsed = text.trim() === '' ? null : Number(text);
  const valid = parsed === null || (Number.isFinite(parsed) && parsed >= 0);
  return createPortal(
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="app-confirm" role="dialog" aria-modal="true" aria-label="Price per item">
        <h3 className="app-confirm__title">Price per item: {provider}</h3>
        <p className="app-confirm__message">The app cannot know what {provider} charges. Type what one item costs you (credits or money, any unit you track) and the start dialog will show the total. Leave empty to hide the cost.</p>
        <input className="app-input" type="number" min={0} step="any" inputMode="decimal" autoFocus value={text} aria-label="Price per item" onChange={(event) => setText(event.target.value)} />
        <div className="app-confirm__actions">
          <button type="button" className="app-button app-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="app-button app-primary" disabled={!valid} onClick={() => { onSave(parsed); onClose(); }}>Save</button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

const FailedList: React.FC<{ failures: BatchRunController['failures'] }> = ({ failures }) => {
  if (failures.length === 0) return null;
  return (
    <Menu className="app-button app-secondary batch-controls__failed" title="Show which items failed and why" label={<>{failures.length} failed ▾</>}>
      {() => (
        <div className="batch-failed" role="list" aria-label="Failed items">
          {failures.map((failure, index) => (
            <div key={`${failure.id}-${index}`} className="batch-failed__row" role="listitem">
              <strong>{failure.label}</strong>
              <ProviderErrorText error={failure.error || 'No reason was reported.'} />
            </div>
          ))}
        </div>
      )}
    </Menu>
  );
};

export const BatchControls: React.FC<Props> = ({ batch, items, verb, laneKind, scope, disabled: disabledProp, disabledReason: reasonProp }) => {
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const [pricing, setPricing] = useState(false);
  const autonomousLocked = useSyncExternalStore(subscribeAutonomousLock, isAutonomousLocked);
  const disabled = disabledProp || autonomousLocked;
  const disabledReason = autonomousLocked ? AUTONOMOUS_LOCK_REASON : reasonProp;
  const runnable = items.filter((item) => !item.blocked);
  const remaining = runnable.filter((item) => !item.done).length;
  const outOfDate = runnable.filter((item) => item.stale).length;
  const withResult = runnable.filter((item) => item.done).length;
  const status = batch.snapshot?.status;
  const failedIds = batch.lastFailed.map((failure) => failure.id);
  const where = scope ? ` ${scope}` : '';

  if (batch.active) {
    const held = status === 'paused';
    return (
      <div className="batch-controls batch-controls--running" role="group" aria-label="Batch progress">
        <span className={`batch-controls__status ${held ? 'is-paused' : ''}`} role="status" aria-live="polite">
          {!held && status !== 'stopping' && <span className="pk-spinner" aria-hidden="true" />}
          <span>
            {status === 'stopping' ? 'Stopping after the current item… ' : status === 'pausing' ? 'Pausing after the current item… ' : held ? 'Paused · ' : ''}
            {batch.progressText}
          </span>
        </span>
        <FailedList failures={batch.failures} />
        {status === 'running' && (
          <button type="button" className="app-button app-secondary" onClick={batch.pause} title="Finish the item being made, then wait">
            <PauseIcon className="w-4 h-4" /> Pause
          </button>
        )}
        {(status === 'paused' || status === 'pausing') && (
          <button type="button" className="app-button app-primary" onClick={batch.resume}>
            <PlayIcon className="w-4 h-4" /> Resume
          </button>
        )}
        {status !== 'stopping' && (
          <button type="button" className="app-button app-secondary" onClick={batch.stop} title="End the batch. Finished items are kept.">
            <XIcon className="w-4 h-4" /> Stop
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="batch-controls" role="group" aria-label="Batch controls">
      {batch.checkpoint && (
        <span className="batch-controls__resume" role="status">
          <span>An unfinished batch was found: {batch.checkpoint.completed.length} done, {batch.checkpointLeft} left.</span>
          <button type="button" className="app-button app-primary text-xs" onClick={batch.resumeCheckpoint}>Resume it</button>
          <button type="button" className="app-button app-secondary text-xs" onClick={batch.discardCheckpoint}>Discard</button>
        </span>
      )}
      <FailedList failures={batch.failures} />
      {remaining > 0 && !disabledProp && (
        <span className="batch-controls__status" role="status" title="Expected time, disk space and cost for the remaining items">{batch.estimateFor(remaining)}</span>
      )}
      {runnable.length > 0 && remaining === 0 && !disabledProp && (
        <span className="batch-controls__status" role="status">{withResult} of {runnable.length} done</span>
      )}
      {failedIds.length > 0 && (
        <button type="button" className="app-button app-secondary" disabled={disabled} onClick={() => { void batch.start('failed'); }} title="Run only the items that failed in the last batch">
          <RedoIcon className="w-4 h-4" /> Retry {failedIds.length} failed
        </button>
      )}
      {outOfDate > 0 && !disabledProp && (
        <button type="button" className="app-button app-secondary" disabled={disabled} title={`${outOfDate} ${outOfDate === 1 ? batch.noun(1) : batch.noun(outOfDate)} no longer match what you changed (prompt, camera, cast, place or motion). Makes new versions of just those; the current ones are kept.`} onClick={() => { void batch.start('outOfDate'); }}>
          <RedoIcon className="w-4 h-4" /> Redo {outOfDate} out of date
        </button>
      )}
      <Menu className="app-button app-secondary" disabled={disabled || runnable.length === 0} title={disabled ? disabledReason : 'Make new versions of items that already have a result'} label={<><RedoIcon className="w-4 h-4" /> Regenerate ▾</>}>
        {(close) => (
          <>
            <MenuItem onSelect={() => { close(); void batch.start('all'); }} hint="New versions; current ones are kept">All {runnable.length}{where}</MenuItem>
            <MenuItem onSelect={() => { close(); setPicker('selected'); }} hint="Tick the ones to redo">Selected…</MenuItem>
          </>
        )}
      </Menu>
      {batch.sharedLanes && <LanesControl kind={laneKind} />}
      <div className="batch-controls__split">
        <button type="button" className={`app-button ${remaining === 0 ? 'app-secondary' : 'app-primary'}`} disabled={disabled || remaining === 0} title={disabled ? disabledReason : remaining === 0 ? `Every ${batch.noun(1)} already has a result` : `Run the ${remaining} without a result, in order`} onClick={() => { void batch.start('remaining'); }}>
          <PlayIcon className="w-4 h-4" /> {verb} remaining ({remaining}){where}
        </button>
        <Menu className={`app-button ${remaining === 0 ? 'app-secondary' : 'app-primary'} batch-controls__more`} disabled={disabled || runnable.length === 0} title="More ways to start" label={<span aria-label="More ways to start">▾</span>}>
          {(close) => (
            <>
              <MenuItem disabled={remaining === 0} onSelect={() => { close(); void batch.start('remaining'); }} hint="Skips the ones already made">Remaining ({remaining})</MenuItem>
              <MenuItem onSelect={() => { close(); void batch.start('all'); }} hint={withResult ? `Redoes the ${withResult} already made` : 'Every item, in order'}>From the first, one by one ({runnable.length})</MenuItem>
              <MenuItem onSelect={() => { close(); setPicker('from'); }} hint="Pick the starting item">From a chosen item…</MenuItem>
              {batch.provider && <MenuItem onSelect={() => { close(); setPricing(true); }} hint={batch.price === null ? 'Shows cost before a batch' : `Now ${batch.price}`}>Set price per item…</MenuItem>}
            </>
          )}
        </Menu>
      </div>
      {pricing && batch.provider && <PriceDialog provider={batch.provider} current={batch.price} onSave={batch.setPrice} onClose={() => setPricing(false)} />}
      {picker && (
        <BatchPicker
          mode={picker}
          items={items}
          failedIds={failedIds}
          nounMany={batch.noun(2)}
          verb={verb}
          onClose={() => setPicker(null)}
          onRunSelected={(ids) => { setPicker(null); void batch.start('selected', { selectedIds: ids }); }}
          onRunFrom={(id, redoDone) => { setPicker(null); void batch.start('from', { fromId: id, redoDone }); }}
        />
      )}
    </div>
  );
};
