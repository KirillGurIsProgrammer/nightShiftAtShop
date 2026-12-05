const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nightShiftPlatform', Object.freeze({
  isDesktop: true,
  exit: () => ipcRenderer.send('night-shift:exit'),
}));
