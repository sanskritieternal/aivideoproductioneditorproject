import React from 'react';

/** A titled box of the page. */
export const Panel: React.FC<React.PropsWithChildren<{ title: string; hint?: string }>> = ({ title, hint, children }) => (
  <section aria-label={title} className="rounded-md border border-line bg-card p-3 text-sm text-fg">
    <h2 className="font-semibold">{title}</h2>
    {hint ? <p className="mt-1 text-xs text-fg-muted">{hint}</p> : null}
    <div className="mt-2 flex flex-col gap-2">{children}</div>
  </section>
);

export const Note: React.FC<React.PropsWithChildren<{ bad?: boolean }>> = ({ bad, children }) => (
  <p role="status" className={`text-xs ${bad ? 'text-danger' : 'text-fg-muted'}`}>{children}</p>
);
