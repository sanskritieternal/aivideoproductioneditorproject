import { boardOf } from '../../services/moodboardBoard';
import React, { useState, useRef } from 'react';
import type { StoryBible, ReferenceItem, ShotPrompt, StyleReference } from '../../types';
import { fileToBase64 } from '../../utils/helpers';
import type { LibraryAsset } from './types';

export const DEFAULT_MIDJOURNEY_PARAMS = '--v 8.2 --style raw';

/**
 * Picks the images that define the look: this project's own concept art and frames, its moodboard,
 * library images, or fresh uploads. The first one is the style frame sent with every image;
 * Midjourney takes up to five as --sref.
 */
export const StyleReferencePicker: React.FC<{
    open: boolean;
    onClose: () => void;
    storyBible: StoryBible;
    setStoryBible: React.Dispatch<React.SetStateAction<StoryBible>>;
    libraryAssets: LibraryAsset[];
    references: ReferenceItem[];
    shotPrompts: ShotPrompt[];
}> = ({ open, onClose, storyBible, setStoryBible, libraryAssets, references, shotPrompts }) => {
    const uploadRef = useRef<HTMLInputElement>(null);
    const [tab, setTab] = useState<'project' | 'moodboard' | 'library' | 'uploads'>('project');
    if (!open) return null;
    const projectEntries: Array<{ id: string; url: string; label: string; group: string }> = [
        ...references.filter((ref) => ref.imageUrl).map((ref) => ({ id: `ref-${ref.id}`, url: ref.imageUrl!, label: ref.name || ref.type, group: 'Concept art' })),
        ...shotPrompts.filter((shot) => shot.imageUrl).map((shot) => ({ id: `shot-${shot.shot}`, url: shot.imageUrl!, label: `Shot ${shot.shot}`, group: 'Storyboard frames' })),
    ];
    const projectGroups = Array.from(new Set(projectEntries.map((entry) => entry.group)));
    const makeStyleFrame = (id: string) => {
        setStoryBible((prev) => {
            const list = prev.styleReferences || [];
            const picked = list.find((entry) => entry.id === id);
            return picked ? { ...prev, styleReferences: [picked, ...list.filter((entry) => entry.id !== id)] } : prev;
        });
    };
    const selected = storyBible.styleReferences || [];
    const selectedIds = new Set(selected.map((ref) => ref.id));
    const categories = boardOf(storyBible).categories;
    const categoryLabel = (id: string) => categories.find((c) => c.id === id)?.label || id.replace(/_/g, ' ');
    const moodboardEntries: Array<{ id: string; url: string; label: string; group: string }> = [
        ...boardOf(storyBible).items.filter((item) => item.url && item.kind !== 'text' && item.kind !== 'note').map((item) => ({ id: `mb-${item.id}`, url: item.url!, label: item.label || '', group: categoryLabel(item.categoryId) })),
    ];
    const seen = new Set<string>();
    const uniqueMoodboard = moodboardEntries.filter((e) => (seen.has(e.url) ? false : (seen.add(e.url), true)));
    const groups = Array.from(new Set(uniqueMoodboard.map((e) => e.group)));
    const libraryImages = libraryAssets.filter((asset) => asset.url && (/\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(asset.url) || asset.url.startsWith('data:image/')));
    const uploads = selected.filter((ref) => ref.source === 'upload');
    const toggle = (ref: StyleReference) => {
        setStoryBible((prev) => {
            const list = prev.styleReferences || [];
            const exists = list.some((entry) => entry.id === ref.id);
            return { ...prev, styleReferences: exists ? list.filter((entry) => entry.id !== ref.id) : [...list, ref] };
        });
    };
    const handleUpload = async (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const next: StyleReference[] = [];
        for (const file of Array.from(files).slice(0, 8)) {
            const base64 = await fileToBase64(file);
            next.push({ id: `up-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`, url: `data:${file.type || 'image/png'};base64,${base64}`, label: file.name, source: 'upload' });
        }
        setStoryBible((prev) => ({ ...prev, styleReferences: [...(prev.styleReferences || []), ...next] }));
        setTab('uploads');
    };
    const tile = (ref: StyleReference) => {
        const active = selectedIds.has(ref.id);
        return (
            <button key={ref.id} type="button" className={`style-pick__tile ${active ? 'style-pick__tile--on' : ''}`} onClick={() => toggle(ref)} title={ref.label || ref.source} aria-pressed={active}>
                <img src={ref.url} alt="" draggable={false} />
                {active && <span className="style-pick__check">✓</span>}
            </button>
        );
    };
    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="style-pick-title" onClick={onClose}>
            <div className="style-pick" onClick={(event) => event.stopPropagation()}>
                <header className="style-pick__head">
                    <div>
                        <h3 id="style-pick-title">Style references</h3>
                        <p className="pk-hint">The look every generated image should follow. The first one is the style frame: it is sent with every concept image and storyboard frame, for models that accept reference images. Midjourney uses up to five as <code className="pk-mono">--sref</code>, in this order.</p>
                    </div>
                    <button type="button" className="edit-text-btn" onClick={onClose}>Done</button>
                </header>
                <div className="style-pick__selected">
                    {selected.length === 0 ? <span className="pk-hint">Nothing selected — no style frame is sent. Midjourney falls back to the project's first moodboard image.</span> : selected.map((ref, index) => (
                        <span key={ref.id} className="style-pick__chip" title={ref.label || ref.source}>
                            <img src={ref.url} alt="" />
                            {index === 0
                                ? <span className="pk-mono">Style frame</span>
                                : <button type="button" className="pk-mono style-pick__promote" title="Make this the style frame" onClick={() => makeStyleFrame(ref.id)}>{index + 1} · Make first</button>}
                            <button type="button" aria-label="Remove" onClick={() => toggle(ref)}>×</button>
                        </span>
                    ))}
                </div>
                <div className="style-pick__controls">
                    <label className="pk-field" style={{ flex: 1 }}>
                        <span>Style weight · {storyBible.styleWeight ?? 100}</span>
                        <input type="range" min={0} max={1000} step={10} value={storyBible.styleWeight ?? 100} onChange={(event) => setStoryBible((prev) => ({ ...prev, styleWeight: Number(event.target.value) }))} />
                    </label>
                    <label className="pk-field" style={{ flex: 1 }}>
                        <span>Midjourney defaults</span>
                        <input type="text" value={storyBible.midjourneyParams ?? DEFAULT_MIDJOURNEY_PARAMS} onChange={(event) => setStoryBible((prev) => ({ ...prev, midjourneyParams: event.target.value }))} placeholder={DEFAULT_MIDJOURNEY_PARAMS} spellCheck={false} />
                    </label>
                </div>
                <div className="fx-filters" role="tablist">
                    {([['project', `This project · ${projectEntries.length}`], ['moodboard', `Moodboard · ${uniqueMoodboard.length}`], ['library', `Library · ${libraryImages.length}`], ['uploads', `Uploads · ${uploads.length}`]] as const).map(([id, label]) => (
                        <button key={id} type="button" role="tab" aria-selected={tab === id} className={`fx-filters__item ${tab === id ? 'fx-filters__item--active' : ''}`} onClick={() => setTab(id)}>{label}</button>
                    ))}
                </div>
                <div className="style-pick__scroll">
                    {tab === 'project' && (projectEntries.length === 0 ? (
                        <div className="pk-empty"><strong>No project images yet</strong><span>Generate a concept image or a storyboard frame you like, then pick it here as the style frame.</span></div>
                    ) : projectGroups.map((group) => (
                        <section key={group} className="fx-section">
                            <header className="fx-section__title">{group}</header>
                            <div className="style-pick__grid">{projectEntries.filter((entry) => entry.group === group).map((entry) => tile({ id: entry.id, url: entry.url, label: entry.label, source: 'project' }))}</div>
                        </section>
                    )))}
                    {tab === 'moodboard' && (uniqueMoodboard.length === 0 ? (
                        <div className="pk-empty"><strong>No moodboard images yet</strong><span>Add images in the Moodboard workspace, or upload style references here.</span></div>
                    ) : groups.map((group) => (
                        <section key={group} className="fx-section">
                            <header className="fx-section__title">{group}</header>
                            <div className="style-pick__grid">{uniqueMoodboard.filter((e) => e.group === group).map((e) => tile({ id: e.id, url: e.url, label: e.label, source: 'moodboard' }))}</div>
                        </section>
                    )))}
                    {tab === 'library' && (libraryImages.length === 0 ? (
                        <div className="pk-empty"><strong>No library images</strong><span>Images from your other projects show up here once a project folder is set.</span></div>
                    ) : (
                        <div className="style-pick__grid">{libraryImages.map((asset) => tile({ id: `lib-${asset.id}`, url: asset.url!, label: `${asset.name} · ${asset.projectName}`, source: 'library' }))}</div>
                    ))}
                    {tab === 'uploads' && (
                        <div className="pk-stack">
                            <input ref={uploadRef} type="file" accept="image/*" multiple className="hidden" onChange={(event) => { void handleUpload(event.target.files); event.currentTarget.value = ''; }} />
                            <button type="button" className="edit-text-btn edit-text-btn--outline self-start" onClick={() => uploadRef.current?.click()}>Upload images…</button>
                            {uploads.length > 0 && <div className="style-pick__grid">{uploads.map(tile)}</div>}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
