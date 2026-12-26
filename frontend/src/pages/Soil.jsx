import { useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  Droplets,
  FlaskConical,
  Leaf,
  SlidersHorizontal,
  Sprout,
  Thermometer,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useHeliot } from '../context/HeliotContext.jsx'
import { Button, Card, Gauge, PageHeader, Pill, ProgressBar, SectionTitle, Sparkline } from '../components/ui.jsx'
import { ChartTooltip, CHART_COLORS, seriesColor, timeLabel } from '../components/charts.jsx'
import { SensorIcon } from '../lib/icons.jsx'
import { cx, fmt, moistureTone } from '../lib/utils.js'

const NUTRIENT_TARGETS = { nitrogen: 50, phosphorus: 30, potassium: 220 }

function sensorState(key, value, settings, thresholds) {
  if (key === 'temp') return value < 18 ? 'low' : value > 30 ? 'high' : 'ok'
  if (key === 'ph') return value < settings.phMin ? 'low' : value > settings.phMax ? 'high' : 'ok'
  if (key === 'ec') return value > settings.ecHigh ? 'high' : value >= 1.8 ? 'watch' : 'ok'
  if (key === 'nitrogen') return value < 42 ? 'low' : 'ok'
  if (key === 'phosphorus') return value < 26 ? 'low' : 'ok'
  if (key === 'potassium') return value < 170 ? 'low' : 'ok'
  if (key === 'moisture') return value < thresholds.start ? 'low' : value > 65 ? 'high' : 'ok'
  return 'ok'
}

const STATE_DOT = { ok: 'bg-forest-500', watch: 'bg-[#f3a51f]', low: 'bg-[#f3a51f]', high: 'bg-[#e0523c]' }

function formatSoilValue(key, value) {
  if (key === 'ph' || key === 'ec') return fmt(value, 2)
  if (['nitrogen', 'phosphorus', 'potassium'].includes(key)) return fmt(value, 0)
  return fmt(value, 1)
}

function GaugeCard({ title, icon: Icon, value, max, color, unit, status, statusTone, footnote, children }) {
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#f4f8f2] text-forest-700">
            <Icon className="h-4 w-4" strokeWidth={2} />
          </span>
          <span className="text-[12.5px] font-extrabold text-ink">{title}</span>
        </div>
        {status ? <Pill tone={statusTone || 'green'} dot>{status}</Pill> : null}
      </div>
      <div className="mt-3 flex items-center gap-4">
        <Gauge value={value} max={max} size={108} stroke={10} color={color} track="#edf2ea">
          <span className="num text-[24px] font-extrabold leading-none text-ink">{fmt(value, title === 'Soil pH' || title === 'Salinity (EC)' ? 2 : 1)}</span>
          <span className="mt-0.5 text-[10px] font-bold text-muted">{unit}</span>
        </Gauge>
        <div className="min-w-0 flex-1">
          <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Farm average</div>
          <div className="mt-1 text-[12px] font-semibold leading-relaxed text-[#4c6157]">{footnote}</div>
        </div>
      </div>
      <div className="mt-3">{children}</div>
    </Card>
  )
}

