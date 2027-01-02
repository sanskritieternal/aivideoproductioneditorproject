import React, { useMemo } from 'react';
import { buildCallSheetSummary, type BreakdownScene } from './stripboard';

export interface StripboardPanelProps {
  scenes: readonly BreakdownScene[];
  title?: string;
}

/**
 * Compact, token-styled Production Stripboard & Call-Sheet summary panel (PKG-24c).
 * Purely derived from scene breakdown data — zero external API calls.
 */
export const StripboardPanel: React.FC<StripboardPanelProps> = ({
  scenes,
  title = 'Production Stripboard',
}) => {
  const summary = useMemo(() => buildCallSheetSummary(scenes), [scenes]);

  if (summary.totalScenes === 0) {
    return (
      <section className="app-panel p-4 space-y-1">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <p className="text-xs text-gray-400">No scenes available yet. Add scenes to group them by location, INT/EXT, and time of day.</p>
      </section>
    );
  }

  return (
    <section className="app-panel p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <p className="text-xs text-gray-400">
            {summary.totalScenes} scene{summary.totalScenes === 1 ? '' : 's'} · {summary.uniqueLocations.length} location{summary.uniqueLocations.length === 1 ? '' : 's'} · {summary.totalMinutes} min est.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {summary.groups.map((group) => (
          <div key={group.key} className="app-card p-3 flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-white">
                {group.setting}. {group.location} — {group.time}
              </div>
              <div className="text-xs text-gray-400">
                Scenes: {group.sceneNumbers.join(', ')}
                {group.cast.length > 0 ? ` · Cast: ${group.cast.join(', ')}` : ''}
                {group.props.length > 0 ? ` · Props: ${group.props.join(', ')}` : ''}
              </div>
            </div>
            <span className="text-xs font-medium text-gray-300">{group.totalMinutes} min</span>
          </div>
        ))}
      </div>

      {summary.castCalls.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">Cast Call Summary</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {summary.castCalls.map((call) => (
              <div key={call.character} className="app-card px-3 py-2 flex items-center justify-between text-xs">
                <span className="font-medium text-white">{call.character}</span>
                <span className="text-gray-400">
                  Sc. {call.scenes.join(', ')} · {call.totalMinutes} min
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default StripboardPanel;
