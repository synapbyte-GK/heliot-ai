import { Droplets, Power, RefreshCw, Sprout, Waves } from 'lucide-react'
import { clamp, cx, fmtInt, moistureTone } from '../lib/utils.js'
import { ProgressBar } from './ui.jsx'

function Pipe({ active }) {
  return (
    <div className="relative hidden h-16 items-center justify-center md:flex" aria-hidden="true">
      <svg viewBox="0 0 64 24" className="h-7 w-full overflow-visible">
        <line x1="2" y1="12" x2="56" y2="12" stroke="rgba(255,255,255,0.16)" strokeWidth="5" strokeLinecap="round" />
        <line
          x1="2"
          y1="12"
          x2="56"
          y2="12"
          stroke={active ? '#b9e769' : 'rgba(255,255,255,0.28)'}
          strokeWidth={active ? 3.2 : 1.6}
          strokeLinecap="round"
          className={active ? 'water-line' : ''}
        />
        <path
          d="M51 7 L58 12 L51 17"
          fill="none"
          stroke={active ? '#b9e769' : 'rgba(255,255,255,0.32)'}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {active ? (
        <>
          <span className="bubble absolute left-[12%] top-1 h-1.5 w-1.5 rounded-full bg-[#e4f9b8]" />
          <span className="bubble absolute left-[46%] top-2 h-1.5 w-1.5 rounded-full bg-[#e4f9b8]" style={{ animationDelay: '0.7s' }} />
        </>
      ) : null}
    </div>
  )
}

