import React, { useState } from 'react';
import type { ShotPrompt } from '../types';
import { takeInUseIndex, takesOf, type ShotTakeKind } from '../utils/shotTakes';
import { TakeViewer } from './TakeViewer';

type Props = {
  shot: ShotPrompt;
  kind: ShotTakeKind;
  /** Open with two takes side by side. The button is then only there when a shot has two. */
  compare?: boolean;
  label: string;
  className?: string;
  onUse?: (url: string) => void;
};

/** A button that opens the large view of one shot's takes. */
export const ShotTakesButton: React.FC<Props> = ({ shot, kind, compare = false, label, className, onUse }) => {
  const [open, setOpen] = useState(false);
  const takes = takesOf(shot, kind);
  if (takes.length < (compare ? 2 : 1)) return null;
  return (
    <>
      <button type="button" className={className || 'app-button app-secondary text-xs'} onClick={() => setOpen(true)}>{label}</button>
      {open && <TakeViewer title={shot.shotLabel || `Shot ${shot.shot}`} kind={kind} takes={takes} currentIndex={takeInUseIndex(shot, kind)} compare={compare} onUse={onUse} onClose={() => setOpen(false)} />}
    </>
  );
};
