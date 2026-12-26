import { useEffect, useId } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { clamp, cx } from '../lib/utils.js'

export function Card({ className = '', children, ...rest }) {
  return (
    <div className={cx('card', className)} {...rest}>
      {children}
    </div>
  )
}

export function SectionTitle({ eyebrow, title, subtitle, action, icon: Icon, className = '' }) {
  return (
    <div className={cx('flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="flex items-start gap-3 min-w-0">
        {Icon ? (
          <span className="mt-0.5 flex h-10 w-10 flex-none items-center justify-center rounded-2xl bg-forest-50 text-forest-700">
            <Icon className="h-5 w-5" strokeWidth={1.9} />
          </span>
        ) : null}
        <div className="min-w-0">
          {eyebrow ? <div className="eyebrow mb-1.5">{eyebrow}</div> : null}
          <h2 className="text-[17px] font-extrabold leading-snug tracking-tight text-ink">{title}</h2>
          {subtitle ? <p className="mt-1 text-[13px] leading-relaxed text-muted">{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="flex flex-none flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  )
}

export function PageHeader({ eyebrow, title, subtitle, actions, children }) {
  return (
    <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="eyebrow mb-2">{eyebrow}</div> : null}
        <h1 className="display text-[30px] font-semibold leading-[1.08] text-ink sm:text-[36px]">{title}</h1>
        {subtitle ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{subtitle}</p> : null}
        {children}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

const TONES = {
  green: 'bg-forest-50 text-forest-700',
  lime: 'bg-lime-soft text-[#3f6212]',
  amber: 'bg-[#fff3dc] text-[#9a5b05]',
  red: 'bg-[#fee9e5] text-[#b42318]',
  blue: 'bg-[#eaf2ff] text-[#1d4ed8]',
  gray: 'bg-[#f1f4f0] text-[#53665c]',
  purple: 'bg-[#f3efff] text-[#6d28d9]',
  dark: 'bg-forest-900 text-white',
}

export function Pill({ tone = 'green', children, className = '', dot = false, style }) {
  return (
    <span
      className={cx('chip', TONES[tone] || TONES.green, className)}
      style={style}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  )
}

export function Button({
  children,
  variant = 'primary',
  size,
  className = '',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  disabled = false,
  type = 'button',
  ...rest
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', className)}
      {...rest}
    >
      {loading ? (
        <span className="h-3.5 w-3.5 flex-none animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : Icon ? (
        <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} strokeWidth={2.1} />
      ) : null}
      {children}
      {IconRight ? <IconRight className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} strokeWidth={2.1} /> : null}
    </button>
  )
}

export function ProgressBar({ value = 0, color = '#1d8459', track = '#edf2ea', className = '', marker = null }) {
  const pct = clamp(Number(value) || 0, 0, 100)
  return (
    <div className={cx('relative h-2 w-full overflow-visible rounded-full', className)} style={{ background: track }}>
      <div
        className="h-full rounded-full transition-[width] duration-700 ease-out"
        style={{ width: `${pct}%`, background: color }}
      />
      {marker !== null ? (
        <span
          className="absolute top-1/2 h-3 w-[2px] -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_1px_rgba(8,37,27,0.25)]"
          style={{ left: `calc(${clamp(marker, 0, 100)}% - 1px)` }}
          title={`Target ${marker}%`}
        />
      ) : null}
    </div>
  )
}

export function Gauge({
  value = 0,
  max = 100,
  size = 128,
  stroke = 11,
  color = '#1d8459',
  track = '#e9f0e6',
  children,
  className = '',
}) {
  const pct = clamp((Number(value) || 0) / max, 0, 1)
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const dash = circumference * pct
  return (
    <div className={cx('relative inline-flex flex-none items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          style={{ transition: 'stroke-dasharray 0.7s ease, stroke 0.4s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

export function Switch({ checked, onChange, disabled = false, label, description, id, className = '' }) {
  const generated = useId()
  const inputId = id || generated
  return (
    <div className={cx('flex items-start justify-between gap-4', className)}>
      {label || description ? (
        <label htmlFor={inputId} className={cx('min-w-0 select-none', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}>
          {label ? <span className="block text-sm font-bold text-ink">{label}</span> : null}
          {description ? <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span> : null}
        </label>
      ) : null}
      <button
        id={inputId}
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        aria-label={label || 'Toggle'}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={cx(
          'relative mt-0.5 inline-flex h-6 w-11 flex-none items-center rounded-full transition-colors duration-200',
          checked ? 'bg-forest-600' : 'bg-[#d6dfd3]',
          disabled && 'opacity-50',
        )}
      >
        <span
          className={cx(
            'inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200',
            checked ? 'translate-x-[23px]' : 'translate-x-[3px]',
          )}
        />
      </button>
    </div>
  )
}

export function Segmented({ options, value, onChange, className = '', size = 'md', disabled = false, ariaLabel }) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cx('inline-flex flex-wrap items-center gap-1 rounded-2xl bg-[#edf2ea] p-1', className)}
    >
      {options.map((option) => {
        const active = option.value === value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={disabled || option.disabled}
            onClick={() => onChange?.(option.value)}
            className={cx(
              'inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition-all duration-200 disabled:opacity-45',
              size === 'sm' ? 'px-2.5 py-1.5 text-[11.5px]' : 'px-3.5 py-2 text-xs',
              active ? 'bg-white text-forest-900 shadow-[0_2px_10px_-4px_rgba(8,37,27,0.28)]' : 'text-[#62766b] hover:text-forest-800',
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" strokeWidth={2.1} /> : null}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function Sparkline({ data = [], dataKey, color = '#1d8459', height = 44, fill = true, className = '' }) {
  const gradientId = useId().replace(/:/g, '')
  const values = data.map((item) => Number(item?.[dataKey])).filter((n) => Number.isFinite(n))
  if (values.length < 2) {
    return <div className={cx('flex items-center text-[11px] text-muted', className)} style={{ height }}>Collecting data…</div>
  }
  const width = 140
  const pad = 3
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const step = (width - pad * 2) / (values.length - 1)
  const points = values.map((v, i) => {
    const x = pad + i * step
    const y = pad + (1 - (v - min) / span) * (height - pad * 2)
    return [x, y]
  })
  const line = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  const area = `${line} L${(width - pad).toFixed(2)},${height - pad} L${pad},${height - pad} Z`
  return (
    <div className={cx('w-full', className)} style={{ height }}>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.26" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {fill ? <path d={area} fill={`url(#${gradientId})`} /> : null}
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r="2.6" fill={color} stroke="#fff" strokeWidth="1.2" />
      </svg>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, message, action, className = '' }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-10 text-center', className)}>
      {Icon ? (
        <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-forest-50 text-forest-600">
          <Icon className="h-6 w-6" strokeWidth={1.8} />
        </span>
      ) : null}
      <h3 className="text-base font-extrabold text-ink">{title}</h3>
      {message ? <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted">{message}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function Modal({ open, onClose, title, subtitle, icon: Icon, children, footer, tone = 'green', width = 'max-w-lg' }) {
  useEffect(() => {
    if (!open) return undefined
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null
  const iconTone =
    tone === 'red'
      ? 'bg-[#fee9e5] text-[#b42318]'
      : tone === 'amber'
        ? 'bg-[#fff3dc] text-[#9a5b05]'
        : 'bg-forest-50 text-forest-700'
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-forest-950/45 backdrop-blur-[3px]"
      />
      <div className={cx('relative w-full overflow-hidden rounded-[26px] border border-line bg-white shadow-2xl page-enter', width)}>
        <div className="flex items-start gap-4 p-6 pb-4">
          {Icon ? (
            <span className={cx('flex h-12 w-12 flex-none items-center justify-center rounded-2xl', iconTone)}>
              <Icon className="h-5 w-5" strokeWidth={1.9} />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-extrabold leading-snug text-ink">{title}</h3>
            {subtitle ? <p className="mt-1 text-sm leading-relaxed text-muted">{subtitle}</p> : null}
          </div>
          <button type="button" onClick={onClose} className="icon-btn -mr-1 -mt-1 h-8 w-8" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children ? <div className="px-6 pb-2 text-sm leading-relaxed text-[#43594f]">{children}</div> : null}
        {footer ? <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-line bg-[#fafcf8] px-6 py-4">{footer}</div> : null}
      </div>
    </div>
  )
}

export function LinkCard({ onClick, children, className = '' }) {
  return (
    <button type="button" onClick={onClick} className={cx('group flex w-full items-center justify-between gap-3 text-left', className)}>
      {children}
      <ChevronRight className="h-4 w-4 flex-none text-muted transition-transform group-hover:translate-x-0.5" />
    </button>
  )
}
