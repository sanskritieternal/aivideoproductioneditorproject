import React from 'react';

/** A long strip with a tall piece cut out of it: the sidebar icon for AI Clipping. Written with createElement so node's test runner can load the registry. */
export const ClippingIcon = ({ className }: { className?: string }) => React.createElement(
  'svg',
  { className, viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
  React.createElement('path', { d: 'M7 8H3v8h4M17 8h4v8h-4' }),
  React.createElement('rect', { x: 8.5, y: 3.5, width: 7, height: 17, rx: 1.5 }),
  React.createElement('path', { d: 'M11 10l2.6 2-2.6 2z' }),
);
