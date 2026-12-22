import React from 'react';
import type { MediaItem } from '../../types';

/** A generated song's tags, words and licence note. */
export const MusicInfoCard: React.FC<{ item: MediaItem; open?: boolean }> = ({ item, open }) => {
  const info = item.musicInfo;
  if (!info) return null;
  return (
    <details className="fl-form__advanced text-[11px]" open={open} data-automation-id={`sound-music-info-${item.id}`}>
      <summary>{info.lyrics ? 'Lyrics, tags and licence' : info.tags?.length ? 'Tags and licence' : 'Licence'}</summary>
      {info.tags?.length ? <p className="text-fg-muted">Tags: {info.tags.join(', ')}</p> : null}
      {info.lyrics ? <p className="whitespace-pre-wrap overflow-auto max-h-48">{info.lyrics}</p> : null}
      {info.licenceNote ? <p className="text-fg-muted">{info.licenceNote}</p> : null}
    </details>
  );
};
