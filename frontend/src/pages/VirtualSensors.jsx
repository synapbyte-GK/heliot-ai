import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  CloudRain,
  CloudSun,
  Cpu,
  Droplets,
  Flame,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sprout,
  Thermometer,
  TriangleAlert,
  Undo2,
  Waves,
  Wrench,
} from 'lucide-react'
import { useHeliot } from '../context/HeliotContext.jsx'
import { Button, Card, EmptyState, PageHeader, Pill, ProgressBar, SectionTitle, Switch } from '../components/ui.jsx'
import { SensorIcon } from '../lib/icons.jsx'
import { cx, fmt, fmtInt, formatClock, formatTime } from '../lib/utils.js'

const SCENARIOS = [
  {
    key: 'normal',
    label: 'Normal day',
    description: 'Baseline soil readings with the natural day–night weather cycle.',
    icon: CloudSun,
    accent: '#166b4a',
    soft: '#eaf5ee',
  },
  {
    key: 'dry_spell',
    label: 'Dry spell',
    description: 'Every block drops under 25%. Auto irrigation starts on the driest zone.',
    icon: Thermometer,
    accent: '#b45309',
    soft: '#fff3dc',
  },
  {
    key: 'heavy_rain',
    label: 'Heavy rain',
    description: 'Thunderstorm with heavy rain recharge and a rain-delay hold on the pump.',
    icon: CloudRain,
    accent: '#1d4ed8',
    soft: '#eaf2ff',
  },
  {
    key: 'heatwave',
    label: 'Heatwave',
    description: 'Hot, dry air around 44°C that speeds up soil drying and evaporation.',
    icon: Flame,
    accent: '#c2410c',
    soft: '#fff0e8',
  },
  {
    key: 'optimal',
    label: 'Optimal',
    description: 'All blocks near target moisture, mild cloud and zero active alerts.',
    icon: Sprout,
    accent: '#3f6212',
    soft: '#eef7e2',
  },
]

function valueText(value, def) {
  if (def.key === 'light') return fmtInt(Math.round(value))
  if (def.unit === 'lux') return fmtInt(Math.round(value))
  return fmt(value, def.decimals)
}

