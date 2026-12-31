// isRunWindow: the hidden windows the app itself opens for background runs (plan 109).
const installIpcSenderGuard = (ipcMain, getTrustedWebContents, isRunWindow = () => false) => {
  const trusted = (event) => {
    const contents = getTrustedWebContents();
    if (contents && !contents.isDestroyed() && event.sender === contents) return event.senderFrame === contents.mainFrame;
    return Boolean(isRunWindow(event.sender) && event.senderFrame === event.sender.mainFrame);
  };
  const originalHandle = ipcMain.handle.bind(ipcMain);
  const originalOn = ipcMain.on.bind(ipcMain);
  ipcMain.handle = (channel, handler) => originalHandle(channel, (event, ...args) => {
    if (!trusted(event)) throw new Error('IPC request is not from the Studio main frame.');
    return handler(event, ...args);
  });
  ipcMain.on = (channel, handler) => originalOn(channel, (event, ...args) => {
    if (trusted(event)) handler(event, ...args);
  });
};

module.exports = { installIpcSenderGuard };
