import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BellRing,
  Check,
  CheckCheck,
  CircleCheck,
  Clock,
  CloudRain,
  Droplets,
  FlaskConical,
  Info,
  MapPin,
  RefreshCw,
  Thermometer,
  Trash2,
  TriangleAlert,
  Waves,
  Wrench,
} from 'lucide-react'
import { useHeliot } from '../context/HeliotContext.jsx'
import { apiGet } from '../lib/api.js'
import { Button, Card, EmptyState, PageHeader, Pill, SectionTitle, Segmented } from '../components/ui.jsx'
import { SEVERITY_META, cx, fmt, formatClock, formatDate, formatTime, timeAgo } from '../lib/utils.js'

const TYPE_ICONS = {
  low_moisture: Droplets,
  high_temperature: Thermometer,
  low_tank: Waves,
  heavy_rain: CloudRain,
  abnormal_ph: FlaskConical,
  irrigation_failure: Wrench,
}

const TYPE_ACCENTS = {
  low_moisture: { color: '#1d8459', bg: '#eaf5ee' },
  high_temperature: { color: '#c2410c', bg: '#fff1eb' },
  low_tank: { color: '#2563eb', bg: '#eaf2ff' },
  heavy_rain: { color: '#0f766e', bg: '#e6f6f4' },
  abnormal_ph: { color: '#7c3aed', bg: '#f3efff' },
  irrigation_failure: { color: '#b42318', bg: '#fee9e5' },
}

const TYPE_UNITS = {
  low_moisture: '%',
  high_temperature: '°C',
  low_tank: '%',
  heavy_rain: 'mm/h',
  abnormal_ph: 'pH',
  irrigation_failure: 'L/min',
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'resolved', label: 'Resolved' },
]

function thresholdText(key, settings) {
  if (!settings) return ''
  switch (key) {
    case 'low_moisture':
      return `Below ${settings.moistureStart}% start line · critical under ${settings.moistureCritical}%`
    case 'high_temperature':
      return `Air above ${settings.tempHigh}°C · critical at ${fmt(settings.tempHigh + 5, 0)}°C`
    case 'low_tank':
      return `Tank below ${settings.tankLow}% · critical under ${settings.tankCritical}%`
    case 'heavy_rain':
      return `Rain at ${settings.rainHeavy} mm/h or more · critical at ${fmt(settings.rainHeavy * 1.65, 1)} mm/h`
    case 'abnormal_ph':
      return `pH outside ${settings.phMin} – ${settings.phMax} · critical at 0.5 beyond the range`
    case 'irrigation_failure':
      return 'Pump ON and valve OPEN with 0 L/min flow for 2 ticks, or a pump fault while a block is dry'
    default:
      return ''
  }
}

function StatCard({ icon: Icon, tone, label, value, hint }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
          <div className="num mt-2 text-[28px] font-extrabold leading-none tracking-tight text-ink">{value}</div>
        </div>
        <span className={cx('flex h-10 w-10 flex-none items-center justify-center rounded-2xl', tone)}>
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
      </div>
      <div className="mt-3 text-[11px] font-medium leading-relaxed text-muted">{hint}</div>
    </Card>
  )
}

