import { useNavigate } from 'react-router-dom'
import {
  CloudRain,
  Droplets,
  Eye,
  Gauge as GaugeIcon,
  MapPin,
  SlidersHorizontal,
  Sun,
  Thermometer,
  Waves,
  Wind,
} from 'lucide-react'
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useHeliot } from '../context/HeliotContext.jsx'
import { Button, Card, PageHeader, Pill, SectionTitle, Sparkline } from '../components/ui.jsx'
import { ChartTooltip, CHART_COLORS, timeLabel } from '../components/charts.jsx'
import { WeatherIcon } from '../lib/icons.jsx'
import { cx, fmt, formatDate, formatTime } from '../lib/utils.js'

const MODE_CONDITIONS = {
  auto: 'Partly cloudy',
  clear: 'Sunny',
  partly_cloudy: 'Partly cloudy',
  cloudy: 'Overcast',
  rainy: 'Light rain',
  storm: 'Thunderstorm',
  heatwave: 'Heatwave',
}

const RECENT_KEY = {
  temp: 'airTemp',
  humidity: 'humidity',
  rainfall: 'rainfall',
  windSpeed: 'windSpeed',
  light: 'light',
  pressure: 'pressure',
}

export default function Weather() {
  const { snapshot, weatherMode, pending } = useHeliot()
  const navigate = useNavigate()
  const { weather, recent, settings, catalog, overrides, simulation } = snapshot
  const chartData = recent || []
  const modes = catalog?.weatherModes || []
  const forecast = weather.forecast || []
  const temps = forecast.slice(0, 6).map((f) => f.temp)
  const hi = temps.length ? Math.max(...temps, weather.temp) : weather.temp
  const lo = temps.length ? Math.min(...temps, weather.temp) : weather.temp
  const windDir = weather.windDirection || 0
  const rainSoon = forecast.slice(0, 3).reduce((max, f) => Math.max(max, f.rainChance), 0)
  const weatherOverrides = Object.keys(overrides || {}).filter((key) => key.startsWith('weather.'))

  const sensorCards = [
    {
      key: 'temp',
      label: 'Air temperature',
      icon: Thermometer,
      value: fmt(weather.temp, 1),
      unit: '°C',
      color: '#e5734b',
      tone: 'bg-[#fff1eb] text-[#c2410c]',
      status: weather.temp > settings.tempHigh ? 'Heat alert' : weather.temp > settings.tempHigh - 4 ? 'Warm' : weather.temp < settings.tempLow ? 'Cold' : 'Comfortable',
      statusTone: weather.temp > settings.tempHigh ? 'red' : weather.temp > settings.tempHigh - 4 ? 'amber' : 'green',
      ideal: 'Ideal 15–35°C',
      note: `Feels like ${fmt(weather.feelsLike, 1)}°C · dew point ${fmt(weather.dewPoint, 1)}°C`,
    },
    {
      key: 'humidity',
      label: 'Relative humidity',
      icon: Waves,
      value: fmt(weather.humidity, 0),
      unit: '%',
      color: '#3b82f6',
      tone: 'bg-[#eaf2ff] text-[#1d4ed8]',
      status: weather.humidity >= 80 ? 'Humid' : weather.humidity < 35 ? 'Dry air' : 'Balanced',
      statusTone: weather.humidity >= 80 || weather.humidity < 35 ? 'amber' : 'green',
      ideal: 'Ideal 40–75%',
      note: weather.humidity >= 80 ? 'High humidity raises fungal disease risk.' : 'Evaporation rises when humidity falls.',
    },
    {
      key: 'rainfall',
      label: 'Rain sensor',
      icon: CloudRain,
      value: fmt(weather.rainfall, 1),
      unit: 'mm/h',
      color: '#2563eb',
      tone: 'bg-[#eaf2ff] text-[#1d4ed8]',
      status: weather.rainfall >= settings.rainHeavy ? 'Heavy rain' : weather.rainDetected ? 'Raining' : 'Dry',
      statusTone: weather.rainfall >= settings.rainHeavy ? 'red' : weather.rainDetected ? 'blue' : 'green',
      ideal: 'Heavy-rain alert at ' + settings.rainHeavy + ' mm/h',
      note: weather.rainDetected
        ? 'Wet sensor · rain skip is holding automatic irrigation.'
        : `Next 6 hours: ${rainSoon}% peak rain chance.`,
    },
    {
      key: 'windSpeed',
      label: 'Wind speed',
      icon: Wind,
      value: fmt(weather.windSpeed, 1),
      unit: 'km/h',
      color: '#0d9488',
      tone: 'bg-[#e6f6f4] text-[#0f766e]',
      status: weather.windSpeed > settings.windHigh ? 'Strong' : weather.windSpeed > 25 ? 'Breezy' : 'Calm',
      statusTone: weather.windSpeed > settings.windHigh ? 'red' : weather.windSpeed > 25 ? 'amber' : 'green',
      ideal: 'Spray limit ' + settings.windHigh + ' km/h',
      note: `Blowing from ${windDir}° · anemometer at 3 m.`,
    },
    {
      key: 'light',
      label: 'Light intensity',
      icon: Sun,
      value: fmt(weather.light / 1000, 1),
      unit: 'k lux',
      color: '#f3a51f',
      tone: 'bg-[#fff3dc] text-[#b45309]',
      status: weather.light < 500 ? 'Night' : weather.light > 75000 ? 'Bright sun' : 'Diffused',
      statusTone: weather.light < 500 ? 'gray' : 'green',
      ideal: 'Ideal 30–90k lux',
      note: `${fmt(weather.light, 0)} lux · UV index ${weather.uvIndex ?? 0} of 12.`,
    },
    {
      key: 'pressure',
      label: 'Atmospheric pressure',
      icon: GaugeIcon,
      value: fmt(weather.pressure, 1),
      unit: 'hPa',
      color: '#7c3aed',
      tone: 'bg-[#f3efff] text-[#6d28d9]',
      status: weather.pressure < 1005 ? 'Falling' : weather.pressure > 1025 ? 'High' : 'Steady',
      statusTone: weather.pressure < 1005 ? 'amber' : weather.pressure > 1025 ? 'blue' : 'green',
      ideal: 'Ideal 1000–1025 hPa',
      note: weather.pressure < 1005 ? 'Low pressure can bring unsettled weather.' : 'Sea-level adjusted station reading.',
    },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="Weather monitoring"
        title="The sky, measured at your gate."
        subtitle="Six virtual weather sensors follow a day–night cycle and respond to rain, heat and storm conditions. Change the weather to test how the farm reacts."
        actions={
          <Button variant="secondary" icon={SlidersHorizontal} onClick={() => navigate('/sensors')}>
            Manual weather sliders
          </Button>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Hero */}
        <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#092b1f] via-[#0f4632] to-[#1c6c4b] p-6 text-white shadow-[0_24px_55px_-30px_rgba(8,37,27,0.7)] sm:p-7 xl:col-span-2">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -right-16 -top-20 h-72 w-72 rounded-full bg-lime-glow/15 blur-3xl" />
            <div className="absolute bottom-0 right-1/4 h-52 w-52 rounded-full bg-[#62d49c]/15 blur-3xl" />
            <svg className="absolute right-6 top-8 h-64 w-64 opacity-[0.09]" viewBox="0 0 240 240" fill="none" aria-hidden="true">
              <circle cx="120" cy="120" r="70" stroke="#fff" strokeWidth="1.2" />
              <circle cx="120" cy="120" r="98" stroke="#fff" strokeWidth="1.2" strokeDasharray="4 8" />
              <circle cx="120" cy="120" r="116" stroke="#fff" strokeWidth="1" />
              <path d="M20 170C70 140 120 180 220 130" stroke="#fff" strokeWidth="1.2" />
            </svg>
          </div>

          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-emerald-50/80">
                <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-lime-glow" />
                Live conditions
              </span>
              {weather.rainDetected ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#bfdbfe] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-[#1e3a8a]">
                  <CloudRain className="h-3 w-3" /> Raining
                </span>
              ) : null}
            </div>
            <span className="rounded-full border border-white/12 bg-white/[0.07] px-2.5 py-1 text-[10.5px] font-bold text-emerald-50/70">{weather.modeLabel}</span>
          </div>

          <div className="relative mt-5 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-start">
                <span className="num display text-[78px] font-semibold leading-[0.86] tracking-[-0.03em] sm:text-[92px]">{Math.round(weather.temp)}</span>
                <span className="mt-2 text-2xl font-bold text-emerald-50/70">°C</span>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <h2 className="text-[22px] font-extrabold leading-none">{weather.condition}</h2>
                <span className="h-1 w-1 rounded-full bg-emerald-50/35" />
                <span className="text-[13px] font-semibold text-emerald-50/70">Feels like {fmt(weather.feelsLike, 1)}°C</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] font-semibold text-emerald-50/60">
                <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-lime-glow" /> {snapshot.farm.location}</span>
                <span className="flex items-center gap-1.5"><Thermometer className="h-3.5 w-3.5 text-lime-glow" /> High {fmt(hi, 0)}° · Low {fmt(lo, 0)}°</span>
              </div>
            </div>

            <div className="relative flex h-[132px] w-[132px] flex-none items-center justify-center self-center sm:self-auto">
              <span className="absolute inset-0 rounded-full border border-white/10 bg-white/[0.06] backdrop-blur-sm" />
              <span className="absolute inset-3 rounded-full border border-dashed border-lime-glow/30 animate-spin-slow" />
              <span className="absolute -right-1 top-2 flex items-center gap-1 rounded-full bg-lime-glow px-2 py-1 text-[9.5px] font-extrabold uppercase tracking-[0.1em] text-forest-950">
                UV {weather.uvIndex ?? 0}
              </span>
              <WeatherIcon condition={weather.condition} className="relative h-16 w-16 text-lime-glow animate-float" strokeWidth={1.4} />
            </div>
          </div>

          <div className="relative mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { icon: Droplets, label: 'Humidity', value: `${Math.round(weather.humidity)}%`, sub: `Dew ${fmt(weather.dewPoint, 0)}°` },
              { icon: Wind, label: 'Wind', value: `${fmt(weather.windSpeed, 1)} km/h`, sub: `From ${windDir}°` },
              { icon: CloudRain, label: 'Rain now', value: `${fmt(weather.rainfall, 1)} mm/h`, sub: `${Math.max(...forecast.slice(0, 3).map((f) => f.rainChance), 0)}% in 6 h` },
              { icon: GaugeIcon, label: 'Pressure', value: `${fmt(weather.pressure, 0)} hPa`, sub: weather.pressure < 1005 ? 'Unsettled' : 'Steady' },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-white/[0.09] bg-white/[0.065] px-3.5 py-3 backdrop-blur-sm">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.11em] text-emerald-50/50">
                  <item.icon className="h-3 w-3 text-lime-glow" />
                  {item.label}
                </div>
                <div className="num mt-1.5 text-[16px] font-extrabold leading-none text-white">{item.value}</div>
                <div className="mt-1 text-[10.5px] font-medium text-emerald-50/50">{item.sub}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Weather controls */}
        <Card className="flex flex-col p-5 sm:p-6">
          <SectionTitle
            eyebrow="Simulation input"
            title="Test a weather condition"
            subtitle="Choose a sky condition to see irrigation, alerts and AI advice respond."
          />
          <div className="mt-4 grid grid-cols-2 gap-2">
            {modes.map((mode) => {
              const active = weather.mode === mode.key
              return (
                <button
                  key={mode.key}
                  type="button"
                  disabled={Boolean(pending.weather)}
                  onClick={() => weatherMode(mode.key, mode.label)}
                  title={mode.description}
                  className={cx(
                    'flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-all duration-200 disabled:opacity-55',
                    active
                      ? 'border-forest-500 bg-forest-50 shadow-[inset_0_0_0_1px_rgba(42,163,108,0.25)]'
                      : 'border-line bg-white hover:border-[#c4d7c0] hover:bg-[#fafcf8]',
                    mode.key === 'auto' ? 'col-span-2' : '',
                  )}
                >
                  <span className={cx('flex h-9 w-9 flex-none items-center justify-center rounded-xl', active ? 'bg-forest-700 text-lime-glow' : 'bg-[#f4f7f2] text-forest-700')}>
                    <WeatherIcon condition={MODE_CONDITIONS[mode.key]} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-extrabold text-ink">{mode.label}</span>
                    <span className="mt-0.5 hidden truncate text-[10.5px] font-medium text-muted sm:block">{mode.description}</span>
                  </span>
                </button>
              )
            })}
          </div>
          <div className="mt-auto pt-4">
            {weatherOverrides.length > 0 ? (
              <div className="mb-3 rounded-2xl border border-[#f5dfb5] bg-[#fff9ee] px-3.5 py-2.5 text-[11.5px] font-semibold leading-relaxed text-[#8a5a12]">
                {weatherOverrides.length} weather sensor{weatherOverrides.length > 1 ? 's are' : ' is'} held by a manual override. Changing the sky condition releases weather overrides.
              </div>
            ) : null}
            <div className="flex items-start gap-2.5 rounded-2xl bg-[#f8faf6] px-3.5 py-3">
              <Eye className="mt-0.5 h-3.5 w-3.5 flex-none text-forest-600" />
              <p className="text-[11.5px] font-medium leading-relaxed text-[#4c6157]">
                The station updates every simulation tick ({simulation.tickIntervalSec}s). The last update was at {formatTime(weather.forecast?.[0]?.timeISO ? simulation.lastTickAt : simulation.lastTickAt)} on {formatDate(simulation.lastTickAt)}.
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Forecast strip */}
      <Card className="mt-5 p-5 sm:p-6">
        <SectionTitle
          eyebrow="Forecast"
          title="The next 24 hours"
          subtitle="Twelve two-hour steps generated from the current sky condition."
          action={weather.rainDetected ? <Pill tone="blue" dot>Rain sensor wet</Pill> : <Pill tone="green" dot>Station online</Pill>}
        />
        <div className="scroll-thin mt-4 flex gap-2.5 overflow-x-auto pb-2">
          {forecast.map((slot, index) => (
            <div
              key={slot.timeISO}
              className={cx(
                'flex min-w-[102px] flex-1 flex-col items-center rounded-2xl border px-3 py-3.5 text-center transition-colors',
                index === 0 ? 'border-[#cfe4c5] bg-forest-50/70' : 'border-line/75 bg-[#fbfcfa]',
              )}
            >
              <span className="num text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-muted">{slot.timeLabel}</span>
              <span className="mt-2.5 flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-forest-700 shadow-sm ring-1 ring-line/70">
                <WeatherIcon condition={slot.condition} className="h-5 w-5" />
              </span>
              <span className="num mt-2.5 text-[17px] font-extrabold leading-none text-ink">{Math.round(slot.temp)}°</span>
              <span className="mt-1 text-[9.5px] font-semibold text-muted">H {Math.round(slot.humidity)}%</span>
              <span className={cx('mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold', slot.rainChance >= 60 ? 'bg-[#eaf2ff] text-[#1d4ed8]' : 'bg-[#f1f4f0] text-[#60746a]')}>
                <CloudRain className="h-2.5 w-2.5" />
                {slot.rainChance}%
              </span>
            </div>
          ))}
        </div>
      </Card>

      {/* Sensor cards */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sensorCards.map((card) => (
          <Card key={card.key} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className={cx('flex h-10 w-10 flex-none items-center justify-center rounded-2xl', card.tone)}>
                  <card.icon className="h-5 w-5" strokeWidth={1.9} />
                </span>
                <div>
                  <div className="text-[12.5px] font-extrabold text-ink">{card.label}</div>
                  <div className="mt-0.5 text-[10.5px] font-semibold text-muted">Virtual sensor</div>
                </div>
              </div>
              <Pill tone={card.statusTone} dot>{card.status}</Pill>
            </div>
            <div className="mt-4 flex items-end justify-between gap-3">
              <div className="flex items-baseline gap-1.5">
                <span className="num text-[32px] font-extrabold leading-none tracking-tight text-ink">{card.value}</span>
                <span className="text-xs font-bold text-muted">{card.unit}</span>
              </div>
              <div className="w-[42%] max-w-[150px]">
                <Sparkline data={chartData.slice(-26)} dataKey={RECENT_KEY[card.key]} color={card.color} height={38} />
              </div>
            </div>
            <div className="mt-3.5 flex flex-col gap-1 border-t border-line/70 pt-3 text-[11px] font-medium text-muted">
              <span className="font-bold text-[#4c6157]">{card.ideal}</span>
              <span>{card.note}</span>
            </div>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <SectionTitle
            eyebrow="Microclimate trend"
            title="Temperature & humidity"
            subtitle="Air temperature follows the day cycle; humidity moves in the opposite direction."
            action={
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#e5734b]" /> Temperature °C</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#3b82f6]" /> Humidity %</span>
              </div>
            }
          />
          <div className="mt-4 h-[264px] w-full">
            {chartData.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 6, right: 0, left: -22, bottom: 0 }}>
                  <defs>
                    <linearGradient id="weatherTemp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#e5734b" stopOpacity={0.26} />
                      <stop offset="100%" stopColor="#e5734b" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 6" vertical={false} />
                  <XAxis dataKey="ts" tickFormatter={(v) => timeLabel(v)} minTickGap={44} axisLine={false} tickLine={false} dy={9} />
                  <YAxis yAxisId="temp" domain={[12, 48]} axisLine={false} tickLine={false} width={42} unit="°" />
                  <YAxis yAxisId="hum" orientation="right" domain={[0, 100]} axisLine={false} tickLine={false} width={42} unit="%" />
                  <Tooltip
                    content={
                      <ChartTooltip
                        labelFormatter={(label) => `Today · ${timeLabel(label, 'clock')}`}
                        valueFormatter={(value) => fmt(value, 1)}
                      />
                    }
                  />
                  <Area yAxisId="temp" type="monotone" dataKey="airTemp" name="Air temperature" unit="°C" stroke="#e5734b" strokeWidth={2.4} fill="url(#weatherTemp)" activeDot={{ r: 4.5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                  <Line yAxisId="hum" type="monotone" dataKey="humidity" name="Humidity" unit="%" stroke="#3b82f6" strokeWidth={2.2} dot={false} activeDot={{ r: 4.5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl bg-[#fafcf9] text-sm text-muted">Collecting live samples…</div>
            )}
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionTitle
            eyebrow="Water & wind"
            title="Rainfall & wind speed"
            subtitle="Rainfall bars appear when the gauge detects water. Wind shows gusts during storms."
            action={
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#3b82f6]" /> Rain mm/h</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#0d9488]" /> Wind km/h</span>
              </div>
            }
          />
          <div className="mt-4 h-[264px] w-full">
            {chartData.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 6, right: 0, left: -22, bottom: 0 }}>
                  <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 6" vertical={false} />
                  <XAxis dataKey="ts" tickFormatter={(v) => timeLabel(v)} minTickGap={44} axisLine={false} tickLine={false} dy={9} />
                  <YAxis yAxisId="rain" domain={[0, 50]} axisLine={false} tickLine={false} width={42} />
                  <YAxis yAxisId="wind" orientation="right" domain={[0, 70]} axisLine={false} tickLine={false} width={42} />
                  <Tooltip
                    content={
                      <ChartTooltip
                        labelFormatter={(label) => `Today · ${timeLabel(label, 'clock')}`}
                        valueFormatter={(value) => fmt(value, 1)}
                      />
                    }
                  />
                  <Bar yAxisId="rain" dataKey="rainfall" name="Rainfall" unit="mm/h" fill="#60a5fa" radius={[5, 5, 0, 0]} maxBarSize={12} isAnimationActive={false} />
                  <Line yAxisId="wind" type="monotone" dataKey="windSpeed" name="Wind speed" unit="km/h" stroke="#0d9488" strokeWidth={2.3} dot={false} activeDot={{ r: 4.5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl bg-[#fafcf9] text-sm text-muted">Collecting live samples…</div>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
