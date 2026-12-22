import React from 'react';

/** A film frame lying above a longer one: the sidebar icon for the B-roll finder. Written with createElement so node's test runner can load the registry. */
export const BrollIcon = ({ className }: { className?: string }) => React.createElement(
  'svg',
  { className, viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
  React.createElement('rect', { x: 3, y: 14, width: 18, height: 6, rx: 1.5 }),
  React.createElement('rect', { x: 7, y: 4, width: 10, height: 7, rx: 1.5 }),
  React.createElement('path', { d: 'M11 6.2l2.6 1.3-2.6 1.3z' }),
);
