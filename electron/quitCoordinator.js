/**
 * Coordinates "save before close": autosave is debounced (20s-3min in the renderer), so closing
 * the window right after an edit could lose it with no warning. The first close attempt is
 * intercepted — requestSave() asks the renderer to save, and a timeout is armed — and only a
 * later confirmReady() (the renderer reporting it is done) or the timeout itself actually closes
 * the window, so a hung or missing renderer response can never leave the window unclosable.
 */
function createQuitCoordinator({ requestSave, performClose, timeoutMs = 8000, setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout }) {
  let approved = false;
  let timeoutId = null;

  const armTimeout = () => {
    clearPendingTimeout();
    timeoutId = setTimeoutFn(() => {
      timeoutId = null;
      approved = true;
      performClose();
    }, timeoutMs);
  };

  const clearPendingTimeout = () => {
    if (timeoutId !== null) {
      clearTimeoutFn(timeoutId);
      timeoutId = null;
    }
  };

  return {
    /**
     * Call from the window's 'close' event. Returns true if the close should proceed right now
     * (already approved - e.g. the second, follow-up close triggered by performClose() itself),
     * false if the caller must event.preventDefault() instead: a save request and a timeout have
     * been armed, and the close will happen on its own shortly after.
     */
    requestClose() {
      if (approved) return true;
      requestSave();
      armTimeout();
      return false;
    },
    /** The renderer says it is still saving, or waiting for the user's answer: the wait starts again. */
    keepWaiting() {
      if (!approved && timeoutId !== null) armTimeout();
    },
    /** The user chose to keep the window open. */
    cancel() {
      if (!approved) clearPendingTimeout();
    },
    /** Call when the renderer reports it is done saving (or had nothing to save). */
    confirmReady() {
      if (approved) return;
      clearPendingTimeout();
      approved = true;
      performClose();
    },
    /** Whether a close has already been approved (so the next requestClose() proceeds as-is). */
    isApproved: () => approved,
    /** Whether a save request is currently outstanding, waiting on confirmReady() or the timeout. */
    isPending: () => timeoutId !== null,
    dispose: clearPendingTimeout,
  };
}

module.exports = { createQuitCoordinator };
