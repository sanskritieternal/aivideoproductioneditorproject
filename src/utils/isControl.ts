/** True for a button, tab, link or the like, which uses Space and Enter itself. A list or grid row does not count. */
export const isControl = (target: EventTarget | null): boolean =>
  typeof Element !== 'undefined' && target instanceof Element && Boolean(target.closest('button, a[href], summary, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="checkbox"]'));
