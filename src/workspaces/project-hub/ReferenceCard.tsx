import React, { useEffect, useState, useRef } from 'react';
import { referenceModelName } from './modelCatalogs';
import { APPROVAL_STATES, DEFAULT_PRIORITY, readApproval, readPriority } from '../../services/referenceApproval';
import type { ReferenceItem } from '../../types';
import { confirmAction } from '../../services/appDialogs';
import { resolveVoiceType, VOICE_TYPES, VOICE_TYPE_LABELS, type VoiceType } from '../../services/videoNarrationPrompt';
import { clearBatchFailure, useBatchFailure } from '../../services/batchFailures';
import { ProviderErrorText } from '../../components/ProviderErrorText';
import PromptPreview from '../../components/PromptPreview';
import { MagicWandIcon, UserCircleIcon, LandscapeIcon, BoxIcon, AudioIcon } from '../../components/icons';
import { getReferenceAngleMeta } from './anglePresets';
import { composeReferencePrompt, resolveBaseReferenceMode } from './referencePrompts';
import { CameraAngleControl } from './CameraAngleControl';

export const ReferenceCard: React.FC<{
    reference: ReferenceItem;
    cartoon?: boolean;
    onUpdate: (id: string, updates: Partial<ReferenceItem>) => void;
    onGenerateDetails: (id: string) => void;
    onRegenerateImage: (id: string) => void;
    /** Makes the picture again from the written prompt alone, without the old picture as a reference. */
    onRegenerateFromText?: (id: string) => void;
    onUpload: (id: string, file: File) => void;
    onImportFromLibrary: (id: string) => void;
    onRemove: (id: string) => void;
    onViewFull: (url: string, title?: string) => void;
    onRelight?: (id: string) => void;
    extraContent?: React.ReactNode;
    showCameraControls?: boolean;
    detailsContent?: React.ReactNode;
    /** CSS aspect-ratio for the media box; defaults to the classic 3:4 portrait card. */
    aspect?: string;
    detailsLabel?: string;
    defaultExpanded?: boolean;
    showAngleStrip?: boolean;
    onOpenSheet?: (id: string) => void;
    /** Stops the picture being made for this card (plan 99). */
    onStopImage?: (id: string) => void;
    /** Image model the card will generate with; enables the "Prompt for …" preview. */
    previewModelId?: string;
    /** The exact text a picture of this reference is made from (props and products); shown in the preview in place of the card prompt. */
    finalPromptFor?: (reference: ReferenceItem) => string | undefined;
}> = ({ reference, cartoon, onUpdate, onGenerateDetails, previewModelId, finalPromptFor, onRegenerateImage, onRegenerateFromText, onUpload, onImportFromLibrary, onRemove, onViewFull, onRelight, extraContent, showCameraControls, detailsContent, detailsLabel, defaultExpanded, showAngleStrip, onOpenSheet, onStopImage,
    aspect,
}) => {
    // Set when this reference failed in the last Concept batch.
    const referenceFailure = useBatchFailure('concept', reference.id);
    // A new picture (made by hand, by a later batch, or uploaded) ends the old failure mark (APP-868).
    const lastImageRef = useRef(reference.imageUrl);
    useEffect(() => {
        if (lastImageRef.current === reference.imageUrl) return;
        lastImageRef.current = reference.imageUrl;
        clearBatchFailure('concept', reference.id);
    }, [reference.imageUrl, reference.id]);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const angleMeta = getReferenceAngleMeta(reference);
    const multiAngleUrls = angleMeta.map((meta) => meta.url).filter(Boolean);
    const hasMultiAngle = multiAngleUrls.length > 0;
    const visibleAngles = multiAngleUrls.slice(0, 4);
    const extraAngles = Math.max(multiAngleUrls.length - visibleAngles.length, 0);
    const [detailsOpen, setDetailsOpen] = useState(!!defaultExpanded);
    const imageVersions = (reference.imageVersions || []).filter(Boolean);
    if (reference.imageUrl && !imageVersions.includes(reference.imageUrl)) {
        imageVersions.push(reference.imageUrl);
    }
    const selectedVersionIndex = imageVersions.length > 0
        ? Math.min(reference.selectedVersionIndex ?? (imageVersions.length - 1), imageVersions.length - 1)
        : 0;

    const handleUploadClick = () => fileInputRef.current?.click();
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files?.[0]) onUpload(reference.id, e.target.files[0]);
    };

    const getIcon = () => {
        switch (reference.type) {
            case 'character': return <UserCircleIcon className="w-12 h-12 opacity-20 mb-2" />;
            case 'environment': return <LandscapeIcon className="w-12 h-12 opacity-20 mb-2" />;
            case 'product': return <BoxIcon className="w-12 h-12 opacity-20 mb-2" />;
            case 'prop': return <BoxIcon className="w-12 h-12 opacity-20 mb-2" />;
            default: return <UserCircleIcon className="w-12 h-12 opacity-20 mb-2" />;
        }
    };

    const hasImage = Boolean(reference.imageUrl);
    const versionCount = imageVersions.length;
    const goToVersion = (index: number) => {
        const next = Math.max(0, Math.min(versionCount - 1, index));
        onUpdate(reference.id, { selectedVersionIndex: next, imageUrl: imageVersions[next] });
    };
    const resolvedBaseMode = reference.type === 'character' ? resolveBaseReferenceMode(reference, cartoon) : null;
    const isVoiceOnlyCharacter = reference.type === 'character' && Boolean(reference.voiceOnly);
    const closeMenu = (event: React.MouseEvent) => {
        (event.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open');
    };

    /** Puts the opened "More" menu inside the window, above its button when there is room. Scrolling closes it, as it would be left behind. */
    const placeMenu = (details: HTMLDetailsElement) => {
        const panel = details.querySelector<HTMLElement>('.ref-card__menu-panel');
        const button = details.querySelector('summary');
        if (!details.open || !panel || !button) return;
        const at = button.getBoundingClientRect();
        const { offsetWidth: width, offsetHeight: height } = panel;
        panel.style.left = `${Math.max(8, Math.min(at.right - width, window.innerWidth - width - 8))}px`;
        panel.style.top = `${at.top - height - 4 >= 8 ? at.top - height - 4 : Math.max(8, Math.min(at.bottom + 4, window.innerHeight - height - 8))}px`;
        const close = (event: Event) => {
            if (event.target instanceof Node && panel.contains(event.target)) return;
            details.removeAttribute('open');
        };
        const stop = () => {
            if (details.open) return;
            window.removeEventListener('scroll', close, true);
            window.removeEventListener('resize', close);
            details.removeEventListener('toggle', stop);
        };
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);
        details.addEventListener('toggle', stop);
    };

    return (
        <div className="ref-card">
            <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept="image/*" />

            <div className="ref-card__media" style={{ aspectRatio: aspect || '3 / 4' }}>
                {hasMultiAngle ? (
                    <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
                        {visibleAngles.map((url, index) => {
                            const isSelected = url === reference.imageUrl;
                            return (
                                <button
                                    key={`${reference.id}-angle-${index}`}
                                    type="button"
                                    onClick={() => onUpdate(reference.id, { imageUrl: url })}
                                    onDoubleClick={() => onViewFull(url, `${reference.name || 'Reference'} angle ${index + 1}`)}
                                    className="relative overflow-hidden focus:outline-none"
                                    title="Set as primary angle"
                                >
                                    <img src={url} className="w-full h-full object-cover" alt={`${reference.name} angle ${index + 1}`} />
                                    {isSelected && <div className="absolute inset-0 ring-2 ring-inset" style={{ boxShadow: 'inset 0 0 0 2px var(--app-accent)' }}></div>}
                                    {index === visibleAngles.length - 1 && extraAngles > 0 && (
                                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white text-xs font-bold">+{extraAngles}</div>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                ) : hasImage ? (
                    <img
                        src={reference.imageUrl!}
                        className="w-full h-full object-cover cursor-zoom-in"
                        alt={reference.name}
                        onDoubleClick={() => onViewFull(reference.imageUrl!, reference.name)}
                        title="Double-click for full view"
                    />
                ) : isVoiceOnlyCharacter ? (
                    <div className="ref-card__empty" title="Heard but never shown - no base reference image is generated, and this character is never attached as visual context to a shot.">
                        <AudioIcon className="w-12 h-12 opacity-20 mb-2" />
                        <span className="pk-label">Voice only</span>
                    </div>
                ) : (
                    <div className="ref-card__empty">
                        {getIcon()}
                        <span className="pk-label">{reference.type}</span>
                    </div>
                )}

                {referenceFailure && !reference.isGenerating && (
                    <div className="pk-alert pk-alert--warn" role="alert" style={{ position: 'absolute', left: '0.4rem', right: '0.4rem', bottom: '0.4rem', zIndex: 2, fontSize: 'var(--fs-2xs)', lineHeight: 1.35, maxHeight: '45%', overflow: 'auto' }}>
                        <strong>Failed in the last batch.</strong> <ProviderErrorText error={referenceFailure} />
                    </div>
                )}

                {reference.isGenerating && (
                    <div className="ref-card__busy">
                        <span className="pk-spinner" />
                        <span>Generating…</span>
                        {onStopImage && (
                            <button type="button" className="app-button app-secondary text-xs" data-automation-id={`ref-stop-${reference.id}`} title="Stop making this picture now. Pictures already made are kept. A job already sent to the provider may still be charged." onClick={(event) => { event.stopPropagation(); onStopImage(reference.id); }}>Stop</button>
                        )}
                    </div>
                )}

                {hasMultiAngle && <span className="fx-tile__badge fx-tile__badge--left">Multi-angle</span>}
                {reference.generatedBy && !hasMultiAngle && <span className="fx-tile__badge fx-tile__badge--left" title="Generated with">{reference.generatedBy}</span>}

                {versionCount > 1 && (
                    <div className="ref-card__versions" onDoubleClick={(event) => event.stopPropagation()}>
                        <button type="button" onClick={() => goToVersion(selectedVersionIndex - 1)} disabled={selectedVersionIndex === 0} aria-label="Previous version">‹</button>
                        <span className="pk-mono">{selectedVersionIndex + 1}/{versionCount}</span>
                        <button type="button" onClick={() => goToVersion(selectedVersionIndex + 1)} disabled={selectedVersionIndex >= versionCount - 1} aria-label="Next version">›</button>
                    </div>
                )}
            </div>

            <div className="ref-card__body">
                <input
                    type="text"
                    value={reference.name}
                    onChange={e => onUpdate(reference.id, { name: e.target.value })}
                    className="ref-card__name"
                    placeholder="Name"
                    aria-label="Reference name"
                />
                {reference.imageUrl && (
                    <div className="flex items-center gap-2 text-[10px] text-fg-subtle" data-automation-id={`reference.${reference.id}.approval`}>
                        <select
                            aria-label={`Approval of ${reference.name || 'this reference'}`}
                            value={reference.approval || ''}
                            onChange={e => onUpdate(reference.id, { approval: readApproval(e.target.value) })}
                            className="bg-panel text-fg text-[11px] p-1 rounded border border-line"
                            title="Draft: not signed off. Approved: preferred over drafts. Locked: signed off and not regenerated until unlocked."
                        >
                            <option value="">No sign-off</option>
                            {APPROVAL_STATES.map((state) => <option key={state.id} value={state.id}>{state.label}</option>)}
                        </select>
                        <label className="flex items-center gap-1" title="Which reference a shot uses first when more than one matches (1 to 5).">
                            Priority
                            <input
                                type="number" min={1} max={5} step={1}
                                value={reference.priority ?? DEFAULT_PRIORITY}
                                onChange={e => onUpdate(reference.id, { priority: readPriority(e.target.value) })}
                                aria-label={`Priority of ${reference.name || 'this reference'}`}
                                className="w-12 bg-panel text-fg text-[11px] p-1 rounded border border-line"
                            />
                        </label>
                    </div>
                )}
                <textarea
                    value={reference.description}
                    onChange={e => onUpdate(reference.id, { description: e.target.value })}
                    placeholder="Brief description…"
                    rows={2}
                    className="ref-card__desc"
                    aria-label="Reference description"
                />

                {(reference.type === 'prop' || reference.type === 'product') && (
                    <input
                        type="text"
                        value={reference.leaveOut || ''}
                        onChange={e => onUpdate(reference.id, { leaveOut: e.target.value })}
                        className="ref-card__name"
                        placeholder="Leave out (optional): what the picture must not show"
                        aria-label="Leave out of the picture"
                        title="Added to the end of the picture's prompt as 'Do not include: ...'"
                    />
                )}

                {reference.type === 'character' && (
                    <label className="ref-card__base" style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, cursor: 'pointer' }} title="Heard but never shown (e.g. a narrator): skips base reference image generation, and this character is never attached as visual context to a shot.">
                        <input
                            type="checkbox"
                            checked={Boolean(reference.voiceOnly)}
                            onChange={(e) => onUpdate(reference.id, { voiceOnly: e.target.checked })}
                        />
                        <span className="pk-label">Voice only (no image)</span>
                    </label>
                )}

                {reference.type === 'character' && (() => {
                    const written = resolveVoiceType({ voiceNotes: reference.voiceNotes || reference.speechStyle, about: reference.description });
                    return (
                        <label className="ref-card__base" style={{ display: 'grid', gap: 4 }}>
                            <span className="pk-label">Voice when the video model speaks</span>
                            <select
                                className="app-select"
                                aria-label={`Voice of ${reference.name || 'this character'}`}
                                value={reference.voiceType || ''}
                                onChange={(e) => onUpdate(reference.id, { voiceType: (e.target.value || undefined) as VoiceType | undefined })}
                            >
                                <option value="">{written ? `From the description (${VOICE_TYPE_LABELS[written].toLowerCase()})` : 'Not set: the model chooses'}</option>
                                {VOICE_TYPES.map((type) => <option key={type} value={type}>{VOICE_TYPE_LABELS[type]}</option>)}
                            </select>
                            {!reference.voiceType && !written && (
                                <span className="pk-hint">
                                    Not set, so the voice can change from clip to clip. Choose one here, or write "man", "woman", "boy" or "girl" in the description{reference.voiceOnly ? ' (this character has no image, so the description is all the model gets)' : ''}.
                                </span>
                            )}
                        </label>
                    );
                })()}

                {resolvedBaseMode && !isVoiceOnlyCharacter && (
                    <div className="ref-card__base" title="What the base reference wears: a neutral base layer in T-pose, or the first outfit. Auto picks Outfit for creatures, uniforms, armour and children.">
                        <span className="pk-label">Base wardrobe{(reference.baseReferenceMode || 'auto') === 'auto' ? ` · auto → ${resolvedBaseMode}` : ''}</span>
                        <div className="pk-seg" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                            {([['auto', 'Auto'], ['neutral', 'Neutral'], ['outfit', 'Outfit']] as const).map(([mode, label]) => (
                                <button key={mode} type="button" aria-pressed={(reference.baseReferenceMode || 'auto') === mode} onClick={() => onUpdate(reference.id, { baseReferenceMode: mode })}>{label}</button>
                            ))}
                        </div>
                    </div>
                )}

                <div className="ref-card__actions">
                    {!isVoiceOnlyCharacter && (
                        <button type="button" className="edit-text-btn edit-text-btn--primary grow" onClick={() => onRegenerateImage(reference.id)} disabled={reference.isGenerating}>
                            <MagicWandIcon className="w-3.5 h-3.5" />
                            {hasImage ? 'Generate again' : 'Generate'}
                        </button>
                    )}
                    <button type="button" className="edit-text-btn edit-text-btn--outline" onClick={handleUploadClick} title="Upload an image">Upload</button>
                    <details className="ref-card__menu" onToggle={(e) => placeMenu(e.currentTarget)}>
                        <summary className="edit-icon-btn" aria-label="More actions" title="More">⋯</summary>
                        <div className="app-menu ref-card__menu-panel" role="menu">
                            <div className="app-menu__section app-menu__section--list">
                                <button type="button" className="app-menu-item" onClick={(e) => { closeMenu(e); onGenerateDetails(reference.id); }}>Write prompt with AI</button>
                                <button type="button" className="app-menu-item" onClick={(e) => { closeMenu(e); onImportFromLibrary(reference.id); }}>Pick from library…</button>
                                {hasImage && <button type="button" className="app-menu-item" onClick={(e) => { closeMenu(e); onViewFull(reference.imageUrl!, reference.name); }}>Full view</button>}
                                {hasImage && <a className="app-menu-item" href={reference.imageUrl!} download onClick={closeMenu}>Download</a>}
                                {hasImage && onRegenerateFromText && <button type="button" className="app-menu-item" title="Makes a new picture from the prompt alone. Generate again hands the old picture to the model, so anything unwanted in it (a person in a prop picture) comes back. The old picture stays as an earlier version." onClick={(e) => { closeMenu(e); onRegenerateFromText(reference.id); }} disabled={reference.isGenerating}>Start over from the text</button>}
                                {hasImage && onRelight && <button type="button" className="app-menu-item" onClick={(e) => { closeMenu(e); onRelight(reference.id); }}>Relight…</button>}
                                {onOpenSheet && <button type="button" className="app-menu-item" onClick={(e) => { closeMenu(e); onOpenSheet(reference.id); }}>Open sheet</button>}
                            </div>
                            <div className="app-menu__section app-menu__section--list">
                                <button type="button" className="app-menu-item app-menu-item--danger" onClick={(e) => { closeMenu(e); void confirmAction(`Remove "${reference.name || 'this reference'}"? This cannot be undone.`, { confirmLabel: 'Remove reference', danger: true }).then((ok) => { if (ok) onRemove(reference.id); }); }}>Remove reference</button>
                            </div>
                        </div>
                    </details>
                </div>

                {previewModelId && (
                    <PromptPreview modelId={previewModelId} modelLabel={previewModelId ? referenceModelName(previewModelId) : undefined} prompt={finalPromptFor?.(reference) || composeReferencePrompt(reference)} kind="image" hasReferences={Boolean(reference.imageUrl)} negatives={finalPromptFor?.(reference) ? [] : undefined} asWritten={Boolean(finalPromptFor?.(reference))} />
                )}

                {detailsContent && (
                    <details className="pk-details" open={detailsOpen} onToggle={(event) => setDetailsOpen((event.currentTarget as HTMLDetailsElement).open)}>
                        <summary>{detailsLabel || 'Details'}</summary>
                        <div className="pk-details__body">
                            {showAngleStrip && hasMultiAngle && (
                                <div className="space-y-1">
                                    <div className="pk-label">Angle library</div>
                                    <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-1">
                                        {multiAngleUrls.map((url, index) => {
                                            const isSelected = url === reference.imageUrl;
                                            return (
                                                <button
                                                    key={`${reference.id}-angle-strip-${index}`}
                                                    type="button"
                                                    onClick={() => onUpdate(reference.id, { imageUrl: url })}
                                                    className="w-16 h-16 rounded-md overflow-hidden flex-shrink-0"
                                                    style={{ boxShadow: isSelected ? '0 0 0 2px var(--app-accent)' : 'inset 0 0 0 1px var(--edit-hairline-strong)' }}
                                                    title="Set as primary angle"
                                                >
                                                    <img src={url} alt={`${reference.name} angle ${index + 1}`} className="w-full h-full object-cover" />
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            {detailsContent}
                        </div>
                    </details>
                )}
                {showCameraControls && !detailsContent && (
                    <div className="pt-2" style={{ borderTop: '1px solid var(--edit-hairline)' }}>
                        <CameraAngleControl
                            yaw={reference.cameraYaw}
                            pitch={reference.cameraPitch}
                            onChange={(next) => onUpdate(reference.id, next)}
                        />
                    </div>
                )}
                {extraContent && (
                    <div className="pt-2" style={{ borderTop: '1px solid var(--edit-hairline)' }}>
                        {extraContent}
                    </div>
                )}
            </div>
        </div>
    );
};
