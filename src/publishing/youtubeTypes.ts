/** Private YouTube uploads (plan 103, ADD-12): the shapes shared by the page and electron/youtube-upload.js. No token or upload address is ever in them. */
export type UploadStatus = 'uploading' | 'stopped' | 'failed' | 'done';

export type YouTubeUpload = {
  id: string;
  status: UploadStatus;
  filePath: string;
  fileName: string;
  bytes: number;
  sent: number;
  title: string;
  /** Always "private" when it is sent; after the upload it is what YouTube reports. */
  privacy: string;
  account: string;
  projectPath: string;
  createdAt: string;
  finishedAt?: string;
  videoId: string;
  url: string;
  error: string;
  errorCode: string;
  note: string;
};

export type YouTubeDraft = {
  filePath: string;
  title: string;
  description: string;
  tags: string[];
  /** Null until the user chooses: YouTube needs an answer to both. */
  madeForKids: boolean | null;
  syntheticMedia: boolean | null;
  thumbnailPath: string;
};

type Answer = { ok: boolean; canceled?: boolean; error?: string; code?: string; upload?: YouTubeUpload };
export type YouTubeBridge = {
  list: () => Promise<Answer & { uploads?: YouTubeUpload[] }>;
  start: (payload: YouTubeDraft & { projectPath: string }) => Promise<Answer>;
  resume: (payload: { id: string }) => Promise<Answer>;
  stop: (payload: { id: string }) => Promise<Answer>;
  remove: (payload: { id: string }) => Promise<Answer>;
  pickThumbnail: () => Promise<Answer & { path?: string; name?: string; bytes?: number }>;
  onProgress: (callback: (upload: YouTubeUpload) => void) => () => void;
};
