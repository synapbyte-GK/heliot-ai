const { app, BrowserWindow, Menu, net, protocol, shell } = require('electron')
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const SCHEME = 'app'
const HOST = 'heliot'
const API_BASE = process.env.HELIOT_API_BASE || 'http://127.0.0.1:8010'

// The UI is served from a private app:// origin so normal browser routes work.
protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
])

function webDir() {
  const packaged = path.join(process.resourcesPath || '', 'web')
  if (process.env.HELIOT_WEB_DIR) return process.env.HELIOT_WEB_DIR
  if (fs.existsSync(path.join(packaged, 'index.html'))) return packaged
  return path.join(__dirname, 'web')
}

function backendDir() {
  if (process.env.HELIOT_BACKEND_DIR) return process.env.HELIOT_BACKEND_DIR
  const packaged = path.join(process.resourcesPath || '', 'backend')
  // Bundled Mac layout: resources/backend/backend-src/run.py with resources/backend/.venv
  // Dev layout: <repo>/backend/run.py with <repo>/.venv
  const bundle = path.join(packaged, 'backend-src')
  if (fs.existsSync(path.join(bundle, 'run.py'))) return bundle
  if (fs.existsSync(path.join(packaged, 'run.py')) || fs.existsSync(path.join(packaged, 'heliot-backend'))) return packaged
  const dev = path.join(__dirname, '..', 'backend')
  if (fs.existsSync(path.join(dev, 'run.py'))) return dev
  return null
}

function pythonCandidates(dir) {
  const list = []
  if (process.platform === 'win32') {
    list.push(path.join(dir, '..', '.venv', 'Scripts', 'python.exe'))
    list.push(path.join(dir, '.venv', 'Scripts', 'python.exe'))
  } else {
    list.push(path.join(dir, '.venv', 'bin', 'python3'))
    list.push(path.join(dir, '..', '.venv', 'bin', 'python3'))
    list.push(path.join(dir, '.venv', 'bin', 'python'))
    list.push(path.join(dir, '..', '.venv', 'bin', 'python'))
  }
  list.push('python3', 'python')
  return list.filter((item) => !path.isAbsolute(item) || fs.existsSync(item))
}

async function apiIsUp() {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 1200)
    const response = await net.fetch(`${API_BASE}/api/health`, { signal: controller.signal })
    clearTimeout(timer)
    return response.ok
  } catch {
    return false
  }
}

async function ensureBackend() {
  if (await apiIsUp()) return
  const dir = backendDir()
  if (!dir) return
  const binary = path.join(dir, process.platform === 'win32' ? 'heliot-backend.exe' : 'heliot-backend')
  const port = new URL(API_BASE).port || '8010'
  const env = { ...process.env, HELIOT_PORT: port }
  try {
    let child
    if (fs.existsSync(binary)) {
      child = spawn(binary, [], { cwd: dir, env, detached: true, stdio: 'ignore', windowsHide: true })
    } else {
      const python = pythonCandidates(dir)[0]
      if (!python || !fs.existsSync(path.join(dir, 'run.py'))) return
      child = spawn(python, ['-u', 'run.py'], { cwd: dir, env, detached: true, stdio: 'ignore', windowsHide: true })
    }
    child.unref()
    console.log(`[HELIOT] started local backend from ${dir}`)
  } catch (error) {
    console.log(`[HELIOT] could not start local backend: ${error.message}`)
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#f4f6f0',
    title: 'HELIOT.AI',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.once('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${SCHEME}://${HOST}`)) {
      event.preventDefault()
      if (url.startsWith('http://') || url.startsWith('https://')) shell.openExternal(url)
    }
  })

  win.webContents.on('did-finish-load', () => {
    console.log('[HELIOT] UI loaded')
    // Optional headless check: HELIOT_SMOKE=1 prints what the first screen shows, then quits.
    if (process.env.HELIOT_SMOKE) {
      const wait = Number(process.env.HELIOT_SMOKE_WAIT || 7000)
      setTimeout(async () => {
        try {
          const info = await win.webContents.executeJavaScript(
            `({ href: location.href, title: document.title, h1: document.querySelector('h1')?.textContent || '', text: document.body.innerText.slice(0, 240) })`,
          )
          console.log('[HELIOT-SMOKE] ' + JSON.stringify(info))
        } catch (error) {
          console.log('[HELIOT-SMOKE] error ' + error.message)
        }
        app.quit()
      }, wait)
    }
  })

  win.loadURL(`${SCHEME}://${HOST}/`)
}

app.whenReady().then(async () => {
  protocol.handle(SCHEME, async (request) => {
    const root = webDir()
    let rel = '/'
    try {
      rel = decodeURIComponent(new URL(request.url).pathname) || '/'
    } catch {
      rel = '/'
    }
    const target = path.normalize(path.join(root, rel))
    let file = target
    if (target !== root && !target.startsWith(root + path.sep)) {
      return new Response('Not found', { status: 404 })
    }
    if (!rel.includes('.') || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(root, 'index.html')
    }
    return net.fetch(pathToFileURL(file).toString())
  })

  await ensureBackend()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
