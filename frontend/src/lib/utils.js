export function cx(...values) {
  return values.filter(Boolean).join(' ')
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value))
}

export function fmt(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  const n = Number(value)
  return n.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function fmtInt(value) {
  return fmt(value, 0)
}

export function fmtCompact(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '—'
  if (Math.abs(n) >= 10000000) return `${(n / 10000000).toFixed(2)} Cr`
  if (Math.abs(n) >= 100000) return `${(n / 100000).toFixed(1)} L`
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}k`
  return Math.round(n).toLocaleString('en-IN')
}

export function toDate(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatTime(value) {
  const date = toDate(value)
  if (!date) return '—'
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function formatClock(value) {
  const date = toDate(value)
  if (!date) return '—'
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}

export function formatDate(value, opts = {}) {
  const date = toDate(value)
  if (!date) return '—'
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...opts })
}

export function formatDayShort(value) {
  const date = toDate(value)
  if (!date) return '—'
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function timeAgo(value) {
  const date = toDate(value)
  if (!date) return '—'
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (seconds < 10) return 'just now'
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export function greeting(date = new Date()) {
  const hour = date.getHours()
  if (hour < 5) return 'Good night'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function moistureTone(moisture, thresholds = {}) {
  const start = thresholds.start ?? 35
  const critical = thresholds.critical ?? 22
  const target = thresholds.target ?? 46
  if (moisture < critical) return { color: '#dc2626', bg: '#fef2f2', text: 'text-red-600', label: 'Critical', hex: '#dc2626' }
  if (moisture < start) return { color: '#e08a12', bg: '#fff7e6', text: 'text-amber-600', label: 'Needs water', hex: '#f3a51f' }
  if (moisture < target) return { color: '#65a30d', bg: '#f0f7e2', text: 'text-lime-700', label: 'Below target', hex: '#84b83a' }
  if (moisture <= 65) return { color: '#1d8459', bg: '#eaf5ee', text: 'text-forest-700', label: 'Optimal', hex: '#1d8459' }
  return { color: '#2563eb', bg: '#eff6ff', text: 'text-blue-600', label: 'Saturated', hex: '#3b82f6' }
}

export function ndviColor(ndvi) {
  if (ndvi >= 0.72) return '#15803d'
  if (ndvi >= 0.64) return '#65a30d'
  if (ndvi >= 0.55) return '#eab308'
  return '#dc2626'
}

export function tankTone(percent, low = 25, critical = 10) {
  if (percent < critical) return { hex: '#dc2626', text: 'text-red-600', bg: '#fef2f2', label: 'Critical' }
  if (percent < low) return { hex: '#f3a51f', text: 'text-amber-600', bg: '#fff7e6', label: 'Low' }
  return { hex: '#1d8459', text: 'text-forest-700', bg: '#eaf5ee', label: 'Healthy' }
}

export const CATEGORY_META = {
  Irrigation: { color: '#1d8459', bg: '#eaf5ee', icon: 'Droplets' },
  'Crop Care': { color: '#7c3aed', bg: '#f3efff', icon: 'Sprout' },
  Nutrient: { color: '#b45309', bg: '#fff4e3', icon: 'FlaskConical' },
  Weather: { color: '#2563eb', bg: '#eaf2ff', icon: 'CloudSun' },
  Alert: { color: '#dc2626', bg: '#fef2f2', icon: 'TriangleAlert' },
}

export const PRIORITY_META = {
  high: { label: 'Act now', bg: '#fee9e5', text: '#b42318', dot: '#e0523c' },
  medium: { label: 'Plan ahead', bg: '#fff3dc', text: '#9a5b05', dot: '#f3a51f' },
  low: { label: 'Good to know', bg: '#e9f4ee', text: '#166b4a', dot: '#2aa36c' },
}

export const SEVERITY_META = {
  critical: { label: 'Critical', bg: '#fee9e5', text: '#b42318', dot: '#dc2626' },
  warning: { label: 'Warning', bg: '#fff3dc', text: '#9a5b05', dot: '#f3a51f' },
  info: { label: 'Info', bg: '#eaf2ff', text: '#1d4ed8', dot: '#3b82f6' },
}

export const EVENT_STATUS_META = {
  completed: { label: 'Target reached', bg: '#e9f4ee', text: '#166b4a' },
  stopped: { label: 'Stopped', bg: '#f1f4f0', text: '#53665c' },
  rain_delay: { label: 'Rain delay', bg: '#eaf2ff', text: '#1d4ed8' },
  tank_empty: { label: 'Tank empty', bg: '#fff3dc', text: '#9a5b05' },
  fault: { label: 'Pump fault', bg: '#fee9e5', text: '#b42318' },
}

export const SCHEDULE_STATUS_META = {
  active: { label: 'Running now', bg: '#dcfce7', text: '#166534', dot: '#22c55e' },
  recommended: { label: 'Recommended', bg: '#e9f4ee', text: '#166b4a', dot: '#1d8459' },
  optional: { label: 'Optional', bg: '#f1f4f0', text: '#53665c', dot: '#94a3b8' },
  skipped: { label: 'Skipped · rain', bg: '#eaf2ff', text: '#1d4ed8', dot: '#3b82f6' },
}

export const RANGE_LABELS = {
  '1h': 'Last 1 hour',
  '6h': 'Last 6 hours',
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
}
