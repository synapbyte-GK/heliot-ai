import { useState } from 'react'
import { ArrowRight, Globe, RefreshCw, Server, TriangleAlert } from 'lucide-react'
import { Brand } from '../components/Brand.jsx'
import { Button } from '../components/ui.jsx'
import { isAndroidApp, isNativeApp, normalizeServerUrl, saveServerUrl, testServer } from '../lib/api.js'

const ANDROID_STEPS = [
  'Start the HELIOT.AI backend on your computer.',
  'Connect the phone and the computer to the same Wi-Fi.',
  'Find the computer address, for example http://192.168.1.10:8010.',
  'Enter that address below and press Connect.',
]

export default function ServerSetup({ onConnected }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(null)
  const android = isAndroidApp()
  const native = isNativeApp()
  const placeholder = android ? 'http://192.168.1.10:8010' : 'http://127.0.0.1:8010'

  const handleConnect = async () => {
    setError('')
    setOk(null)
    setBusy(true)
    try {
      const health = await testServer(value)
      saveServerUrl(normalizeServerUrl(value))
      setOk(health)
      window.setTimeout(() => {
        if (onConnected) onConnected()
        else window.location.reload()
      }, 500)
    } catch (err) {
      setError(err.message || 'Could not connect to that address.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-forest-950 px-5 py-10 text-white">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-28 top-10 h-[420px] w-[420px] rounded-full bg-forest-700/45 blur-3xl" />
        <div className="absolute -bottom-32 right-0 h-[460px] w-[460px] rounded-full bg-[#3b7a4f]/30 blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <div className="rounded-[26px] border border-white/10 bg-white/[0.06] px-6 py-4 backdrop-blur">
            <Brand markSize={44} />
          </div>
        </div>

        <div className="rounded-[26px] border border-white/10 bg-white/[0.055] p-6 backdrop-blur">
          <div className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-emerald-100/50">
            <Server className="h-3.5 w-3.5" />
            App setup
          </div>
          <h1 className="display mt-2 text-[28px] font-semibold leading-tight">Where is your farm server?</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-emerald-50/65">
            The app shows live data from the HELIOT.AI backend. Enter the address of the computer that runs the
            backend. All sensors and weather stay software-simulated.
          </p>

          <label className="mt-5 block text-[12px] font-bold text-emerald-50/80" htmlFor="server-address">
            Server address
          </label>
          <div className="relative mt-1.5">
            <Globe className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-100/45" />
            <input
              id="server-address"
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="input !border-white/15 !bg-white/10 !pl-10 !text-white placeholder:!text-emerald-100/35"
              placeholder={placeholder}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleConnect()
              }}
              disabled={busy}
            />
          </div>

          {error ? (
            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-[#f3c2b4]/30 bg-[#e5734b]/15 px-3.5 py-2.5 text-[12px] font-semibold leading-relaxed text-[#ffd9cc]">
              <TriangleAlert className="mt-0.5 h-4 w-4 flex-none" />
              <span>{error}</span>
            </div>
          ) : null}
          {ok ? (
            <div className="mt-3 rounded-2xl border border-lime-glow/25 bg-lime-glow/10 px-3.5 py-2.5 text-[12px] font-semibold text-lime-soft">
              Connected to {ok.app} v{ok.version}. Loading your farm…
            </div>
          ) : null}

          <Button
            variant="lime"
            icon={busy ? RefreshCw : ArrowRight}
            loading={busy}
            disabled={!value.trim()}
            className="mt-4 w-full"
            onClick={handleConnect}
          >
            {busy ? 'Checking…' : 'Test and connect'}
          </Button>

          {android ? (
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-emerald-100/45">On the phone</div>
              <ul className="mt-2 space-y-1.5 text-[12px] font-medium leading-relaxed text-emerald-50/65">
                {ANDROID_STEPS.map((step) => (
                  <li key={step} className="flex gap-2">
                    <span className="mt-[7px] h-1 w-1 flex-none rounded-full bg-lime-glow" />
                    <span>{step}</span>
                  </li>
                ))}
                <li className="flex gap-2">
                  <span className="mt-[7px] h-1 w-1 flex-none rounded-full bg-lime-glow" />
                  <span>On an emulator, use http://10.0.2.2:8010 to reach your computer.</span>
                </li>
              </ul>
            </div>
          ) : null}
          {!native ? null : (
            <p className="mt-4 text-center text-[11px] font-medium text-emerald-100/40">
              You can change this address later in System Settings.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
