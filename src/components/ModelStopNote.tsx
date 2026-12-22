import React from 'react';
import { modelStopNote } from '../data/modelLifecycle';

/** Under a model picker: says when the chosen model stops within 30 days, or that it has stopped, and what to use instead. */
export const ModelStopNote: React.FC<{ id: string; className?: string }> = ({ id, className = 'mt-1' }) => {
  const note = modelStopNote(id);
  return note ? <p role="status" className={`text-xs text-warn ${className}`} data-testid="model-stop-note">{note}</p> : null;
};
