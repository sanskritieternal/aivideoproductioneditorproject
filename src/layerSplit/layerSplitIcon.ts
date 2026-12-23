import React from 'react';

/** Three sheets lying apart: the sidebar icon for Split into Layers. Written with createElement so node's test runner can load the registry. */
export const LayerSplitIcon = ({ className }: { className?: string }) => React.createElement(
  'svg',
  { className, viewBox: '0 0 24 24', width: 24, height: 24, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
  React.createElement('path', { d: 'M12 2.5l8 4-8 4-8-4z' }),
  React.createElement('path', { d: 'M4 12l8 4 8-4' }),
  React.createElement('path', { d: 'M4 17.5l8 4 8-4' }),
);
