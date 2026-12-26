import { fmt, formatClock, formatDayShort, formatTime, toDate } from '../lib/utils.js'

const PALETTE = ['#1d8459', '#0d9488', '#f3a51f', '#7c3aed', '#3b82f6', '#e5734b']

export function seriesColor(index) {
  return PALETTE[index % PALETTE.length]
}

export function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter, digits = 1 }) {
  if (!active || !payload || !payload.length) return null
  const rows = payload.filter((item) => item.value !== undefined && item.value !== null && item.type !== 'none')
  if (!rows.length) return null
  const formattedLabel = labelFormatter ? labelFormatter(label, payload) : label
  return (
    <div className="min-w-[140px] rounded-2xl border border-line bg-white/95 px-3.5 py-2.5 shadow-[0_18px_40px_-20px_rgba(8,37,27,0.45)] backdrop-blur">
      {formattedLabel ? <div className="mb-1.5 text-[11px] font-bold text-muted">{formattedLabel}</div> : null}
      <div className="space-y-1">
        {rows.map((item, idx) => (
          <div key={`${item.dataKey || item.name}-${idx}`} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-[#53665c]">
              <span className="h-2 w-2 flex-none rounded-full" style={{ background: item.color || item.payload?.fill || '#1d8459' }} />
              {item.name}
            </span>
            <span className="num font-extrabold text-ink">
              {valueFormatter ? valueFormatter(item.value, item, digits) : fmt(item.value, digits)}
              {item.unit ? <span className="ml-0.5 text-[10px] font-semibold text-muted">{item.unit}</span> : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function timeLabel(value, mode = 'time') {
  const date = toDate(value)
  if (!date) return ''
  if (mode === 'clock') return formatClock(value)
  if (mode === 'day') return formatDayShort(value)
  return formatTime(value)
}

export function shortDayTick(value) {
  const date = toDate(value)
  if (!date) return ''
  return date.toLocaleDateString('en-IN', { weekday: 'short' })
}

export const CHART_COLORS = {
  green: '#1d8459',
  teal: '#0d9488',
  lime: '#84b83a',
  amber: '#f3a51f',
  orange: '#e5734b',
  blue: '#3b82f6',
  purple: '#7c3aed',
  red: '#dc2626',
  grid: '#edf2ea',
  axis: '#80938a',
}
