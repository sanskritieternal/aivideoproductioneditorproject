/** Hook, turn and cliffhanger, judged by the text model, each with the line it stands on (plan 103, IMP-02). */
import React from 'react';
import { CHECK_NAMES, checkIsFor, checkScript, type CheckItem, type ScriptCheck } from './scriptChecklist';
import { AiButton, useTextModel } from './seriesUi';

const MARK: Record<CheckItem['state'], { text: string; className: string }> = { yes: { text: 'Found', className: 'text-success' }, no: { text: 'Not found', className: 'text-warn' }, unproven: { text: 'No proof', className: 'text-warn' } };

export const ChecklistPanel: React.FC<{ script: string; seconds?: number; format?: string; check: ScriptCheck | null; onCheck: (check: ScriptCheck) => void; title?: string }> = ({ script, seconds, format, check, onCheck, title = 'Peak-Moment Pacing Checklist' }) => {
  const { busy, run } = useTextModel();
  const fresh = checkIsFor(check, script);
  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <h3 className="mb-2 text-sm font-semibold text-fg">{title}</h3>
      <p className="mb-3 text-xs text-fg-muted">The text model reads the script in its own language and names the line it means.</p>
      <ul className="mb-3 space-y-2">
        {(['hook', 'turn', 'cliffhanger'] as const).map((id) => {
          const item = check?.items.find((entry) => entry.id === id);
          return (
            <li key={id} className="rounded-lg border border-line bg-surface p-2">
              <div className="flex items-baseline justify-between gap-2 text-xs"><span className="font-semibold text-fg">{CHECK_NAMES[id]}</span><span className={item && fresh ? MARK[item.state].className : 'text-fg-muted'}>{!item ? 'Not checked yet' : fresh ? MARK[item.state].text : 'Text changed'}</span></div>
              {item && <p className="mt-1 text-[11px] text-fg-muted">{item.why}</p>}
              {item?.quote && <blockquote className="mt-1 border-l-2 border-accent pl-2 text-xs text-fg" dir="auto">{item.quote}</blockquote>}
            </li>
          );
        })}
      </ul>
      {check && !fresh && <p className="mb-2 text-xs text-warn">The script has changed since this check. Check it again.</p>}
      <AiButton name="Check" busy={busy} disabled={!script.trim()} onClick={() => { void run('Check', async (ask) => onCheck(await checkScript(script, ask, seconds, format))); }} />
    </section>
  );
};
