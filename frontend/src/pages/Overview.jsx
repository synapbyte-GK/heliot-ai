import { useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  BellRing,
  ChevronRight,
  CircleCheck,
  Clock,
  Droplets,
  Leaf,
  Sparkles,
  Sprout,
  TriangleAlert,
  Waves,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useHeliot } from '../context/HeliotContext.jsx'
import { Button, Card, PageHeader, Pill, ProgressBar, SectionTitle, Sparkline } from '../components/ui.jsx'
import { ChartTooltip, CHART_COLORS, timeLabel } from '../components/charts.jsx'
import { WeatherIcon } from '../lib/icons.jsx'
import IrrigationScene from '../components/IrrigationScene.jsx'
import {
  PRIORITY_META,
  SEVERITY_META,
  cx,
  fmt,
  fmtInt,
  formatTime,
  greeting,
  moistureTone,
  timeAgo,
  toDate,
} from '../lib/utils.js'

function KpiCard({ icon: Icon, iconClass, label, value, unit, chip, chipTone = 'green', footnote, children }) {
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <span className={cx('flex h-11 w-11 items-center justify-center rounded-2xl', iconClass || 'bg-forest-50 text-forest-700')}>
          <Icon className="h-5 w-5" strokeWidth={1.9} />
        </span>
        {chip ? <Pill tone={chipTone} dot>{chip}</Pill> : null}
      </div>
      <div className="mt-4 text-[11px] font-bold uppercase tracking-[0.13em] text-muted">{label}</div>
      <div className="mt-1 flex items-end gap-1.5">
        <span className="num text-[31px] font-extrabold leading-none text-ink">{value}</span>
        {unit ? <span className="pb-0.5 text-sm font-bold text-muted">{unit}</span> : null}
      </div>
      <div className="mt-3 flex-1">{children}</div>
      <div className="mt-2.5 text-[11.5px] font-semibold leading-snug text-muted">{footnote}</div>
    </Card>
  )
}

