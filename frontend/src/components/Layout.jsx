import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  ChartNoAxesCombined,
  CircleCheck,
  CircleX,
  CloudSun,
  Droplets,
  Info,
  LayoutDashboard,
  Map,
  Menu,
  Pause,
  Play,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  X,
} from 'lucide-react'
import { useHeliot } from '../context/HeliotContext.jsx'
import { Brand } from './Brand.jsx'
import { cx, formatDayShort, formatTime } from '../lib/utils.js'
import { WeatherIcon } from '../lib/icons.jsx'

const NAV_SECTIONS = [
  {
    label: 'Monitor',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/soil', label: 'Soil Monitoring', icon: Sprout },
      { to: '/weather', label: 'Weather Monitoring', icon: CloudSun },
      { to: '/irrigation', label: 'Smart Irrigation', icon: Droplets },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/sensors', label: 'Virtual Sensors', icon: SlidersHorizontal },
      { to: '/ai', label: 'AI Recommendations', icon: Sparkles },
      { to: '/map', label: 'Farm Map & GIS', icon: Map },
      { to: '/analytics', label: 'Data & Analytics', icon: ChartNoAxesCombined },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/alerts', label: 'Alerts & Notifications', icon: Bell, badge: 'alerts' },
      { to: '/settings', label: 'System Settings', icon: Settings },
    ],
  },
]

const PAGE_NAMES = {
  '/': 'Overview',
  '/soil': 'Soil Monitoring',
  '/weather': 'Weather Monitoring',
  '/irrigation': 'Smart Irrigation',
  '/sensors': 'Virtual Sensors',
  '/ai': 'AI Recommendations',
  '/map': 'Farm Map & GIS',
  '/analytics': 'Data & Analytics',
  '/alerts': 'Alerts & Notifications',
  '/settings': 'System Settings',
}

function NavItem({ item, onNavigate, alertCount }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cx(
          'group relative flex items-center gap-3 rounded-2xl px-3.5 py-3 text-[13.5px] font-semibold transition-all duration-200',
          isActive
            ? 'bg-white/[0.11] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.07)]'
            : 'text-emerald-50/60 hover:bg-white/[0.055] hover:text-white',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={cx(
              'flex h-8 w-8 flex-none items-center justify-center rounded-xl transition-colors duration-200',
              isActive ? 'bg-lime-glow text-forest-950' : 'bg-white/[0.06] text-emerald-100/70 group-hover:text-white',
            )}
          >
            <Icon className="h-[17px] w-[17px]" strokeWidth={2} />
          </span>
          <span className="flex-1 truncate">{item.label}</span>
          {item.badge === 'alerts' && alertCount > 0 ? (
            <span className="num inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ff9a6c] px-1.5 text-[10.5px] font-extrabold text-[#3b1608]">
              {alertCount}
            </span>
          ) : null}
          {isActive ? <span className="absolute -left-[18px] top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-lime-glow" /> : null}
        </>
      )}
    </NavLink>
  )
}

