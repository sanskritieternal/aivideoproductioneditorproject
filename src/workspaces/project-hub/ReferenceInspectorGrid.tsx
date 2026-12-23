// Plan 96 leftover (L-31 item 1): the Concept areas show a grid of small tiles and one sticky
// inspector. The inspector holds the one full reference card (every edit control the card always
// had), so nothing is copied or moved: the card is rendered once, for the tile that is selected.
import React, { useEffect, useRef, useState } from 'react';
import type { ReferenceItem } from '../../types';
import { SplitWithInspector } from '../../components/calm/CalmParts';

export const ReferenceInspectorGrid: React.FC<{
    items: ReferenceItem[];
    /** Singular name used in the labels, for example "character". */
    noun: string;
    /** The grid is not shown (a sub tab of the area that has its own page). */
    hidden?: boolean;
    /** The tile that adds a new reference; it sits at the end of the tile grid. */
    addTile: React.ReactNode;
    /** The full card for the selected reference. */
    renderCard: (reference: ReferenceItem) => React.ReactNode;
}> = ({ items, noun, hidden, addTile, renderCard }) => {
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const inspectorRef = useRef<HTMLDivElement>(null);
    // Narrow window: the inspector sits below the tiles, so a click brings it into view.
    const pick = (id: string) => {
        setSelectedId(id);
        if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 1100px)').matches) {
            window.setTimeout(() => inspectorRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 0);
        }
    };
    const selected = items.find((item) => item.id === selectedId) || items[0] || null;

    // A reference that is made now (a batch or a click) takes the inspector, so its progress is seen.
    const generatingId = items.find((item) => item.isGenerating)?.id;
    useEffect(() => {
        if (generatingId) setSelectedId((current) => (current && items.some((item) => item.id === current && item.isGenerating) ? current : generatingId));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [generatingId]);

    if (hidden) return null;
    const tiles = (
        <div className="cp-tiles" role="listbox" aria-label={`${noun} list`}>
            {items.map((item) => {
                const on = selected?.id === item.id;
                return (
                    <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={on}
                        className={`cp-tile${on ? ' cp-tile--on' : ''}`}
                        onClick={() => pick(item.id)}
                    >
                        <span className="cp-tile__pic">
                            {item.imageUrl ? <img src={item.imageUrl} alt="" loading="lazy" /> : <span className="cp-tile__none">{item.voiceOnly ? 'Voice only' : 'No picture'}</span>}
                        </span>
                        <span className="cp-tile__name">{item.name || `New ${noun}`}</span>
                        <span className="cp-tile__state">{item.isGenerating ? 'Making…' : item.imageUrl ? 'Ready' : item.voiceOnly ? 'Voice only' : 'Needs a picture'}</span>
                    </button>
                );
            })}
            <div className="cp-tiles__add">{addTile}</div>
        </div>
    );
    if (!selected) return <div className="cp-tiles-empty">{tiles}</div>;
    return (
        <div className="pf-split cp-split">
            <SplitWithInspector
                inspectorTitle={`${selected.name || `New ${noun}`}: details`}
                inspector={<div key={selected.id} ref={inspectorRef} className="cp-insp">{renderCard(selected)}</div>}
            >
                {tiles}
            </SplitWithInspector>
        </div>
    );
};
