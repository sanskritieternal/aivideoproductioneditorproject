import type { CSSProperties } from 'react';

/** The `pk-*` parts take their lines and surfaces from `--edit-*`, which index.css sets only inside the Edit page and Settings. A page elsewhere puts these on its root. */
export const CARD_TOKENS = {
  '--edit-hairline': 'rgb(var(--app-muted-rgb) / 0.2)',
  '--edit-hairline-strong': 'rgb(var(--app-muted-rgb) / 0.32)',
  '--edit-control-bg': 'rgb(var(--app-muted-rgb) / 0.12)',
  '--edit-control-hover': 'rgb(var(--app-muted-rgb) / 0.18)',
  '--edit-surface-soft': 'rgb(var(--app-card-rgb) / 0.55)',
  '--edit-accent-soft': 'rgb(var(--app-accent-rgb) / 0.14)',
} as CSSProperties;