function SidebarContent({ snapshot, alertCount, onNavigate }) {
  const sim = snapshot.simulation
  const farm = snapshot.farm
  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-forest-950">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-forest-700/40 blur-3xl" />
        <div className="absolute -bottom-28 -left-16 h-72 w-72 rounded-full bg-[#2f6b44]/35 blur-3xl" />
        <svg className="absolute bottom-0 left-0 h-80 w-full opacity-[0.13]" viewBox="0 0 280 320" fill="none" aria-hidden="true">
          <path d="M-20 260C50 220 80 260 140 220C200 180 230 220 310 170" stroke="#b9e769" strokeWidth="1.2" />
          <path d="M-20 285C50 245 80 285 140 245C200 205 230 245 310 195" stroke="#b9e769" strokeWidth="1.2" />
          <path d="M-20 310C50 270 80 310 140 270C200 230 230 270 310 220" stroke="#b9e769" strokeWidth="1.2" />
          <circle cx="60" cy="70" r="46" stroke="#b9e769" strokeWidth="1" />
          <circle cx="60" cy="70" r="66" stroke="#b9e769" strokeWidth="1" />
        </svg>
      </div>

      <div className="relative px-6 pb-5 pt-6">
        <Brand />
      </div>

      <div className="relative px-4">
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.055] px-3.5 py-3">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-100/45">
            <span className="h-1.5 w-1.5 rounded-full bg-lime-glow" />
            Live farm
          </div>
          <div className="mt-1.5 truncate text-[13.5px] font-bold text-white">{farm.name}</div>
          <div className="mt-0.5 truncate text-[11.5px] text-emerald-100/55">
            {farm.areaAcres} acres · {snapshot.soil.zones.length} zones · {farm.location.split(',')[0]}
          </div>
        </div>
      </div>

      <nav className="scroll-thin relative mt-4 flex-1 overflow-y-auto px-4 pb-4">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label} className="mb-4">
            <div className="mb-1.5 px-3.5 text-[9.5px] font-extrabold uppercase tracking-[0.2em] text-emerald-100/35">
              {section.label}
            </div>
            <div className="space-y-1">
              {section.items.map((item) => (
                <NavItem key={item.to} item={item} onNavigate={onNavigate} alertCount={alertCount} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="relative mx-4 mb-4 rounded-2xl border border-white/[0.08] bg-[#071e16]/70 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[12.5px] font-bold text-white">
            <span className="relative flex h-2 w-2">
              {sim.running ? <span className="absolute inline-flex h-full w-full animate-ping-slow rounded-full bg-lime-glow" /> : null}
              <span className={cx('relative inline-flex h-2 w-2 rounded-full', sim.running ? 'bg-lime-glow' : 'bg-[#f3a51f]')} />
            </span>
            Simulation {sim.running ? 'running' : 'paused'}
          </div>
          <span className="num rounded-lg bg-white/[0.07] px-2 py-1 text-[10.5px] font-bold text-emerald-50/75">{sim.speed}×</span>
        </div>
        <div className="mt-2 flex items-center justify-between text-[10.5px] font-medium text-emerald-100/45">
          <span>Tick {sim.tick.toLocaleString('en-IN')}</span>
          <span>1 tick = 1 simulated minute</span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className={cx('h-full rounded-full transition-all duration-500', sim.running ? 'w-[72%] bg-lime-glow' : 'w-[30%] bg-[#f3a51f]')}
          />
        </div>
      </div>
      <div className="relative border-t border-white/[0.06] px-6 py-3.5 text-[10.5px] font-medium text-emerald-100/35">
        HELIOT.AI v1.0 · Software-only simulation
      </div>
    </div>
  )
}

function Toasts() {
  const { toasts, dismissToast } = useHeliot()
  if (!toasts.length) return null
  const icons = { success: CircleCheck, error: CircleX, info: Info }
  const colors = {
    success: { bar: '#2aa36c', icon: 'text-forest-600', bg: 'bg-forest-50' },
    error: { bar: '#dc2626', icon: 'text-red-600', bg: 'bg-red-50' },
    info: { bar: '#3b82f6', icon: 'text-blue-600', bg: 'bg-blue-50' },
  }
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[130] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:bottom-6 sm:right-6">
      {toasts.map((toast) => {
        const Icon = icons[toast.type] || Info
        const tone = colors[toast.type] || colors.info
        return (
          <div
            key={toast.id}
            className="toast pointer-events-auto flex items-start gap-3 overflow-hidden rounded-2xl border border-line bg-white p-3.5 pr-2.5 shadow-[0_22px_50px_-22px_rgba(8,37,27,0.5)]"
            style={{ borderLeft: `4px solid ${tone.bar}` }}
            role="status"
          >
            <span className={cx('flex h-8 w-8 flex-none items-center justify-center rounded-xl', tone.bg, tone.icon)}>
              <Icon className="h-4 w-4" strokeWidth={2.1} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              {toast.title ? <div className="text-[12.5px] font-extrabold text-ink">{toast.title}</div> : null}
              <div className="text-[12.5px] font-medium leading-snug text-[#4c6157]">{toast.message}</div>
            </div>
            <button type="button" onClick={() => dismissToast(toast.id)} className="rounded-lg p-1.5 text-muted hover:bg-[#f1f4ef]" aria-label="Dismiss">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}

export default function Layout() {
  const { snapshot, connected, sim, pending } = useHeliot()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    setDrawerOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname])

  if (!snapshot) return null
  const { simulation, weather, alerts, farm } = snapshot
  const alertCount = alerts.activeCount
  const running = simulation.running
  const initials = (farm.farmerName || 'Farmer')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div className="min-h-screen bg-cream">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[268px] lg:block">
        <SidebarContent snapshot={snapshot} alertCount={alertCount} />
      </aside>

      {/* Mobile drawer */}
      <div className={cx('fixed inset-0 z-50 lg:hidden', drawerOpen ? 'pointer-events-auto' : 'pointer-events-none')} aria-hidden={!drawerOpen}>
        <button
          type="button"
          tabIndex={drawerOpen ? 0 : -1}
          aria-label="Close navigation"
          onClick={() => setDrawerOpen(false)}
          className={cx('absolute inset-0 bg-forest-950/55 backdrop-blur-[2px] transition-opacity duration-300', drawerOpen ? 'opacity-100' : 'opacity-0')}
        />
        <div
          className={cx(
            'absolute inset-y-0 left-0 w-[282px] max-w-[86vw] shadow-2xl transition-transform duration-300 ease-out',
            drawerOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="absolute right-3 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/15"
            aria-label="Close menu"
            tabIndex={drawerOpen ? 0 : -1}
          >
            <X className="h-4 w-4" />
          </button>
          <SidebarContent snapshot={snapshot} alertCount={alertCount} onNavigate={() => setDrawerOpen(false)} />
        </div>
      </div>

      <div className="flex min-h-screen flex-col lg:pl-[268px]">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-line/80 bg-cream/85 backdrop-blur-xl">
          <div className="flex h-[66px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="icon-btn lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>
              <div className="hidden items-center gap-2 rounded-full border border-line bg-white/80 py-1.5 pl-2 pr-3 text-xs font-bold text-ink sm:flex">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-lime-soft text-forest-800">
                  <WeatherIcon condition={weather.condition} className="h-4 w-4" />
                </span>
                <span className="num">{weather.temp.toFixed(1)}°C</span>
                <span className="hidden font-semibold text-muted md:inline">· {weather.condition}</span>
              </div>
              <div className="hidden items-center gap-2 text-xs font-semibold text-muted xl:flex">
                <span className="text-[#c1cdc0]">/</span>
                <span className="truncate">{PAGE_NAMES[location.pathname] || 'Overview'}</span>
                <span className="text-[#c1cdc0]">·</span>
                <span className="num">{formatDayShort(new Date())}</span>
              </div>
              {!connected ? (
                <span className="chip bg-[#fff3dc] text-[#9a5b05]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
                  Reconnecting
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              {/* Simulation controls */}
              <div className="flex items-center gap-1 rounded-2xl border border-line bg-white/85 p-1 shadow-[0_4px_16px_-10px_rgba(8,37,27,0.3)]">
                <button
                  type="button"
                  onClick={() => (running ? sim.pause() : sim.start())}
                  disabled={Boolean(pending.sim)}
                  className={cx(
                    'inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-[11.5px] font-bold transition-colors sm:px-3',
                    running ? 'bg-forest-900 text-white hover:bg-forest-800' : 'bg-lime-glow text-forest-950 hover:bg-[#c8ef7d]',
                  )}
                  title={running ? 'Pause simulation' : 'Start simulation'}
                >
                  {running ? <Pause className="h-3.5 w-3.5" fill="currentColor" /> : <Play className="h-3.5 w-3.5" fill="currentColor" />}
                  <span className="hidden sm:inline">{running ? 'Pause' : 'Start'}</span>
                </button>
                <select
                  value={simulation.speed}
                  onChange={(event) => sim.setSpeed(Number(event.target.value))}
                  disabled={Boolean(pending.sim)}
                  aria-label="Simulation speed"
                  title="Simulation speed"
                  className="h-8 cursor-pointer rounded-xl bg-transparent px-1.5 text-[11.5px] font-extrabold text-forest-900 outline-none hover:bg-[#f1f5ee]"
                >
                  {[1, 2, 5, 10].map((value) => (
                    <option key={value} value={value}>
                      {value}×
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => sim.reset()}
                  disabled={Boolean(pending.sim)}
                  title="Reset simulation"
                  aria-label="Reset simulation"
                  className="flex h-8 w-8 items-center justify-center rounded-xl text-[#53665c] transition-colors hover:bg-[#f1f5ee] hover:text-forest-900"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={2.2} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigate('/alerts')}
                className="icon-btn relative"
                aria-label={`Alerts, ${alertCount} active`}
                title="Alerts and notifications"
              >
                <Bell className="h-4 w-4" />
                {alertCount > 0 ? (
                  <span className={cx('num absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white shadow-sm', alerts.criticalCount > 0 ? 'bg-[#dc2626]' : 'bg-[#e08a12]')}>
                    {alertCount}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="flex items-center gap-2 rounded-2xl border border-line bg-white/85 py-1.5 pl-1.5 pr-1.5 sm:pr-3"
                title="Farm profile and settings"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-forest-900 text-[11px] font-extrabold text-lime-glow">
                  {initials || 'RP'}
                </span>
                <span className="hidden text-left xl:block">
                  <span className="block max-w-[110px] truncate text-[11.5px] font-bold leading-tight text-ink">{farm.farmerName}</span>
                  <span className="block text-[10px] font-semibold leading-tight text-muted">Farm owner</span>
                </span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 pb-8 pt-6 sm:px-6 lg:px-8 lg:pt-7">
          <div key={location.pathname} className="page-enter mx-auto w-full max-w-[1480px]">
            <Outlet />
          </div>
        </main>

        <footer className="mx-auto flex w-full max-w-[1480px] flex-col items-center justify-between gap-1.5 px-4 pb-7 text-[11px] font-medium text-muted sm:flex-row sm:px-6 lg:px-8">
          <span>HELIOT.AI · Smart Farming Solutions</span>
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-forest-400" />
            All sensors, pump, valve and weather are simulated in software · Last sync {formatTime(snapshot.serverTime)}
          </span>
        </footer>
      </div>

      <Toasts />
    </div>
  )
}
