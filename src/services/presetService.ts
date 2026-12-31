import { useState, useEffect } from 'react';

export interface Preset {
    id: string;
    label: string;
    prompt: string;
    image: string;
    group?: string;
    note?: string;
    isCustom?: boolean;
}

const STORAGE_KEYS = {
    STYLE: 'custom_style_presets',
    SHOT_TYPE: 'custom_shot_type_presets',
    LIGHTING: 'custom_lighting_presets',
};

/**
 * The words of an own style, shot type or light saved with "Add Custom". Every place that sends a picked preset looks here too, so
 * what is shown as chosen is what is sent (audit F-0208).
 */
export const customPresetPrompt = (kind: keyof typeof STORAGE_KEYS, id: string | null | undefined): string => {
    if (!id?.startsWith('custom-')) return '';
    try {
        const stored: Preset[] = JSON.parse(localStorage.getItem(STORAGE_KEYS[kind]) || '[]');
        return stored.find((preset) => preset.id === id)?.prompt?.trim() || '';
    } catch {
        return '';
    }
};

export const usePresets = (
    storageKey: string,
    defaultPresets: Preset[]
) => {
    const [customPresets, setCustomPresets] = useState<Preset[]>([]);

    // Load from local storage on mount
    useEffect(() => {
        try {
            const stored = localStorage.getItem(storageKey);
            if (stored) {
                setCustomPresets(JSON.parse(stored));
            }
        } catch (e) {
            console.error('Failed to load custom presets', e);
        }
    }, [storageKey]);

    const addPreset = (label: string, prompt: string, imageUrl: string) => {
        const newPreset: Preset = {
            id: `custom-${Date.now()}`,
            label,
            prompt,
            image: imageUrl,
            isCustom: true,
        };

        const updated = [newPreset, ...customPresets];
        setCustomPresets(updated);
        localStorage.setItem(storageKey, JSON.stringify(updated));
    };

    const removePreset = (id: string) => {
        const updated = customPresets.filter(p => p.id !== id);
        setCustomPresets(updated);
        localStorage.setItem(storageKey, JSON.stringify(updated));
    };

    const allPresets = [...customPresets, ...defaultPresets];

    return {
        allPresets,
        customPresets,
        addPreset,
        removePreset,
    };
};

export const PRESET_KEYS = STORAGE_KEYS;
