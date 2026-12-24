import React, { useState } from 'react';
import type { BrandKit } from '../services/brandKits';

/**
 * The brand kit's opening and closing clips are joined to the film only when it is exported, so
 * they are not on the timeline. This puts two small buttons on the player: pressing one plays
 * that clip over the frame the way the export fits it (whole clip visible, black bars).
 */
const chip: React.CSSProperties = {
  pointerEvents: 'auto', cursor: 'pointer', border: '1px solid rgb(255 255 255 / 0.35)', borderRadius: '999px',
  padding: '0.15rem 0.55rem', fontSize: 'var(--fs-2xs)', fontWeight: 600, lineHeight: 1.4,
  background: 'rgb(0 0 0 / 0.6)', color: '#fff', whiteSpace: 'nowrap',
};

export const BrandClipPreview: React.FC<{ kit: BrandKit }> = ({ kit }) => {
  const [playing, setPlaying] = useState<'intro' | 'outro' | null>(null);
  const clips = ([['intro', 'Opening clip'], ['outro', 'Closing clip']] as const).filter(([slot]) => kit[slot]);
  if (clips.length === 0) return null;
  const active = playing ? kit[playing] : undefined;
  return (
    <>
      {active && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 4, background: '#000', display: 'grid', placeItems: 'center' }}>
          <video
            key={active.url} src={active.url} autoPlay controls onEnded={() => setPlaying(null)}
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
          <button type="button" style={{ ...chip, position: 'absolute', top: '0.4rem', right: '0.4rem' }} onClick={() => setPlaying(null)}>
            Back to the film
          </button>
        </div>
      )}
      {!active && (
        <div style={{ position: 'absolute', left: '0.4rem', bottom: '0.4rem', zIndex: 3, display: 'flex', gap: '0.3rem', pointerEvents: 'none' }}>
          {clips.map(([slot, label]) => (
            <button key={slot} type="button" style={chip} title={`${label} from the brand kit "${kit.name}". It is joined ${slot === 'intro' ? 'before' : 'after'} the film on export.`} onClick={() => setPlaying(slot)}>
              ▶ {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
};
