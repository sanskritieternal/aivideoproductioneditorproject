/** After the episode (plan 108). Placeholder: the real panel replaces this file. */
import React from 'react';
import type { StepProps } from './SeriesBuilder';
import { Panel } from './seriesUi';

export const AfterEpisodeStep: React.FC<StepProps> = () => (
  <Panel title="After the episode"><p className="text-xs text-fg-muted">This part of the Series page is being built.</p></Panel>
);
