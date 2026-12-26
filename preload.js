const { contextBridge, ipcRenderer: i } = require('electron');
contextBridge.exposeInMainWorld('api', { call: (n, ...a) => i.invoke(n, ...a), on: (n, f) => i.on(n, (e, d) => f(d)) });
