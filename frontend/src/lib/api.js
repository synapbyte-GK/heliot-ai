const STORAGE_KEY = 'heliot.serverUrl'
const DEFAULT_LOCAL_SERVER = 'http://127.0.0.1:8010'

export function normalizeServerUrl(value) {
  let url = String(value ?? '').trim()
  if (!url) return ''
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`
  return url.replace(/\/+$/, '')
}

function capacitorNative() {
  return Boolean(globalThis.Capacitor?.isNativePlatform?.())
}

/** True inside the Android app or the desktop (macOS/Windows) app, false in a normal browser. */
export function isNativeApp() {
  return capacitorNative() || Boolean(globalThis.heliotDesktop) || globalThis.location?.protocol === 'app:'
}

export function isAndroidApp() {
  return capacitorNative() && globalThis.Capacitor?.getPlatform?.() === 'android'
}

export function getConfiguredServer() {
  try {
    return normalizeServerUrl(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return ''
  }
}

/** Server baked in at build time or given by the desktop shell. */
export function defaultServer() {
  return normalizeServerUrl(import.meta.env.VITE_API_BASE || globalThis.heliotDesktop?.defaultApiBase || '')
}

export function getApiBase() {
  if (isNativeApp()) return getConfiguredServer() || defaultServer()
  return normalizeServerUrl(import.meta.env.VITE_API_BASE)
}

/** The Android app must be told where the backend runs on first start. */
export function needsServerSetup() {
  return isNativeApp() && !getConfiguredServer() && !defaultServer()
}

export function saveServerUrl(value) {
  const url = normalizeServerUrl(value)
  try {
    if (url) window.localStorage.setItem(STORAGE_KEY, url)
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage can be blocked. The in-memory value is still used for this session.
  }
  return url
}

/** Ask the app shell to open the server address screen (used from Settings). */
export function requestServerSetup() {
  window.dispatchEvent(new CustomEvent('heliot:server-setup'))
}

/** Check that a server answers and returns its health data. Throws a short message on failure. */
export async function testServer(value) {
  const url = normalizeServerUrl(value)
  if (!url) throw new Error('Enter a server address.')
  let response
  try {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 6000)
    response = await fetch(`${url}/api/health`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    window.clearTimeout(timer)
  } catch {
    throw new Error('No answer from that address. Check the address, the Wi-Fi and that the backend is running.')
  }
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok || !data || data.status !== 'ok') {
    throw new Error('That address answered, but it is not a HELIOT.AI backend.')
  }
  return data
}

async function parseResponse(response) {
  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok) {
    const detail = data?.detail
    let message = 'The request could not be completed.'
    if (typeof detail === 'string') message = detail
    else if (Array.isArray(detail) && detail.length) message = detail[0]?.msg || message
    throw new Error(message)
  }
  return data
}

export async function apiGet(path, options = {}) {
  const response = await fetch(`${getApiBase()}${path}`, {
    cache: 'no-store',
    signal: options.signal,
    headers: { Accept: 'application/json' },
  })
  return parseResponse(response)
}

export async function apiSend(path, method = 'POST', body = undefined) {
  const response = await fetch(`${getApiBase()}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return parseResponse(response)
}

export function exportUrl(range) {
  return `${getApiBase()}/api/history/export?range=${encodeURIComponent(range)}`
}
