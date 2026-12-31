
export { };

/** One platform's publishing account as the screen may see it (never a token). */
type PublishAccountStatus = {
    platform: string;
    name: string;
    kind: 'oauth' | 'token' | 'client-credentials' | null;
    idLabel: string;
    idHint: string;
    supported: boolean;
    needsSecret: boolean;
    clientIdSet: boolean;
    secretSet: boolean;
    connected: boolean;
    connectedAt: string | null;
    channelTitle: string;
    redirectUris?: string[];
};

declare global {
    interface Window {
        electron: {
            secrets?: {
                available: () => Promise<boolean>;
                loadAll: () => Promise<Record<string, string>>;
                set: (name: string, value: string) => Promise<unknown>;
                remove: (name: string) => Promise<unknown>;
                migrate: (secrets: Record<string, string>) => Promise<string[]>;
                managedInfo?: () => Promise<{ enabled: boolean; requested: boolean; names: string[]; placeholder: string }>;
                setManaged?: (enabled: boolean) => Promise<{ ok: boolean; restartNeeded: boolean }>;
            };
            app?: {
                onBeforeClose: (callback: () => void) => () => void;
                confirmReadyToClose: () => void;
            };
            brandKits?: {
                load: () => Promise<{ kits: unknown[]; damaged?: boolean }>;
                save: (payload: { kits: unknown[] }) => Promise<{ ok: boolean; kits?: unknown[]; error?: string }>;
                importAsset: (payload: { kitId: string; slot: string }) => Promise<{ ok: boolean; canceled?: boolean; asset?: { path: string; url: string; name: string }; error?: string }>;
            };
            /** Trend sources (Topics page): one web request to a known search service, made by the main process (electron/trend-fetch.js). */
            trends?: {
                fetch: (request: { url: string; method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; text: string; error?: string }>;
            };
            /** Publishing accounts (plan 51, O-40): sign-in to YouTube, kept in the main process (electron/publish-accounts.js). Status never includes a token. */
            publishAccounts?: {
                status: () => Promise<PublishAccountStatus[]>;
                setCredentials: (payload: { platform: string; clientId?: string; clientSecret?: string }) => Promise<PublishAccountStatus>;
                connect: (payload: { platform: string; token?: string }) => Promise<PublishAccountStatus>;
                disconnect: (payload: { platform: string }) => Promise<PublishAccountStatus>;
            };
            /** Private YouTube uploads (plan 103, ADD-12): electron/youtube-upload.js asks the user before each one. */
            youtube?: import('./publishing/youtubeTypes').YouTubeBridge;
            /** The publishing plan (plan 51): pick the finished video and copy it into a project's Export folder (electron/publish-files.js). */
            publishFiles?: {
                pickVideo: () => Promise<{ path: string; name: string; bytes: number; modifiedMs?: number } | null>;
                copyIntoProject: (payload: { folderPath: string; sourcePath: string; relativePath: string }) => Promise<{ ok: boolean; bytes: number }>;
                /** Writes a package into a staging folder, checks it, and swaps it in; the earlier package stays until then (APP-795/796). */
                writePackage: (payload: {
                    folderPath: string;
                    folder: string;
                    files: Array<{ name: string; text: string }>;
                    video?: { sourcePath: string; name: string };
                }) => Promise<{
                    ok: boolean;
                    folder: string;
                    revision: number;
                    files: Array<{ name: string; bytes: number; sha256: string }>;
                    video: { name: string; bytes: number; mtimeMs: number; sha256: string } | null;
                    kept: string[];
                }>;
            };
            /** Compare pace: cut times, loudness and talking spans of a local video (electron/pacing-measure.js). Nothing is uploaded. */
            pacing?: {
                measure: (payload: { filePath: string; threshold?: number; jobId?: string }) => Promise<{ ok: boolean; canceled?: boolean; error?: string; duration?: number; cuts?: number[]; hasSound?: boolean; step?: number; levels?: number[]; talk?: Array<{ start: number; end: number }> }>;
                cancel: (payload: { jobId: string }) => Promise<{ ok: boolean }>;
            };
            /** Analysis tools (APP-158): pictures read and checked in the main process, and a local video read with ffmpeg (electron/analysis-tools.js). */
            analysisTools?: {
                pickPictures: (payload: { mode: 'files' | 'folder' }) => Promise<{ canceled: true } | { canceled?: false; folder?: string; more: number; files: Array<{ name: string; path: string; size: number; ok: boolean; reason?: string; mimeType?: string; base64?: string }> }>;
                checkPictures: (payload: { items: Array<{ name: string; bytes: Uint8Array }> }) => Promise<Array<{ name: string; ok: boolean; reason?: string; mimeType?: string; size: number }>>;
                pickVideo: () => Promise<{ canceled: true } | { canceled?: false; path: string; name: string; size: number }>;
                probeVideo: (payload: { filePath: string }) => Promise<{ ok: boolean; duration?: number; width?: number; height?: number; fps?: number; error?: string }>;
                extractFrames: (payload: { filePath: string; times: number[]; maxWidth?: number }) => Promise<{ ok: boolean; frames: Array<{ time: number; mimeType: string; base64: string }>; failed: Array<{ time: number; error: string }>; error?: string }>;
                detectCuts: (payload: { filePath: string; threshold?: number; jobId?: string }) => Promise<{ ok: boolean; duration?: number; cuts?: number[]; canceled?: boolean; error?: string }>;
                cancel: (payload: { jobId: string }) => Promise<{ ok: boolean }>;
                pathForFile: (file: File) => string;
            };
            storeCopy?: {
                write: (payload: Record<string, unknown>) => Promise<{ ok: boolean; result?: unknown; error?: string }>;
                remove: (payload: Record<string, unknown>) => Promise<{ ok: boolean; result?: unknown; error?: string }>;
                read: (payload: Record<string, unknown>) => Promise<{ ok: boolean; result?: unknown; error?: string }>;
                restoring: (payload: Record<string, unknown>) => Promise<{ ok: boolean; result?: unknown; error?: string }>;
                setRestoring: (payload: Record<string, unknown>) => Promise<{ ok: boolean; result?: unknown; error?: string }>;
            };
            wordRules?: {
                load: () => Promise<{ lists: unknown }>;
                save: (payload: { lists: unknown }) => Promise<{ ok: boolean; error?: string }>;
            };
            lookLibrary?: {
                load: () => Promise<{ looks: unknown[] }>;
                save: (payload: { looks: unknown[] }) => Promise<{ ok: boolean; count?: number; error?: string }>;
            };
            reel?: {
                render: (payload: {
                    jobId: string; track: unknown; clipBytes: Uint8Array[]; music?: { bytes: Uint8Array; mime?: string; level?: number };
                    look: string; rtl: boolean; captionStyleId: string | null; suggestedName: string; format?: string; brand?: string; outDir?: string;
                    animation?: 'synced' | 'classic'; visuals?: Array<{ id: string; kind: 'picture' | 'word'; label: string; line: number; word: string; bytes?: Uint8Array }>;
                    presenter?: { bytes: Uint8Array; mime?: string; size?: string; corner?: string; shape?: string };
                }) => Promise<{ ok: boolean; path?: string; seconds?: number; captions?: boolean; canceled?: boolean; error?: string }>;
                cancel: (payload: { jobId: string }) => Promise<{ ok: boolean }>;
                chooseFolder: () => Promise<{ ok: boolean; folder?: string; canceled?: boolean; error?: string }>;
                /** The voice clips laid into one audio file (WAV), the file the presenter provider is sent. */
                /** One public https web page's HTML, read by the main process (the website tab); refuses private addresses. */
                readPage: (payload: { url: string }) => Promise<{ ok: boolean; text?: string; finalUrl?: string; error?: string }>;
                /** Photographs a public https page in a hidden, empty browser window (electron/site-capture.js): up to 4 JPEG pictures, top and down the page. */
                captureSite: (payload: { url: string }) => Promise<{ ok: boolean; finalUrl?: string; pictures?: Array<{ name: string; mime: string; base64: string; width: number; height: number }>; error?: string }>;
                presenterAudio: (payload: { track: unknown; clipBytes: Uint8Array[] }) => Promise<{ ok: boolean; bytes?: Uint8Array; mimeType?: string; seconds?: number; error?: string }>;
                onProgress: (callback: (data: { jobId: string; fraction: number }) => void) => () => void;
            };
            /** The bundled Latin stand-in fonts of the caption looks, for the picker's tiles (electron/caption-fonts-ipc.js). */
            captionFonts?: {
                read: () => Promise<{ ok: boolean; fonts?: Array<{ family: string; file: string; bytes: Uint8Array }>; error?: string }>;
                /** Measures lines of caption text in a look's font, for the rounded boxes of a caption file made in the page (the Voice page). */
                measure: (lines: Array<{ text: string; family: string; bold: boolean; italic: boolean; size: number }>) => Promise<{ ok: boolean; metrics?: Array<{ width: number; baseline: number; ascent: number; descent: number } | null>; error?: string }>;
            };
            /** Render cache files of the Edit page, one H.264 file per timeline section, named by its content key (electron/playback-cache.js). Export never reads them. */
            playbackCache?: {
                list: () => Promise<{ ok: boolean; dir?: string; files?: Array<{ key: string; bytes: number; mtimeMs: number }>; totalBytes?: number; limitBytes?: number; error?: string }>;
                /** A ".part" path to render into; call commit(key) when the file is finished. */
                reserve: (key: string) => Promise<{ ok: boolean; path?: string; error?: string }>;
                commit: (key: string) => Promise<{ ok: boolean; bytes?: number; removed?: string[]; error?: string }>;
                remove: (keys: string[]) => Promise<{ ok: boolean; removed?: number; error?: string }>;
                clear: () => Promise<{ ok: boolean; removed?: number; error?: string }>;
                setLimit: (bytes: number) => Promise<{ ok: boolean; limitBytes?: number; removed?: string[]; error?: string }>;
                /** Sets the date of these files to now: a section is playing from its file, so the 7-day age prune leaves it (APP-906). */
                touch?: (keys: string[]) => Promise<{ ok: boolean; touched?: number; error?: string }>;
                /** Render one section into the cache: start, one JPEG per frame, then finish (commits the file) or cancel. */
                render: {
                    start: (payload: { key: string; width: number; height: number; fps: number; seconds: number }) => Promise<{ ok: boolean; id?: string; error?: string }>;
                    frame: (id: string, data: Uint8Array) => Promise<{ ok: boolean; frames?: number; error?: string }>;
                    finish: (id: string) => Promise<{ ok: boolean; frames?: number; bytes?: number; removed?: string[]; error?: string }>;
                    cancel: (id: string) => Promise<{ ok: boolean; cancelled?: boolean }>;
                };
            };
            /** Promo templates: the template, what the user typed and the pictures go to the main process, which renders the MP4 (electron/promo-ipc.js). */
            promo?: {
                render: (payload: { jobId: string; template: unknown; values: Record<string, string>; images: Record<string, Uint8Array>; audio?: { track?: unknown; clipBytes?: Uint8Array[]; music?: { bytes: Uint8Array; mime?: string; level?: number }; captionStyleId?: string }; suggestedName: string }) => Promise<{ ok: boolean; path?: string; seconds?: number; captions?: boolean; sound?: boolean; canceled?: boolean; error?: string }>;
                cancel: (payload: { jobId: string }) => Promise<{ ok: boolean }>;
                onProgress: (callback: (data: { jobId: string; fraction: number }) => void) => () => void;
            };
            /** Explainer videos: the plan, the style, the pictures and the voice go to the main process, which renders the MP4 (electron/explainer-ipc.js). */
            explainer?: {
                render: (payload: { jobId: string; plan: unknown; styleId: string; aspect: string; speed?: string; pictures: Record<string, Uint8Array>; audio?: { track?: unknown; clipBytes?: Uint8Array[]; music?: { bytes: Uint8Array; mime?: string; level?: number }; captionStyleId?: string }; suggestedName: string }) => Promise<{ ok: boolean; path?: string; seconds?: number; captions?: boolean; sound?: boolean; canceled?: boolean; error?: string }>;
                cancel: (payload: { jobId: string }) => Promise<{ ok: boolean }>;
                onProgress: (callback: (data: { jobId: string; fraction: number }) => void) => () => void;
            };
            /** Stickman video export: scene clips from a video model laid along the narration (electron/stickman-ipc.js). */
            stickman?: {
                render: (payload: { jobId: string; plan: unknown; aspect: string; clips: Record<string, Uint8Array>; audio?: { track?: unknown; clipBytes?: Uint8Array[]; music?: { bytes: Uint8Array; mime?: string; level?: number }; captionStyleId?: string }; suggestedName?: string }) => Promise<{ ok: boolean; path?: string; seconds?: number; captions?: boolean; sound?: boolean; missing?: number[]; canceled?: boolean; error?: string }>;
                cancel: (payload: { jobId: string }) => Promise<{ ok: boolean }>;
                onProgress: (callback: (data: { jobId: string; fraction: number }) => void) => () => void;
            };
            /** Edit a moment: cuts a part out for a video-edit model and fits the answer in (electron/moment-edit.js). */
            momentEdit?: import('./momentEdit/momentRun').MomentBridge;
            /** AI Clipping: the sound of a part of a long video, finished clips and the saved work (electron/clipping-ipc.js). */
            clipping?: {
                audioPart: (payload: { filePath: string; start: number; seconds: number }) => Promise<{ ok: boolean; base64?: string; mimeType?: string; error?: string }>;
                preview: (payload: { filePath: string; start: number; end: number }) => Promise<{ ok: boolean; bytes?: Uint8Array; mimeType?: string; error?: string }>;
                chooseFolder: () => Promise<{ ok: boolean; folder?: string; canceled?: boolean; error?: string }>;
                exportClip: (payload: { jobId: string; filePath: string; folder: string; name: string; job: import('./clipping/clipExport').ClipJob }) => Promise<{ ok: boolean; path?: string; seconds?: number; canceled?: boolean; error?: string }>;
                cancel: (payload: { jobId: string }) => Promise<{ ok: boolean }>;
                drafts: (payload: { action: 'list' | 'save' | 'read' | 'remove'; id?: string; draft?: import('./clipping/clipDraft').ClippingDraft }) => Promise<{ ok: boolean; drafts?: import('./clipping/clipDraft').ClippingSummary[]; draft?: import('./clipping/clipDraft').ClippingDraft; error?: string }>;
                onProgress: (callback: (data: { jobId: string; fraction: number }) => void) => () => void;
            };
            /** Fetches a free stock video for the B-roll page (electron/stock-video.js). */
            stockVideo?: {
                download: (payload: { provider: string; id: string; url: string }) => Promise<{ ok: boolean; path?: string; bytes?: number; canceled?: boolean; error?: string }>;
                cancel: (payload: { id: string }) => Promise<{ ok: boolean }>;
                onProgress: (callback: (data: { id: string; received: number; total: number }) => void) => () => void;
            };
            /** Saved work of the Explainer Videos page, kept in the app's data folder (electron/explainer-drafts.js). */
            explainerDrafts?: {
                list: () => Promise<{ ok: boolean; drafts?: import('./explainer/explainerDraft').DraftSummary[]; error?: string }>;
                save: (payload: { draft: import('./explainer/explainerDraft').ExplainerDraft; files: Record<string, Uint8Array> }) => Promise<{ ok: boolean; summary?: import('./explainer/explainerDraft').DraftSummary; dropped?: string[]; savedAt?: number; error?: string }>;
                read: (payload: { id: string }) => Promise<{ ok: boolean; draft?: import('./explainer/explainerDraft').ExplainerDraft; files?: Record<string, Uint8Array>; error?: string }>;
                remove: (payload: { id: string }) => Promise<{ ok: boolean }>;
            };
            /** Voice history: the audio of every voice-over made, kept in the app's data folder (electron/voice-history.js). */
            voiceHistory?: {
                list: () => Promise<{ ok: boolean; entries?: import('./services/voiceHistory').VoiceHistoryEntry[]; totalBytes?: number; limits?: { maxEntries: number; maxBytes: number }; error?: string }>;
                save: (payload: { entry: import('./services/voiceHistory').VoiceHistoryEntry; bytes: Uint8Array }) => Promise<{ ok: boolean; entry?: import('./services/voiceHistory').VoiceHistoryEntry; dropped?: string[]; error?: string }>;
                read: (payload: { id: string }) => Promise<{ ok: boolean; bytes?: Uint8Array; mime?: string; entry?: import('./services/voiceHistory').VoiceHistoryEntry; error?: string }>;
                remove: (payload: { id: string }) => Promise<{ ok: boolean }>;
                clear: () => Promise<{ ok: boolean; removed?: number }>;
            };
            edgeTts?: {
                listVoices: (payload?: { refresh?: boolean }) => Promise<{ ok: boolean; voices?: import('./services/voiceStudio').EdgeVoice[]; error?: string }>;
                synthesize: (payload: { text: string; voice: string; rate?: number; pitch?: number; volume?: number }) => Promise<{
                    ok: boolean; bytes?: Uint8Array; mimeType?: string; error?: string;
                    /** Time of every spoken word and sentence, in seconds from the start of the audio. */
                    timings?: { words: Array<{ text: string; start: number; end: number }>; sentences: Array<{ text: string; start: number; end: number }> };
                }>;
            };
            azureTts?: {
                listVoices: (payload: { key: string; region: string }) => Promise<{ ok: boolean; voices?: import('./services/voiceStudio').EdgeVoice[]; error?: string }>;
                synthesize: (payload: { key: string; region: string; text: string; voice: string; rate?: number; pitch?: number; volume?: number }) => Promise<{ ok: boolean; bytes?: Uint8Array; mimeType?: string; error?: string; status?: number }>;
            };
            windowsTts?: {
                listVoices: () => Promise<{ ok: boolean; voices?: Array<{ name: string; locale: string; gender: 'Female' | 'Male' | 'Neutral' }>; error?: string }>;
                synthesize: (payload: { text: string; voice: string; rate?: number; volume?: number }) => Promise<{ ok: boolean; bytes?: Uint8Array; mimeType?: string; error?: string }>;
            };
            localVoice?: {
                /** The offline voice engine: where its model is, whether it is installed, which voices it has. */
                status: () => Promise<import('./services/localVoice').LocalVoiceStatus>;
                setFolder: (payload: { dir: string }) => Promise<import('./services/localVoice').LocalVoiceStatus | { ok: false; error: string }>;
                chooseFolder: () => Promise<(import('./services/localVoice').LocalVoiceStatus & { canceled?: undefined }) | { ok: true; canceled: true } | { ok: false; error: string }>;
                install: () => Promise<{ ok: boolean; error?: string; canceled?: boolean; status?: import('./services/localVoice').LocalVoiceStatus }>;
                cancelInstall: () => Promise<{ ok: boolean; error?: string }>;
                synthesize: (payload: { text: string; voice?: string; rate?: number }) => Promise<{ ok: boolean; bytes?: Uint8Array; mimeType?: string; seconds?: number; sampleRate?: number; workMs?: number; voice?: string; needsInstall?: boolean; error?: string }>;
                stop: () => Promise<{ ok: boolean }>;
                onProgress: (callback: (progress: import('./services/localVoice').LocalVoiceProgress) => void) => () => void;
            };
            localSpeaker?: {
                /** The offline speaker tools (who speaks, and whether a voice stays the same): where their models are and whether they are installed. */
                status: () => Promise<import('./services/localSpeaker').LocalSpeakerStatus>;
                install: () => Promise<{ ok: boolean; error?: string; canceled?: boolean; status?: import('./services/localSpeaker').LocalSpeakerStatus }>;
                cancelInstall: () => Promise<{ ok: boolean; error?: string }>;
                /** A fingerprint of each clip (null for a clip too short to have one). */
                embed: (payload: { clips: Array<{ samples: Float32Array; rate: number }> }) => Promise<{ ok: boolean; embeddings?: Array<Float32Array | null>; dim?: number; workMs?: number; needsInstall?: boolean; error?: string }>;
                /** Who speaks when in a recording. numSpeakers 0 or left out finds the number. */
                diarize: (payload: { samples: Float32Array; rate: number; numSpeakers?: number; threshold?: number }) => Promise<{ ok: boolean; segments?: Array<{ start: number; end: number; speaker: number }>; speakers?: number; asked?: number; seconds?: number; workMs?: number; stoppedEarly?: boolean; needsInstall?: boolean; error?: string }>;
                stop: () => Promise<{ ok: boolean }>;
            };
            localOcr?: {
                /** The offline OCR of scanned PDFs (Tesseract): where its language files are and whether they are installed. */
                status: () => Promise<import('./services/localOcr').LocalOcrStatus>;
                install: () => Promise<{ ok: boolean; error?: string; canceled?: boolean; status?: import('./services/localOcr').LocalOcrStatus }>;
                cancelInstall: () => Promise<{ ok: boolean; error?: string }>;
                /** The lines of one page picture (a PNG), with where each sits in it (pixels from the top left). */
                recognize: (payload: { png: Uint8Array; languages?: string }) => Promise<{ ok: boolean; lines?: Array<{ text: string; x0: number; y0: number; x1: number; y1: number; confidence: number }>; confidence?: number; workMs?: number; needsInstall?: boolean; error?: string }>;
                stop: () => Promise<{ ok: boolean }>;
            };
            localWhisper?: {
                /** The offline transcription (Whisper base): where its model is and whether it is installed. */
                status: () => Promise<import('./services/localWhisper').LocalWhisperStatus>;
                /** Installs one model by name (base, small or turbo; base when none is named). */
                install: (payload?: { model?: string }) => Promise<{ ok: boolean; error?: string; canceled?: boolean; status?: import('./services/localWhisper').LocalWhisperStatus }>;
                cancelInstall: () => Promise<{ ok: boolean; error?: string }>;
                /** What Whisper hears in one stretch of speech of up to 30 seconds (no time for each word), with the model named (base when none is). */
                transcribe: (payload: { samples: Float32Array; rate: number; language?: string; model?: string }) => Promise<{ ok: boolean; text?: string; lang?: string; model?: string; seconds?: number; workMs?: number; needsInstall?: boolean; error?: string }>;
                stop: () => Promise<{ ok: boolean }>;
            };
            scriptFile?: {
                /** The bytes of a DOCX, PDF, EPUB, TXT, MD or Fountain file at a full path (40 MB at most). */
                read: (payload: { path: string }) => Promise<{ ok: boolean; name?: string; size?: number; bytes?: Uint8Array; error?: string }>;
            };
            customVoice?: {
                /** Sends one request to the user's own voice server from the main process (no page rules, no redirects followed). */
                request: (payload: { url: string; method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string; timeoutMs?: number; maxBytes?: number }) => Promise<import('./services/voiceServer').ServerResponse>;
            };
            networkProxy?: {
                config: () => Promise<{ origin: string; token: string }>;
                approvedHosts: () => Promise<{ hosts: string[] }>;
                /** Asks the user in a native dialog; resolves ok only if they allow it. */
                approveHost: (payload: { host: string; label?: string }) => Promise<{ ok: boolean; host?: string; alreadyAllowed?: boolean; error?: string }>;
                removeHost: (payload: { host: string }) => Promise<{ ok: boolean; hosts: string[] }>;
            };
            fx?: {
                bakeDir: (payload: { folderPath: string; name: string; extension?: string }) => Promise<{ ok: boolean; dir?: string; path?: string; url?: string; error?: string }>;
                resolveSource: (payload: { folderPath: string; media: unknown }) => Promise<{ ok: boolean; path?: string; error?: string }>;
                sourceCopy: (payload: { folderPath: string; name: string; media: unknown; start: number; duration: number }) => Promise<{ ok: boolean; path?: string; url?: string; error?: string }>;
                removeSourceCopy: (payload: { folderPath: string; name: string }) => Promise<{ ok: boolean; error?: string }>;
                bakeImage: (payload: { folderPath: string; name: string; bytes: Uint8Array; ext?: 'png' | 'exr' }) => Promise<{ ok: boolean; path?: string; url?: string; error?: string }>;
                bakeVideoBegin: (payload: { folderPath: string; name: string; width: number; height: number; fps: number; audioMedia?: unknown; audioStart?: number; audioDuration?: number }) => Promise<{ ok: boolean; sessionId?: string; error?: string }>;
                bakeVideoFrame: (payload: { sessionId: string; pixels: Uint8Array }) => Promise<{ ok: boolean; error?: string }>;
                bakeVideoEnd: (payload: { sessionId: string; cancel?: boolean }) => Promise<{ ok: boolean; path?: string; url?: string; canceled?: boolean; error?: string }>;
            };
            ofx?: import('./fx/ofx').OfxBridge;
            media?: {
                stripAudio: (payload: { folderPath: string; relativePath: string }) => Promise<{ ok: boolean; path?: string; backup?: string; error?: string }>;
                stripAudioData?: (payload: { data: string; mimeType: string }) => Promise<{ ok: boolean; hadAudio?: boolean; data?: string; error?: string }>;
                /** A part of a video (base64), cut exactly at `start` seconds; an mp4 comes back. */
                cutVideoData?: (payload: { data: string; mimeType: string; start: number; seconds: number }) => Promise<{ ok: boolean; data?: string; mimeType?: string; error?: string }>;
                /** Joins clips (base64, in play order) into one mp4 and cuts it to `seconds` (a long shot filmed as chained clips). A clip's own `seconds` is its exact length; `soundFrom` puts that file's sound over the whole. */
                joinClips?: (payload: { clips: Array<{ data: string; mimeType: string; seconds?: number }>; seconds?: number; fps?: number; soundFrom?: { data: string; mimeType: string } }) => Promise<{ ok: boolean; data?: string; mimeType?: string; error?: string }>;
                stabilize: (payload: { folderPath: string; relativePath: string; strength?: number }) => Promise<{ ok: boolean; path?: string; relativePath?: string; error?: string }>;
                audioStats: (payload: { folderPath: string; relativePath: string }) => Promise<{ ok: boolean; hasAudio?: boolean; meanDb?: number | null; maxDb?: number | null; error?: string }>;
            };
            batch?: {
                begin: () => Promise<{ holders: number; awake: boolean }>;
                end: () => Promise<{ holders: number; awake: boolean }>;
                freeSpace: (payload: { folderPath: string }) => Promise<{ ok: boolean; freeBytes?: number; totalBytes?: number; checked?: string; error?: string }>;
            };
            project: {
                selectFolder: () => Promise<string | null>;
                defaultProjectsRoot?: () => Promise<string>;
                selectFile: () => Promise<string | null>;
                probeFolder: (payload: { folderPath: string }) => Promise<{ exists: boolean }>;
                initFolder: (payload: { folderPath: string }) => Promise<{ ok: boolean }>;
                saveProject: (payload: { folderPath: string; project: any; assets?: any[] }) => Promise<{ ok: boolean }>;
                loadProject: (payload: { folderPath: string }) => Promise<{
                    project: any;
                    recoveredFromBackup?: boolean;
                    recovery?: { source: string; primaryError: string; readOnlyUntilExplicitSave: boolean } | null;
                }>;
                readFile: (payload: { filePath: string }) => Promise<Uint8Array>;
                /** `reuseOnly`: make nothing, only look for a proxy made before (also for the files in `alsoFrom` when they have the same size); `proxyPath` and `proxyUrl` are then null when there is none. */
                prepareVideoForEditing?: (payload: { filePath: string; fileName?: string; reuseOnly?: boolean; alsoFrom?: string[]; remake?: boolean }) => Promise<{
                    ok: boolean;
                    sourcePath: string;
                    sourceUrl: string;
                    proxyPath: string | null;
                    proxyUrl: string | null;
                    durationSeconds?: number | null;
                    /** With `remake`: the old proxy files of this video that the new proxy replaces (not deleted yet). */
                    replaced?: string[];
                }>;
                /** Remake proxies: deletes old proxy files from the proxy cache folder; a file in `keepPaths` or one that is open stays. */
                removeOldVideoProxies?: (payload: { paths: string[]; keepPaths?: string[] }) => Promise<{ removed: string[]; kept: string[] }>;
                openFolder: (payload: { folderPath: string }) => Promise<{ ok: boolean; error: string | null }>;
                listSystemFonts: () => Promise<{ fonts: string[]; error?: string }>;
                exportVideo: (payload: { folderPath: string; project: any; settings: any }) => Promise<{ ok: boolean; outputPath?: string; error?: string; warnings?: string[]; findings?: unknown[]; checkSkipped?: string[] }>;
                checkDelivery: (payload: { outputPath: string; fps?: number; loudnessLufs?: number | null }) => Promise<{ ok: boolean; error?: string; findings?: unknown[]; skipped?: string[] }>;
                exportStoryboardPdf: (payload: { folderPath?: string | null; defaultFileName?: string; html: string }) => Promise<{ ok: boolean; canceled?: boolean; outputPath?: string; error?: string }>;
                onExportProgress: (callback: (progress: any) => void) => void;
                removeExportProgressListener: () => void;
            };
            nodes?: {
                finishVideos: (payload: { jobId: string; projectPath: string; outputName?: string; sources: Array<{ id: string; path?: string; url?: string; slotDuration?: number | null }>; settings?: { width?: number; height?: number; fps?: number } }) => Promise<{ ok: boolean; cancelled?: boolean; outputPath?: string; outputUrl?: string; outputName?: string; error?: string }>;
                cancelFinish: (payload: { jobId: string }) => Promise<{ ok: boolean; error?: string }>;
                onFinishProgress: (callback: (progress: { jobId: string; stage: string; completed: number; total: number; percent: number; outputPath?: string }) => void) => void;
                removeFinishProgressListener: () => void;
            };
            mcp?: {
                init: () => Promise<{ ok: boolean; error?: string }>;
                listTools: () => Promise<any>;
                callTool: (name: string, args: any) => Promise<any>;
                listResources: () => Promise<any>;
                readResource: (uri: string) => Promise<any>;
            };
            comfyui?: {
                start: (options: { command: string; args?: string[]; cwd?: string }) => Promise<any>;
                stop: () => Promise<any>;
                status: () => Promise<any>;
                getLogs: () => Promise<{ lines: string[] }>;
                clearLogs: () => Promise<{ ok: boolean }>;
            };
            audioRemaster?: {
                status: () => Promise<{
                    ready: boolean;
                    available: boolean;
                    pythonPath?: string | null;
                    envPath?: string | null;
                    repoPath?: string | null;
                    workerPath?: string | null;
                    version?: string | null;
                    error?: string | null;
                }>;
                setup: () => Promise<{
                    ready: boolean;
                    available: boolean;
                    pythonPath?: string | null;
                    envPath?: string | null;
                    repoPath?: string | null;
                    workerPath?: string | null;
                    version?: string | null;
                    error?: string | null;
                }>;
                process: (payload: {
                    target: {
                        base64: string;
                        mimeType: string;
                        name?: string;
                    };
                    reference: {
                        base64: string;
                        mimeType: string;
                        name?: string;
                    };
                    outputName?: string;
                    projectPath?: string | null;
                }) => Promise<{
                    ok: true;
                    outputPath: string;
                    outputName: string;
                    url: string;
                    previewPath?: string | null;
                    previewUrl?: string | null;
                    logLines?: string[];
                }>;
            };
            audioMastering?: {
                status: () => Promise<{
                    ready: boolean;
                    available: boolean;
                    pythonPath?: string | null;
                    envPath?: string | null;
                    workerPath?: string | null;
                    version?: string | null;
                    error?: string | null;
                }>;
                setup: () => Promise<{
                    ready: boolean;
                    available: boolean;
                    pythonPath?: string | null;
                    envPath?: string | null;
                    workerPath?: string | null;
                    version?: string | null;
                    error?: string | null;
                }>;
                process: (payload: {
                    provider: 'local' | 'remote';
                    mode?: 'manual' | 'spotify_auto';
                    target: {
                        base64: string;
                        mimeType: string;
                        name?: string;
                    };
                    reference?: {
                        base64: string;
                        mimeType: string;
                        name?: string;
                    } | null;
                    compressionStrength: number;
                    stereoWidthPercent: number;
                    targetLufs: number;
                    advanced?: {
                        eqMatchAmount?: number;
                        limiterCeilingDbtp?: number;
                        lowMidCrossoverHz?: number;
                        midHighCrossoverHz?: number;
                    };
                    projectPath?: string | null;
                }) => Promise<{
                    ok: true;
                    outputPath: string;
                    outputName: string;
                    url: string;
                    beforeLufs: number | null;
                    afterLufs: number | null;
                    beforeTruePeakDbtp: number | null;
                    afterTruePeakDbtp: number | null;
                    spotifyReady?: boolean;
                    autoProfile?: string | null;
                    correctionApplied?: boolean;
                    warnings?: string[];
                    processingSummary?: string | null;
                    logLines?: string[];
                }>;
            };
            midjourney?: {
                status: (payload?: { refresh?: boolean }) => Promise<{ connected: boolean; checkedAt: number; error?: string | null; url?: string; visible?: boolean; busy?: boolean }>;
                connect: () => Promise<{ connected: boolean; error?: string | null }>;
                disconnect: () => Promise<{ connected: boolean }>;
                toggleWindow: (payload: { show: boolean }) => Promise<{ visible: boolean }>;
                generate: (payload: {
                    prompt: string;
                    aspectRatio?: string;
                    refs?: Array<{ base64: string; mimeType: string; name?: string; role: 'character' | 'style' | 'image' }>;
                    folderPath?: string | null;
                    extraParams?: string;
                }) => Promise<{ ok: true; jobId: string; prompt: string; images: Array<{ index: number; url: string; cdnUrl: string; relativePath: string | null }> }>;
                onEvent: (callback: (event: any) => void) => () => void;
            };
            corridorKey?: {
                status: (payload?: { repoPath?: string | null }) => Promise<{
                    ready: boolean;
                    available: boolean;
                    repoPath?: string | null;
                    uvPath?: string | null;
                    workerPath?: string | null;
                    version?: string | null;
                    error?: string | null;
                }>;
                setup: (payload: { repoPath?: string | null; byAgent?: boolean }) => Promise<{
                    ready: boolean;
                    available: boolean;
                    repoPath?: string | null;
                    uvPath?: string | null;
                    workerPath?: string | null;
                    version?: string | null;
                    error?: string | null;
                }>;
                process: (payload: {
                    byAgent?: boolean;
                    repoPath: string;
                    projectPath?: string | null;
                    source: {
                        base64: string;
                        mimeType: string;
                        name?: string;
                    };
                    alpha: {
                        base64: string;
                        mimeType: string;
                        name?: string;
                    };
                    options?: {
                        device?: 'auto' | 'cuda' | 'mps' | 'cpu';
                        backend?: 'auto' | 'torch' | 'mlx';
                        inputColorSpace?: 'srgb' | 'linear';
                        despill?: number;
                        autoDespeckle?: boolean;
                        despeckleSize?: number;
                        refiner?: number;
                        imageSize?: 512 | 1024 | 2048;
                        maxFrames?: number | null;
                        generateComp?: boolean;
                        gpuPost?: boolean;
                        tiledInference?: boolean;
                    };
                }) => Promise<{
                    ok: true;
                    outputPath?: string | null;
                    outputName: string;
                    outputFolder: string;
                    url?: string | null;
                    mediaType?: 'video' | 'image' | 'folder';
                    logLines?: string[];
                }>;
            };
            surfaceMaps?: {
                status: (payload?: { repoPath?: string | null }) => Promise<{
                    ready: boolean;
                    available: boolean;
                    repoPath?: string | null;
                    pythonPath?: string | null;
                    runPath?: string | null;
                    version?: string | null;
                    canvasReady?: boolean;
                    depthGradientReady?: boolean;
                    error?: string | null;
                }>;
                setup: (payload: { repoPath?: string | null; byAgent?: boolean }) => Promise<{
                    ready: boolean;
                    available: boolean;
                    repoPath?: string | null;
                    pythonPath?: string | null;
                    runPath?: string | null;
                    version?: string | null;
                    canvasReady?: boolean;
                    depthGradientReady?: boolean;
                    error?: string | null;
                }>;
                process: (payload: {
                    byAgent?: boolean;
                    repoPath?: string | null;
                    projectPath?: string | null;
                    source: {
                        base64: string;
                        mimeType: string;
                        name?: string;
                    };
                    options?: {
                        kind?: 'depth' | 'normal';
                        engine?: 'depth-anything-v2' | 'depth-gradient' | 'dsine';
                        encoder?: 'vits' | 'vitb' | 'vitl';
                        device?: 'auto' | 'cuda' | 'mps' | 'cpu';
                        inputSize?: number;
                        normalStrength?: number;
                    };
                }) => Promise<{
                    ok: true;
                    outputPath: string;
                    outputName: string;
                    outputFolder: string;
                    url: string;
                    mediaType: 'image';
                    kind: 'depth' | 'normal';
                    engine: 'depth-anything-v2' | 'depth-gradient' | 'dsine';
                    logLines?: string[];
                }>;
            };
        };
    }
}
