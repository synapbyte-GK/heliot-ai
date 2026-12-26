import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { apiGet, apiSend } from '../lib/api.js'

const HeliotContext = createContext(null)

const POLL_INTERVAL = 2000
let toastId = 0

export function HeliotProvider({ children }) {
  const [snapshot, setSnapshot] = useState(null)
  const [error, setError] = useState(null)
  const [connected, setConnected] = useState(false)
  const [pending, setPending] = useState({})
  const [toasts, setToasts] = useState([])
  const snapshotRef = useRef(null)
  const inFlight = useRef(false)

  const toast = useCallback((message, type = 'success', title = '') => {
    const id = ++toastId
    setToasts((prev) => [...prev.slice(-3), { id, message, type, title }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4200)
  }, [])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const applyState = useCallback((next) => {
    if (!next) return
    snapshotRef.current = next
    setSnapshot(next)
    setConnected(true)
    setError(null)
  }, [])

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const data = await apiGet('/api/state')
      applyState(data)
    } catch (err) {
      setConnected(false)
      setError(err.message || 'Cannot reach the HELIOT.AI simulation core.')
    } finally {
      inFlight.current = false
    }
  }, [applyState])

  useEffect(() => {
    let cancelled = false
    const tick = async () => {
      if (cancelled) return
      await refresh()
    }
    tick()
    const timer = window.setInterval(tick, POLL_INTERVAL)
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  const setBusy = useCallback((key, value) => {
    setPending((prev) => {
      const next = { ...prev }
      if (value) next[key] = true
      else delete next[key]
      return next
    })
  }, [])

  const run = useCallback(
    async (key, path, method, body, options = {}) => {
      setBusy(key, true)
      try {
        const data = await apiSend(path, method, body)
        if (data?.state) applyState(data.state)
        if (options.success) toast(options.success, 'success', options.title || '')
        return data
      } catch (err) {
        toast(err.message || 'The request failed.', 'error', options.errorTitle || 'Could not complete')
        return null
      } finally {
        setBusy(key, false)
      }
    },
    [applyState, setBusy, toast],
  )

  const actions = useMemo(
    () => ({
      refresh,
      toast,
      pending,
      sim: {
        start: () => run('sim', '/api/simulation/control', 'POST', { action: 'start' }, { success: 'Simulation running' }),
        pause: () => run('sim', '/api/simulation/control', 'POST', { action: 'pause' }, { success: 'Simulation paused' }),
        reset: () => run('sim', '/api/simulation/control', 'POST', { action: 'reset' }, { success: 'Simulation reset to sample data' }),
        setSpeed: (speed) =>
          run('sim', '/api/simulation/control', 'POST', { action: 'set_speed', speed }, { success: `Simulation speed set to ${speed}×` }),
      },
      scenario: (name, label) =>
        run('scenario', '/api/simulation/scenario', 'POST', { scenario: name }, { success: `${label} scenario applied` }),
      weatherMode: (mode, label) =>
        run('weather', '/api/weather/mode', 'POST', { mode }, { success: `Weather set to ${label}` }),
      fault: (on) =>
        run('fault', '/api/simulation/fault', 'POST', { pumpFailure: on }, { success: on ? 'Pump failure injected' : 'Pump fault cleared' }),
      irrigation: (action, extra = {}, options = {}) =>
        run('irrigation', '/api/irrigation', 'POST', { action, ...extra }, options),
      setSensor: (zoneId, sensor, value, options = {}) =>
        run('sensor', '/api/sensors/set', 'POST', { zoneId, sensor, value }, options),
      releaseSensors: (keys = null, all = false) =>
        run('release', '/api/sensors/release', 'POST', all ? { all: true } : { keys }, {
          success: all ? 'All manual overrides released' : 'Sensor override released',
        }),
      saveSettings: (updates, message = 'Settings saved') =>
        run('settings', '/api/settings', 'PUT', updates, { success: message }),
      resetDemo: () => run('resetDemo', '/api/data/reset', 'POST', {}, { success: 'Demo data reset. Sample farm restored.' }),
      ackAlert: (id) => run('alert', `/api/alerts/${id}/acknowledge`, 'POST', {}, { success: 'Alert acknowledged' }),
      ackAll: () => run('ackAll', '/api/alerts/acknowledge-all', 'POST', {}, { success: 'All active alerts acknowledged' }),
      clearResolved: () => run('clearResolved', '/api/alerts/clear-resolved', 'POST', {}, { success: 'Resolved alerts cleared' }),
    }),
    [pending, refresh, run, toast],
  )

  const value = useMemo(
    () => ({ snapshot, error, connected, toasts, dismissToast, ...actions }),
    [snapshot, error, connected, toasts, dismissToast, actions],
  )

  return <HeliotContext.Provider value={value}>{children}</HeliotContext.Provider>
}

export function useHeliot() {
  const ctx = useContext(HeliotContext)
  if (!ctx) throw new Error('useHeliot must be used inside HeliotProvider')
  return ctx
}
