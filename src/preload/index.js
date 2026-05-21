const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  selectVideo: () => ipcRenderer.invoke('select-video'),
  extractAudioAndGenerate: (videoPath, apiKey, modelName, videoDurationMs) => ipcRenderer.invoke('generate-subtitles', videoPath, apiKey, modelName, videoDurationMs),
  exportVideo: (videoPath, subtitles, styles) => ipcRenderer.invoke('export-video', videoPath, subtitles, styles),
  getCustomFonts: () => ipcRenderer.invoke('get-custom-fonts'),
  importFont: () => ipcRenderer.invoke('import-font'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  onProgress: (callback) => ipcRenderer.on('progress-update', (event, data) => callback(data)),
  removeProgressListeners: () => ipcRenderer.removeAllListeners('progress-update')
})
