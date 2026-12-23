/** Stock video and B-roll finder (plan 103, ADD-23): the shapes shared by the page, the store and the tools. */
import type { StockSourceRecord } from '../types';

export type StockProviderId = 'pexels' | 'pixabay';
export type Orientation = 'landscape' | 'portrait' | 'any';

/** One stock video that was found. `fileUrl` is on the service's own file server. */
export type StockVideo = {
  key: string;
  provider: StockProviderId;
  id: string;
  name: string;
  seconds: number;
  width: number;
  height: number;
  picture: string;
  pageUrl: string;
  author: string;
  authorUrl: string;
  fileUrl: string;
};

/** One spoken or written line that can get a picture. Without `start` it has no place on the timeline yet. */
export type BrollLine = { id: string; text: string; start?: number; end?: number };
export type ShotIdea = { lineId: string; search: string; prompt: string };

export type { StockSourceRecord };