function Node({ step, icon: Icon, label, children, glow = false, footer }) {
  return (
    <div
      className={cx(
        'relative flex min-h-[140px] flex-col rounded-[20px] border p-3.5 backdrop-blur-sm transition-all duration-300',
        glow
          ? 'border-lime-glow/45 bg-white/[0.11] shadow-[0_0_0_1px_rgba(185,231,105,0.12),0_16px_34px_-24px_rgba(185,231,105,0.5)]'
          : 'border-white/[0.09] bg-white/[0.055]',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.15em] text-emerald-50/55">
          <span className="num flex h-4.5 w-4.5 items-center justify-center rounded-md bg-white/10 text-[9px] text-emerald-50/75">{step}</span>
          {label}
        </span>
        <span className={cx('h-1.5 w-1.5 rounded-full', glow ? 'animate-pulse-soft bg-lime-glow' : 'bg-white/25')} />
      </div>
      <div className="mt-2.5 flex flex-1 flex-col justify-center">{children}</div>
      {footer ? <div className="mt-2 text-[10.5px] font-semibold text-emerald-50/50">{footer}</div> : null}
    </div>
  )
}

export default function IrrigationScene({ snapshot, compact = false }) {
  const { irrigation: irr, soil, settings } = snapshot
  const zones = soil.zones
  const activeZone = zones.find((z) => z.id === irr.activeZoneId) || null
  const selectedZone = activeZone || zones.find((z) => z.id === irr.selectedZoneId) || zones[0]
  const tankPct = clamp(irr.tankPercent, 0, 100)
  const low = settings.tankLow
  const critical = settings.tankCritical
  const tankColor = tankPct < critical ? 'from-[#ff8f73] to-[#e0523c]' : tankPct < low ? 'from-[#ffd37a] to-[#f3a51f]' : 'from-[#b9e769] to-[#52c28a]'
  const flowing = irr.flowing
  const pumpOn = irr.pumpOn
  const valveOpen = irr.valveOpen
  const cycle = irr.currentCycle
  const tone = moistureTone(selectedZone.sensors.moisture, soil.thresholds)
  const liveLabel = flowing ? 'LIVE FLOW' : pumpOn ? 'PUMP ON · NO FLOW' : 'SYSTEM IDLE'

  return (
    <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#092b1f] via-[#0e4230] to-[#16593f] p-4 text-white shadow-[0_22px_50px_-28px_rgba(8,37,27,0.65)] sm:p-5">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[#5ecb8e]/20 blur-3xl" />
        <div className="absolute -bottom-28 left-1/4 h-64 w-64 rounded-full bg-lime-glow/10 blur-3xl" />
        <svg className="absolute right-4 top-4 h-28 w-28 opacity-[0.08]" viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <circle cx="50" cy="50" r="30" stroke="#fff" strokeWidth="1" />
          <circle cx="50" cy="50" r="44" stroke="#fff" strokeWidth="1" />
        </svg>
      </div>

      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={cx(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em]',
              flowing ? 'bg-lime-glow text-forest-950' : pumpOn ? 'bg-[#fee2c8] text-[#8a3d14]' : 'bg-white/10 text-emerald-50/70',
            )}
          >
            <span className={cx('h-1.5 w-1.5 rounded-full', flowing ? 'animate-pulse-soft bg-forest-950' : 'bg-current')} />
            {liveLabel}
          </span>
          <span className="hidden text-[11.5px] font-semibold text-emerald-50/60 sm:inline">{irr.status}</span>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-50/65">
          {irr.mode === 'auto' ? 'Auto controller' : 'Manual control'}
        </span>
      </div>

      <div className="relative grid grid-cols-2 items-stretch gap-3 md:grid-cols-[1fr_42px_1fr_42px_1fr_42px_1.12fr] md:gap-0">
        <Node step="1" icon={Waves} label="Buffer tank" glow={pumpOn} footer={`${fmtInt(irr.tankLevel)} L of ${fmtInt(irr.tankCapacity)} L`}>
          <div className="flex items-end gap-3">
            {/* Glass tank */}
            <div className="relative h-[66px] w-[46px] flex-none overflow-hidden rounded-b-[12px] rounded-t-[8px] border-2 border-white/30 bg-white/[0.05]">
              <div
                className={cx('absolute inset-x-0 bottom-0 bg-gradient-to-t transition-[height] duration-700 ease-out', tankColor)}
                style={{ height: `${Math.max(7, tankPct)}%` }}
              >
                <div className="absolute -top-1 left-0 right-0 h-2 rounded-[50%] bg-white/25" />
                {flowing ? (
                  <>
                    <span className="bubble absolute bottom-1 left-2 h-1.5 w-1.5 rounded-full bg-white/70" />
                    <span className="bubble absolute bottom-0 left-5 h-1 w-1 rounded-full bg-white/60" style={{ animationDelay: '0.8s' }} />
                    <span className="bubble absolute bottom-1 left-8 h-1.5 w-1.5 rounded-full bg-white/70" style={{ animationDelay: '1.4s' }} />
                  </>
                ) : null}
              </div>
              <div className="absolute inset-x-0 top-[22%] h-px bg-white/15" />
              <div className="absolute inset-x-0 top-[48%] h-px bg-white/15" />
              <div className="absolute inset-x-0 top-[74%] h-px bg-white/15" />
            </div>
            <div>
              <div className="num text-[28px] font-extrabold leading-none tracking-tight">{Math.round(irr.tankPercent)}%</div>
              <div className="mt-1 text-[11px] font-semibold text-emerald-50/55">Full</div>
              <div className="mt-1.5 flex items-center gap-1 text-[10.5px] font-semibold text-emerald-50/70">
                <Droplets className="h-3 w-3 text-[#8fe5c0]" />
                Reserve {fmtInt(irr.reserveLevel)} L
              </div>
            </div>
          </div>
        </Node>

        <Pipe active={flowing} />

        <Node step="2" icon={Power} label="Pump motor" glow={pumpOn} footer={`${fmtInt(irr.pumpRpm)} rpm · ${irr.pumpPowerKw.toFixed(1)} kW`}>
          <div className="flex items-center gap-3">
            <div className="relative flex h-[58px] w-[58px] flex-none items-center justify-center">
              {pumpOn ? (
                <>
                  <span className="absolute inset-0 rounded-full border border-lime-glow/30 animate-ripple" />
                  <svg className="absolute inset-0 h-full w-full animate-fan" viewBox="0 0 64 64" aria-hidden="true">
                    <circle cx="32" cy="32" r="27" fill="rgba(185,231,105,0.08)" stroke="rgba(185,231,105,0.35)" strokeWidth="1.2" strokeDasharray="5 6" />
                    <g fill="#b9e769" opacity="0.9">
                      <ellipse cx="32" cy="17" rx="4.2" ry="8.5" />
                      <ellipse cx="32" cy="17" rx="4.2" ry="8.5" transform="rotate(120 32 32)" />
                      <ellipse cx="32" cy="17" rx="4.2" ry="8.5" transform="rotate(240 32 32)" />
                    </g>
                  </svg>
                </>
              ) : (
                <span className="absolute inset-0 rounded-full border border-white/15 bg-white/[0.05]" />
              )}
              <span className={cx('relative flex h-8 w-8 items-center justify-center rounded-full', pumpOn ? 'bg-lime-glow text-forest-950 shadow-[0_0_22px_-4px_rgba(185,231,105,0.8)]' : 'bg-white/10 text-emerald-50/60')}>
                <Power className="h-4 w-4" strokeWidth={2.4} />
              </span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className={cx('h-2 w-2 rounded-full', pumpOn ? 'bg-lime-glow' : 'bg-white/30')} />
                <span className="text-[19px] font-extrabold leading-none">{pumpOn ? 'ON' : 'OFF'}</span>
              </div>
              <div className="mt-1.5 text-[11px] font-semibold text-emerald-50/55">{flowing ? 'Delivering water' : pumpOn ? 'No flow detected' : 'Motor on standby'}</div>
            </div>
          </div>
        </Node>

        <Pipe active={flowing} />

        <Node step="3" icon={RefreshCw} label="Solenoid valve" glow={valveOpen} footer={valveOpen ? 'Line pressurised' : 'Line isolated'}>
          <div className="flex items-center gap-3">
            <div className={cx('relative flex h-[52px] w-[52px] flex-none items-center justify-center rounded-2xl border transition-all duration-300', valveOpen ? 'border-lime-glow/40 bg-lime-glow/15 text-lime-glow' : 'border-white/15 bg-white/[0.05] text-emerald-50/55')}>
              <RefreshCw className={cx('h-6 w-6 transition-transform duration-500', valveOpen ? 'rotate-90' : 'rotate-0')} strokeWidth={2.1} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className={cx('h-2 w-2 rounded-full', valveOpen ? 'bg-lime-glow' : 'bg-white/30')} />
                <span className="text-[19px] font-extrabold leading-none">{valveOpen ? 'OPEN' : 'CLOSED'}</span>
              </div>
              <div className="mt-1.5 text-[11px] font-semibold text-emerald-50/55">{valveOpen ? 'Flow path ready' : 'No flow path'}</div>
            </div>
          </div>
        </Node>

        <Pipe active={flowing} />

        <Node step="4" icon={Sprout} label="Field zone" glow={flowing} footer={cycle ? `${cycle.elapsedMin} sim min elapsed` : activeZone ? activeZone.crop : 'Auto selects the driest zone'}>
          <div className="flex items-center gap-3">
            <div className="relative flex h-[58px] w-[58px] flex-none items-center justify-center rounded-2xl border border-white/12 bg-white/[0.06]">
              {flowing ? (
                <>
                  <span className="absolute bottom-1 left-1/2 h-3 w-8 -translate-x-1/2 rounded-[50%] bg-[#6fd3a0]/35 blur-[2px]" />
                  <span className="absolute bottom-3 left-5 h-2 w-2 rounded-full bg-[#8fe5c0]/80 drop" />
                  <span className="absolute bottom-3 right-5 h-1.5 w-1.5 rounded-full bg-[#8fe5c0]/70 drop" style={{ animationDelay: '0.5s' }} />
                </>
              ) : null}
              <Sprout className={cx('relative h-7 w-7', flowing ? 'animate-sway text-lime-glow' : valveOpen ? 'text-[#8fe5c0]' : 'text-emerald-50/45')} strokeWidth={1.9} />
            </div>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-extrabold leading-tight">{selectedZone.name}</div>
              <div className="mt-0.5 truncate text-[11px] font-semibold text-emerald-50/55">
                {selectedZone.crop} · {selectedZone.area} ac
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="num text-[15px] font-extrabold" style={{ color: '#e6f7d4' }}>
                  {selectedZone.sensors.moisture.toFixed(1)}%
                </span>
                <span className="text-[10px] font-semibold text-emerald-50/45">→ {irr.targetMoisture}%</span>
              </div>
            </div>
          </div>
          <div className="mt-2.5">
            <ProgressBar
              value={selectedZone.sensors.moisture}
              color="#b9e769"
              track="rgba(255,255,255,0.12)"
              marker={irr.targetMoisture}
            />
          </div>
        </Node>
      </div>

      {!compact ? (
        <div className="relative mt-4 flex flex-col gap-2 rounded-2xl border border-white/[0.08] bg-black/10 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-7 w-7 flex-none items-center justify-center rounded-xl bg-white/10 text-lime-glow">
              <Droplets className="h-3.5 w-3.5" />
            </span>
            <div>
              <div className="text-[12px] font-bold text-white">{irr.status}</div>
              <div className="mt-0.5 text-[11px] leading-relaxed text-emerald-50/55">
                {cycle
                  ? `${cycle.zoneName} at ${cycle.currentMoisture}% · target ${cycle.targetMoisture}% · ${fmtInt(cycle.liters)} L applied this cycle`
                  : irr.mode === 'auto'
                    ? `Auto starts below ${irr.startThreshold}% and stops at ${irr.targetMoisture}%. ${irr.rainSkip ? 'Rain sensor pauses the pump.' : 'Rain pause is off.'}`
                    : 'Manual mode: you control the valve and pump. Interlocks protect the pump.'}
              </div>
            </div>
          </div>
          <div className="flex flex-none items-center gap-4 sm:pl-4">
            <div>
              <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-emerald-50/40">Flow</div>
              <div className="num mt-0.5 text-[17px] font-extrabold text-lime-glow">
                {irr.flowRate.toFixed(0)} <span className="text-[10px] font-semibold text-emerald-50/50">L/min</span>
              </div>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <div>
              <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-emerald-50/40">Pressure</div>
              <div className="num mt-0.5 text-[17px] font-extrabold text-white">
                {irr.pressure.toFixed(2)} <span className="text-[10px] font-semibold text-emerald-50/50">bar</span>
              </div>
            </div>
            <div className="hidden h-8 w-px bg-white/10 sm:block" />
            <div className="hidden sm:block">
              <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-emerald-50/40">Zone</div>
              <div className="mt-1 text-[12px] font-bold" style={{ color: tone.hex === '#1d8459' ? '#b9e769' : tone.hex }}>
                {selectedZone.statusLabel}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
