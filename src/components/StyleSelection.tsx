import React, { useState } from 'react';
import { STYLE_PRESETS } from '../data/styleData';
import { SelectionModal } from './SelectionModal';
import { useOwnStyles } from '../services/presetService';
import { findLibraryStylePreset, useLibraryStylePresets, useLibraryVariationPresets } from '../services/libraryStylePresets';

interface StyleSelectionProps {
    selectedStyleId: string | null;
    setSelectedStyleId: (id: string | null) => void;
}

export const StyleSelection: React.FC<StyleSelectionProps> = ({
    selectedStyleId,
    setSelectedStyleId,
}) => {
    const [isModalOpen, setIsModalOpen] = useState(false);
    // Need to adapt STYLE_PRESETS because they don't have 'image' property initially in some versions of the file?
    // Checking previous context: I updated styleData.ts to include images. So we are good.
    const { allPresets, addPreset, removePreset } = useOwnStyles(STYLE_PRESETS as any[]);

    // The Script Generator Library's styles are one more group of the picker (APP-246).
    const libraryPresets = useLibraryStylePresets();
    const pickerPresets = [...allPresets, ...libraryPresets.filter((preset) => !allPresets.some((entry) => entry.id === preset.id))];
    // A variation of a Library style is not listed in the picker (900 more tiles), it is chosen on the style's own card below; it still resolves here.
    const selectedPreset = pickerPresets.find(p => p.id === selectedStyleId) ?? findLibraryStylePreset(selectedStyleId);
    const styleLookId = selectedStyleId ? selectedStyleId.split('--')[0] : '';
    const variations = useLibraryVariationPresets(styleLookId);

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <h3 className="text-xs uppercase tracking-[0.2em] text-fg-muted">
                    Visual Style
                </h3>
                {selectedStyleId && (
                    <button
                        onClick={() => setSelectedStyleId(null)}
                        className="text-[10px] text-fg-subtle hover:text-fg-muted"
                    >
                        Clear
                    </button>
                )}
            </div>

            <div
                onClick={() => setIsModalOpen(true)}
                className="group relative cursor-pointer block w-full aspect-video rounded-xl overflow-hidden border border-line hover:border-accent transition-all"
            >
                {selectedPreset ? (
                    <>
                        <img
                            src={selectedPreset.image || ''}
                            alt={selectedPreset.label}
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-black/40 group-hover:bg-black/20 transition-colors" />
                        <div className="absolute bottom-3 left-3">
                            <span className="bg-black/60 backdrop-blur-md text-accent text-xs font-medium px-2 py-1 rounded border border-accent/30">
                                {selectedPreset.label}
                            </span>
                        </div>
                    </>
                ) : (
                    <div className="w-full h-full bg-card flex flex-col items-center justify-center gap-2 group-hover:bg-raised transition-colors">
                        <div className="w-10 h-10 rounded-full bg-card flex items-center justify-center group-hover:scale-110 transition-transform">
                            <svg className="w-5 h-5 text-fg-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" /></svg>
                        </div>
                        <span className="text-xs text-fg-muted font-medium">Select Style...</span>
                    </div>
                )}
            </div>

            {variations.length > 0 && selectedStyleId && (
                <label className="block text-[10px] uppercase tracking-[0.12em] text-fg-subtle">
                    Variation of this style
                    <select
                        className="app-select mt-1 normal-case tracking-normal"
                        aria-label="Variation of this style"
                        value={selectedStyleId.includes('--') ? selectedStyleId : styleLookId}
                        onChange={(event) => setSelectedStyleId(event.target.value)}
                    >
                        <option value={styleLookId}>The style itself</option>
                        {variations.map((variation) => (
                            <option key={variation.id} value={variation.id}>{variation.label.replace(/^.* - /, '')}</option>
                        ))}
                    </select>
                </label>
            )}

            <SelectionModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title="Select Cinematic Style"
                presets={pickerPresets as typeof allPresets}
                selectedId={selectedStyleId}
                onSelect={(id) => {
                    setSelectedStyleId(id);
                }}
                onAddCustom={addPreset}
                onRemoveCustom={removePreset}
            />
        </div>
    );
};
