import React, { useRef } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import type { LipSyncRequest, LipSyncSource, LipSyncVoice } from '../services/lipSyncRun';
import LipSyncForm from './LipSyncForm';

type Props = { source: LipSyncSource; voices: LipSyncVoice[]; speed?: number; ramped?: boolean; onStart: (request: LipSyncRequest) => void; onClose: () => void };

/** The lip sync choices for one clip. The dialog closes when the job starts; Activity shows its progress. */
const LipSyncDialog: React.FC<Props> = ({ source, voices, speed, ramped, onStart, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, true, onClose);
  return (
    <div className="app-confirm__backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} className="app-confirm" role="dialog" aria-modal="true" aria-labelledby="lip-sync-title" data-automation-id="lip-sync.dialog" style={{ maxWidth: 520, maxHeight: '90vh', overflowY: 'auto' }}>
        <h2 id="lip-sync-title" className="app-confirm__title">Lip sync: {source.name}</h2>
        <p className="app-confirm__message">The person in this clip will say your recording. {source.seconds.toFixed(1)} s of the clip is used.</p>
        <div className="mt-3">
          <LipSyncForm source={source} voices={voices} speed={speed} ramped={ramped} onStart={(request) => { onClose(); onStart(request); }} onCancel={onClose} />
        </div>
      </div>
    </div>
  );
};

export default LipSyncDialog;
