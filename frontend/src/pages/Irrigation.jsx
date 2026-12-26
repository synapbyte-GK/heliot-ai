import { useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  Check,
  Clock,
  Droplets,
  Gauge as GaugeIcon,
  Power,
  RefreshCw,
  SlidersHorizontal,
  Sprout,
  TriangleAlert,
  Waves,
} from 'lucide-react'
import { useHeliot } from '../context/HeliotContext.jsx'
import { Button, Card, Gauge, PageHeader, Pill, ProgressBar, SectionTitle, Segmented } from '../components/ui.jsx'
import IrrigationScene from '../components/IrrigationScene.jsx'
import {
  EVENT_STATUS_META,
  SCHEDULE_STATUS_META,
  cx,
  fmt,
  fmtInt,
  formatDayShort,
  formatTime,
  moistureTone,
} from '../lib/utils.js'

function EquipmentButton({ active, onClick, disabled, children, tone = 'green', icon: Icon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-45',
        active
          ? tone === 'red'
            ? 'border-[#f3c2b4] bg-[#fff4ef]'
            : 'border-[#bfe4cf] bg-forest-50'
          : 'border-line bg-white hover:border-[#c4d7c0] hover:bg-[#fafcf8]',
      )}
    >
      <span className="flex items-center gap-3">
        <span
          className={cx(
            'flex h-9 w-9 flex-none items-center justify-center rounded-xl transition-colors',
            active ? (tone === 'red' ? 'bg-[#fde0d5] text-[#c2410c]' : 'bg-forest-700 text-lime-glow') : 'bg-[#f2f6f0] text-[#60746a]',
          )}
        >
          <Icon className="h-4 w-4" strokeWidth={2.1} />
        </span>
        <span>
          <span className="block text-[13px] font-extrabold leading-tight text-ink">{children}</span>
          <span className="mt-0.5 block text-[10.5px] font-semibold text-muted">{active ? 'Active now' : 'Click to switch'}</span>
        </span>
      </span>
      <span className={cx('flex h-6 w-6 flex-none items-center justify-center rounded-full border transition-colors', active ? 'border-forest-600 bg-forest-600 text-white' : 'border-[#d5dfd2] bg-white text-transparent')}>
        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
      </span>
    </button>
  )
}

