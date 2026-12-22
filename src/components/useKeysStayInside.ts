import { useEffect, useRef, type RefObject } from 'react';

/**
 * While a dialog is open, its keys do not reach the shortcuts of the page behind it: a number key would open another page and Delete would take the
 * selected clip away. When the focused button has gone, the keys land on the page itself; `onKey` then gets them.
 */
export const useKeysStayInside = (ref: RefObject<HTMLElement | null>, onKey?: (event: KeyboardEvent) => void): void => {
  const latest = useRef(onKey);
  latest.current = onKey;
  useEffect(() => {
    // The editor listens on window; the dialog's own handlers run before this one, at the root of the page.
    const stay = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') return;
      if (event.target === document.body || event.target === document.documentElement) latest.current?.(event);
      else if (!ref.current?.contains(event.target as Node)) return;
      event.stopPropagation();
    };
    document.addEventListener('keydown', stay);
    return () => document.removeEventListener('keydown', stay);
  }, [ref]);
};
