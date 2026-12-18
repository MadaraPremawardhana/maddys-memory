'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('mm', {
  openImage: () => ipcRenderer.invoke('open-image'),
  initialFile: () => ipcRenderer.invoke('initial-file'),
  saveDialog: suggested => ipcRenderer.invoke('save-dialog', suggested),
  writeFile: (p, b64) => ipcRenderer.invoke('write-file', p, b64),
  clipWrite: dataUrl => ipcRenderer.invoke('clip-write', dataUrl),
  clipRead: () => ipcRenderer.invoke('clip-read'),
  pathForFile: file => webUtils.getPathForFile(file),
  win: action => ipcRenderer.send('win', action),
  forceClose: () => ipcRenderer.send('force-close'),
  onCloseRequest: cb => ipcRenderer.on('close-request', () => cb()),
  onMaximized: cb => ipcRenderer.on('maximized', (_e, v) => cb(v)),
  onFocus: cb => ipcRenderer.on('focus', (_e, v) => cb(v)),
});