function ZoneCard({ zone, thresholds, settings }) {
  const tone = moistureTone(zone.sensors.moisture, thresholds)
  const start = thresholds.start
  const target = thresholds.target
  const rows = [
    { key: 'temp', label: 'Soil temp', value: zone.sensors.temp, unit: '°C', ideal: '18–30°C' },
    { key: 'ph', label: 'pH', value: zone.sensors.ph, unit: 'pH', ideal: `${settings.phMin}–${settings.phMax}` },
    { key: 'ec', label: 'Salinity (EC)', value: zone.sensors.ec, unit: 'dS/m', ideal: `< ${settings.ecHigh}` },
    { key: 'nitrogen', label: 'Nitrogen', value: zone.sensors.nitrogen, unit: 'mg/kg', ideal: '> 42' },
    { key: 'phosphorus', label: 'Phosphorus', value: zone.sensors.phosphorus, unit: 'mg/kg', ideal: '> 26' },
    { key: 'potassium', label: 'Potassium', value: zone.sensors.potassium, unit: 'mg/kg', ideal: '> 170' },
  ]
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl" style={{ background: `${zone.color}18`, color: zone.color }}>
            <Sprout className="h-5 w-5" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-extrabold text-ink">{zone.name}</h3>
            <p className="mt-0.5 truncate text-[11.5px] font-medium text-muted">
              {zone.crop} {zone.variety} · {zone.area} ac · {zone.soil}
            </p>
          </div>
        </div>
        <Pill tone={zone.isActive ? 'lime' : zone.status === 'critical' ? 'red' : zone.status === 'dry' ? 'amber' : zone.status === 'wet' ? 'blue' : 'green'} dot={zone.isActive}>
          {zone.isActive ? 'Irrigating' : zone.statusLabel}
        </Pill>
      </div>

      <div className="mt-4 rounded-2xl bg-[#f8faf6] p-3.5">
        <div className="flex items-end justify-between gap-2">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Soil moisture</div>
            <div className="mt-0.5 flex items-baseline gap-1.5">
              <span className="num text-[30px] font-extrabold leading-none text-ink">{fmt(zone.sensors.moisture, 1)}</span>
              <span className="text-sm font-bold text-muted">%</span>
            </div>
          </div>
          <div className="text-right text-[11px] font-semibold text-muted">
            <div>Start below <span className="num font-extrabold text-ink">{start}%</span></div>
            <div className="mt-0.5">Stop at <span className="num font-extrabold text-ink">{target}%</span></div>
          </div>
        </div>
        <div className="relative mt-3.5 pb-4">
          <ProgressBar value={zone.sensors.moisture} color={tone.hex} marker={target} className="h-2.5" />
          <span className="num absolute top-3.5 text-[9.5px] font-bold text-[#9a5b05]" style={{ left: `calc(${start}% - 12px)` }}>
            {start}%
          </span>
          <span className="num absolute top-3.5 text-[9.5px] font-bold text-forest-700" style={{ left: `calc(${target}% - 12px)` }}>
            {target}%
          </span>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white px-2 py-1.5 ring-1 ring-line/70">
            <div className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted">Stage</div>
            <div className="mt-0.5 truncate text-[11px] font-bold text-ink">{zone.stage}</div>
          </div>
          <div className="rounded-xl bg-white px-2 py-1.5 ring-1 ring-line/70">
            <div className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted">NDVI</div>
            <div className="num mt-0.5 text-[11px] font-extrabold text-ink">{fmt(zone.ndvi, 2)} · {zone.vegetation}</div>
          </div>
          <div className="rounded-xl bg-white px-2 py-1.5 ring-1 ring-line/70">
            <div className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted">Water need</div>
            <div className="mt-0.5 truncate text-[11px] font-bold text-ink">{zone.crop === 'Grapes' ? 'Moderate' : 'High'}</div>
          </div>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {rows.map((row) => {
          const state = sensorState(row.key, row.value, settings, thresholds)
          const nutrientPct = NUTRIENT_TARGETS[row.key]
            ? Math.min(100, (row.value / NUTRIENT_TARGETS[row.key]) * 100)
            : null
          return (
            <div key={row.key} className="rounded-2xl border border-line/70 px-3 py-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="flex items-center gap-1.5 text-[10.5px] font-bold text-muted">
                  <SensorIcon sensor={row.key} className="h-3.5 w-3.5 text-forest-600" />
                  {row.label}
                </span>
                <span className={cx('h-1.5 w-1.5 flex-none rounded-full', STATE_DOT[state])} title={state === 'ok' ? 'In range' : state === 'watch' ? 'Watch' : 'Outside ideal range'} />
              </div>
              <div className="num mt-1.5 text-[17px] font-extrabold leading-none text-ink">
                {formatSoilValue(row.key, row.value)}
                <span className="ml-1 text-[10px] font-semibold text-muted">{row.unit}</span>
              </div>
              <div className="mt-1 text-[10px] font-medium text-muted">Ideal {row.ideal}</div>
              {nutrientPct !== null ? (
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#edf2ea]">
                  <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${nutrientPct}%`, background: nutrientPct >= 100 ? '#2aa36c' : '#f3a51f' }} />
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      <div className="mt-3.5 flex items-start gap-2 rounded-2xl bg-forest-50/70 px-3.5 py-3">
        <Leaf className="mt-0.5 h-3.5 w-3.5 flex-none text-forest-600" />
        <p className="text-[11.5px] font-medium leading-relaxed text-[#3f5a4c]">{zone.cropTip}</p>
      </div>
    </Card>
  )
}

export default function Soil() {
  const { snapshot } = useHeliot()
  const navigate = useNavigate()
  const { soil, recent, settings, catalog } = snapshot
  const avg = soil.average
  const thresholds = soil.thresholds
  const zones = soil.zones
  const chartData = recent || []
  const moistureToneAvg = moistureTone(avg.moisture, thresholds)
  const phStatus = avg.ph < settings.phMin || avg.ph > settings.phMax ? 'Out of range' : 'Optimal'
  const ecStatus = avg.ec > settings.ecHigh ? 'High' : avg.ec >= 1.8 ? 'Watch' : 'Safe'
  const tempStatus = avg.temp > 32 ? 'Warm' : avg.temp < 18 ? 'Cool' : 'Balanced'

  const radarData = [
    { metric: 'Nitrogen', ...Object.fromEntries(zones.map((z) => [z.id, Math.round((z.sensors.nitrogen / 50) * 100)])), fullMark: 130 },
    { metric: 'Phosphorus', ...Object.fromEntries(zones.map((z) => [z.id, Math.round((z.sensors.phosphorus / 30) * 100)])), fullMark: 130 },
    { metric: 'Potassium', ...Object.fromEntries(zones.map((z) => [z.id, Math.round((z.sensors.potassium / 220) * 100)])), fullMark: 130 },
    { metric: 'Moisture', ...Object.fromEntries(zones.map((z) => [z.id, Math.round((z.sensors.moisture / 50) * 100)])), fullMark: 130 },
    { metric: 'pH balance', ...Object.fromEntries(zones.map((z) => [z.id, Math.round(100 - Math.abs(z.sensors.ph - 6.7) * 32)])), fullMark: 130 },
  ]

  const sensorCount = (catalog?.sensors?.soil?.length || 7) * zones.length

  return (
    <div>
      <PageHeader
        eyebrow="Soil monitoring"
        title="Know what is happening under every plant."
        subtitle={`${sensorCount} virtual soil sensors track moisture, temperature, pH, salinity and NPK across ${zones.length} crop blocks. Values update with every simulation tick.`}
        actions={
          <Button variant="secondary" icon={SlidersHorizontal} onClick={() => navigate('/sensors')}>
            Virtual sensor controls
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <GaugeCard
          title="Soil moisture"
          icon={Droplets}
          value={avg.moisture}
          max={100}
          color={moistureToneAvg.hex}
          unit="% average"
          status={moistureToneAvg.label}
          statusTone={avg.moisture < thresholds.start ? (avg.moisture < thresholds.critical ? 'red' : 'amber') : 'green'}
          footnote={`Optimal band ${thresholds.start}–60%. Auto mode starts below ${thresholds.start}% and stops at ${thresholds.target}%.`}
        >
          <Sparkline data={chartData.slice(-26)} dataKey="moisture" color={moistureToneAvg.hex} height={38} />
        </GaugeCard>
        <GaugeCard
          title="Soil temperature"
          icon={Thermometer}
          value={avg.temp}
          max={50}
          color="#e5734b"
          unit="°C average"
          status={tempStatus}
          statusTone={avg.temp > 32 ? 'amber' : 'green'}
          footnote="Root-zone temperature at 10 cm depth. This value moves slowly with the air temperature."
        >
          <Sparkline data={chartData.slice(-26)} dataKey="soilTemp" color="#e5734b" height={38} />
        </GaugeCard>
        <GaugeCard
          title="Soil pH"
          icon={FlaskConical}
          value={avg.ph}
          max={10}
          color="#0d9488"
          unit="pH average"
          status={phStatus}
          statusTone={phStatus === 'Optimal' ? 'green' : 'red'}
          footnote={`Safe band ${settings.phMin}–${settings.phMax}. Most nutrients stay available inside this range.`}
        >
          <Sparkline data={chartData.slice(-26)} dataKey="ph" color="#0d9488" height={38} />
        </GaugeCard>
        <GaugeCard
          title="Salinity (EC)"
          icon={Zap}
          value={avg.ec}
          max={4}
          color="#3b82f6"
          unit="dS/m average"
          status={ecStatus}
          statusTone={ecStatus === 'High' ? 'red' : ecStatus === 'Watch' ? 'amber' : 'green'}
          footnote={`Leaching limit ${settings.ecHigh} dS/m. Watch is 1.8 dS/m and above.`}
        >
          <Sparkline data={chartData.slice(-26)} dataKey="ec" color="#3b82f6" height={38} />
        </GaugeCard>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-5">
        <Card className="p-5 sm:p-6 xl:col-span-3">
          <SectionTitle
            eyebrow="Zone comparison"
            title="Soil moisture by crop block"
            subtitle="Each line is one field zone. Watch how the driest block responds after a cycle."
            action={
              <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                {zones.map((zone) => (
                  <span key={zone.id} className="flex items-center gap-1.5 text-[11px] font-bold text-muted">
                    <span className="h-2 w-2 rounded-full" style={{ background: zone.color }} />
                    {zone.name}
                  </span>
                ))}
              </div>
            }
          />
          <div className="mt-4 h-[280px] w-full">
            {chartData.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 6, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 6" vertical={false} />
                  <XAxis dataKey="ts" tickFormatter={(v) => timeLabel(v)} minTickGap={44} axisLine={false} tickLine={false} dy={9} />
                  <YAxis domain={[15, 65]} ticks={[20, 30, 40, 50, 60]} axisLine={false} tickLine={false} width={42} unit="%" />
                  <Tooltip
                    content={
                      <ChartTooltip
                        labelFormatter={(label) => `Today · ${timeLabel(label, 'clock')}`}
                        valueFormatter={(value) => `${fmt(value, 1)}`}
                      />
                    }
                  />
                  <ReferenceLine y={thresholds.start} stroke="#f3a51f" strokeDasharray="5 5" strokeWidth={1.3} />
                  <ReferenceLine y={thresholds.target} stroke="#1d8459" strokeDasharray="5 5" strokeWidth={1.3} />
                  {zones.map((zone) => (
                    <Line
                      key={zone.id}
                      type="monotone"
                      dataKey={zone.id}
                      name={zone.name}
                      unit="%"
                      stroke={zone.color}
                      strokeWidth={2.3}
                      dot={false}
                      activeDot={{ r: 4.5, stroke: '#fff', strokeWidth: 2 }}
                      isAnimationActive={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl bg-[#fafcf9] text-sm text-muted">Collecting live samples…</div>
            )}
          </div>
        </Card>

        <Card className="p-5 sm:p-6 xl:col-span-2">
          <SectionTitle
            eyebrow="Nutrient profile"
            title="Nutrient balance by block"
            subtitle="Percentage of the sufficiency target. The outer ring is 130%."
          />
          <div className="mt-2 h-[236px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="70%" margin={{ top: 8, right: 16, bottom: 4, left: 16 }}>
                <PolarGrid stroke="#e4ebe1" />
                <PolarAngleAxis dataKey="metric" tick={{ fill: '#5a6f64', fontSize: 11, fontWeight: 700 }} />
                <PolarRadiusAxis domain={[0, 130]} tick={false} axisLine={false} />
                <Tooltip content={<ChartTooltip valueFormatter={(value) => `${fmt(value, 0)}% of target`} />} />
                {zones.map((zone) => (
                  <Radar
                    key={zone.id}
                    name={zone.name}
                    dataKey={zone.id}
                    stroke={zone.color}
                    fill={zone.color}
                    fillOpacity={0.07}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                ))}
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1.5">
            {zones.map((zone) => (
              <span key={zone.id} className="flex items-center gap-1.5 text-[11px] font-bold text-muted">
                <span className="h-2 w-2 rounded-full" style={{ background: zone.color }} />
                {zone.name}
              </span>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              { label: 'Nitrogen', value: avg.nitrogen, unit: 'mg/kg', color: '#16A34A' },
              { label: 'Phosphorus', value: avg.phosphorus, unit: 'mg/kg', color: '#0d9488' },
              { label: 'Potassium', value: avg.potassium, unit: 'mg/kg', color: '#f3a51f' },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl bg-[#f8faf6] px-2 py-2.5">
                <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">{item.label}</div>
                <div className="num mt-1 text-[16px] font-extrabold text-ink">{fmt(item.value, 0)} <span className="text-[10px] font-semibold text-muted">{item.unit}</span></div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mb-3.5 mt-7 flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="eyebrow mb-1.5">Zone detail</div>
          <h2 className="text-[22px] font-extrabold tracking-tight text-ink">Every block, sensor by sensor</h2>
        </div>
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
          <Activity className="h-3.5 w-3.5 text-forest-500" />
          Green dot = in range · amber = watch · red = outside limit
        </span>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {zones.map((zone) => (
          <ZoneCard key={zone.id} zone={zone} thresholds={thresholds} settings={settings} />
        ))}
      </div>
    </div>
  )
}
