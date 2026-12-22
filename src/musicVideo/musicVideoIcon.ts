import React from 'react';

/** A film frame with a note in it: the sidebar icon for Music Video. Written with createElement so node's test runner can load the registry. */
export const MusicVideoIcon = ({ className }: { className?: string }) => React.createElement(
  'svg',
  { className, viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
  React.createElement('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }),
  React.createElement('path', { d: 'M10.5 15.5V8.5l5-1v7' }),
  React.createElement('circle', { cx: 9, cy: 15.5, r: 1.5 }),
  React.createElement('circle', { cx: 14, cy: 14.5, r: 1.5 }),
);
