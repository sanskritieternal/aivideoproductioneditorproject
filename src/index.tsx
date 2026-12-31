import React from 'react';
import ReactDOM from 'react-dom/client';
import SplashHost from './splash/SplashHost';
import { installDesktopNetworkProxy } from './desktopNetworkProxy';
import { installLocalOnlyFetch } from './services/localOnly';
import { installInPageUrlFetch } from './utils/blobRegistry';
import { registerCustomEndpoints } from './services/customEndpoints';
import { installSecretStorage } from './services/secretStorage';
import { describeStorageFull, installStorageGuard } from './services/storageGuard';
import { installMissingPictureMarks } from './services/missingPicture';
import { decideFatalErrorAction, describeError, explainError, isIgnorableWindowError, markAppMounted } from './services/fatalErrorPolicy';
import { confirmAction, notify } from './services/appDialogs';
import { setPaidToolApprover } from './mcp/paidApproval';
import { installHealthProbe } from './services/healthProbe';
import { isolateStorage, runIdFromLocation } from './services/runWorkerGuard.ts';
import { runBridge } from './services/runBridge.ts';

// The page's policy refuses fetch() of its own blob: and data: addresses, so a clip or an image that was made as a Blob could not be read
// back by anything that does fetch(media.url). This answers those two kinds of address from memory and leaves every other request alone.
// It comes first, so the desktop request bridge below wraps it and not the other way round.
installInPageUrlFetch(window);
// A background run window (plan 109) reads the saved settings but keeps its own changes to itself, and never reopens the last session.
if (runIdFromLocation(window.location.search)) {
  runBridge.isWorker = true;
  isolateStorage(Storage.prototype, window.localStorage);
  window.localStorage.removeItem('autosave_meta_v1');
}
installHealthProbe();

// Saved custom endpoints and added provider models join the shared model registry before anything reads it.
// (Moved below: it runs after the secret store is in place, so a saved endpoint's key is found.)

const renderFatalError = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error && error.stack ? error.stack : '';

  let overlay = document.getElementById('fatal-error-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'fatal-error-overlay';
    overlay.style.position = 'fixed';
    overlay.style.inset = '0';
    overlay.style.background = '#0b0f19';
    overlay.style.color = '#e5e7eb';
    overlay.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    overlay.style.padding = '24px';
    overlay.style.zIndex = '9999';
    overlay.style.whiteSpace = 'pre-wrap';
    overlay.style.overflow = 'auto';
    document.body.innerHTML = '';
    document.body.appendChild(overlay);
  }

  overlay.textContent = `Renderer error:\n${message}\n\n${stack}`.trim();
};

// Once the app is running, an uncaught error or rejection is reported and logged but never wipes the page:
// the open project and its unsaved work stay on screen. Only a failure to start shows the full-page overlay.
const handleUncaught = (error: unknown) => {
  if (decideFatalErrorAction() === 'overlay') {
    renderFatalError(error);
    return;
  }
  const message = describeError(error);
  if (isIgnorableWindowError(message)) return;
  console.error('[uncaught]', error);
  notify(`Something went wrong in the background: ${explainError(message)}`, { tone: 'warning' });
};

window.addEventListener('error', (event) => {
  handleUncaught(event.error || event.message);
});

window.addEventListener('unhandledrejection', (event) => {
  handleUncaught(event.reason);
});

const applyPlatformAttributes = () => {
  const root = document.documentElement;
  const ua = navigator.userAgent.toLowerCase();
  const isElectron = ua.includes(' electron/') || Boolean((window as unknown as { electron?: unknown }).electron);
  const platform = ua.includes('mac') ? 'mac' : ua.includes('win') ? 'windows' : 'linux';
  root.dataset.runtime = isElectron ? 'electron' : 'web';
  root.dataset.platform = platform;
};

applyPlatformAttributes();
installMissingPictureMarks(document);

// The start animation gets its own small root so it shows before the (large) app
// module has loaded; the app loads and renders in parallel underneath.
const splashElement = document.createElement('div');
splashElement.id = 'splash-root';
document.body.appendChild(splashElement);
ReactDOM.createRoot(splashElement).render(<SplashHost />);

const rootElement = document.getElementById('root');
if (!rootElement) {
  renderFatalError('Could not find root element to mount to');
} else {
  const root = ReactDOM.createRoot(rootElement);
  // Let the splash paint its first frame before the app module is evaluated (about two frames).
  new Promise<void>((resolve) => { requestAnimationFrame(() => requestAnimationFrame(() => resolve())); setTimeout(resolve, 120); })
    // API keys and cloud tokens move to the OS credential store before anything reads them; with none available this does nothing.
    .then(() => installSecretStorage(Storage.prototype as never, window.localStorage, window.electron?.secrets))
    .then((result) => { if (result.state === 'failed') console.warn('[secrets] secure storage failed to start:', result.error); })
    // A full browser storage must not take the app down (APP-570). Installed after the secret store so it wraps that too; the user is told once.
    .then(() => {
      let told = false;
      installStorageGuard(Storage.prototype, window.localStorage, (info) => {
        if (told) return;
        told = true;
        notify(describeStorageFull(info), { tone: 'warning' });
      });
    })
    .then(() => registerCustomEndpoints())
    // A person, not the agent, allows paid tools: the dialog is in the editor and an agent cannot answer it.
    .then(() => setPaidToolApprover(({ tool, limitsOn, once }) => confirmAction(
      once ? `An agent wants to run "${tool}". A money limit is set and the app cannot tell what this call costs, so the limit cannot count it.\n\nThe request that opened this question has not run: the agent has to send it again.\n\nAllow this one call?` : `An agent wants to run "${tool}", which spends provider credits.\n\n${limitsOn ? 'Your spending limits still apply.' : 'No spending limit is set. Ask the agent to stop, or set a limit, if you want one.'}\n\nThe request that opened this question has not run: the agent has to send it again.\n\nAllow agent-started paid tools until you close the editor?`,
      { title: 'Allow paid tools?', confirmLabel: once ? 'Allow this call' : 'Allow for this session', cancelLabel: 'Not now', danger: true },
    )))
    .then(() => installDesktopNetworkProxy())
    // Outermost, so a refused step never reaches the desktop request bridge.
    .then(() => installLocalOnlyFetch())
    .then(() => import('./App'))
    .then(({ default: App }) => {
      root.render(
        <React.StrictMode>
          <App />
        </React.StrictMode>
      );
      markAppMounted();
    })
    .catch(renderFatalError);
}
