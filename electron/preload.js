const { contextBridge, ipcRenderer, webUtils } = require('electron');

// Background runs (plan 109). A run window gets no agent connection, so it cannot take over the editor window's.
const isRunWindow = new URLSearchParams(window.location.search).has('run');
const listen = (channel, handler) => {
  const listener = (_event, payload) => handler(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};
const runs = {
  start: (payload) => ipcRenderer.invoke('runs:start', payload),
  list: () => ipcRenderer.invoke('runs:list'),
  control: (payload) => ipcRenderer.invoke('runs:control', payload),
  setLanes: (counts) => ipcRenderer.send('runs:lanes', counts),
  onChanged: (handler) => listen('runs:changed', handler),
  onAsk: (handler) => listen('runs:ask', handler),
  answer: (payload) => ipcRenderer.send('runs:answer', payload),
  workerInfo: () => ipcRenderer.invoke('runs:workerInfo'),
  workerReady: () => ipcRenderer.send('runs:workerReady'),
  onExecute: (handler) => listen('runs:execute', handler),
  onAbort: (handler) => listen('runs:abort', handler),
  reportRequest: (request) => ipcRenderer.send('runs:request', request),
  publish: (payload) => ipcRenderer.invoke('runs:publish', payload),
  progress: (payload) => ipcRenderer.send('runs:progress', payload),
  onPauseRequest: (handler) => listen('runs:pauseRequest', handler),
  resolve: (payload) => ipcRenderer.invoke('runs:resolve', payload),
  spent: (spent) => ipcRenderer.send('runs:spent', spent),
  onSpent: (handler) => listen('runs:spent', handler),
};

const api = {
  runs,
  app: {
    // Fired when the window is about to close so the renderer can save the open project first
    // (autosave is debounced; without this, closing the app shortly after an edit could lose
    // it). Call confirmReadyToClose() when done (or immediately, if nothing needs saving) —
    // main.js closes anyway after a short timeout if it never hears back.
    onBeforeClose: (callback) => {
      const handler = () => callback();
      ipcRenderer.on('app:beforeClose', handler);
      return () => ipcRenderer.removeListener('app:beforeClose', handler);
    },
    confirmReadyToClose: () => ipcRenderer.send('app:readyToClose'),
    stillClosing: () => ipcRenderer.send('app:stillClosing'),
    cancelClose: () => ipcRenderer.send('app:closeCancelled'),
    askClose: (payload) => ipcRenderer.invoke('app:askClose', payload),
  },
  media: {
    stripAudio: (payload) => ipcRenderer.invoke('media:stripAudio', payload),
    stripAudioData: (payload) => ipcRenderer.invoke('media:stripAudioData', payload),
    cutVideoData: (payload) => ipcRenderer.invoke('media:cutVideoData', payload),
    joinClips: (payload) => ipcRenderer.invoke('media:joinClips', payload),
    stabilize: (payload) => ipcRenderer.invoke('media:stabilize', payload),
    audioStats: (payload) => ipcRenderer.invoke('media:audioStats', payload),
  },
  batch: {
    begin: () => ipcRenderer.invoke('batch:begin'),
    end: () => ipcRenderer.invoke('batch:end'),
    freeSpace: (payload) => ipcRenderer.invoke('batch:freeSpace', payload),
  },
  secrets: {
    available: () => ipcRenderer.invoke('secrets:available'),
    loadAll: () => ipcRenderer.invoke('secrets:loadAll'),
    set: (name, value) => ipcRenderer.invoke('secrets:set', { name, value }),
    remove: (name) => ipcRenderer.invoke('secrets:remove', { name }),
    migrate: (secrets) => ipcRenderer.invoke('secrets:migrate', { secrets }),
    managedInfo: () => ipcRenderer.invoke('secrets:managedInfo'),
    setManaged: (enabled) => ipcRenderer.invoke('secrets:setManaged', { enabled }),
  },
  networkProxy: {
    config: () => ipcRenderer.invoke('networkProxy:config'),
    approvedHosts: () => ipcRenderer.invoke('networkProxy:approvedHosts'),
    approveHost: (payload) => ipcRenderer.invoke('networkProxy:approveHost', payload),
    removeHost: (payload) => ipcRenderer.invoke('networkProxy:removeHost', payload),
  },
  project: {
    selectFolder: () => ipcRenderer.invoke('project:selectFolder'),
    defaultProjectsRoot: () => ipcRenderer.invoke('project:defaultProjectsRoot'),
    selectFile: () => ipcRenderer.invoke('project:selectFile'),
    probeFolder: (payload) => ipcRenderer.invoke('project:probe', payload),
    initFolder: (payload) => ipcRenderer.invoke('project:init', payload),
    saveProject: (payload) => ipcRenderer.invoke('project:save', payload),
    downloadPicture: (payload) => ipcRenderer.invoke('project:downloadPicture', payload),
    loadProject: (payload) => ipcRenderer.invoke('project:load', payload),
    listProjectHistory: (payload) => ipcRenderer.invoke('project:historyList', payload),
    mediaScan: (payload) => ipcRenderer.invoke('project:mediaScan', payload),
    mediaCleanup: (payload) => ipcRenderer.invoke('project:mediaCleanup', payload),
    mediaTrashList: (payload) => ipcRenderer.invoke('project:mediaTrashList', payload),
    mediaRestore: (payload) => ipcRenderer.invoke('project:mediaRestore', payload),
    mediaRelinkSearch: (payload) => ipcRenderer.invoke('project:mediaRelinkSearch', payload),
    mediaRelinkApply: (payload) => ipcRenderer.invoke('project:mediaRelinkApply', payload),
    snapshotProject: (payload) => ipcRenderer.invoke('project:historySnapshot', payload),
    restoreProjectVersion: (payload) => ipcRenderer.invoke('project:historyRestore', payload),
    statProject: (payload) => ipcRenderer.invoke('project:stat', payload),
    readProjectFile: (payload) => ipcRenderer.invoke('project:readProjectFile', payload),
    writeProjectFile: (payload) => ipcRenderer.invoke('project:writeProjectFile', payload),
    copyProjectFile: (payload) => ipcRenderer.invoke('project:copyProjectFile', payload),
    deleteProjectFile: (payload) => ipcRenderer.invoke('project:deleteProjectFile', payload),
    trashFolder: (payload) => ipcRenderer.invoke('project:trashFolder', payload),
    statSummary: (payload) => ipcRenderer.invoke('project:statSummary', payload),
    renameProject: (payload) => ipcRenderer.invoke('project:renameProject', payload),
    duplicateProject: (payload) => ipcRenderer.invoke('project:duplicateProject', payload),
    readRecentProjects: () => ipcRenderer.invoke('project:readRecentProjects'),
    writeRecentProjects: (payload) => ipcRenderer.invoke('project:writeRecentProjects', payload),
    statProjectPath: (payload) => ipcRenderer.invoke('project:statPath', payload),
    readFile: (payload) => ipcRenderer.invoke('project:readFile', payload),
    prepareVideoForEditing: (payload) => ipcRenderer.invoke('project:prepareVideoForEditing', payload),
    removeOldVideoProxies: (payload) => ipcRenderer.invoke('project:removeOldVideoProxies', payload),
    openFolder: (payload) => ipcRenderer.invoke('project:openFolder', payload),
    listSystemFonts: () => ipcRenderer.invoke('project:listSystemFonts'),
    exportVideo: (payload) => ipcRenderer.invoke('project:exportVideo', payload),
    checkDelivery: (payload) => ipcRenderer.invoke('project:checkDelivery', payload),
    exportStoryboardPdf: (payload) => ipcRenderer.invoke('project:exportStoryboardPdf', payload),
    onExportProgress: (callback) => ipcRenderer.on('export:progress', (_event, value) => callback(value)),
    removeExportProgressListener: () => ipcRenderer.removeAllListeners('export:progress'),
  },
  nodes: {
    finishVideos: (payload) => ipcRenderer.invoke('nodes:finishVideos', payload),
    cancelFinish: (payload) => ipcRenderer.invoke('nodes:cancelFinish', payload),
    onFinishProgress: (callback) => ipcRenderer.on('nodes:finishProgress', (_event, value) => callback(value)),
    removeFinishProgressListener: () => ipcRenderer.removeAllListeners('nodes:finishProgress'),
  },
  fx: {
    bakeDir: (payload) => ipcRenderer.invoke('fx:bakeDir', payload),
    resolveSource: (payload) => ipcRenderer.invoke('fx:resolveSource', payload),
    bakeImage: (payload) => ipcRenderer.invoke('fx:bakeImage', payload),
    sourceCopy: (payload) => ipcRenderer.invoke('fx:sourceCopy', payload),
    removeSourceCopy: (payload) => ipcRenderer.invoke('fx:removeSourceCopy', payload),
    bakeVideoBegin: (payload) => ipcRenderer.invoke('fx:bakeVideoBegin', payload),
    bakeVideoFrame: (payload) => ipcRenderer.invoke('fx:bakeVideoFrame', payload),
    bakeVideoEnd: (payload) => ipcRenderer.invoke('fx:bakeVideoEnd', payload),
  },
  reel: {
    render: (payload) => ipcRenderer.invoke('reel:render', payload),
    cancel: (payload) => ipcRenderer.invoke('reel:cancel', payload),
    chooseFolder: () => ipcRenderer.invoke('reel:chooseFolder'),
    presenterAudio: (payload) => ipcRenderer.invoke('reel:presenterAudio', payload),
    readPage: (payload) => ipcRenderer.invoke('reel:readPage', payload),
    captureSite: (payload) => ipcRenderer.invoke('reel:captureSite', payload),
    onProgress: (callback) => {
      const handler = (_event, data) => callback(data);
      ipcRenderer.on('reel:progress', handler);
      return () => ipcRenderer.removeListener('reel:progress', handler);
    },
  },
  captionFonts: {
    read: () => ipcRenderer.invoke('captionFonts:read'),
    measure: (lines) => ipcRenderer.invoke('captionFonts:measure', { lines }),
  },
  /** Render cache files of the Edit page (electron/playback-cache.js). */
  playbackCache: {
    list: () => ipcRenderer.invoke('playbackCache:list'),
    reserve: (key) => ipcRenderer.invoke('playbackCache:reserve', { key }),
    commit: (key) => ipcRenderer.invoke('playbackCache:commit', { key }),
    remove: (keys) => ipcRenderer.invoke('playbackCache:remove', { keys }),
    clear: () => ipcRenderer.invoke('playbackCache:clear'),
    setLimit: (bytes) => ipcRenderer.invoke('playbackCache:setLimit', { bytes }),
    touch: (keys) => ipcRenderer.invoke('playbackCache:touch', { keys }),
    /** Render one section: start, send one JPEG per frame, finish (commits the file) or cancel (electron/playback-render.js). */
    render: {
      start: (payload) => ipcRenderer.invoke('playbackRender:start', payload),
      frame: (id, data) => ipcRenderer.invoke('playbackRender:frame', { id, data }),
      finish: (id) => ipcRenderer.invoke('playbackRender:finish', { id }),
      cancel: (id) => ipcRenderer.invoke('playbackRender:cancel', { id }),
    },
  },
  promo: {
    render: (payload) => ipcRenderer.invoke('promo:render', payload),
    cancel: (payload) => ipcRenderer.invoke('promo:cancel', payload),
    onProgress: (callback) => {
      const handler = (_event, data) => callback(data);
      ipcRenderer.on('promo:progress', handler);
      return () => ipcRenderer.removeListener('promo:progress', handler);
    },
  },
  stickman: {
    render: (payload) => ipcRenderer.invoke('stickman:render', payload),
    cancel: (payload) => ipcRenderer.invoke('stickman:cancel', payload),
    onProgress: (callback) => {
      const handler = (_event, data) => callback(data);
      ipcRenderer.on('stickman:progress', handler);
      return () => ipcRenderer.removeListener('stickman:progress', handler);
    },
  },
  stockVideo: {
    download: (payload) => ipcRenderer.invoke('stockVideo:download', payload),
    cancel: (payload) => ipcRenderer.invoke('stockVideo:cancel', payload),
    onProgress: (callback) => {
      const handler = (_event, data) => callback(data);
      ipcRenderer.on('stockVideo:progress', handler);
      return () => ipcRenderer.removeListener('stockVideo:progress', handler);
    },
  },
  momentEdit: {
    cut: (payload) => ipcRenderer.invoke('momentEdit:cut', payload),
    fit: (payload) => ipcRenderer.invoke('momentEdit:fit', payload),
  },
  clipping: {
    audioPart: (payload) => ipcRenderer.invoke('clipping:audioPart', payload),
    preview: (payload) => ipcRenderer.invoke('clipping:preview', payload),
    chooseFolder: () => ipcRenderer.invoke('clipping:chooseFolder'),
    exportClip: (payload) => ipcRenderer.invoke('clipping:export', payload),
    cancel: (payload) => ipcRenderer.invoke('clipping:cancel', payload),
    drafts: (payload) => ipcRenderer.invoke('clipping:drafts', payload),
    onProgress: (callback) => {
      const handler = (_event, data) => callback(data);
      ipcRenderer.on('clipping:progress', handler);
      return () => ipcRenderer.removeListener('clipping:progress', handler);
    },
  },
  explainerDrafts: {
    list: () => ipcRenderer.invoke('explainerDrafts:list'),
    save: (payload) => ipcRenderer.invoke('explainerDrafts:save', payload),
    read: (payload) => ipcRenderer.invoke('explainerDrafts:read', payload),
    remove: (payload) => ipcRenderer.invoke('explainerDrafts:remove', payload),
  },
  explainer: {
    render: (payload) => ipcRenderer.invoke('explainer:render', payload),
    cancel: (payload) => ipcRenderer.invoke('explainer:cancel', payload),
    onProgress: (callback) => {
      const handler = (_event, data) => callback(data);
      ipcRenderer.on('explainer:progress', handler);
      return () => ipcRenderer.removeListener('explainer:progress', handler);
    },
  },
  voiceHistory: {
    list: () => ipcRenderer.invoke('voiceHistory:list'),
    save: (payload) => ipcRenderer.invoke('voiceHistory:save', payload),
    read: (payload) => ipcRenderer.invoke('voiceHistory:read', payload),
    remove: (payload) => ipcRenderer.invoke('voiceHistory:remove', payload),
    clear: () => ipcRenderer.invoke('voiceHistory:clear'),
  },
  edgeTts: {
    listVoices: (payload) => ipcRenderer.invoke('edgeTts:listVoices', payload),
    synthesize: (payload) => ipcRenderer.invoke('edgeTts:synthesize', payload),
  },
  azureTts: {
    listVoices: (payload) => ipcRenderer.invoke('azureTts:listVoices', payload),
    synthesize: (payload) => ipcRenderer.invoke('azureTts:synthesize', payload),
  },
  windowsTts: {
    listVoices: () => ipcRenderer.invoke('windowsTts:listVoices'),
    synthesize: (payload) => ipcRenderer.invoke('windowsTts:synthesize', payload),
  },
  localVoice: {
    status: () => ipcRenderer.invoke('localVoice:status'),
    setFolder: (payload) => ipcRenderer.invoke('localVoice:setFolder', payload),
    chooseFolder: () => ipcRenderer.invoke('localVoice:chooseFolder'),
    install: () => ipcRenderer.invoke('localVoice:install'),
    cancelInstall: () => ipcRenderer.invoke('localVoice:cancelInstall'),
    synthesize: (payload) => ipcRenderer.invoke('localVoice:synthesize', payload),
    stop: () => ipcRenderer.invoke('localVoice:stop'),
    onProgress: (callback) => {
      const handler = (_event, value) => callback(value);
      ipcRenderer.on('localVoice:progress', handler);
      return () => ipcRenderer.removeListener('localVoice:progress', handler);
    },
  },
  localSpeaker: {
    status: () => ipcRenderer.invoke('localSpeaker:status'),
    install: () => ipcRenderer.invoke('localSpeaker:install'),
    cancelInstall: () => ipcRenderer.invoke('localSpeaker:cancelInstall'),
    embed: (payload) => ipcRenderer.invoke('localSpeaker:embed', payload),
    diarize: (payload) => ipcRenderer.invoke('localSpeaker:diarize', payload),
    stop: () => ipcRenderer.invoke('localSpeaker:stop'),
  },
  localOcr: {
    status: () => ipcRenderer.invoke('localOcr:status'),
    install: () => ipcRenderer.invoke('localOcr:install'),
    cancelInstall: () => ipcRenderer.invoke('localOcr:cancelInstall'),
    recognize: (payload) => ipcRenderer.invoke('localOcr:recognize', payload),
    stop: () => ipcRenderer.invoke('localOcr:stop'),
  },
  localWhisper: {
    status: () => ipcRenderer.invoke('localWhisper:status'),
    install: (payload) => ipcRenderer.invoke('localWhisper:install', payload),
    cancelInstall: () => ipcRenderer.invoke('localWhisper:cancelInstall'),
    transcribe: (payload) => ipcRenderer.invoke('localWhisper:transcribe', payload),
    stop: () => ipcRenderer.invoke('localWhisper:stop'),
  },
  scriptFile: {
    read: (payload) => ipcRenderer.invoke('scriptFile:read', payload),
  },
  customVoice: {
    request: (payload) => ipcRenderer.invoke('customVoice:request', payload),
  },
  mediaBrowse: {
    listDir: (dirPath) => ipcRenderer.invoke('media:listDir', dirPath),
    places: () => ipcRenderer.invoke('media:places'),
  },
  ofx: {
    status: () => ipcRenderer.invoke('ofx:status'),
    scan: (payload) => ipcRenderer.invoke('ofx:scan', payload),
    render: (payload) => ipcRenderer.invoke('ofx:render', payload),
    framesNeeded: (payload) => ipcRenderer.invoke('ofx:frames-needed', payload),
    destroyInstance: (payload) => ipcRenderer.invoke('ofx:destroy-instance', payload),
    bake: (payload) => ipcRenderer.invoke('ofx:bake', payload),
    cancelBake: (payload) => ipcRenderer.invoke('ofx:bake-cancel', payload),
    onBakeProgress: (callback) => {
      const handler = (_event, value) => callback(value);
      ipcRenderer.on('ofx:bake-progress', handler);
      return () => ipcRenderer.removeListener('ofx:bake-progress', handler);
    },
  },
  mcp: {
    init: () => ipcRenderer.invoke('mcp:init'),
    listTools: () => ipcRenderer.invoke('mcp:listTools'),
    callTool: (name, args) => ipcRenderer.invoke('mcp:callTool', { name, args }),
    listResources: () => ipcRenderer.invoke('mcp:listResources'),
    readResource: (uri) => ipcRenderer.invoke('mcp:readResource', { uri }),
  },
  comfyui: {
    start: (options) => ipcRenderer.invoke('comfyui:start', options),
    stop: () => ipcRenderer.invoke('comfyui:stop'),
    status: () => ipcRenderer.invoke('comfyui:status'),
    getLogs: () => ipcRenderer.invoke('comfyui:getLogs'),
    clearLogs: () => ipcRenderer.invoke('comfyui:clearLogs'),
  },
  audioRemaster: {
    status: () => ipcRenderer.invoke('audioRemaster:status'),
    setup: () => ipcRenderer.invoke('audioRemaster:setup'),
    process: (payload) => ipcRenderer.invoke('audioRemaster:process', payload),
  },
  audioMastering: {
    status: () => ipcRenderer.invoke('audioMastering:status'),
    setup: () => ipcRenderer.invoke('audioMastering:setup'),
    process: (payload) => ipcRenderer.invoke('audioMastering:process', payload),
  },
  localAgents: {
    generateText: (payload) => ipcRenderer.invoke('localAgents:generateText', payload),
    cancelText: (payload) => ipcRenderer.invoke('localAgents:cancelText', payload),
    list: () => ipcRenderer.invoke('localAgents:list'),
    probe: (payload) => ipcRenderer.invoke('localAgents:probe', payload),
    prompt: (payload) => ipcRenderer.invoke('localAgents:prompt', payload),
    cancel: (payload) => ipcRenderer.invoke('localAgents:cancel', payload),
    stop: (payload) => ipcRenderer.invoke('localAgents:stop', payload),
    answerPermission: (payload) => ipcRenderer.invoke('localAgents:answerPermission', payload),
    openLogin: (payload) => ipcRenderer.invoke('localAgents:openLogin', payload),
    setPolicy: (payload) => ipcRenderer.invoke('localAgents:setPolicy', payload),
    roots: () => ipcRenderer.invoke('localAgents:roots'),
    addRoot: () => ipcRenderer.invoke('localAgents:addRoot'),
    removeRoot: (payload) => ipcRenderer.invoke('localAgents:removeRoot', payload),
    activity: (payload) => ipcRenderer.invoke('localAgents:activity', payload),
    activityText: () => ipcRenderer.invoke('localAgents:activityText'),
    onEvent: (callback) => {
      const handler = (_event, value) => callback(value);
      ipcRenderer.on('localAgents:event', handler);
      return () => ipcRenderer.removeListener('localAgents:event', handler);
    },
  },
  localAi: {
    downloadVeoVideo: (payload) => ipcRenderer.invoke('localAi:downloadVeoVideo', payload),
    request: (payload) => ipcRenderer.invoke('localAi:request', payload),
    stream: (payload) => ipcRenderer.invoke('localAi:stream', payload),
    cancelStream: (payload) => ipcRenderer.invoke('localAi:cancelStream', payload),
    onStreamEvent: (callback) => {
      const handler = (_event, value) => callback(value);
      ipcRenderer.on('localAi:streamEvent', handler);
      return () => ipcRenderer.removeListener('localAi:streamEvent', handler);
    },
  },
  localModels: {
    download: (payload) => ipcRenderer.invoke('localModels:download', payload),
    cancel: (payload) => ipcRenderer.invoke('localModels:cancel', payload),
    check: (payload) => ipcRenderer.invoke('localModels:check', payload),
    remove: (payload) => ipcRenderer.invoke('localModels:delete', payload),
    pickFolder: (payload) => ipcRenderer.invoke('localModels:pickFolder', payload),
    openFolder: (payload) => ipcRenderer.invoke('localModels:openFolder', payload),
    onProgress: (callback) => {
      const handler = (_event, value) => callback(value);
      ipcRenderer.on('localModels:progress', handler);
      return () => ipcRenderer.removeListener('localModels:progress', handler);
    },
  },
  /** The "local only" switch (electron/local-only.js). */
  localOnly: {
    get: () => ipcRenderer.invoke('localOnly:get'),
    set: (value) => ipcRenderer.invoke('localOnly:set', value),
  },
  studioTools: {
    register: (tools) => ipcRenderer.invoke('studioTools:register', tools),
    /** Read or set whether agents get the small tool list. */
    smallList: (value) => ipcRenderer.invoke('studioTools:smallList', value),
    onCall: (callback) => {
      const handler = (_event, value) => callback(value);
      ipcRenderer.on('studioTools:call', handler);
      return () => ipcRenderer.removeListener('studioTools:call', handler);
    },
    reply: (payload) => ipcRenderer.send('studioTools:result', payload),
  },
  // Compare pace (electron/pacing-measure.js): cut times, loudness and talking spans of a local video.
  pacing: {
    measure: (payload) => ipcRenderer.invoke('pacing:measure', payload),
    cancel: (payload) => ipcRenderer.invoke('pacing:cancel', payload),
  },
  analysisTools: {
    pickPictures: (payload) => ipcRenderer.invoke('analysisTools:pickPictures', payload),
    checkPictures: (payload) => ipcRenderer.invoke('analysisTools:checkPictures', payload),
    pickVideo: () => ipcRenderer.invoke('analysisTools:pickVideo'),
    probeVideo: (payload) => ipcRenderer.invoke('analysisTools:probeVideo', payload),
    extractFrames: (payload) => ipcRenderer.invoke('analysisTools:extractFrames', payload),
    detectCuts: (payload) => ipcRenderer.invoke('analysisTools:detectCuts', payload),
    cancel: (payload) => ipcRenderer.invoke('analysisTools:cancel', payload),
    // The path of a file dropped on the page (the page cannot read it; the main process can).
    pathForFile: (file) => { try { return webUtils.getPathForFile(file) || ''; } catch { return ''; } },
  },
  storeCopy: {
    write: (payload) => ipcRenderer.invoke('storeCopy:write', payload),
    remove: (payload) => ipcRenderer.invoke('storeCopy:remove', payload),
    read: (payload) => ipcRenderer.invoke('storeCopy:read', payload),
    restoring: (payload) => ipcRenderer.invoke('storeCopy:restoring', payload),
    setRestoring: (payload) => ipcRenderer.invoke('storeCopy:setRestoring', payload),
  },
  wordRules: {
    load: () => ipcRenderer.invoke('wordRules:load'),
    save: (payload) => ipcRenderer.invoke('wordRules:save', payload),
  },
  lookLibrary: {
    load: () => ipcRenderer.invoke('lookLibrary:load'),
    save: (payload) => ipcRenderer.invoke('lookLibrary:save', payload),
  },
  trends: {
    fetch: (request) => ipcRenderer.invoke('trends:fetch', request),
  },
  publishAccounts: {
    status: () => ipcRenderer.invoke('publishAccounts:status'),
    setCredentials: (payload) => ipcRenderer.invoke('publishAccounts:setCredentials', payload),
    connect: (payload) => ipcRenderer.invoke('publishAccounts:connect', payload),
    disconnect: (payload) => ipcRenderer.invoke('publishAccounts:disconnect', payload),
  },
  youtube: {
    list: () => ipcRenderer.invoke('youtube:list'),
    start: (payload) => ipcRenderer.invoke('youtube:start', payload),
    resume: (payload) => ipcRenderer.invoke('youtube:resume', payload),
    stop: (payload) => ipcRenderer.invoke('youtube:stop', payload),
    remove: (payload) => ipcRenderer.invoke('youtube:remove', payload),
    pickThumbnail: () => ipcRenderer.invoke('youtube:pickThumbnail'),
    onProgress: (callback) => {
      const handler = (_event, upload) => callback(upload);
      ipcRenderer.on('youtube:progress', handler);
      return () => ipcRenderer.removeListener('youtube:progress', handler);
    },
  },
  publishFiles: {
    pickVideo: () => ipcRenderer.invoke('publish:pickVideo'),
    copyIntoProject: (payload) => ipcRenderer.invoke('publish:copyIntoProject', payload),
    writePackage: (payload) => ipcRenderer.invoke('publish:writePackage', payload),
  },
  brandKits: {
    load: () => ipcRenderer.invoke('brandKits:load'),
    save: (payload) => ipcRenderer.invoke('brandKits:save', payload),
    importAsset: (payload) => ipcRenderer.invoke('brandKits:importAsset', payload),
  },
  studioConnect: {
    status: () => ipcRenderer.invoke('studioConnect:status'),
    connect: (payload) => ipcRenderer.invoke('studioConnect:connect', payload),
    disconnect: (payload) => ipcRenderer.invoke('studioConnect:disconnect', payload),
    regenerateToken: () => ipcRenderer.invoke('studioConnect:regenerateToken'),
    activity: () => ipcRenderer.invoke('studioConnect:activity'),
    test: () => ipcRenderer.invoke('studioConnect:test'),
    prepareManual: () => ipcRenderer.invoke('studioConnect:prepareManual'),
    reveal: (payload) => ipcRenderer.invoke('studioConnect:reveal', payload),
    onActivity: (callback) => {
      const handler = (_event, value) => callback(value);
      ipcRenderer.on('studioConnect:activity', handler);
      return () => ipcRenderer.removeListener('studioConnect:activity', handler);
    },
  },
  midjourney: {
    status: (payload) => ipcRenderer.invoke('midjourney:status', payload),
    connect: () => ipcRenderer.invoke('midjourney:connect'),
    disconnect: () => ipcRenderer.invoke('midjourney:disconnect'),
    toggleWindow: (payload) => ipcRenderer.invoke('midjourney:toggleWindow', payload),
    generate: (payload) => ipcRenderer.invoke('midjourney:generate', payload),
    cancel: (payload) => ipcRenderer.invoke('midjourney:cancel', payload),
    setOptions: (payload) => ipcRenderer.invoke('midjourney:setOptions', payload),
    listJobs: () => ipcRenderer.invoke('midjourney:listJobs'),
    onEvent: (callback) => {
      const handler = (_event, value) => callback(value);
      ipcRenderer.on('midjourney:event', handler);
      return () => ipcRenderer.removeListener('midjourney:event', handler);
    },
  },
  corridorKey: {
    status: (payload) => ipcRenderer.invoke('corridorKey:status', payload),
    setup: (payload) => ipcRenderer.invoke('corridorKey:setup', payload),
    process: (payload) => ipcRenderer.invoke('corridorKey:process', payload),
  },
  surfaceMaps: {
    status: (payload) => ipcRenderer.invoke('surfaceMaps:status', payload),
    setup: (payload) => ipcRenderer.invoke('surfaceMaps:setup', payload),
    process: (payload) => ipcRenderer.invoke('surfaceMaps:process', payload),
  },
};

if (isRunWindow) {
  // Without this the run window registers as the window agent tools act in.
  delete api.studioTools;
  delete api.studioConnect;
}
contextBridge.exposeInMainWorld('electron', api);
