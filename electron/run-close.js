// Closing the editor while runs are working (plan 109): the person chooses to keep them running behind a tray icon, or to quit.
const createRunClose = ({ busy, ask, hide, show, close, makeTray }) => {
  let quitting = false;
  let asking = false;
  let tray = null;
  const reveal = () => { if (tray) { tray.destroy(); tray = null; } show(); };
  return {
    /** True when the close must be stopped here, because the person is being asked or the window only hides. */
    intercept: () => {
      if (quitting || !busy()) return false;
      if (asking) return true;
      asking = true;
      void ask().then((choice) => {
        asking = false;
        if (choice === 'keep') {
          hide();
          if (!tray) tray = makeTray({ open: reveal, quit: () => { quitting = true; reveal(); close(); } });
        } else if (choice === 'quit') { quitting = true; close(); }
      });
      return true;
    },
    reveal,
    /** A close that was then cancelled (unsaved work) asks again next time. */
    reset: () => { quitting = false; },
  };
};

module.exports = { createRunClose };
