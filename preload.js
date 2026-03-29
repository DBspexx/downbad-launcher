const { contextBridge, ipcRenderer } = require('electron')

// Window controls for custom titlebar
contextBridge.exposeInMainWorld('__electron__', {
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
})

// Launcher API for the web app
contextBridge.exposeInMainWorld('downbad', {
  isDesktopApp: true,
  getStatus: () => ipcRenderer.invoke('launcher:status'),
  checkMods: (mods) => ipcRenderer.invoke('launcher:check-mods', mods),
  subscribeMods: (workshopIds) => ipcRenderer.invoke('launcher:subscribe-mods', workshopIds),
  connect: (serverInfo) => ipcRenderer.invoke('launcher:connect', serverInfo),
  isRunning: () => ipcRenderer.invoke('launcher:is-running'),
})
