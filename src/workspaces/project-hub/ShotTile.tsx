import React, { useEffect, useRef, useState } from 'react';
import type { ShotPrompt } from '../../types';
import { isRecordingOld, shotStaleness } from '../../services/shotIdentity';
import { clearBatchFailure, useBatchFailure } from '../../services/batchFailures';
import { FilmIcon } from '../../components/icons';
import { videoReviewFor } from '../../utils/videoReview';
import { TAKE_VERDICT_CHIP } from './ShotTakeReviewPanel';
import { CHAIN_DRIFT_HINT_AT, type ChainStatus } from '../../services/frameChain';
import { ClipVideo } from './ClipVideo';

/** Compact shot tile for the Storyboard / Filming boards. Details live in the inspector beside the grid. */
export const ShotTile: React.FC<{
    shot: ShotPrompt;
    label: string;
    active: boolean;
    mode: 'storyboard' | 'filming';
    onSelect: () => void;
    /** CSS aspect-ratio of the frame, e.g. "9 / 16". */
    aspect?: string;
    /** Filming, Auto-chain: what the clip started from. */
    chain?: ChainStatus;
}> = ({ shot, label, active, mode, onSelect, aspect = '16 / 9', chain }) => {
    const image = shot.imageUrl || shot.startFrameUrl || shot.sketchUrl || null;
    const busy = mode === 'filming'
        ? Boolean(shot.isFilming)
        : Boolean(shot.isGenerating || shot.isEditing || shot.isSketching || shot.isAngleGenerating);
    const hasVideo = Boolean(shot.videoUrl);
    const [pointed, setPointed] = useState(false);
    const takeReview = videoReviewFor(shot, shot.videoUrl);
    // Set when this shot failed in the last batch on this page.
    const failure = useBatchFailure(mode, shot.shot);
    // A picture or clip that arrives after the batch marked the shot failed (a late provider answer, a retry, a hand-made one) clears the old "Failed" mark.
    const asset = mode === 'filming' ? shot.videoUrl : shot.imageUrl;
    const lastAsset = useRef(asset);
    useEffect(() => {
        if (asset && asset !== lastAsset.current) clearBatchFailure(mode, String(shot.shot));
        lastAsset.current = asset;
    }, [asset, mode, shot.shot]);
    const stale = shotStaleness(shot);
    const critique = shot.cinematographyCritique;
    const score = critique ? Math.round(((critique.lightingScore + critique.compositionScore) / 2) * 10) : null;
    return (
        <button type="button" className={`shot-tile ${active ? 'shot-tile--active' : ''}`} onClick={onSelect} onPointerEnter={() => setPointed(true)} onPointerLeave={() => setPointed(false)} onFocus={() => setPointed(true)} onBlur={() => setPointed(false)} aria-pressed={active} title={shot.description || shot.prompt}>
            <span className="shot-tile__thumb" style={{ aspectRatio: aspect }}>
                {/* A film of 150 shots must not hold 150 video decoders: the browser caps them and the tiles past the cap turn blank. A tile shows its picture and loads its clip only while it is selected or pointed at, or when it has no picture (APP-1098). */}
                {mode === 'filming' && hasVideo && (active || pointed || !image) ? (
                    <ClipVideo src={shot.videoUrl!} muted playsInline preload="metadata" shotLabel={`Shot ${shot.shot}`} fallback={image ? <img src={image} alt="" draggable={false} /> : <span className="shot-tile__placeholder"><FilmIcon className="w-5 h-5" /></span>} />
                ) : image ? (
                    <img src={image} alt="" draggable={false} />
                ) : (
                    <span className="shot-tile__placeholder"><FilmIcon className="w-5 h-5" /></span>
                )}
                {busy && <span className="fx-tile__shimmer" />}
                <span className="shot-tile__label">{label}</span>
                <span className="shot-tile__status">
                    {busy && <span className="pk-chip pk-chip--accent">{mode === 'filming' ? 'Filming…' : 'Generating…'}</span>}
                    {!busy && failure && <span className="pk-chip pk-chip--warn" title={`Failed in the last batch: ${failure}`}>Failed</span>}
                    {!busy && hasVideo && (takeReview
                        ? <span className={`pk-chip ${TAKE_VERDICT_CHIP[takeReview.verdict]}`} title="Take review (Gemini)">{takeReview.score.toFixed(1)}</span>
                        : <span className="pk-chip pk-chip--ok">Video</span>)}
                    {!busy && !hasVideo && image && mode === 'filming' && <span className="pk-chip">Frame ready</span>}
                    {!busy && !hasVideo && !image && mode === 'filming' && <span className="pk-chip pk-chip--warn">No frame</span>}
                    {!busy && mode === 'storyboard' && score !== null && <span className="pk-chip" title="Cinematography score">{score}%</span>}
                    {!busy && stale.image && image && <span className="pk-chip pk-chip--warn" title="The prompt, camera, lens, characters or place changed after this picture was made. Make it again to match.">Out of date</span>}
                    {!busy && isRecordingOld(shot) && <span className="pk-chip pk-chip--warn" title="The spoken line changed after this recording was made. Record it again to match.">Recording out of date</span>}
                    {!busy && !stale.image && stale.video && <span className="pk-chip pk-chip--warn" title="The motion or the starting picture changed after this clip was made. Film it again to match.">Clip out of date</span>}
                    {!busy && chain?.chained && !chain.outOfDate && <span className="pk-chip pk-chip--accent" title="This clip started from the end of the clip before it.">Chained</span>}
                    {!busy && hasVideo && chain?.outOfDate && !stale.video && <span className="pk-chip pk-chip--warn" title="The clip before this one changed. Film it again to match.">Clip out of date</span>}
                    {!busy && chain?.chained && chain.depth >= CHAIN_DRIFT_HINT_AT && <span className="pk-chip pk-chip--warn" title={`${chain.depth} chained clips in a row: the look may have drifted.`}>Drift</span>}
                    {shot.burstFrame && <span className="pk-chip pk-chip--accent" title="Burst Frame: Filming uses the 20-shot burst prompt (5 s, no audio)">Burst</span>}
                </span>
            </span>
            <span className="shot-tile__text">
                <strong>{shot.sceneSlugline || shot.environment || 'Shot'}</strong>
                <small>{shot.description || shot.prompt}</small>
            </span>
        </button>
    );
};
