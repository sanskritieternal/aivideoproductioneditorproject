/**
 * Playback menu of the Program monitor (plan 89, stages 5 and 7): playback resolution, the render cache (on or off, render In to Out,
 * render heavy sections, cancel, clear) and the proxies (use, make). The render cache and the proxy copies live in the desktop app.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Gauge } from 'lucide-react';
import { PLAYBACK_RESOLUTIONS, type PlaybackResolution } from './playbackResolution';
import type { RenderCacheState } from '../../playback/useRenderCache';

export const formatBytes = (bytes: number): string => {
    if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
    if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
    return `${Math.max(0, Math.round(bytes / 1024))} KB`;
};

type Props = {
    resolution: PlaybackResolution;
    onResolution: (value: PlaybackResolution) => void;
    cache: RenderCacheState;
    rangeIn: number | null;
    rangeOut: number | null;
    proxies: { use: boolean; onUse: (value: boolean) => void; canMake: number; onMake: () => void; canRemake: number; onRemake: () => void; onStop: () => void; busy: boolean };
};

export const PlaybackMenu: React.FC<Props> = ({ resolution, onResolution, cache, rangeIn, rangeOut, proxies }) => {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    // The monitor bar sits at the foot of a panel that clips what overflows it, so the list is fixed to the screen. It opens upward, or downward when there is more room below the button (a short window).
    const [anchor, setAnchor] = useState<{ left: number; bottom?: number; top?: number; maxHeight: number } | null>(null);
    const toggle = () => {
        if (open) { setOpen(false); return; }
        const rect = rootRef.current?.getBoundingClientRect();
        if (rect) {
            const left = Math.max(4, Math.min(rect.left, window.innerWidth - 280));
            const below = window.innerHeight - rect.bottom;
            if (below > rect.top) setAnchor({ left, top: rect.bottom + 4, maxHeight: Math.max(160, below - 12) });
            else setAnchor({ left, bottom: window.innerHeight - rect.top + 4, maxHeight: Math.max(160, rect.top - 12) });
        }
        setOpen(true);
    };
    useEffect(() => {
        if (!open) return;
        const close = (event: MouseEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
        const key = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
        window.addEventListener('mousedown', close);
        window.addEventListener('keydown', key);
        return () => { window.removeEventListener('mousedown', close); window.removeEventListener('keydown', key); };
    }, [open]);

    const { snapshot } = cache;
    const hasRange = rangeIn !== null && rangeOut !== null && rangeOut > rangeIn;
    const heavy = cache.segments.filter((segment) => segment.weight === 'heavy' && !snapshot.cachedKeys.has(segment.key)).length;
    const busy = snapshot.rendering !== null || snapshot.queued > 0;
    const item = (label: string, onClick: () => void, options: { checked?: boolean; disabled?: boolean; title?: string; id: string }) => (
        <button
            type="button"
            role="menuitem"
            className="ppx-menu__item"
            disabled={options.disabled}
            style={options.disabled ? { opacity: 0.45, cursor: 'default' } : undefined}
            title={options.title}
            onClick={() => { if (!options.disabled) onClick(); }}
            data-automation-id={`pp.playback.${options.id}`}
        >
            <span className="ppx-menu__check">{options.checked ? '✓' : ''}</span>
            {label}
        </button>
    );

    return (
        <div className="ppx-menu" ref={rootRef} data-automation-id="pp.playback.menu">
            <button
                type="button"
                className={`ppx-icon ${busy || cache.enabled && snapshot.fileCount > 0 ? 'ppx-icon--on' : ''}`}
                onClick={toggle}
                aria-haspopup="menu"
                aria-expanded={open}
                title="Playback: resolution, render cache and proxies"
                data-automation-id="pp.playback.button"
            >
                <Gauge size={13} />
            </button>
            {open && (
                <div className="ppx-menu__list" role="menu" style={{ position: 'fixed', right: 'auto', top: anchor?.top ?? 'auto', left: anchor?.left ?? 0, bottom: anchor?.bottom ?? 'auto', maxHeight: anchor?.maxHeight, minWidth: 260 }}>
                    <div className="ppx-menu__item" style={{ cursor: 'default', opacity: 0.7, fontSize: 'var(--fs-2xs)' }}>Playback resolution</div>
                    {PLAYBACK_RESOLUTIONS.map((entry) => item(entry.label, () => onResolution(entry.id), { checked: resolution === entry.id, id: `resolution.${entry.id}` }))}
                    <div className="ppx-menu__sep" />
                    <div className="ppx-menu__item" style={{ cursor: 'default', opacity: 0.7, fontSize: 'var(--fs-2xs)' }}>Render cache</div>
                    {!cache.available && <div className="ppx-menu__item" style={{ cursor: 'default', fontSize: 'var(--fs-2xs)' }} data-automation-id="pp.playback.desktop-only">Only in the desktop app.</div>}
                    {item('Play rendered sections', () => cache.setEnabled(!cache.enabled), { checked: cache.enabled, disabled: !cache.available, id: 'cache-on', title: 'A section that is rendered plays from its file instead of being drawn live. Sound stays live.' })}
                    {item(hasRange ? 'Render In to Out' : 'Render the whole sequence', () => cache.renderRange(rangeIn, rangeOut), { disabled: !cache.available || cache.segments.length === 0, id: 'render-range', title: 'Render the sections in the In to Out range (all of them when no range is set).' })}
                    {item(`Render heavy sections${heavy > 0 ? ` (${heavy})` : ''}`, () => cache.renderHeavy(rangeIn, rangeOut), { disabled: !cache.available || heavy === 0, id: 'render-heavy', title: 'Render only the sections that are too slow to draw live.' })}
                    {item('Cancel render', cache.cancel, { disabled: !busy, id: 'cancel' })}
                    {item('Clear the render cache', () => { void cache.clear(); }, { disabled: !cache.available || snapshot.fileCount === 0, id: 'clear' })}
                    <div className="ppx-menu__item" style={{ cursor: 'default', opacity: 0.7, fontSize: 'var(--fs-2xs)' }} data-automation-id="pp.playback.status">
                        {snapshot.rendering
                            ? `Rendering ${snapshot.rendering.done} of ${snapshot.rendering.total} frames${snapshot.queued > 0 ? `, ${snapshot.queued} more waiting` : ''}`
                            : `${snapshot.fileCount} file${snapshot.fileCount === 1 ? '' : 's'}, ${formatBytes(snapshot.totalBytes)}${snapshot.limitBytes ? ` of ${formatBytes(snapshot.limitBytes)}` : ''}`}
                    </div>
                    {snapshot.lastError && <div className="ppx-menu__item text-danger" style={{ cursor: 'default', fontSize: 'var(--fs-2xs)' }} data-automation-id="pp.playback.error">{snapshot.lastError}</div>}
                    <div className="ppx-menu__sep" />
                    <div className="ppx-menu__item" style={{ cursor: 'default', opacity: 0.7, fontSize: 'var(--fs-2xs)' }}>Proxies</div>
                    {item('Use proxies', () => proxies.onUse(!proxies.use), { checked: proxies.use, id: 'use-proxies', title: 'Switched off, the monitor plays the original files. The export always uses the originals.' })}
                    {item(proxies.busy ? 'Making proxies...' : `Make proxies${proxies.canMake > 0 ? ` (${proxies.canMake})` : ''}`, proxies.onMake, { disabled: proxies.busy || proxies.canMake === 0, id: 'make-proxies', title: 'Make a smaller preview copy of every video that has none (desktop app).' })}
                    {item(`Remake proxies${proxies.canRemake > 0 ? ` (${proxies.canRemake})` : ''}`, proxies.onRemake, { disabled: proxies.busy || proxies.canRemake === 0, id: 'remake-proxies', title: 'Replace the older preview copies with new ones that have a key frame every 12 frames. The old files are deleted after the new ones are in use (desktop app).' })}
                    {item('Stop making proxies', proxies.onStop, { disabled: !proxies.busy, id: 'stop-proxies', title: 'The video being made finishes; the rest are not started.' })}
                </div>
            )}
        </div>
    );
};
