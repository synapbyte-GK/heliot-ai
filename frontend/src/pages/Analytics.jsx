import { useCallback, useEffect, useState } from 'react'
import {
  CloudRain,
  Database,
  Download,
  Droplets,
  RefreshCw,
  Sprout,
  Thermometer,
} from 'lucide-react'
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useHeliot } from '../context/HeliotContext.jsx'
import { apiGet, exportUrl } from '../lib/api.js'
import { Button, Card, PageHeader, Pill, SectionTitle, Segmented } from '../components/ui.jsx'
import { ChartTooltip, CHART_COLORS, shortDayTick, timeLabel } from '../components/charts.jsx'
import { cx, fmt, fmtInt, formatClock, formatDayShort, formatTime, RANGE_LABELS } from '../lib/utils.js'

const RANGE_OPTIONS = [
  { value: '1h', label: '1 h' },
  { value: '6h', label: '6 h' },
  { value: '24h', label: '24 h' },
  { value: '7d', label: '7 d' },
]

function StatCard({ icon: Icon, tone, label, value, unit, hint }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="num text-[28px] font-extrabold leading-none tracking-tight text-ink">{value}</span>
            <span className="text-xs font-bold text-muted">{unit}</span>
          </div>
        </div>
        <span className={cx('flex h-10 w-10 flex-none items-center justify-center rounded-2xl', tone)}>
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
      </div>
      <div className="mt-3 text-[11px] font-medium leading-relaxed text-muted">{hint}</div>
    </Card>
  )
}

function ChartEmpty({ label = 'No samples in this range yet' }) {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-2xl bg-[#fafcf9] px-4 text-center">
      <Database className="h-6 w-6 text-[#b6c6bb]" />
      <span className="mt-2 text-[12.5px] font-semibold text-muted">{label}</span>
    </div>
  )
}