function AlertCard({ alert, zoneName, acting, onAck }) {
  const sev = SEVERITY_META[alert.severity] || SEVERITY_META.warning
  const Icon = TYPE_ICONS[alert.type] || BellRing
  const accent = TYPE_ACCENTS[alert.type] || { color: '#1d8459', bg: '#eaf5ee' }
  const unit = TYPE_UNITS[alert.type] || ''
  const hasNumbers = alert.value !== null && alert.value !== undefined && alert.threshold !== null && alert.threshold !== undefined
  const isResolved = alert.resolved

  return (
    <article
      className={cx(
        'relative overflow-hidden rounded-[22px] border bg-white p-4 pl-5 shadow-[0_1px_2px_rgba(12,58,42,0.03)] transition-colors sm:p-5 sm:pl-6',
        isResolved ? 'border-line/75 opacity-90' : alert.severity === 'critical' ? 'border-[#f3c2b4]' : 'border-line',
      )}
      style={{ borderLeft: `4px solid ${isResolved ? '#a9b8af' : sev.dot}` }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl"
            style={{ background: isResolved ? '#f1f4f0' : accent.bg, color: isResolved ? '#6b7f75' : accent.color }}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="chip py-0.5 text-[10px]" style={{ background: isResolved ? '#f1f4f0' : sev.bg, color: isResolved ? '#53665c' : sev.text }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: isResolved ? '#94a3b8' : sev.dot }} />
                {sev.label}
              </span>
              {zoneName ? (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-muted">
                  <MapPin className="h-3 w-3" /> {zoneName}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-muted">
                <Clock className="h-3 w-3" /> {formatTime(alert.ts)} · {formatDate(alert.ts)} · {timeAgo(alert.ts)}
              </span>
            </div>
            <h3 className={cx('mt-2 text-[14.5px] font-extrabold leading-snug', isResolved ? 'text-[#53665c]' : 'text-ink')}>
              {alert.title}
            </h3>
            <p className="mt-1 text-[12.5px] font-medium leading-relaxed text-[#4c6157]">{alert.message}</p>
            {hasNumbers ? (
              <div className="mt-2.5 inline-flex flex-wrap items-center gap-2 rounded-xl bg-[#f8faf6] px-3 py-1.5 text-[11px] font-semibold text-[#53665c]">
                <span>
                  Reading <span className="num font-extrabold text-ink">{fmt(alert.value, alert.type === 'abnormal_ph' ? 2 : 1)} {unit}</span>
                </span>
                <span className="text-[#c1cdc0]">·</span>
                <span>
                  Limit <span className="num font-extrabold text-ink">{fmt(alert.threshold, alert.type === 'abnormal_ph' ? 2 : 1)} {unit}</span>
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-none flex-wrap items-center gap-2 sm:flex-col sm:items-end">
          {isResolved ? (
            <>
              <Pill tone="gray">Resolved {timeAgo(alert.resolvedAt)}</Pill>
              {alert.acknowledged ? (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-muted">
                  <Check className="h-3 w-3" /> Acknowledged
                </span>
              ) : null}
            </>
          ) : alert.acknowledged ? (
            <Pill tone="green">
              <Check className="h-3 w-3" /> Acknowledged
            </Pill>
          ) : (
            <Button
              variant={alert.severity === 'critical' ? 'primary' : 'secondary'}
              size="sm"
              icon={Check}
              loading={acting}
              onClick={() => onAck(alert.id)}
            >
              Acknowledge
            </Button>
          )}
        </div>
      </div>
    </article>
  )
}

export default function Alerts() {
  const { snapshot, connected, pending, ackAlert, ackAll, clearResolved, refresh } = useHeliot()
  const navigate = useNavigate()
  const { alerts: liveAlerts, settings, soil, catalog, simulation } = snapshot
  const zones = soil.zones
  const tick = simulation.tick
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const seq = useRef(0)

  const load = useCallback(async (showSpinner = false) => {
    const id = ++seq.current
    if (showSpinner) setLoading(true)
    try {
      const res = await apiGet('/api/alerts?status=all&limit=150')
      if (id !== seq.current) return
      setData(res)
      setError(null)
    } catch (err) {
      if (id !== seq.current) return
      setError(err.message || 'Could not load alerts.')
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load(true)
  }, [load])

  const activeCount = liveAlerts.activeCount
  useEffect(() => {
    load(false)
  }, [load, tick, connected, activeCount])

  const allAlerts = data?.alerts || []
  const counts = data?.counts || {
    active: activeCount,
    critical: liveAlerts.criticalCount,
    warning: liveAlerts.warningCount,
    acknowledged: liveAlerts.acknowledgedCount,
    resolved: 0,
    total: allAlerts.length,
  }
  const types = catalog?.alertTypes || []
  const typeMeta = useMemo(() => Object.fromEntries(types.map((t) => [t.key, t])), [types])
  const zoneMap = useMemo(() => Object.fromEntries(zones.map((z) => [z.id, z.name])), [zones])

  const activeByType = useMemo(() => {
    const map = {}
    for (const alert of allAlerts) {
      if (alert.resolved) continue
      map[alert.type] = (map[alert.type] || 0) + 1
    }
    return map
  }, [allAlerts])

  const filtered = useMemo(
    () =>
      allAlerts.filter((alert) => {
        if (statusFilter === 'active' && alert.resolved) return false
        if (statusFilter === 'resolved' && !alert.resolved) return false
        if (typeFilter !== 'all' && alert.type !== typeFilter) return false
        return true
      }),
    [allAlerts, statusFilter, typeFilter],
  )

  const runAct = async (action) => {
    const result = await action()
    if (result) await load(false)
  }

  const statusOptions = STATUS_OPTIONS.map((option) => ({
    ...option,
    label:
      option.value === 'all'
        ? `All · ${allAlerts.length || counts.total || 0}`
        : option.value === 'active'
          ? `Active · ${counts.active || 0}`
          : `Resolved · ${counts.resolved || 0}`,
  }))

  const busy = Boolean(pending.alert || pending.ackAll || pending.clearResolved)
  const canAckAll = (counts.active || 0) > 0 && (counts.acknowledged || 0) < (counts.active || 0)
  const hasFilters = statusFilter !== 'all' || typeFilter !== 'all'

  return (
    <div>
      <PageHeader
        eyebrow="Alerts & notifications"
        title="Nothing slips past the watch."
        subtitle="HELIOT.AI checks every block, the weather, the tank and the pump on each tick. Rules open an alert when a reading crosses a limit, update it live and resolve it when the reading is safe again."
        actions={
          <>
            <Button variant="secondary" icon={RefreshCw} loading={loading && Boolean(data)} onClick={() => load(true)}>
              Refresh
            </Button>
            <Button
              variant="secondary"
              icon={CheckCheck}
              loading={Boolean(pending.ackAll)}
              disabled={busy && !pending.ackAll ? true : !canAckAll}
              onClick={() => runAct(ackAll)}
            >
              Acknowledge all
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              loading={Boolean(pending.clearResolved)}
              disabled={busy && !pending.clearResolved ? true : !(counts.resolved > 0)}
              onClick={() => runAct(clearResolved)}
            >
              Clear resolved
            </Button>
          </>
        }
      />

      {error ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f3c2b4] bg-[#fff6f1] px-4 py-3 text-[12.5px] font-semibold text-[#8a3d14]">
          <span>{error} The list keeps the last loaded alerts.</span>
          <button type="button" className="font-extrabold underline" onClick={() => load(true)}>
            Try again
          </button>
        </div>
      ) : null}

      {/* Banner */}
      {(counts.critical || 0) > 0 ? (
        <div className="mb-5 flex items-start gap-3 rounded-[22px] border border-[#f3b7a8] bg-gradient-to-r from-[#fff0ea] to-[#fff9f6] p-4">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl bg-[#dc2626] text-white">
            <TriangleAlert className="h-5 w-5" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-[#7c2d12]">
              {counts.critical} critical {counts.critical === 1 ? 'alert needs' : 'alerts need'} action now
            </div>
            <div className="mt-0.5 text-[12.5px] font-medium leading-relaxed text-[#9a4a2a]">
              Critical readings show a value beyond the safety line. Review the alert, then act on the field or acknowledge it when your team is on the case.
            </div>
          </div>
        </div>
      ) : (counts.active || 0) === 0 ? (
        <div className="mb-5 flex items-center gap-3 rounded-[22px] border border-forest-100 bg-forest-50/80 px-4 py-3.5">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-white text-forest-600 shadow-sm">
            <CircleCheck className="h-4.5 w-4.5" strokeWidth={2.2} />
          </span>
          <p className="text-[12.5px] font-semibold leading-relaxed text-forest-800">
            <span className="font-extrabold">All clear.</span> No active alerts. Moisture, temperature, tank level, rain, pH and pump flow are inside their limits.
          </p>
        </div>
      ) : null}

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={BellRing}
          tone="bg-forest-50 text-forest-700"
          label="Active alerts"
          value={counts.active || 0}
          hint={`${counts.acknowledged || 0} acknowledged of ${counts.active || 0} active · ${counts.total || 0} total stored`}
        />
        <StatCard
          icon={TriangleAlert}
          tone="bg-[#fee9e5] text-[#b42318]"
          label="Critical"
          value={counts.critical || 0}
          hint="Active alerts with a reading past the critical line. Act on these first."
        />
        <StatCard
          icon={Clock}
          tone="bg-[#fff3dc] text-[#9a5b05]"
          label="Warnings"
          value={counts.warning || 0}
          hint="Active alerts past the warning line but not yet critical."
        />
        <StatCard
          icon={CircleCheck}
          tone="bg-[#f1f4f0] text-[#53665c]"
          label="Resolved"
          value={counts.resolved || 0}
          hint="Alerts that cleared on their own when readings returned to the safe range."
        />
      </div>

      {/* Filters */}
      <div className="mt-5 flex flex-col gap-3 rounded-[22px] border border-line bg-white p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented ariaLabel="Alert status" options={statusOptions} value={statusFilter} onChange={setStatusFilter} />
          <span className="text-[11px] font-semibold text-muted">
            Updated {formatClock(snapshot.serverTime)} · checks every tick
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={cx(
              'rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-colors',
              typeFilter === 'all' ? 'bg-forest-900 text-white' : 'bg-[#f1f4f0] text-[#53665c] hover:bg-[#e6ece4]',
            )}
          >
            All types
          </button>
          {types.map((type) => {
            const active = typeFilter === type.key
            return (
              <button
                key={type.key}
                type="button"
                onClick={() => setTypeFilter(type.key)}
                className={cx(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-bold transition-colors',
                  active ? 'bg-forest-900 text-white' : 'bg-[#f1f4f0] text-[#53665c] hover:bg-[#e6ece4]',
                )}
              >
                {type.label}
                {activeByType[type.key] ? (
                  <span className={cx('num rounded-full px-1.5 py-0.5 text-[10px] font-extrabold', active ? 'bg-white/15 text-lime-glow' : 'bg-[#e0523c] text-white')}>
                    {activeByType[type.key]}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        {/* Alert list */}
        <div className="xl:col-span-2">
          {!data && loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((item) => (
                <Card key={item} className="p-5">
                  <div className="skeleton h-3 w-28" />
                  <div className="skeleton mt-3 h-5 w-2/3" />
                  <div className="skeleton mt-3 h-3 w-full" />
                  <div className="skeleton mt-2 h-3 w-4/5" />
                </Card>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <Card>
              <EmptyState
                icon={BellRing}
                title="No alerts in this view"
                message={
                  allAlerts.length === 0
                    ? 'No alerts are stored yet. Threshold checks run on every simulation tick. Try a field scenario in Virtual Sensors to test them.'
                    : 'No alerts match the status and type filters. Clear the filters to see every stored alert.'
                }
                action={
                  hasFilters ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setStatusFilter('all')
                        setTypeFilter('all')
                      }}
                    >
                      Clear filters
                    </Button>
                  ) : null
                }
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map((alert) => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  zoneName={alert.zoneId ? zoneMap[alert.zoneId] || alert.zoneId : null}
                  acting={Boolean(pending.alert)}
                  onAck={(id) => runAct(() => ackAlert(id))}
                />
              ))}
              <div className="px-1 pt-1 text-[11px] font-semibold text-muted">
                Showing {filtered.length} of {allAlerts.length} stored alerts · newest critical and active alerts first.
              </div>
            </div>
          )}
        </div>

        {/* Right column */}
        <div className="space-y-5">
          <Card className="p-5 sm:p-6">
            <SectionTitle
              eyebrow="Watch list"
              title="What is monitored"
              subtitle="Six rules watch the farm. Each rule uses your live settings thresholds."
              action={<Pill tone="green" dot>{types.filter((t) => settings.notifications?.[t.notificationKey] !== false).length}/{types.length} on</Pill>}
            />
            <div className="mt-4 space-y-2">
              {types.map((type) => {
                const Icon = TYPE_ICONS[type.key] || BellRing
                const accent = TYPE_ACCENTS[type.key] || { color: '#1d8459', bg: '#eaf5ee' }
                const enabled = settings.notifications?.[type.notificationKey] !== false
                const activeNow = activeByType[type.key] || 0
                return (
                  <div
                    key={type.key}
                    className={cx(
                      'rounded-2xl border p-3.5',
                      !enabled ? 'border-line/70 bg-[#fafbf9] opacity-75' : activeNow > 0 ? 'border-[#f3d6ad] bg-[#fffbf3]' : 'border-line/75 bg-[#fbfcfa]',
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl" style={{ background: accent.bg, color: accent.color }}>
                        <Icon className="h-4 w-4" strokeWidth={2} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[12.5px] font-extrabold text-ink">{type.label}</span>
                          <span className="flex items-center gap-1.5">
                            {activeNow > 0 ? (
                              <span className="chip bg-[#fee9e5] py-0.5 text-[9.5px] text-[#b42318]">{activeNow} active</span>
                            ) : null}
                            <span className={cx('chip py-0.5 text-[9.5px]', enabled ? 'bg-forest-50 text-forest-700' : 'bg-[#f1f4f0] text-[#53665c]')}>
                              {enabled ? 'On' : 'Off'}
                            </span>
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] font-medium leading-relaxed text-muted">{thresholdText(type.key, settings)}</p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-line/70 pt-4">
              <span className="text-[11.5px] font-semibold text-muted">Turn a rule on or off in System Settings.</span>
              <Button variant="ghost" size="sm" iconRight={Info} onClick={() => navigate('/settings')}>
                Notifications
              </Button>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <SectionTitle eyebrow="How it works" title="From reading to alert" />
            <div className="mt-4 space-y-3">
              {[
                { step: '1', title: 'Rule check every tick', text: 'Moisture, pH, air temperature, tank level, rain and pump flow are compared with your thresholds after each simulated minute.' },
                { step: '2', title: 'Live alert with context', text: 'A matching rule opens one alert with the reading, the limit, the zone and a clear next step. It updates as the reading changes.' },
                { step: '3', title: 'Auto resolve', text: 'When the reading returns inside the safe range, the alert closes on its own and moves to Resolved.' },
                { step: '4', title: 'Acknowledge and clear', text: 'Acknowledge tells your team it is handled. Clear resolved removes closed alerts from the log.' },
              ].map((item) => (
                <div key={item.step} className="flex items-start gap-3">
                  <span className="num flex h-7 w-7 flex-none items-center justify-center rounded-xl bg-forest-50 text-[11.5px] font-extrabold text-forest-700">
                    {item.step}
                  </span>
                  <div>
                    <div className="text-[12.5px] font-extrabold text-ink">{item.title}</div>
                    <p className="mt-0.5 text-[11.5px] font-medium leading-relaxed text-muted">{item.text}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-forest-50/70 px-3.5 py-3 text-[11.5px] font-medium leading-relaxed text-[#3d5c4d]">
              <Info className="mt-0.5 h-4 w-4 flex-none text-forest-600" />
              To test alerts, hold a sensor value in Virtual Sensors or apply a field scenario such as Dry spell or Heatwave. A pump fault tests the irrigation-failure rule.
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
