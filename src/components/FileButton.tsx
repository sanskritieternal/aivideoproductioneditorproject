import React, { useRef, useState } from 'react';
import { Upload } from 'lucide-react';

/** The app's own upload button in place of the browser's "Choose File" (plan 106, K8): the input stays, hidden. */
export const FileButton: React.FC<Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & { text: string }> = ({ text, onChange, disabled, ...input }) => {
  const ref = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <button type="button" className="app-button app-secondary" disabled={disabled} onClick={() => ref.current?.click()}>
        <Upload className="h-4 w-4" />{text}
      </button>
      {name && <span className="min-w-0 truncate text-fg-muted" title={name}>{name}</span>}
      <input {...input} ref={ref} type="file" className="hidden" onChange={(event) => { setName(input.multiple ? '' : event.target.files?.[0]?.name ?? ''); onChange?.(event); }} />
    </span>
  );
};