export default function Analytics() {
  const { snapshot, connected } = useHeliot()
  const { soil, recent } = snapshot
  const thresholds = soil.thresholds
  const tick = snapshot.simulation.tick
  const [range, setRange] = useState('6h')
  const [history, setHistory] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const load = useCallback(
    async (selected = range, showSpinner = true) => {
      if (showSpinner) setLoading(true)
      try {
        const data = await apiGet(`/api/history?range=${encodeURIComponent(selected)}`)
        setHistory(data)
        setError(null)
      } catch (err) {
        setError(err.message || 'Could not load history.')
      } finally {
        setLoading(false)
      }
    },
    [range],
  )

  useEffect(() => {
    load(range)
  }, [range, load, tick, connected])

  const points = history?.points || []
  const stats = history?.stats || {}
  const rangeLabel = RANGE_LABELS[range] || 'Selected range'
  const isWeek = range === '7d'
  const tickFormatter = (value) => (isWeek ? shortDayTick(value) : timeLabel(value))
  const tooltipLabel = (label) => (isWeek ? `${formatDayShort(label)} · ${timeLabel(label)}` : `Today · ${timeLabel(label, 'clock')}`)
  const latest = [...points].slice(-8).reverse()

  return (
    <div>
      <PageHeader
        eyebrow="Data & analytics"
        title="Every tick leaves a trace."
        subtitle="Sensor readings, weather, tank level, water flow and soil chemistry are stored in SQLite on every tick. Explore the history, compare trends and export the raw data."
        actions={
          <>
            <Segmented ariaLabel="History range" options={RANGE_OPTIONS} value={range} onChange={setRange} />
            <Button variant="secondary" icon={RefreshCw} onClick={() => load(range)} loading={loading && Boolean(history)}>
              Refresh
            </Button>
            <a className="btn btn-primary" href={exportUrl(range)} download>
              <Download className="h-4 w-4" strokeWidth={2.1} />
              Export CSV
            </a>
          </>
        }
      />

      {error ? (
        <div className="mb-5 rounded-2xl border border-[#f3c2b4] bg-[#fff6f1] px-4 py-3 text-[12.5px] font-semibold text-[#8a3d14]">
          {error} The chart keeps the last loaded data.
        </div>
      ) : null}

      {!history ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Card key={item} className="p-5">
              <div className="skeleton h-3 w-24" />
              <div className="skeleton mt-4 h-8 w-32" />
              <div className="skeleton mt-4 h-3 w-full" />
            </Card>
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={Sprout}
              tone="bg-[#eaf5ee] text-forest-700"
              label="Average soil moisture"
              value={fmt(stats.avgMoisture, 1)}
              unit="%"
              hint={`${rangeLabel} · threshold band ${thresholds.start}–${thresholds.target}% · latest live average ${fmt(soil.average.moisture, 1)}%`}
            />
            <StatCard
              icon={Droplets}
              tone="bg-[#eaf2ff] text-[#2563eb]"
              label="Water applied"
              value={fmtInt(stats.waterLiters)}
              unit="L"
              hint={`Estimated from flow sensor over ${rangeLabel.toLowerCase()} · tank range ${fmt(stats.minTank, 0)}–${fmt(stats.maxTank, 0)}%`}
            />
            <StatCard
              icon={CloudRain}
              tone="bg-[#e6f6f4] text-[#0f766e]"
              label="Rainfall recorded"
              value={fmt(stats.rainfallMM, 1)}
              unit="mm"
              hint={`Rain-gauge total for ${rangeLabel.toLowerCase()} · average humidity ${fmt(stats.avgHumidity, 0)}%`}
            />
            <StatCard
              icon={Thermometer}
              tone="bg-[#fff1eb] text-[#c2410c]"
              label="Average air temperature"
              value={fmt(stats.avgAirTemp, 1)}
              unit="°C"
              hint={`Minimum ${fmt(stats.minAirTemp, 1)}°C · maximum ${fmt(stats.maxAirTemp, 1)}°C · soil average ${fmt(stats.avgSoilTemp, 1)}°C`}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-semibold text-muted">
            <span>
              Showing <span className="font-extrabold text-ink">{points.length}</span> chart points from{' '}
              <span className="font-extrabold text-ink">{fmtInt(history.count)}</span> stored samples in {rangeLabel.toLowerCase()}.
            </span>
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-forest-500" />
              SQLite history · live buffer {recent?.length || 0} points · updated {formatClock(snapshot.serverTime)}
            </span>
          </div>

          <div className="mt-4 grid gap-5 xl:grid-cols-3">
            <Card className="p-5 sm:p-6 xl:col-span-2">
              <SectionTitle
                eyebrow="Soil & climate"
                title="Soil moisture and soil temperature"
                subtitle={`How the root zone dried, recharged and warmed over ${rangeLabel.toLowerCase()}.`}
                action={
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-muted">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#1d8459]" /> Moisture %</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#e5734b]" /> Soil temp °C</span>
                  </div>
                }
              />
              <div className="mt-4 h-[300px] w-full">
                {points.length > 1 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={points} margin={{ top: 8, right: 0, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="analyticsMoisture" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={CHART_COLORS.green} stopOpacity={0.3} />
                          <stop offset="100%" stopColor={CHART_COLORS.green} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 6" vertical={false} />
                      <XAxis dataKey="ts" tickFormatter={tickFormatter} minTickGap={48} axisLine={false} tickLine={false} dy={9} />
                      <YAxis yAxisId="moisture" domain={[15, 70]} ticks={[20, 30, 40, 50, 60, 70]} axisLine={false} tickLine={false} width={42} unit="%" />
                      <YAxis yAxisId="soil" orientation="right" domain={[15, 42]} ticks={[20, 25, 30, 35, 40]} axisLine={false} tickLine={false} width={42} unit="°" />
                      <Tooltip content={<ChartTooltip labelFormatter={tooltipLabel} valueFormatter={(value) => fmt(value, 1)} />} />
                      <ReferenceLine yAxisId="moisture" y={thresholds.start} stroke="#f3a51f" strokeDasharray="5 5" strokeWidth={1.3} />
                      <ReferenceLine yAxisId="moisture" y={thresholds.target} stroke="#1d8459" strokeDasharray="5 5" strokeWidth={1.3} />
                      <Area yAxisId="moisture" type="monotone" dataKey="moisture" name="Soil moisture" unit="%" stroke={CHART_COLORS.green} strokeWidth={2.5} fill="url(#analyticsMoisture)" activeDot={{ r: 4.5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                      <Line yAxisId="soil" type="monotone" dataKey="soilTemp" name="Soil temperature" unit="°C" stroke={CHART_COLORS.orange} strokeWidth={2.1} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartEmpty />
                )}
              </div>
            </Card>

            <Card className="p-5 sm:p-6">
              <SectionTitle
                eyebrow="Soil chemistry"
                title="pH and salinity"
                subtitle="Drift in soil reaction and electrical conductivity."
                action={
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-muted">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#7c3aed]" /> pH</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#3b82f6]" /> EC</span>
                  </div>
                }
              />
              <div className="mt-4 h-[300px] w-full">
                {points.length > 1 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={points} margin={{ top: 8, right: 0, left: -22, bottom: 0 }}>
                      <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 6" vertical={false} />
                      <XAxis dataKey="ts" tickFormatter={tickFormatter} minTickGap={48} axisLine={false} tickLine={false} dy={9} />
                      <YAxis yAxisId="ph" domain={[5, 9]} ticks={[5, 6, 7, 8, 9]} axisLine={false} tickLine={false} width={40} />
                      <YAxis yAxisId="ec" orientation="right" domain={[0, 3]} ticks={[0, 0.5, 1, 1.5, 2, 2.5, 3]} axisLine={false} tickLine={false} width={42} tickFormatter={(v) => fmt(v, 1)} />
                      <Tooltip content={<ChartTooltip labelFormatter={tooltipLabel} digits={2} valueFormatter={(value) => fmt(value, 2)} />} />
                      <ReferenceLine yAxisId="ph" y={6.7} stroke="#7c3aed" strokeDasharray="2 5" strokeOpacity={0.5} />
                      <ReferenceLine yAxisId="ec" y={snapshot.settings.ecHigh} stroke="#dc2626" strokeDasharray="5 5" strokeWidth={1.2} />
                      <Line yAxisId="ph" type="monotone" dataKey="ph" name="Soil pH" stroke="#7c3aed" strokeWidth={2.3} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                      <Line yAxisId="ec" type="monotone" dataKey="ec" name="Salinity (EC)" unit=" dS/m" stroke="#3b82f6" strokeWidth={2.1} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartEmpty />
                )}
              </div>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Card className="p-5 sm:p-6">
              <SectionTitle
                eyebrow="Water system"
                title="Flow rate and tank level"
                subtitle="When the pump runs, flow rises and the buffer tank falls."
                action={
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-muted">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#0d9488]" /> Flow L/min</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#3b82f6]" /> Tank %</span>
                  </div>
                }
              />
              <div className="mt-4 h-[264px] w-full">
                {points.length > 1 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={points} margin={{ top: 8, right: 0, left: -22, bottom: 0 }}>
                      <defs>
                        <linearGradient id="analyticsFlow" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0d9488" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="#0d9488" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 6" vertical={false} />
                      <XAxis dataKey="ts" tickFormatter={tickFormatter} minTickGap={48} axisLine={false} tickLine={false} dy={9} />
                      <YAxis yAxisId="flow" domain={[0, 280]} ticks={[0, 70, 140, 210, 280]} axisLine={false} tickLine={false} width={42} />
                      <YAxis yAxisId="tank" orientation="right" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} axisLine={false} tickLine={false} width={42} unit="%" />
                      <Tooltip content={<ChartTooltip labelFormatter={tooltipLabel} valueFormatter={(value) => fmt(value, 1)} />} />
                      <ReferenceLine yAxisId="tank" y={snapshot.settings.tankLow} stroke="#f3a51f" strokeDasharray="5 5" strokeWidth={1.3} />
                      <Area yAxisId="flow" type="monotone" dataKey="flowRate" name="Flow rate" unit="L/min" stroke="#0d9488" strokeWidth={2.2} fill="url(#analyticsFlow)" activeDot={{ r: 4.5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                      <Line yAxisId="tank" type="monotone" dataKey="tankPercent" name="Tank level" unit="%" stroke="#3b82f6" strokeWidth={2.2} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartEmpty />
                )}
              </div>
            </Card>

            <Card className="p-5 sm:p-6">
              <SectionTitle
                eyebrow="Weather history"
                title="Air temperature, humidity and rain"
                subtitle="Microclimate recorded at the virtual weather station."
                action={
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-muted">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#e5734b]" /> Temp °C</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#3b82f6]" /> Humidity %</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#60a5fa]" /> Rain</span>
                  </div>
                }
              />
              <div className="mt-4 h-[264px] w-full">
                {points.length > 1 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={points} margin={{ top: 8, right: 0, left: -22, bottom: 0 }}>
                      <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 6" vertical={false} />
                      <XAxis dataKey="ts" tickFormatter={tickFormatter} minTickGap={48} axisLine={false} tickLine={false} dy={9} />
                      <YAxis yAxisId="temp" domain={[0, 50]} ticks={[0, 10, 20, 30, 40, 50]} axisLine={false} tickLine={false} width={42} />
                      <YAxis yAxisId="hum" orientation="right" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} axisLine={false} tickLine={false} width={42} unit="%" />
                      <Tooltip content={<ChartTooltip labelFormatter={tooltipLabel} valueFormatter={(value) => fmt(value, 1)} />} />
                      <Bar yAxisId="temp" dataKey="rainfall" name="Rainfall" unit="mm/h" fill="#93c5fd" radius={[4, 4, 0, 0]} maxBarSize={8} isAnimationActive={false} />
                      <Line yAxisId="temp" type="monotone" dataKey="airTemp" name="Air temperature" unit="°C" stroke="#e5734b" strokeWidth={2.2} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                      <Line yAxisId="hum" type="monotone" dataKey="humidity" name="Humidity" unit="%" stroke="#3b82f6" strokeWidth={2.1} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <ChartEmpty />
                )}
              </div>
            </Card>
          </div>

          <Card className="mt-5 overflow-hidden">
            <div className="p-5 pb-4 sm:p-6 sm:pb-4">
              <SectionTitle
                eyebrow="Stored records"
                title="Latest samples"
                subtitle={`Newest records in the ${rangeLabel.toLowerCase()} window. Export the full range for spreadsheet analysis.`}
                action={<Pill tone="green" dot>SQLite · {fmtInt(history.count)} rows</Pill>}
              />
            </div>
            <div className="scroll-thin overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left">
                <thead>
                  <tr className="border-y border-line bg-[#fafcf8] text-[10px] font-extrabold uppercase tracking-[0.11em] text-muted">
                    <th className="px-6 py-3">Timestamp</th>
                    <th className="px-4 py-3">Moisture</th>
                    <th className="px-4 py-3">Soil temp</th>
                    <th className="px-4 py-3">Air temp</th>
                    <th className="px-4 py-3">Humidity</th>
                    <th className="px-4 py-3">Rain</th>
                    <th className="px-4 py-3">Tank</th>
                    <th className="px-4 py-3">Flow</th>
                    <th className="px-6 py-3 text-right">pH / EC</th>
                  </tr>
                </thead>
                <tbody>
                  {latest.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-10 text-center text-sm text-muted">No records in this range yet.</td>
                    </tr>
                  ) : (
                    latest.map((point) => (
                      <tr key={`${point.ts}-${point.moisture}`} className="border-b border-line/70 text-[12.5px] last:border-b-0 hover:bg-[#fafcf8]">
                        <td className="px-6 py-3.5">
                          <span className="num font-extrabold text-ink">{formatTime(point.ts)}</span>
                          <span className="ml-2 text-[10.5px] font-semibold text-muted">{formatDayShort(point.ts)}</span>
                        </td>
                        <td className="num px-4 py-3.5 font-extrabold text-forest-800">{fmt(point.moisture, 1)}%</td>
                        <td className="num px-4 py-3.5 font-bold text-ink">{fmt(point.soilTemp, 1)}°C</td>
                        <td className="num px-4 py-3.5 font-bold text-ink">{fmt(point.airTemp, 1)}°C</td>
                        <td className="num px-4 py-3.5 font-bold text-ink">{Math.round(point.humidity)}%</td>
                        <td className="num px-4 py-3.5 font-bold text-ink">{fmt(point.rainfall, 1)} mm/h</td>
                        <td className="num px-4 py-3.5 font-bold text-ink">{fmt(point.tankPercent, 0)}%</td>
                        <td className="num px-4 py-3.5 font-bold text-ink">{fmt(point.flowRate, 0)} L/min</td>
                        <td className="num px-6 py-3.5 text-right font-bold text-ink">{fmt(point.ph, 2)} <span className="text-muted">/</span> {fmt(point.ec, 2)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-[#fafcf8] px-5 py-3.5 text-[10.5px] font-semibold text-muted sm:px-6">
              <span>CSV columns: timestamp, weather, soil, tank, flow, water used, NDVI and 4 zone moisture values.</span>
              <a className="font-extrabold text-forest-700 hover:underline" href={exportUrl(range)} download>Download {rangeLabel.toLowerCase()} CSV</a>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
