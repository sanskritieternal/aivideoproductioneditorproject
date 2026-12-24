/** Small shared parts of Auteur Script Studio. */
import { formatDayTime } from '../../utils/formatDay';
import React from 'react';
import { PriceLine } from '../../components/PriceLine';
import { getPipelineTextAvailability } from '../../services/pipelineTextService.ts';
import { textModelName, textModelPrice } from '../../series/textModelPrice';
import type { InlineTag } from '../types.ts';

/** Text colour on the normal card, so the badge is readable in dark and light. */
export const TAG_CLASS: Record<InlineTag['kind'], string> = {
  camera: 'border-accent text-accent-strong', dialogue: 'border-success text-success', foley: 'border-warn text-warn', music: 'border-line-strong text-fg', onScreenText: 'border-danger text-danger',
};
export const TAG_LABELS: Record<InlineTag['kind'], string> = { camera: 'Camera', dialogue: 'Speech', foley: 'Sound', music: 'Music', onScreenText: 'Text' };

export const TagBadge: React.FC<{ tag: InlineTag }> = ({ tag }) => (
  <span title={tag.raw} className={`mr-1 mt-1 inline-block max-w-full truncate rounded-full border bg-inset px-2 py-0.5 text-[11px] font-semibold ${TAG_CLASS[tag.kind]}`}>
    {TAG_LABELS[tag.kind]}{tag.kind === 'camera' && tag.cameraSlot ? ` ${tag.cameraSlot}` : ''}{tag.kind === 'dialogue' ? ` ${tag.speaker}` : ''}
    {tag.kind !== 'camera' && tag.kind !== 'dialogue' && tag.text ? `: ${tag.text.length > 24 ? `${tag.text.slice(0, 24)}…` : tag.text}` : ''}
  </span>
);

/** A button that asks the chosen text model, with its name and price beside it, or the reason why it cannot run. */
export const TextModelButton: React.FC<{ label: string; busy: string; disabled?: boolean; primary?: boolean; onClick: () => void }> = ({ label, busy, disabled, primary, onClick }) => {
  const ready = getPipelineTextAvailability();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button type="button" className={`app-button ${primary ? 'app-primary' : 'app-secondary'}`} disabled={disabled || Boolean(busy) || !ready.available} onClick={onClick}>{label} with {textModelName()}</button>
      <PriceLine ask={textModelPrice()} />
      {ready.available ? null : <span className="text-xs text-warn">{ready.reason}</span>}
    </span>
  );
};

export const when = (iso: string): string => { const date = new Date(iso); return Number.isNaN(date.getTime()) ? iso : formatDayTime(date); };
