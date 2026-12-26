import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { useHeliot } from './context/HeliotContext.jsx'
import { getApiBase, isNativeApp, needsServerSetup, requestServerSetup } from './lib/api.js'
import ServerSetup from './pages/ServerSetup.jsx'
import Layout from './components/Layout.jsx'
import { Brand } from './components/Brand.jsx'
import Overview from './pages/Overview.jsx'
import Soil from './pages/Soil.jsx'
import Weather from './pages/Weather.jsx'
import Irrigation from './pages/Irrigation.jsx'
import VirtualSensors from './pages/VirtualSensors.jsx'
import AIAdvisor from './pages/AIAdvisor.jsx'
import FarmMap from './pages/FarmMap.jsx'
import Analytics from './pages/Analytics.jsx'
import Alerts from './pages/Alerts.jsx'
import SettingsPage from './pages/Settings.jsx'

function BootScreen({ error }) {
  const { refresh } = useHeliot()
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-forest-950 px-6 text-white">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-28 top-10 h-[420px] w-[420px] rounded-full bg-forest-700/45 blur-3xl" />
        <div className="absolute -bottom-32 right-0 h-[460px] w-[460px] rounded-full bg-[#3b7a4f]/30 blur-3xl" />
        <div className="absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.05]" />
        <div className="absolute left-1/2 top-1/2 h-[720px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/[0.04]" />
      </div>
      <div className="relative w-full max-w-md text-center">
        {/* Brand and status for the boot screen */}
        <div className="mb-8 flex justify-center">
          <div className="rounded-[26px] border border-white/10 bg-white/[0.06] px-6 py-4 backdrop-blur">
            <Brand markSize={44} />
          </div>
        </div>
        <h1 className="display text-[38px] font-semibold leading-tight">The farm is waking up.</h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-emerald-50/65">
          {error
            ? 'The dashboard is trying to reach the simulation core. It will connect automatically when the API is ready.'
            : 'Connecting to the simulation core, loading sensor calibrations and training the AI model.'}
        </p>
        <div className="mx-auto mt-7 flex max-w-xs items-center justify-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.055] px-4 py-3 text-xs font-semibold text-emerald-50/75">
          <RefreshCw className={error ? 'h-4 w-4 text-[#f3a51f]' : 'h-4 w-4 animate-spin text-lime-glow'} />
          {error ? `Waiting for API on ${getApiBase() || 'the server'}` : 'Preparing your farm view…'}
        </div>
        {error ? (
          <div className="mt-5 space-y-3">
            <p className="rounded-xl bg-black/20 px-3 py-2 text-[11px] leading-relaxed text-emerald-50/50">{error}</p>
            <button type="button" onClick={refresh} className="btn btn-lime">
              Try again now
            </button>
            {isNativeApp() ? (
              <button type="button" onClick={requestServerSetup} className="btn btn-ghost !text-emerald-50/70">
                Change server address
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default function App() {
  const { snapshot, error } = useHeliot()
  const [setupOpen, setSetupOpen] = useState(() => needsServerSetup())

  useEffect(() => {
    const open = () => setSetupOpen(true)
    window.addEventListener('heliot:server-setup', open)
    return () => window.removeEventListener('heliot:server-setup', open)
  }, [])

  if (setupOpen) return <ServerSetup />
  if (!snapshot) return <BootScreen error={error} />
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Overview />} />
        <Route path="soil" element={<Soil />} />
        <Route path="weather" element={<Weather />} />
        <Route path="irrigation" element={<Irrigation />} />
        <Route path="sensors" element={<VirtualSensors />} />
        <Route path="ai" element={<AIAdvisor />} />
        <Route path="map" element={<FarmMap />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