function SensorSlider({ def, dbKey, liveValue, overrideValue, draft, accent, minLabel, maxLabel, onDraft, onCommit, onRelease, busy }) {
  const hasOverride = overrideValue !== undefined && overrideValue !== null
  const isDraft = draft !== undefined && draft !== null
  const display = isDraft ? draft : hasOverride ? overrideValue : liveValue
  const pct = Math.max(0, Math.min(100, ((display - def.min) / (def.max - def.min)) * 100))
  const track = `linear-gradient(to right, ${accent} 0%, ${accent} ${pct}%, #e4ebe1 ${pct}%, #e4ebe1 100%)`

  return (
    <div className={cx('rounded-2xl border p-3.5 transition-colors', hasOverride ? 'border-[#f1d6a5] bg-[#fffbf3]' : 'border-line/75 bg-[#fbfcfa]')}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl" style={{ background: `${accent}16`, color: accent }}>
            <SensorIcon sensor={def.key} className="h-4 w-4" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[12.5px] font-extrabold text-ink">{def.label}</span>
              {hasOverride ? (
                <span className="chip bg-[#fff0d4] py-0.5 text-[9.5px] text-[#99600c]">Manual hold</span>
              ) : isDraft ? (
                <span className="chip bg-[#eaf2ff] py-0.5 text-[9.5px] text-[#1d4ed8]">Release to hold</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-muted"><span className="h-1 w-1 animate-pulse rounded-full bg-forest-400" /> Live</span>
              )}
            </div>
            <p className="mt-0.5 hidden text-[10.5px] font-medium leading-snug text-muted sm:block">{def.description}</p>
          </div>
        </div>
        <div className="flex flex-none items-center gap-1.5">
          <div className="text-right">
            <span className="num text-[18px] font-extrabold leading-none text-ink">{valueText(display, def)}</span>
            <span className="ml-1 text-[10px] font-bold text-muted">{def.unit === 'lux' ? 'lux' : def.unit}</span>
          </div>
          {hasOverride ? (
            <button
              type="button"
              onClick={onRelease}
              disabled={busy}
              title={`Release ${def.label} override`}
              aria-label={`Release ${def.label} override`}
              className="flex h-7 w-7 flex-none items-center justify-center rounded-lg border border-[#efd8ae] bg-white text-[#99600c] transition-colors hover:bg-[#fff4df] disabled:opacity-50"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>
      <div className="mt-1.5 flex items-center gap-2.5">
        <span className="num w-9 flex-none text-right text-[9.5px] font-semibold text-muted">{def.key === 'light' ? '0' : minLabel}</span>
        <input
          type="range"
          className="range flex-1"
          min={def.min}
          max={def.max}
          step={def.step}
          value={display}
          aria-label={`${def.label} virtual reading`}
          onChange={(event) => onDraft(Number(event.target.value))}
          onPointerUp={(event) => onCommit(Number(event.currentTarget.value))}
          onTouchEnd={(event) => onCommit(Number(event.currentTarget.value))}
          onKeyUp={(event) => onCommit(Number(event.currentTarget.value))}
          style={{ background: track, '--thumb-color': accent }}
        />
        <span className="num w-11 flex-none text-[9.5px] font-semibold text-muted">{def.key === 'light' ? '120k' : maxLabel}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2 pl-[46px] text-[10px] font-medium text-muted">
        <span>Ideal {def.ideal}</span>
        <span>{hasOverride ? 'Drift paused until released' : `Step ${def.step} ${def.unit === 'lux' ? 'lux' : def.unit}`}</span>
      </div>
    </div>
  )
}

export default function VirtualSensors() {
  const {
    snapshot,
    sim,
    scenario,
    fault,
    setSensor,
    releaseSensors,
    irrigation,
    pending,
    toast,
  } = useHeliot()
  const navigate = useNavigate()
  const { catalog, soil, weather, irrigation: irr, overrides, simulation, settings } = snapshot
  const zones = soil.zones
  const soilDefs = catalog?.sensors?.soil || []
  const weatherDefs = catalog?.sensors?.weather || []
  const [activeZoneId, setActiveZoneId] = useState(zones[0].id)
  const [drafts, setDrafts] = useState({})
  const zone = zones.find((z) => z.id === activeZoneId) || zones[0]
  const overrideCount = Object.keys(overrides || {}).length
  const faultOn = Boolean(irr.faults?.pumpFailure)
  const running = simulation.running

  const labelMap = useMemo(() => {
    const map = {}
    for (const def of soilDefs) {
      for (const z of zones) map[`${z.id}.${def.key}`] = { label: `${z.name} · ${def.label}`, unit: def.unit, decimals: def.decimals, zoneId: z.id, sensor: def.key, color: z.color }
    }
    for (const def of weatherDefs) map[`weather.${def.key}`] = { label: `Weather · ${def.label}`, unit: def.unit, decimals: def.decimals, zoneId: null, sensor: def.key, color: '#0d9488' }
    return map
  }, [soilDefs, weatherDefs, zones])

  const zoneNameFor = (key) => zones.find((z) => z.id === key)?.name || key

  const handleDraft = (dbKey, value) => setDrafts((prev) => ({ ...prev, [dbKey]: value }))

  const clearDraft = (dbKey) => {
    setDrafts((prev) => {
      if (!(dbKey in prev)) return prev
      const next = { ...prev }
      delete next[dbKey]
      return next
    })
  }

  const commitSoil = async (def, rawValue) => {
    const dbKey = `${zone.id}.${def.key}`
    const existing = overrides?.[dbKey]
    const current = existing !== undefined ? existing : zone.sensors[def.key]
    if (existing === undefined && Math.abs(rawValue - current) < def.step / 2) {
      clearDraft(dbKey)
      return
    }
    const data = await setSensor(zone.id, def.key, rawValue, {
      success: `${zone.name} · ${def.label} held at ${valueText(rawValue, def)} ${def.unit === 'lux' ? 'lux' : def.unit}`,
    })
    if (data) clearDraft(dbKey)
  }

  const commitWeather = async (def, rawValue) => {
    const dbKey = `weather.${def.key}`
    const existing = overrides?.[dbKey]
    const current = weather[def.key]
    if (existing === undefined && Math.abs(rawValue - current) < def.step / 2) {
      clearDraft(dbKey)
      return
    }
    const data = await setSensor(null, def.key, rawValue, {
      success: `Weather · ${def.label} held at ${valueText(rawValue, def)} ${def.unit === 'lux' ? 'lux' : def.unit}`,
    })
    if (data) clearDraft(dbKey)
  }

  const releaseKey = (dbKey) => releaseSensors([dbKey], false)

  const refillTank = () =>
    irrigation('refill', {}, { success: `Buffer tank refilled to ${fmtInt(irr.tankCapacity)} L` })

  return (
    <div>
      <PageHeader
        eyebrow="Virtual sensor lab"
        title="Change the field. Watch the farm respond."
        subtitle="Every sensor in HELIOT.AI is simulated in software. Hold a reading, pick a field scenario or inject a fault to test thresholds, alerts, irrigation logic and the AI advisor."
        actions={
          <>
            <Pill tone={running ? 'green' : 'amber'} dot>
              Simulation {running ? 'running' : 'paused'}
            </Pill>
            <Button variant="secondary" icon={SlidersHorizontal} onClick={() => navigate('/irrigation')}>
              Irrigation control
            </Button>
          </>
        }
      />

      {/* Simulation control */}
      <Card className="overflow-hidden">
        <div className="relative overflow-hidden bg-gradient-to-r from-[#092b1f] via-[#0f4330] to-[#14583d] p-5 text-white sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-lime-glow/15 blur-3xl" />
          <div className="relative flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex items-start gap-3.5">
              <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-lime-glow">
                <Cpu className="h-6 w-6" strokeWidth={1.8} />
              </span>
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-lime-glow/85">Simulation engine</div>
                <h2 className="display mt-1 text-[25px] font-semibold leading-tight sm:text-[28px]">Run, pause or reset the virtual farm.</h2>
                <p className="mt-1.5 max-w-xl text-[12.5px] leading-relaxed text-emerald-50/60">
                  One tick advances one simulated minute of soil, weather, tank and crop physics. Use speed to compress time; pausing freezes all physics while the dashboard stays live.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant={running ? 'secondary' : 'lime'}
                icon={running ? Pause : Play}
                loading={Boolean(pending.sim)}
                onClick={() => (running ? sim.pause() : sim.start())}
              >
                {running ? 'Pause' : 'Start'}
              </Button>
              <Button variant="secondary" icon={RotateCcw} disabled={Boolean(pending.sim)} onClick={() => sim.reset()}>
                Reset
              </Button>
              <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.07] p-1">
                <span className="hidden pl-2 pr-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-emerald-50/45 sm:inline">Speed</span>
                {[1, 2, 5, 10].map((value) => (
                  <button
                    key={value}
                    type="button"
                    disabled={Boolean(pending.sim)}
                    onClick={() => sim.setSpeed(value)}
                    className={cx(
                      'num h-8 min-w-9 rounded-xl px-2 text-[12px] font-extrabold transition-colors disabled:opacity-50',
                      simulation.speed === value ? 'bg-lime-glow text-forest-950' : 'text-emerald-50/65 hover:bg-white/10 hover:text-white',
                    )}
                  >
                    {value}×
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
          {[
            { label: 'Engine state', value: running ? 'Running' : 'Paused', hint: `${simulation.speed}× speed · tick every ${simulation.tickIntervalSec}s`, live: running },
            { label: 'Tick count', value: `#${fmtInt(simulation.tick)}`, hint: `${fmtInt(simulation.tick)} simulated minutes since reset` },
            { label: 'Last tick', value: formatClock(simulation.lastTickAt), hint: `Step = 1 simulated minute` },
            { label: 'Weather mode', value: weather.modeLabel || 'Auto cycle', hint: 'Change it in field scenarios or Weather' },
          ].map((item) => (
            <div key={item.label} className="bg-white px-5 py-3.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">{item.label}</div>
              <div className="num mt-1 flex items-center gap-2 text-[17px] font-extrabold text-ink">
                {item.live !== undefined ? <span className={cx('h-2 w-2 rounded-full', item.live ? 'animate-pulse-soft bg-forest-500' : 'bg-[#f3a51f]')} /> : null}
                {item.value}
              </div>
              <div className="mt-0.5 text-[10.5px] font-medium text-muted">{item.hint}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Scenarios */}
      <div className="mb-3.5 mt-7">
        <div className="eyebrow mb-1.5">Field scenarios</div>
        <h2 className="text-[22px] font-extrabold tracking-tight text-ink">Test a farming condition in one click</h2>
        <p className="mt-1 text-[13px] text-muted">A scenario sets soil moisture and sky conditions, clears manual holds and pump faults, and stops the current cycle.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {SCENARIOS.map((item) => (
          <button
            key={item.key}
            type="button"
            disabled={Boolean(pending.scenario)}
            onClick={() => scenario(item.key, item.label)}
            className="group relative flex flex-col rounded-[22px] border border-line bg-white p-4 text-left shadow-[0_1px_2px_rgba(12,58,42,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c6d8c2] hover:shadow-[0_16px_34px_-24px_rgba(8,37,27,0.35)] disabled:opacity-55"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: item.soft, color: item.accent }}>
                <item.icon className="h-5 w-5" strokeWidth={1.9} />
              </span>
              <ArrowUpRight className="h-4 w-4 text-[#b6c5bb] transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-forest-700" />
            </div>
            <div className="mt-3.5 text-[14px] font-extrabold text-ink">{item.label}</div>
            <p className="mt-1 text-[11.5px] font-medium leading-relaxed text-muted">{item.description}</p>
            <span className="mt-3 inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.09em]" style={{ color: item.accent }}>
              Apply scenario
            </span>
          </button>
        ))}
      </div>

      {/* Slider panels */}
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <SectionTitle
            eyebrow="Soil inputs"
            title="Soil sensors"
            subtitle="Move a slider to hold a virtual reading. Irrigation, alerts and AI use the held value immediately."
            action={
              overrideCount > 0 ? (
                <Button variant="secondary" size="sm" icon={Undo2} loading={Boolean(pending.release)} onClick={() => releaseSensors(null, true)}>
                  Release all ({overrideCount})
                </Button>
              ) : (
                <Pill tone="green" dot>All live</Pill>
              )
            }
          />
          <div className="mt-4 flex flex-wrap gap-2">
            {zones.map((z) => {
              const selected = z.id === zone.id
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setActiveZoneId(z.id)}
                  className={cx(
                    'flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left transition-all',
                    selected ? 'border-forest-600 bg-forest-50 shadow-[inset_0_0_0_1px_rgba(42,163,108,0.2)]' : 'border-line bg-white hover:border-[#c4d7c0]',
                  )}
                >
                  <span className="h-6 w-1 flex-none rounded-full" style={{ background: z.color }} />
                  <span>
                    <span className="block text-[12px] font-extrabold leading-tight text-ink">{z.name}</span>
                    <span className="num mt-0.5 block text-[10px] font-semibold text-muted">{z.crop} · {z.sensors.moisture.toFixed(1)}%</span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mt-4 space-y-2.5">
            {soilDefs.map((def) => {
              const dbKey = `${zone.id}.${def.key}`
              return (
                <SensorSlider
                  key={dbKey}
                  def={def}
                  dbKey={dbKey}
                  liveValue={zone.sensors[def.key]}
                  overrideValue={overrides?.[dbKey]}
                  draft={drafts[dbKey]}
                  accent={zone.color}
                  minLabel={def.min}
                  maxLabel={def.max}
                  busy={Boolean(pending.sensor) || Boolean(pending.release)}
                  onDraft={(value) => handleDraft(dbKey, value)}
                  onCommit={(value) => commitSoil(def, value)}
                  onRelease={() => releaseKey(dbKey)}
                />
              )
            })}
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionTitle
            eyebrow="Weather inputs"
            title="Weather sensors"
            subtitle="Hold a weather reading to test heat, rain, pH-linked alerts and disease-risk advice."
            action={<Pill tone="blue">{weather.modeLabel || 'Auto cycle'}</Pill>}
          />
          <div className="mt-4 rounded-2xl bg-[#f8faf6] px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11.5px] font-extrabold text-ink">Current sky: {weather.condition}</div>
                <div className="mt-0.5 text-[11px] font-medium leading-relaxed text-muted">
                  Simulated station at {snapshot.farm.name}. Weather changes automatically every tick unless a value is held.
                </div>
              </div>
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl bg-white text-forest-700 shadow-sm ring-1 ring-line/70">
                <CloudSun className="h-5 w-5" />
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {weatherDefs.map((def) => {
              const dbKey = `weather.${def.key}`
              return (
                <SensorSlider
                  key={dbKey}
                  def={def}
                  dbKey={dbKey}
                  liveValue={weather[def.key]}
                  overrideValue={overrides?.[dbKey]}
                  draft={drafts[dbKey]}
                  accent="#0d9488"
                  minLabel={def.key === 'light' ? '0' : def.min}
                  maxLabel={def.key === 'light' ? '120k' : def.max}
                  busy={Boolean(pending.sensor) || Boolean(pending.release)}
                  onDraft={(value) => handleDraft(dbKey, value)}
                  onCommit={(value) => commitWeather(def, value)}
                  onRelease={() => releaseKey(dbKey)}
                />
              )
            })}
          </div>
        </Card>
      </div>

      {/* Fault injection + holds */}
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <SectionTitle
            eyebrow="Fault injection"
            title="Hardware fault testing"
            subtitle="Simulate a broken pump to check alerts and safety logic. Clear the fault to return to normal."
            action={faultOn ? <Pill tone="red" dot>Fault active</Pill> : <Pill tone="green" dot>Hardware healthy</Pill>}
          />
          <div className={cx('mt-4 rounded-2xl border px-4 py-4', faultOn ? 'border-[#f3c2b4] bg-[#fff6f1]' : 'border-line/80 bg-[#fbfcfa]')}>
            <Switch
              checked={faultOn}
              disabled={Boolean(pending.fault)}
              onChange={(next) => fault(next)}
              label="Simulate pump failure"
              description="The pump motor still shows ON and draws power, but the flow sensor reads 0 L/min. Auto cycles stop, a critical irrigation-failure alert fires when a zone needs water, and manual cycles stop after 2 zero-flow ticks."
            />
          </div>

          {faultOn ? (
            <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-[#fff1ea] px-3.5 py-3 text-[11.5px] font-medium leading-relaxed text-[#8a3d14]">
              <TriangleAlert className="mt-0.5 h-4 w-4 flex-none" />
              Pump fault is active. Auto mode is blocked. Open Smart Irrigation to see the zero-flow telemetry and the failure alert, or clear the switch above.
            </div>
          ) : null}

          <div className="mt-4 rounded-2xl border border-line/80 bg-[#fbfcfa] p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[12.5px] font-extrabold text-ink">Buffer tank service</div>
                <div className="mt-0.5 text-[11px] font-medium text-muted">Refill the virtual tank to {fmtInt(irr.tankCapacity)} L for more cycles.</div>
              </div>
              <Pill tone={irr.tankPercent < settings.tankLow ? 'red' : 'blue'}>{Math.round(irr.tankPercent)}% full</Pill>
            </div>
            <ProgressBar
              value={irr.tankPercent}
              color={irr.tankPercent < settings.tankCritical ? '#dc2626' : irr.tankPercent < settings.tankLow ? '#f3a51f' : '#2563eb'}
              marker={settings.tankLow}
              className="mt-3 h-2.5"
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="num text-[11px] font-semibold text-muted">{fmtInt(irr.tankLevel)} L available · reserve {fmtInt(irr.reserveLevel)} L</span>
              <Button variant="secondary" size="sm" icon={Waves} loading={Boolean(pending.irrigation)} onClick={refillTank}>
                Refill tank
              </Button>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col p-5 sm:p-6">
          <SectionTitle
            eyebrow="Manual holds"
            title="Overrides in force"
            subtitle="Held sensors stay fixed while the rest of the farm keeps changing. Release a hold to return it to the simulation."
            action={
              overrideCount > 0 ? (
                <Button variant="secondary" size="sm" icon={Undo2} loading={Boolean(pending.release)} onClick={() => releaseSensors(null, true)}>
                  Release all
                </Button>
              ) : null
            }
          />
          {overrideCount === 0 ? (
            <EmptyState
              icon={SlidersHorizontal}
              title="No manual holds"
              className="flex-1"
              message="Every virtual sensor is following the simulation. Move a slider above or apply a scenario to test a condition."
            />
          ) : (
            <div className="mt-4 space-y-2">
              {Object.entries(overrides).map(([key, value]) => {
                const info = labelMap[key]
                const def = info ? [...soilDefs, ...weatherDefs].find((item) => item.key === info.sensor) : null
                const suffix = def ? valueText(value, def) : fmt(value, 1)
                return (
                  <div key={key} className="flex items-center justify-between gap-3 rounded-2xl border border-[#f1d6a5] bg-[#fffbf3] px-3.5 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="h-8 w-1 flex-none rounded-full" style={{ background: info?.color || '#f3a51f' }} />
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-extrabold text-ink">{info?.label || key}</div>
                        <div className="mt-0.5 text-[10.5px] font-medium text-muted">Held by operator · drift paused</div>
                      </div>
                    </div>
                    <div className="flex flex-none items-center gap-2">
                      <span className="num text-[14px] font-extrabold text-ink">
                        {suffix} <span className="text-[10px] font-semibold text-muted">{info?.unit === 'lux' ? 'lux' : info?.unit || ''}</span>
                      </span>
                      <button
                        type="button"
                        disabled={Boolean(pending.release)}
                        onClick={() => releaseKey(key)}
                        title="Release override"
                        aria-label={`Release ${info?.label || key}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#efd8ae] bg-white text-[#99600c] hover:bg-[#fff4df] disabled:opacity-50"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <div className="mt-5 grid gap-2 rounded-2xl bg-forest-50/70 p-4 sm:grid-cols-2">
            {[
              { icon: Activity, title: 'Sensors update every tick', text: 'Moisture, temperature, pH, EC and NPK drift with physics and weather.' },
              { icon: Droplets, title: 'Overrides drive decisions', text: 'The controller and AI read the held value, so you can test every rule.' },
              { icon: RefreshCw, title: 'Release restores drift', text: 'Released sensors continue from the held value and resume simulation.' },
              { icon: Wrench, title: 'Faults are software-only', text: 'No hardware is needed. Everything runs in the local Python simulator.' },
            ].map((item) => (
              <div key={item.title} className="flex items-start gap-2.5 rounded-xl bg-white/70 px-3 py-3">
                <item.icon className="mt-0.5 h-4 w-4 flex-none text-forest-600" />
                <div>
                  <div className="text-[11.5px] font-extrabold text-ink">{item.title}</div>
                  <div className="mt-0.5 text-[10.5px] font-medium leading-relaxed text-muted">{item.text}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
