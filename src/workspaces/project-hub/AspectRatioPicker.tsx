import type React from 'react';
import { type AspectRatioOption, isCinemascopeRatio, formatCinemascopeLabel, ASPECT_RATIO_OPTIONS } from './aspectRatio';

export const AspectRatioPicker: React.FC<{
    value: AspectRatioOption;
    onChange: (value: AspectRatioOption) => void;
}> = ({ value, onChange }) => (
    <div className="flex items-center gap-1 bg-card p-1 rounded-lg border border-line">
        {ASPECT_RATIO_OPTIONS.map(option => {
            // Older projects hold 239:100, which is the same frame as 2.39:1.
            const isActive = value === option.value || (value === '239:100' && option.value === '2.39:1');
            return (
                <button
                    key={option.value}
                    type="button"
                    onClick={() => onChange(option.value)}
                    aria-pressed={isActive}
                    title={isCinemascopeRatio(option.value) ? `${formatCinemascopeLabel(option.value)} Cinemascope` : option.label}
                    className={`px-2 py-1 min-h-[1.65rem] rounded transition-colors ${isActive ? 'bg-accent-fill/80 text-white' : 'text-fg-muted hover:text-fg hover:bg-raised'}`}
                >
                    <span className="flex items-center gap-1">
                        <span
                            className={`inline-flex items-center justify-center border rounded-sm ${isActive ? 'border-white bg-white/20' : 'border-line-strong/70 bg-panel/60'}`}
                            style={{ width: option.icon.w, height: option.icon.h }}
                        />
                        <span className={`text-[10px] font-semibold ${isActive ? 'text-white' : 'text-fg-muted'}`}>{option.label}</span>
                    </span>
                </button>
            );
        })}
    </div>
);