export default function Overview() {
  const { snapshot } = useHeliot()
  const navigate = useNavigate()
  const { farm, soil, weather, irrigation: irr, ai, alerts, recent, farmHealth, settings } = snapshot
  const avg = soil.average
  const zones = soil.zones
  const thresholds = soil.thresholds
  const driest = [...zones].sort((a, b) => a.sensors.moisture - b.sensors.moisture)[0]
  const moistureStatus = moistureTone(avg.moisture, thresholds)
  const tankStatus = irr.tankPercent < settings.tankCritical ? 'Critical' : irr.tankPercent < settings.tankLow ? 'Low' : 'Healthy'
  const tankTone = tankStatus === 'Critical' ? 'red' : tankStatus === 'Low' ? 'amber' : 'green'
  const summary = ai.summary
  const topRec = ai.recommendations?.[0]
  const firstAlert = alerts.active?.[0]
  const firstName = (farm.farmerName || 'Farmer').split(' ')[0]
  const chartData = recent || []
  const forecastTeaser = (weather.forecast || []).slice(0, 5)
  const nextSlot = (ai.schedule || []).find((slot) => slot.status === 'recommended' || slot.status === 'active') || ai.schedule?.[0]
  const nextDay = toDate(weather.forecast?.[0]?.timeISO)
  const [todayHi, todayLo] = (() => {
    const temps = (weather.forecast || []).slice(0, 6).map((f) => f.temp)
    if (!temps.length) return [weather.temp, weather.temp]
    return [Math.max(...temps), Math.min(...temps)]
  })()

  return (
    <div>
      <PageHeader
        eyebrow="Farm overview"
        title={`${greeting()}, ${firstName}.`}
        subtitle={`${farm.name} is ${farmHealth.label.toLowerCase()}. Here is what the field, the weather and the AI see right now.`}
        actions={
          <>
            <Button variant="secondary" icon={Sparkles} onClick={() => navigate('/ai')}>
              AI advisor
            </Button>
            <Button variant="primary" icon={Droplets} onClick={() => navigate('/irrigation')}>
              Irrigation control
            </Button>
          </>
        }
      />

      {/* Calm or alert strip */}
      {alerts.activeCount > 0 ? (
        <div className="mb-5 flex flex-col gap-3 rounded-[22px] border border-[#ffd6c4] bg-gradient-to-r from-[#fff5ef] to-[#fffaf7] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl bg-[#ffe2d5] text-[#c2410c]">
              <TriangleAlert className="h-5 w-5" strokeWidth={2} />
            </span>
            <div>
              <div className="text-sm font-extrabold text-[#7c2d12]">
                {alerts.activeCount} active {alerts.activeCount === 1 ? 'alert needs' : 'alerts need'} attention
                {alerts.criticalCount > 0 ? ` · ${alerts.criticalCount} critical` : ''}
              </div>
              <div className="mt-0.5 text-[12.5px] font-medium leading-relaxed text-[#9a4a2a]">
                {firstAlert?.title}. {firstAlert?.message?.split('.')[0]}.
              </div>
            </div>
          </div>
          <Button variant="secondary" size="sm" iconRight={ArrowUpRight} onClick={() => navigate('/alerts')} className="flex-none self-start sm:self-auto">
            Review alerts
          </Button>
        </div>
      ) : (
        <div className="mb-5 flex items-center gap-3 rounded-[22px] border border-forest-100 bg-forest-50/80 px-4 py-3.5">
          <span className="flex h-8 w-8 flex-none items-center justify-center rounded-xl bg-white text-forest-600 shadow-sm">
            <CircleCheck className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <p className="text-[12.5px] font-semibold leading-relaxed text-forest-800">
            <span className="font-extrabold">All clear.</span> No active alerts. {summary.headline}. The controller checks every zone at each tick.
          </p>
        </div>
      )}

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={Sprout}
          iconClass="bg-[#eaf5ee] text-forest-700"
          label="Average soil moisture"
          value={fmt(avg.moisture, 1)}
          unit="%"
          chip={moistureStatus.label}
          chipTone={avg.moisture < thresholds.start ? (avg.moisture < thresholds.critical ? 'red' : 'amber') : 'green'}
          footnote={
            <>
              Driest block: <span className="font-bold text-ink">{driest.name}</span> at {fmt(driest.sensors.moisture, 1)}% · target {thresholds.target}%
            </>
          }
        >
          <Sparkline data={chartData.slice(-26)} dataKey="moisture" color={moistureStatus.hex} height={42} />
        </KpiCard>

        <KpiCard
          icon={Waves}
          iconClass="bg-[#eaf2ff] text-[#2563eb]"
          label="Buffer tank level"
          value={fmt(irr.tankPercent, 0)}
          unit="%"
          chip={tankStatus}
          chipTone={tankTone}
          footnote={
            <>
              {fmtInt(irr.tankLevel)} L of {fmtInt(irr.tankCapacity)} L · {irr.flowing ? `filling fields at ${irr.flowRate.toFixed(0)} L/min` : 'pump on standby'}
            </>
          }
        >
          <div className="pt-1.5">
            <ProgressBar
              value={irr.tankPercent}
              color={tankStatus === 'Critical' ? '#dc2626' : tankStatus === 'Low' ? '#f3a51f' : '#2563eb'}
              marker={settings.tankLow}
              className="h-2.5"
            />
            <div className="mt-2 flex justify-between text-[10.5px] font-semibold text-muted">
              <span>0 L</span>
              <span>Low at {settings.tankLow}%</span>
              <span>{fmtInt(irr.tankCapacity)} L</span>
            </div>
          </div>
        </KpiCard>

        <KpiCard
          icon={Droplets}
          iconClass="bg-[#fff3dc] text-[#b45309]"
          label="Water used today"
          value={fmtInt(irr.waterUsedToday)}
          unit="L"
          chip={irr.pumpOn ? 'Pump ON' : 'Pump OFF'}
          chipTone={irr.pumpOn ? 'lime' : 'gray'}
          footnote={
            <>
              {irr.currentCycle
                ? `${irr.currentCycle.zoneName} cycle · ${irr.currentCycle.elapsedMin} sim min · ${fmtInt(irr.currentCycle.liters)} L`
                : 'No cycle running · Auto mode keeps moisture in band'}
            </>
          }
        >
          <Sparkline data={chartData.slice(-26)} dataKey="flowRate" color="#f3a51f" height={42} />
        </KpiCard>

        <KpiCard
          icon={Leaf}
          iconClass="bg-lime-soft text-[#3f6212]"
          label="Farm health score"
          value={farmHealth.score}
          unit="/ 100"
          chip={farmHealth.label}
          chipTone={farmHealth.score >= 85 ? 'lime' : farmHealth.score >= 70 ? 'green' : 'amber'}
          footnote={
            <>
              Average NDVI {fmt(avg.ndvi, 2)} · {zones.length} crop blocks · pH {fmt(avg.ph, 2)}
            </>
          }
        >
          <Sparkline data={chartData.slice(-26)} dataKey="ndvi" color="#65a30d" height={42} />
        </KpiCard>
      </div>

      {/* Chart + weather */}
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="p-5 sm:p-6 xl:col-span-2">
          <SectionTitle
            eyebrow="Live trend"
            title="Soil moisture across the farm"
            subtitle="Average root-zone moisture with your automatic start and stop lines."
            action={
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-forest-600" /> Average moisture</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-4 border-t-2 border-dashed border-[#f3a51f]" /> Start {thresholds.start}%</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-4 border-t-2 border-dashed border-forest-500" /> Target {thresholds.target}%</span>
              </div>
            }
          />
          <div className="mt-4 h-[268px] w-full">
            {chartData.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="overviewMoisture" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART_COLORS.green} stopOpacity={0.34} />
                      <stop offset="100%" stopColor={CHART_COLORS.green} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 6" vertical={false} />
                  <XAxis dataKey="ts" tickFormatter={(v) => timeLabel(v)} minTickGap={44} axisLine={false} tickLine={false} dy={9} />
                  <YAxis domain={[15, 65]} ticks={[20, 30, 40, 50, 60]} axisLine={false} tickLine={false} width={42} unit="%" />
                  <Tooltip
                    content={
                      <ChartTooltip
                        labelFormatter={(label) => `Today · ${timeLabel(label, 'clock')}`}
                        valueFormatter={(value) => fmt(value, 1)}
                        digits={1}
                      />
                    }
                  />
                  <ReferenceLine y={thresholds.start} stroke="#f3a51f" strokeDasharray="5 5" strokeWidth={1.4} />
                  <ReferenceLine y={thresholds.target} stroke="#1d8459" strokeDasharray="5 5" strokeWidth={1.4} />
                  <Area
                    type="monotone"
                    dataKey="moisture"
                    name="Average moisture"
                    unit="%"
                    stroke={CHART_COLORS.green}
                    strokeWidth={2.6}
                    fill="url(#overviewMoisture)"
                    activeDot={{ r: 5, fill: '#1d8459', stroke: '#fff', strokeWidth: 2 }}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl bg-[#fafcf9] text-sm text-muted">
                Collecting live samples…
              </div>
            )}
          </div>
          <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl bg-[#f8faf6] px-4 py-3">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Farm average</div>
              <div className="num mt-1 text-lg font-extrabold text-ink">{fmt(avg.moisture, 1)}%</div>
            </div>
            <div className="rounded-2xl bg-[#f8faf6] px-4 py-3">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Driest zone</div>
              <div className="mt-1 text-lg font-extrabold text-ink">
                {driest.name} <span className="num text-sm text-muted">· {fmt(driest.sensors.moisture, 1)}%</span>
              </div>
            </div>
            <div className="rounded-2xl bg-[#f8faf6] px-4 py-3">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Optimal band</div>
              <div className="mt-1 text-lg font-extrabold text-ink">
                {thresholds.start}% <span className="text-sm font-semibold text-muted">to</span> {thresholds.target}%
              </div>
            </div>
          </div>
        </Card>

        {/* Weather card */}
        <Card className="flex flex-col overflow-hidden p-5 sm:p-6">
          <SectionTitle
            eyebrow="Live weather"
            title={weather.condition}
            action={<Pill tone="green">{weather.modeLabel || 'Auto cycle'}</Pill>}
          />
          <div className="mt-4 flex items-center justify-between gap-3 rounded-[22px] bg-gradient-to-br from-[#f1f8ec] via-[#f6faf0] to-[#eef6f4] p-4">
            <div>
              <div className="flex items-start">
                <span className="num display text-[54px] font-semibold leading-none tracking-tight text-ink">{Math.round(weather.temp)}</span>
                <span className="mt-2 text-xl font-bold text-muted">°C</span>
              </div>
              <div className="mt-2 text-[12.5px] font-bold text-forest-800">{weather.condition}</div>
              <div className="mt-0.5 text-[11.5px] font-medium text-muted">
                Feels like {fmt(weather.feelsLike, 1)}° · H {fmt(todayHi, 0)}° / L {fmt(todayLo, 0)}°
              </div>
            </div>
            <div className="relative flex h-[92px] w-[92px] flex-none items-center justify-center">
              <span className="absolute inset-0 rounded-full bg-white/70 shadow-[0_18px_30px_-20px_rgba(8,37,27,0.4)]" />
              <span className="absolute inset-2 rounded-full border border-dashed border-[#c9dbbf] animate-spin-slow" />
              <WeatherIcon condition={weather.condition} className="relative h-11 w-11 text-forest-700 animate-float" strokeWidth={1.6} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {[
              { label: 'Humidity', value: `${Math.round(weather.humidity)}%`, hint: `Dew point ${fmt(weather.dewPoint, 0)}°` },
              { label: 'Wind', value: `${fmt(weather.windSpeed, 1)} km/h`, hint: 'At 3 m height' },
              { label: 'Rain chance', value: `${summary.rainChanceMax}%`, hint: summary.rainChanceMax > 50 ? 'Keep rain skip on' : 'Next 12 hours' },
              { label: 'Pressure', value: `${fmt(weather.pressure, 0)} hPa`, hint: weather.pressure < 1005 ? 'Falling · unsettled' : 'Steady' },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-line/70 px-3.5 py-2.5">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">{item.label}</div>
                <div className="num mt-0.5 text-[15px] font-extrabold text-ink">{item.value}</div>
                <div className="mt-0.5 text-[10.5px] font-medium text-muted">{item.hint}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-stretch justify-between gap-1.5 rounded-2xl bg-[#f8faf6] p-2.5">
            {forecastTeaser.map((slot) => (
              <div key={slot.timeISO} className="flex flex-1 flex-col items-center gap-1.5 rounded-xl px-1 py-1.5">
                <span className="num text-[10.5px] font-bold text-muted">{slot.timeLabel}</span>
                <WeatherIcon condition={slot.condition} className="h-5 w-5 text-forest-700" />
                <span className="num text-[12.5px] font-extrabold text-ink">{Math.round(slot.temp)}°</span>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-line/70 pt-4">
            <span className="text-[11.5px] font-semibold text-muted">
              {nextDay ? `Next 24 h · ${weather.forecast?.length || 0} forecast steps` : 'Live station data'}
            </span>
            <Button variant="ghost" size="sm" iconRight={ArrowUpRight} onClick={() => navigate('/weather')}>
              Weather details
            </Button>
          </div>
        </Card>
      </div>

      {/* Irrigation scene + AI spotlight */}
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <IrrigationScene snapshot={snapshot} />
        </div>

        <Card className="relative flex flex-col overflow-hidden p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-lime-soft/70 blur-2xl" />
          <div className="relative flex items-center justify-between gap-2">
            <span className="eyebrow">AI field insight</span>
            <Pill tone="lime" dot>{summary.confidence}% confidence</Pill>
          </div>
          <h3 className="display relative mt-3 text-[25px] font-semibold leading-[1.15] text-ink">{summary.headline}</h3>
          {topRec ? (
            <>
              <div className="relative mt-3 flex flex-wrap items-center gap-2">
                <Pill tone={topRec.priority === 'high' ? 'red' : topRec.priority === 'medium' ? 'amber' : 'green'}>
                  {PRIORITY_META[topRec.priority]?.label || topRec.priority}
                </Pill>
                <span className="text-[11.5px] font-bold text-muted">{topRec.category}</span>
              </div>
              <p className="relative mt-2.5 text-[13px] leading-relaxed text-[#4c6157]">{topRec.detail}</p>
              <div className="relative mt-3 rounded-2xl border border-[#e4efd6] bg-[#f7fbf0] px-3.5 py-3">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.13em] text-[#5b7a2f]">What to do</div>
                <p className="mt-1 text-[12.5px] font-semibold leading-relaxed text-[#33481f]">{topRec.action}</p>
              </div>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted">The AI is waiting for the next sensor update.</p>
          )}

          <div className="relative mt-4 space-y-1.5">
            {(ai.recommendations || []).slice(1, 3).map((rec) => (
              <div key={rec.id} className="flex items-start gap-2.5 rounded-xl px-1 py-1.5">
                <span className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full" style={{ background: PRIORITY_META[rec.priority]?.dot || '#2aa36c' }} />
                <span className="text-[12.5px] font-semibold leading-snug text-[#4c6157]">{rec.title}</span>
              </div>
            ))}
          </div>

          <div className="relative mt-auto flex items-center justify-between gap-3 border-t border-line/70 pt-4">
            <div className="min-w-0">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted">24 h water demand</div>
              <div className="num mt-0.5 text-[17px] font-extrabold text-ink">{fmtInt(summary.totalNeedLiters)} L</div>
            </div>
            <Button variant="primary" size="sm" iconRight={ArrowUpRight} onClick={() => navigate('/ai')}>
              All insights
            </Button>
          </div>
        </Card>
      </div>

      {/* Zones + alerts */}
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="p-5 sm:p-6 xl:col-span-2">
          <SectionTitle
            eyebrow="Field zones"
            title="Crop blocks at a glance"
            subtitle="Live root-zone moisture, crop stage and status for each block."
            action={
              <Button variant="ghost" size="sm" iconRight={ArrowUpRight} onClick={() => navigate('/soil')}>
                Soil monitoring
              </Button>
            }
          />
          <div className="mt-4 space-y-2.5">
            {zones.map((zone) => {
              const tone = moistureTone(zone.sensors.moisture, thresholds)
              const dotColor = zone.isActive ? '#2aa36c' : tone.hex
              return (
                <div key={zone.id} className={cx('rounded-2xl border p-3.5 transition-colors', zone.isActive ? 'border-[#bfe4cf] bg-[#f4fbf6]' : 'border-line/75 bg-[#fbfcfa]')}>
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl"
                      style={{ background: `${zone.color}18`, color: zone.color }}
                    >
                      <Sprout className="h-5 w-5" strokeWidth={2} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-[14px] font-extrabold text-ink">{zone.name}</span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#5c7066] ring-1 ring-line">{zone.area} ac</span>
                      </div>
                      <div className="mt-0.5 truncate text-[11.5px] font-medium text-muted">
                        {zone.crop} · {zone.stage}
                      </div>
                    </div>
                    <div className="flex-none text-right">
                      <div className="num text-[19px] font-extrabold leading-none text-ink">{zone.sensors.moisture.toFixed(1)}%</div>
                      <div className="mt-1 text-[10px] font-semibold text-muted">soil moisture</div>
                    </div>
                    <div className="hidden flex-none sm:block">
                      {zone.isActive ? (
                        <Pill tone="lime" dot>Irrigating</Pill>
                      ) : (
                        <Pill tone={zone.status === 'critical' ? 'red' : zone.status === 'dry' ? 'amber' : zone.status === 'wet' ? 'blue' : 'green'}>
                          {zone.statusLabel}
                        </Pill>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-3 pl-[52px]">
                    <ProgressBar value={zone.sensors.moisture} color={dotColor} marker={thresholds.target} className="flex-1" />
                    <span className="num hidden w-[126px] flex-none text-right text-[10.5px] font-semibold text-muted sm:block">
                      {thresholds.start}% start · {thresholds.target}% target
                    </span>
                    <span className="num flex-none text-[10.5px] font-semibold text-muted sm:hidden">{zone.sensors.moisture < thresholds.start ? 'Below start' : `Target ${thresholds.target}%`}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        <Card className="flex flex-col p-5 sm:p-6">
          <SectionTitle
            eyebrow="Watch list"
            title="Alerts & next steps"
            action={
              <Button variant="ghost" size="sm" iconRight={ArrowUpRight} onClick={() => navigate('/alerts')}>
                View all
              </Button>
            }
          />

          <div className="mt-4 flex-1">
            {alerts.activeCount === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#cfe3d5] bg-[#f6fbf7] px-4 py-7 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-forest-600 shadow-sm">
                  <CircleCheck className="h-5 w-5" />
                </span>
                <div className="mt-2.5 text-sm font-extrabold text-ink">No active alerts</div>
                <p className="mt-1 max-w-[220px] text-[12px] leading-relaxed text-muted">
                  Moisture, pH, tank, rain and pump checks are all inside their limits.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {alerts.active.slice(0, 3).map((alert) => {
                  const sev = SEVERITY_META[alert.severity] || SEVERITY_META.warning
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => navigate('/alerts')}
                      className="group flex w-full items-start gap-3 rounded-2xl border border-line/80 p-3 text-left transition-colors hover:bg-[#f8faf6]"
                    >
                      <span className="mt-1 h-2 w-2 flex-none rounded-full" style={{ background: sev.dot }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-[12.5px] font-extrabold text-ink">{alert.title}</span>
                          <span className="flex-none text-[10px] font-semibold text-muted">{timeAgo(alert.ts)}</span>
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-relaxed text-muted">{alert.message}</span>
                      </span>
                      <ChevronRight className="mt-0.5 h-3.5 w-3.5 flex-none text-muted transition-transform group-hover:translate-x-0.5" />
                    </button>
                  )
                })}
                {alerts.activeCount > 3 ? (
                  <div className="px-1 pt-1 text-[11px] font-semibold text-muted">+ {alerts.activeCount - 3} more active alerts</div>
                ) : null}
              </div>
            )}
          </div>

          {nextSlot ? (
            <div className="mt-4 rounded-2xl bg-forest-950 p-4 text-white">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.15em] text-emerald-100/50">
                  <Clock className="h-3 w-3" /> Up next
                </span>
                <span className="chip bg-white/10 text-[10px] text-emerald-50/75">{nextSlot.dayLabel} {nextSlot.timeLabel}</span>
              </div>
              <div className="mt-2 text-[14px] font-extrabold text-white">
                {nextSlot.status === 'active' ? 'Live cycle' : nextSlot.label} · {nextSlot.zoneName}
              </div>
              <div className="mt-1 text-[11.5px] leading-relaxed text-emerald-50/60">{nextSlot.reason}</div>
              <div className="mt-3 flex items-center gap-4 text-[11px] font-semibold text-emerald-50/70">
                <span className="flex items-center gap-1"><Clock className="h-3 w-3 text-lime-glow" /> {nextSlot.durationMin} sim min</span>
                <span className="flex items-center gap-1"><Droplets className="h-3 w-3 text-lime-glow" /> {fmtInt(nextSlot.liters)} L</span>
              </div>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  )
}
