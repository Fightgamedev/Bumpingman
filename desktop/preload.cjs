'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bumpingManDesktop', {
  isDesktop: true,
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('bumping-man:toggle-fullscreen'),
  getVersion: () => ipcRenderer.invoke('bumping-man:get-version'),
});
