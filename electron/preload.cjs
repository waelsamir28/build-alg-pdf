const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximizeToggle: () => ipcRenderer.invoke('window:maximize-toggle'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onMaximizedChange: (cb) => {
    const listener = (_, value) => cb(value);
    ipcRenderer.on('window:maximized-change', listener);
    return () => ipcRenderer.removeListener('window:maximized-change', listener);
  },
  getHardwareId: () => ipcRenderer.invoke('license:get-hwid'),
  getLicenseState: () => ipcRenderer.invoke('license:get-state'),
  activateLicense: (key) => ipcRenderer.invoke('license:activate', key),
  getPrinters: () => ipcRenderer.invoke('print:get-printers'),
  printPdf: (pdfBytes, settings, jobTitle) =>
    ipcRenderer.invoke('print:pdf', pdfBytes, settings, jobTitle),
  saveFileWithDialog: (bytes, suggestedName, extension, filterName) =>
    ipcRenderer.invoke('file:save-dialog', bytes, suggestedName, extension, filterName),
  getNextSequentialNumber: () => ipcRenderer.invoke('file:next-seq'),
  openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
  getCustomPresets: () => ipcRenderer.invoke('presets:get'),
  saveCustomPresets: (presets) => ipcRenderer.invoke('presets:save', presets),
});
