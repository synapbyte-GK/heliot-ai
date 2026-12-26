const { contextBridge } = require('electron')

contextBridge.exposeInMainWorld('heliotDesktop', {
  defaultApiBase: process.env.HELIOT_API_BASE || 'http://127.0.0.1:8010',
  platform: process.platform,
  version: process.env.npm_package_version || '1.0.0',
})
