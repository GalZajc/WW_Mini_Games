const { contextBridge, ipcRenderer } = require('electron');

// The title bar (renderer/titlebar.html) shows a header and reports what is done in it.
contextBridge.exposeInMainWorld('titleBar', {
    onShow: cb     => ipcRenderer.on('title-bar', (_ev, header) => cb(header)),
    act:    action => ipcRenderer.send('title-bar-action', action),
});