export default function Irrigation() {
  const { snapshot, irrigation, pending } = useHeliot()
  const navigate = useNavigate()
  const { irrigation: irr, soil, settings, ai } = snapshot
  const zones = soil.zones
  const busy = Boolean(pending.irrigation)
  const manual = irr.mode === 'manual'
  const fault = Boolean(irr.faults?.pumpFailure)
  const tankLow = irr.tankLevel <= irr.reserveLevel
  const cycle = irr.currentCycle
  const selectedZone = zones.find((z) => z.id === irr.selectedZoneId) || zones[0]
  const activeZone = zones.find((z) => z.id === irr.activeZoneId)
  const thresholds = soil.thresholds
  const schedule = ai.schedule || []
  const events = irr.events || []

  const openValve = () =>
    irrigation('valve_open', {}, { success: 'Solenoid valve opened' })
  const closeValve = () =>
    irrigation('valve_close', {}, { success: 'Solenoid valve closed' })
  const startPump = () =>
    irrigation('pump_on', {}, { success: `Pump started on ${selectedZone.name}` })
  const stopPump = () =>
    irrigation('pump_off', {}, { success: 'Pump stopped' })
  const refill = () =>
    irrigation('refill', {}, { success: `Buffer tank refilled to ${fmtInt(irr.tankCapacity)} L` })
  const changeMode = (mode) => {
    if (mode === irr.mode) return
    irrigation(
      'set_mode',
      { mode },
      { success: mode === 'auto' ? 'Automatic irrigation enabled' : 'Manual control enabled' },
    )
  }
  const pickZone = (zoneId) => {
    if (zoneId === irr.selectedZoneId) return
    const zone = zones.find((z) => z.id === zoneId)
    irrigation('set_zone', { zoneId }, { success: `Target zone set to ${zone?.name || zoneId}` })
  }

  let pumpHint = 'Start the pump after you open the valve.'
  if (!manual) pumpHint = 'Switch to Manual mode to control the pump and valve.'
  else if (fault) pumpHint = 'A simulated pump fault is active. Clear it in Virtual Sensors.'
  else if (tankLow) pumpHint = 'The tank is at reserve level. Refill the tank first.'
  else if (!irr.valveOpen) pumpHint = 'Open the solenoid valve before you start the pump.'
  else if (irr.pumpOn) pumpHint = 'Pump is running. Stop the pump before you close the valve.'

  const valveHint = !manual
    ? 'Auto mode opens and closes the valve for you.'
    : irr.pumpOn
      ? 'Stop the pump before you close the valve.'
      : irr.valveOpen
        ? 'Valve is open. Close it to isolate the pipeline.'
        : 'Open the valve to allow water to flow.'

  return (
    <div>
      <PageHeader
        eyebrow="Smart irrigation"
        title="Water only where and when it is needed."
        subtitle="A virtual pump, solenoid valve, flow sensor and buffer tank respond to live soil moisture. Automatic mode runs the cycle; manual mode gives you direct control."
        actions={
          <>
            <Pill tone={irr.mode === 'auto' ? 'green' : 'amber'} dot>
              {irr.mode === 'auto' ? 'Auto mode active' : 'Manual mode'}
            </Pill>
            <Button variant="secondary" icon={SlidersHorizontal} onClick={() => navigate('/sensors')}>
              Test pump fault
            </Button>
          </>
        }
      />

      {fault ? (
        <div className="mb-5 flex flex-col gap-3 rounded-[22px] border border-[#ffd6c4] bg-[#fff6f1] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#ffe2d5] text-[#c2410c]">
              <TriangleAlert className="h-4 w-4" />
            </span>
            <div>
              <div className="text-[13px] font-extrabold text-[#7c2d12]">Simulated pump fault is active</div>
              <div className="mt-0.5 text-[12px] font-medium text-[#9a4a2a]">
                The pump cannot deliver water. Auto mode is blocked and an irrigation failure alert is raised when a zone needs water.
              </div>
            </div>
          </div>
          <Button variant="secondary" size="sm" iconRight={ArrowUpRight} onClick={() => navigate('/sensors')} className="flex-none self-start sm:self-auto">
            Fault controls
          </Button>
        </div>
      ) : null}

      <IrrigationScene snapshot={snapshot} />

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        {/* Controls */}
        <Card className="p-5 sm:p-6 xl:col-span-2">
          <SectionTitle
            eyebrow="Controller"
            title="Automatic or manual control"
            subtitle="Mode changes stop the current cycle and close the valve for safety."
            action={
              <Segmented
                ariaLabel="Irrigation mode"
                value={irr.mode}
                onChange={changeMode}
                disabled={busy}
                options={[
                  { value: 'auto', label: 'Automatic' },
                  { value: 'manual', label: 'Manual' },
                ]}
              />
            }
          />

          <div
            className={cx(
              'mt-4 flex items-start gap-2.5 rounded-2xl px-3.5 py-3 text-[12px] font-medium leading-relaxed',
              manual ? 'bg-[#fff8ec] text-[#7a4d0e]' : 'bg-forest-50/80 text-[#3f5a4c]',
            )}
          >
            {manual ? <SlidersHorizontal className="mt-0.5 h-4 w-4 flex-none" /> : <Activity className="mt-0.5 h-4 w-4 flex-none text-forest-600" />}
            {manual
              ? 'Manual mode: pick a zone, open the valve and start the pump. Safety interlocks still prevent dry running and stop a cycle at 90 simulated minutes.'
              : `Auto mode checks every block each tick. It picks the driest zone below ${thresholds.start}%, opens the valve, starts the pump and stops at ${thresholds.target}%. Rain pauses the cycle.`}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {/* Valve */}
            <div className="rounded-[22px] border border-line/80 bg-[#fbfcfa] p-4">
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className={cx('flex h-9 w-9 items-center justify-center rounded-xl', irr.valveOpen ? 'bg-forest-700 text-lime-glow' : 'bg-[#eef2eb] text-[#60746a]')}>
                    <RefreshCw className={cx('h-4 w-4 transition-transform duration-500', irr.valveOpen ? 'rotate-90' : 'rotate-0')} />
                  </span>
                  <div>
                    <div className="text-[13px] font-extrabold text-ink">Solenoid valve</div>
                    <div className="text-[10.5px] font-semibold text-muted">Main irrigation line</div>
                  </div>
                </div>
                <span className={cx('chip', irr.valveOpen ? 'bg-forest-50 text-forest-700' : 'bg-[#f1f4f0] text-[#5b6e64]')}>
                  <span className={cx('h-1.5 w-1.5 rounded-full', irr.valveOpen ? 'bg-forest-500' : 'bg-[#9aaba2]')} />
                  {irr.valveOpen ? 'OPEN' : 'CLOSED'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="primary" size="sm" icon={RefreshCw} onClick={openValve} disabled={!manual || irr.valveOpen || busy}>
                  Open valve
                </Button>
                <Button variant="secondary" size="sm" icon={RefreshCw} onClick={closeValve} disabled={!manual || !irr.valveOpen || irr.pumpOn || busy}>
                  Close valve
                </Button>
              </div>
              <p className="mt-2.5 text-[11px] font-medium leading-relaxed text-muted">{valveHint}</p>
            </div>

            {/* Pump */}
            <div className="rounded-[22px] border border-line/80 bg-[#fbfcfa] p-4">
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className={cx('flex h-9 w-9 items-center justify-center rounded-xl', irr.pumpOn ? 'bg-forest-700 text-lime-glow' : 'bg-[#eef2eb] text-[#60746a]')}>
                    <Power className="h-4 w-4" strokeWidth={2.3} />
                  </span>
                  <div>
                    <div className="text-[13px] font-extrabold text-ink">Water pump</div>
                    <div className="text-[10.5px] font-semibold text-muted">1.5 kW · 2,850 rpm</div>
                  </div>
                </div>
                <span className={cx('chip', irr.pumpOn ? 'bg-forest-50 text-forest-700' : 'bg-[#f1f4f0] text-[#5b6e64]')}>
                  <span className={cx('h-1.5 w-1.5 rounded-full', irr.pumpOn ? 'animate-pulse-soft bg-forest-500' : 'bg-[#9aaba2]')} />
                  {irr.pumpOn ? 'ON' : 'OFF'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="lime" size="sm" icon={Power} onClick={startPump} disabled={!manual || irr.pumpOn || !irr.valveOpen || fault || tankLow || busy}>
                  Start pump
                </Button>
                <Button variant="secondary" size="sm" icon={Power} onClick={stopPump} disabled={!manual || !irr.pumpOn || busy}>
                  Stop pump
                </Button>
              </div>
              <p className="mt-2.5 text-[11px] font-medium leading-relaxed text-muted">{pumpHint}</p>
            </div>
          </div>

          {/* Zone selector + tank refill */}
          <div className="mt-4 grid gap-4 md:grid-cols-[1.4fr_1fr]">
            <div className="rounded-[22px] border border-line/80 bg-[#fbfcfa] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12.5px] font-extrabold text-ink">Target zone</div>
                <span className="text-[10.5px] font-semibold text-muted">{manual ? (irr.pumpOn ? 'Stop pump to change zone' : 'Manual selection') : 'Auto selects the driest zone'}</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {zones.map((zone) => {
                  const selected = irr.selectedZoneId === zone.id
                  const tone = moistureTone(zone.sensors.moisture, thresholds)
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      disabled={!manual || irr.pumpOn || busy}
                      onClick={() => pickZone(zone.id)}
                      className={cx(
                        'flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all disabled:cursor-not-allowed disabled:opacity-55',
                        selected ? 'border-forest-500 bg-white shadow-[0_4px_14px_-10px_rgba(8,37,27,0.4)]' : 'border-line bg-white hover:border-[#c4d7c0]',
                      )}
                    >
                      <span className="h-8 w-1 flex-none rounded-full" style={{ background: zone.color }} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-extrabold text-ink">{zone.name}</span>
                        <span className="mt-0.5 block truncate text-[10px] font-semibold text-muted">{zone.crop}</span>
                      </span>
                      <span className="num flex-none text-[12.5px] font-extrabold" style={{ color: tone.hex }}>{zone.sensors.moisture.toFixed(1)}%</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-[22px] border border-line/80 bg-[#fbfcfa] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12.5px] font-extrabold text-ink">Buffer tank</div>
                <span className="num text-[12.5px] font-extrabold text-ink">{Math.round(irr.tankPercent)}%</span>
              </div>
              <ProgressBar
                value={irr.tankPercent}
                color={irr.tankPercent < settings.tankCritical ? '#dc2626' : irr.tankPercent < settings.tankLow ? '#f3a51f' : '#2563eb'}
                marker={settings.tankLow}
                className="mt-3 h-2.5"
              />
              <div className="mt-2 flex justify-between text-[10.5px] font-semibold text-muted">
                <span>{fmtInt(irr.tankLevel)} L available</span>
                <span>{fmtInt(irr.tankCapacity)} L capacity</span>
              </div>
              <Button variant="secondary" size="sm" icon={Waves} onClick={refill} disabled={busy || irr.tankLevel >= irr.tankCapacity - 1} className="mt-3 w-full">
                {irr.tankLevel >= irr.tankCapacity - 1 ? 'Tank is full' : 'Refill tank'}
              </Button>
              <p className="mt-2.5 text-[11px] font-medium leading-relaxed text-muted">
                Pump stops at the {fmtInt(irr.reserveLevel)} L reserve to avoid running dry.
              </p>
            </div>
          </div>
        </Card>

        {/* Telemetry */}
        <Card className="flex flex-col p-5 sm:p-6">
          <SectionTitle
            eyebrow="Flow telemetry"
            title="Live pump readings"
            subtitle="Virtual flow, pressure and power sensors."
            action={<Pill tone={irr.flowing ? 'lime' : irr.pumpOn ? 'amber' : 'gray'} dot>{irr.flowing ? 'Flowing' : irr.pumpOn ? 'No flow' : 'Idle'}</Pill>}
          />
          <div className="mt-4 flex items-center gap-4 rounded-[22px] bg-[#f8faf6] p-4">
            <Gauge value={irr.flowRate} max={Math.max(irr.targetFlow * 1.15, 1)} size={116} stroke={10} color={irr.flowing ? '#1d8459' : '#b8c6b8'} track="#e6ede2">
              <span className="num text-[25px] font-extrabold leading-none text-ink">{Math.round(irr.flowRate)}</span>
              <span className="mt-0.5 text-[10px] font-bold text-muted">L / min</span>
            </Gauge>
            <div className="min-w-0 flex-1">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Flow sensor</div>
              <div className="mt-1 text-[13px] font-extrabold leading-snug text-ink">
                {irr.flowing ? `${fmt(irr.flowRate, 0)} L/min through the main line` : irr.pumpOn ? 'Pump is on, but no water moves' : 'No flow. The line is idle.'}
              </div>
              <div className="mt-2 text-[11.5px] font-medium leading-relaxed text-muted">
                Design flow {fmt(irr.targetFlow, 0)} L/min. Last cycle used {cycle ? fmtInt(cycle.liters) : fmtInt(events[0]?.liters || 0)} L.
              </div>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {[
              { label: 'Line pressure', value: `${fmt(irr.pressure, 2)} bar`, hint: irr.flowing ? 'Normal operating range' : 'No line pressure' },
              { label: 'Pump speed', value: `${fmtInt(irr.pumpRpm)} rpm`, hint: irr.pumpOn ? 'Motor energised' : 'Motor at rest' },
              { label: 'Power draw', value: `${fmt(irr.pumpPowerKw, 1)} kW`, hint: irr.pumpOn ? '≈ 1.5 kW rated' : 'Standby' },
              { label: 'Water used today', value: `${fmtInt(irr.waterUsedToday)} L`, hint: 'Resets at midnight' },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-line/70 px-3.5 py-3">
                <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{item.label}</div>
                <div className="num mt-1 text-[16px] font-extrabold text-ink">{item.value}</div>
                <div className="mt-0.5 text-[10.5px] font-medium text-muted">{item.hint}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 rounded-[22px] border border-line/80 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[12.5px] font-extrabold text-ink">
                <Clock className="h-4 w-4 text-forest-600" />
                {cycle ? `Cycle in progress · ${cycle.zoneName}` : 'Current cycle'}
              </div>
              {cycle ? <Pill tone="lime" dot>{Math.round(cycle.progressPercent)}%</Pill> : <Pill tone="gray">Idle</Pill>}
            </div>
            {cycle ? (
              <>
                <div className="mt-3.5">
                  <ProgressBar value={cycle.progressPercent} color="#1d8459" marker={100} className="h-2.5" />
                  <div className="num mt-2 flex justify-between text-[10.5px] font-bold text-muted">
                    <span>Start {fmt(cycle.startMoisture, 1)}%</span>
                    <span className="text-ink">Now {fmt(cycle.currentMoisture, 1)}%</span>
                    <span>Target {fmt(cycle.targetMoisture, 0)}%</span>
                  </div>
                </div>
                <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[#f8faf6] px-2 py-2">
                    <div className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted">Elapsed</div>
                    <div className="num mt-0.5 text-[13px] font-extrabold text-ink">{cycle.elapsedMin} min</div>
                  </div>
                  <div className="rounded-xl bg-[#f8faf6] px-2 py-2">
                    <div className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted">Applied</div>
                    <div className="num mt-0.5 text-[13px] font-extrabold text-ink">{fmtInt(cycle.liters)} L</div>
                  </div>
                  <div className="rounded-xl bg-[#f8faf6] px-2 py-2">
                    <div className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-muted">Trigger</div>
                    <div className="mt-0.5 text-[13px] font-extrabold capitalize text-ink">{cycle.trigger}</div>
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-2 text-[12px] font-medium leading-relaxed text-muted">
                {irr.mode === 'auto'
                  ? `Nothing to irrigate right now. The next cycle starts when a block falls below ${thresholds.start}%.`
                  : 'Switch to Manual, open the valve and start the pump to run a cycle.'}
              </p>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        {/* Schedule */}
        <Card className="p-5 sm:p-6 xl:col-span-2">
          <SectionTitle
            eyebrow="AI irrigation schedule"
            title="Recommended watering windows"
            subtitle="Morning and evening windows reduce evaporation loss. Auto mode executes the plan as moisture crosses the start line."
            action={<Pill tone={ai.summary.rainHold ? 'blue' : 'green'} dot>{ai.summary.rainHold ? 'Rain hold active' : 'Schedule clear'}</Pill>}
          />
          <div className="mt-5 space-y-0">
            {schedule.length === 0 ? (
              <div className="rounded-2xl bg-[#f8faf6] px-4 py-6 text-center text-sm text-muted">The AI is preparing the next schedule…</div>
            ) : (
              schedule.map((slot, index) => {
                const meta = SCHEDULE_STATUS_META[slot.status] || SCHEDULE_STATUS_META.optional
                return (
                  <div key={slot.id} className="relative flex gap-4 pb-5 last:pb-0">
                    {index < schedule.length - 1 ? <span className="absolute left-[43px] top-[46px] h-[calc(100%-34px)] w-px bg-line" /> : null}
                    <div className="w-[86px] flex-none text-right">
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-muted">{slot.dayLabel}</div>
                      <div className="num mt-0.5 text-[17px] font-extrabold leading-none text-ink">{slot.timeLabel}</div>
                    </div>
                    <div className="relative flex w-5 flex-none justify-center pt-1.5">
                      <span className={cx('relative z-10 flex h-3 w-3 items-center justify-center rounded-full ring-4 ring-white', slot.status === 'active' ? 'bg-forest-500' : slot.status === 'skipped' ? 'bg-[#3b82f6]' : 'bg-[#b9c9bd]')}>
                        {slot.status === 'active' ? <span className="absolute h-3 w-3 animate-ping-slow rounded-full bg-forest-500" /> : null}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 rounded-2xl border border-line/80 bg-[#fbfcfa] px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-extrabold text-ink">{slot.label}</span>
                          <span className="text-[11px] font-semibold text-muted">· {slot.zoneName}</span>
                          {slot.crop && slot.zoneId ? <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#5c7066] ring-1 ring-line">{slot.crop}</span> : null}
                        </div>
                        <span className="chip" style={{ background: meta.bg, color: meta.text }}>{meta.label}</span>
                      </div>
                      <p className="mt-1.5 text-[12px] font-medium leading-relaxed text-muted">{slot.reason}</p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold text-[#4c6157]">
                        <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-forest-600" /> {slot.durationMin > 0 ? `${slot.durationMin} simulated minutes` : 'No pump time'}</span>
                        <span className="flex items-center gap-1.5"><Droplets className="h-3.5 w-3.5 text-forest-600" /> {slot.liters > 0 ? `${fmtInt(slot.liters)} L estimated` : '0 L'}</span>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </Card>

        {/* Controller rules */}
        <Card className="flex flex-col p-5 sm:p-6">
          <SectionTitle
            eyebrow="Auto controller"
            title="Rules in force"
            subtitle="These limits drive every automatic decision."
            action={<Button variant="ghost" size="sm" iconRight={ArrowUpRight} onClick={() => navigate('/settings')}>Edit</Button>}
          />
          <div className="mt-3 flex-1">
            {[
              { label: 'Start irrigation below', value: `${thresholds.start}%`, hint: 'Driest zone first' },
              { label: 'Stop at target moisture', value: `${thresholds.target}%`, hint: 'Valve closes, pump off' },
              { label: 'Critical moisture alert', value: `${thresholds.critical}%`, hint: 'Critical alert raised' },
              { label: 'Rain pause (rain skip)', value: settings.rainSkip ? 'Enabled' : 'Disabled', hint: settings.rainSkip ? 'Stops in rain ≥ 0.5 mm/h' : 'Pump can run in rain' },
              { label: 'Low tank warning', value: `${settings.tankLow}%`, hint: `Critical below ${settings.tankCritical}%` },
              { label: 'Safety cycle limit', value: '45 sim min', hint: 'Auto cycle stops at limit' },
            ].map((row, index, all) => (
              <div key={row.label} className={cx('flex items-center justify-between gap-3 py-3.5', index < all.length - 1 && 'border-b border-line/70')}>
                <div>
                  <div className="text-[12.5px] font-bold text-ink">{row.label}</div>
                  <div className="mt-0.5 text-[10.5px] font-medium text-muted">{row.hint}</div>
                </div>
                <span className="num flex-none rounded-xl bg-[#f4f7f2] px-2.5 py-1.5 text-[12.5px] font-extrabold text-forest-800">{row.value}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-forest-50/80 px-3.5 py-3">
            <Sprout className="mt-0.5 h-3.5 w-3.5 flex-none text-forest-600" />
            <p className="text-[11.5px] font-medium leading-relaxed text-[#3f5a4c]">
              {selectedZone.name} is selected for manual control. Current moisture {fmt(selectedZone.sensors.moisture, 1)}%, {activeZone ? `irrigating ${activeZone.name}.` : 'no cycle active.'}
            </p>
          </div>
        </Card>
      </div>

      {/* Events table */}
      <Card className="mt-5 overflow-hidden">
        <div className="p-5 pb-4 sm:p-6 sm:pb-4">
          <SectionTitle
            eyebrow="Activity log"
            title="Recent irrigation events"
            subtitle="Every completed, stopped or interrupted cycle is stored in the SQLite database."
            action={
              <span className="flex items-center gap-2 text-[11.5px] font-semibold text-muted">
                <GaugeIcon className="h-3.5 w-3.5 text-forest-600" />
                {events.length} recent events
              </span>
            }
          />
        </div>
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <thead>
              <tr className="border-y border-line bg-[#fafcf8] text-[10px] font-extrabold uppercase tracking-[0.11em] text-muted">
                <th className="px-6 py-3">Started</th>
                <th className="px-4 py-3">Zone</th>
                <th className="px-4 py-3">Trigger</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Water applied</th>
                <th className="px-4 py-3">Moisture change</th>
                <th className="px-6 py-3 text-right">Outcome</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-muted">No irrigation events yet. Start a manual cycle or let Auto mode run.</td>
                </tr>
              ) : (
                events.map((event) => {
                  const meta = EVENT_STATUS_META[event.status] || EVENT_STATUS_META.stopped
                  const zone = zones.find((z) => z.id === event.zoneId)
                  return (
                    <tr key={event.id} className="border-b border-line/70 text-[12.5px] last:border-b-0 hover:bg-[#fafcf8]">
                      <td className="px-6 py-3.5">
                        <div className="font-extrabold text-ink">{formatDayShort(event.startedAt)}</div>
                        <div className="num mt-0.5 text-[11px] font-semibold text-muted">{formatTime(event.startedAt)}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="flex items-center gap-2 font-bold text-ink">
                          <span className="h-2 w-2 rounded-full" style={{ background: zone?.color || '#1d8459' }} />
                          {event.zoneName}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={cx('chip', event.trigger === 'auto' ? 'bg-forest-50 text-forest-700' : 'bg-[#fff3dc] text-[#9a5b05]')}>
                          {event.trigger === 'auto' ? 'Automatic' : 'Manual'}
                        </span>
                      </td>
                      <td className="num px-4 py-3.5 font-bold text-ink">{event.durationMin} min</td>
                      <td className="num px-4 py-3.5 font-bold text-ink">{fmtInt(event.liters)} L</td>
                      <td className="px-4 py-3.5">
                        <span className="num font-bold text-ink">{fmt(event.startMoisture, 1)}%</span>
                        <span className="mx-1.5 text-muted">→</span>
                        <span className={cx('num font-extrabold', event.endMoisture >= event.startMoisture ? 'text-forest-700' : 'text-[#9a5b05]')}>{fmt(event.endMoisture, 1)}%</span>
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <span className="chip" style={{ background: meta.bg, color: meta.text }}>{meta.label}</span>
                        {event.note ? <div className="mt-1 max-w-[210px] text-right text-[10.5px] font-medium leading-snug text-muted">{event.note}</div> : null}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
