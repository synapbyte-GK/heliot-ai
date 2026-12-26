import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BellRing,
  Clock,
  Database,
  Droplets,
  FileDown,
  Info,
  Leaf,
  RotateCcw,
  Save,
  Server,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Thermometer,
  TriangleAlert,
  Undo2,
  Waves,
} from 'lucide-react'
import { useHeliot } from '../context/HeliotContext.jsx'
import { exportUrl, getApiBase, isNativeApp, requestServerSetup } from '../lib/api.js'
import { Button, Card, Modal, PageHeader, Pill, SectionTitle, Segmented, Switch } from '../components/ui.jsx'
import { cx, fmtInt, formatClock, RANGE_LABELS } from '../lib/utils.js'

const NUMERIC_KEYS = [
  'moistureStart',
  'moistureTarget',
  'moistureCritical',
  'tempHigh',
  'tempLow',
  'phMin',
  'phMax',
  'tankLow',
  'tankCritical',
  'rainHeavy',
  'windHigh',
  'ecHigh',
]

const RANGES = {
  moistureStart: [20, 70],
  moistureTarget: [25, 85],
  moistureCritical: [5, 40],
  tempHigh: [28, 48],
  tempLow: [0, 20],
  phMin: [4, 7],
  phMax: [6, 9],
  tankLow: [10, 60],
  tankCritical: [2, 30],
  rainHeavy: [5, 50],
  windHigh: [15, 70],
  ecHigh: [0.5, 4],
}

const STEPS = {
  moistureStart: 0.5,
  moistureTarget: 0.5,
  moistureCritical: 0.5,
  tempHigh: 0.5,
  tempLow: 0.5,
  phMin: 0.1,
  phMax: 0.1,
  tankLow: 1,
  tankCritical: 1,
  rainHeavy: 0.5,
  windHigh: 1,
  ecHigh: 0.05,
}

const NOTIFICATION_FIELDS = [
  { key: 'lowMoisture', label: 'Low soil moisture', description: 'Alert when a block falls below the start line. Mark it critical below the critical line.' },
  { key: 'highTemp', label: 'High temperature', description: 'Alert when air temperature rises above the high limit.' },
  { key: 'lowTank', label: 'Low water level', description: 'Alert when the buffer tank falls below the low level.' },
  { key: 'heavyRain', label: 'Heavy rainfall', description: 'Alert when the rain gauge reaches the heavy-rain rate.' },
  { key: 'abnormalPh', label: 'Abnormal soil pH', description: 'Alert when a block reads outside the safe pH range.' },
  { key: 'systemFailure', label: 'Irrigation failure', description: 'Alert when the pump runs with zero flow, or a pump fault blocks a dry block.' },
  { key: 'dailyBrief', label: 'Daily field brief', description: 'Show the short morning brief line in the AI advisor.' },
]

const EXPORTS = ['1h', '6h', '24h', '7d']

function makeForm(settings) {
  const form = {
    farmName: settings.farmName || '',
    farmerName: settings.farmerName || '',
    location: settings.location || '',
    rainSkip: Boolean(settings.rainSkip),
    notifications: { ...(settings.notifications || {}) },
  }
  for (const key of NUMERIC_KEYS) {
    const value = settings[key]
    form[key] = value === undefined || value === null ? '' : String(value)
  }
  return form
}

function validateForm(form) {
  const errors = {}
  if (!String(form.farmName).trim()) errors.farmName = 'Enter a farm name.'
  if (!String(form.farmerName).trim()) errors.farmerName = 'Enter the farmer name.'
  if (!String(form.location).trim()) errors.location = 'Enter the location.'
  const nums = {}
  for (const key of NUMERIC_KEYS) {
    const raw = String(form[key] ?? '').trim()
    if (raw === '') {
      errors[key] = 'Enter a value.'
      continue
    }
    const n = Number(raw)
    if (!Number.isFinite(n)) {
      errors[key] = 'Enter a number.'
      continue
    }
    const [low, high] = RANGES[key]
    if (n < low || n > high) {
      errors[key] = `Use a value from ${low} to ${high}.`
      continue
    }
    nums[key] = n
  }
  if (nums.moistureStart !== undefined && nums.moistureTarget !== undefined && nums.moistureTarget < nums.moistureStart + 2) {
    errors.moistureTarget = 'Stop target must be at least 2 points above the start line.'
  }
  if (nums.moistureStart !== undefined && nums.moistureCritical !== undefined && nums.moistureCritical >= nums.moistureStart) {
    errors.moistureCritical = 'Critical level must be below the start line.'
  }
  if (nums.tankLow !== undefined && nums.tankCritical !== undefined && nums.tankCritical >= nums.tankLow) {
    errors.tankCritical = 'Critical level must be below the low warning level.'
  }
  if (nums.phMin !== undefined && nums.phMax !== undefined && nums.phMax <= nums.phMin + 0.5) {
    errors.phMax = 'Maximum pH must be at least 0.5 above minimum pH.'
  }
  if (nums.tempLow !== undefined && nums.tempHigh !== undefined && nums.tempLow >= nums.tempHigh) {
    errors.tempLow = 'Low limit must be below the high limit.'
  }
  return errors
}

function buildPayload(form) {
  const payload = {
    farmName: String(form.farmName).trim(),
    farmerName: String(form.farmerName).trim(),
    location: String(form.location).trim(),
    rainSkip: Boolean(form.rainSkip),
    notifications: Object.fromEntries(Object.entries(form.notifications || {}).map(([key, value]) => [key, Boolean(value)])),
  }
  for (const key of NUMERIC_KEYS) payload[key] = Number(form[key])
  return payload
}

function GroupTitle({ children }) {
  return <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.13em] text-muted">{children}</h3>
}

function TextField({ label, hint, value, error, onChange, placeholder, disabled }) {
  return (
    <div>
      <label className="field-label">{label}</label>
      <input
        type="text"
        className={cx('input', error && '!border-[#e08a7a]')}
        value={value}
        maxLength={80}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={label}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <p className="mt-1.5 text-[11px] font-bold text-[#b42318]">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[11px] font-medium leading-snug text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

function NumberField({ label, hint, unit, value, error, fieldKey, onChange, disabled }) {
  const [min, max] = RANGES[fieldKey]
  return (
    <div>
      <label className="field-label">{label}</label>
      <div className="relative">
        <input
          type="number"
          inputMode="decimal"
          className={cx('input num', unit ? 'pr-16' : '', error && '!border-[#e08a7a]')}
          value={value}
          min={min}
          max={max}
          step={STEPS[fieldKey]}
          disabled={disabled}
          aria-label={label}
          aria-invalid={Boolean(error)}
          onChange={(event) => onChange(event.target.value)}
        />
        {unit ? (
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-muted">{unit}</span>
        ) : null}
      </div>
      {error ? (
        <p className="mt-1.5 text-[11px] font-bold leading-snug text-[#b42318]">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[11px] font-medium leading-snug text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

function InfoRow({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <span className="text-[11.5px] font-semibold text-muted">{label}</span>
      <span className="num text-right text-[11.5px] font-extrabold text-ink">{value}</span>
    </div>
  )
}

export default function SettingsPage() {
  const {
    snapshot,
    pending,
    irrigation,
    sim,
    saveSettings,
    resetDemo,
    toast,
  } = useHeliot()
  const navigate = useNavigate()
  const { settings, irrigation: irr, simulation, farm, catalog, meta, overrides } = snapshot
  const [form, setForm] = useState(() => makeForm(settings))
  const [dirty, setDirtyState] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const dirtyRef = useRef(false)
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const settingsJson = useMemo(() => JSON.stringify(settings), [settings])

  const setDirty = (value) => {
    dirtyRef.current = value
    setDirtyState(value)
  }

  // Keep the form in sync with the server while the user has no unsaved edits.
  useEffect(() => {
    if (!dirtyRef.current) setForm(makeForm(settingsRef.current))
  }, [settingsJson])

  const errors = useMemo(() => validateForm(form), [form])
  const hasErrors = Object.keys(errors).length > 0
  const errorList = Object.values(errors)
  const overrideCount = Object.keys(overrides || {}).length

  const setField = (key, value) => {
    setDirty(true)
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const setNotification = (key, value) => {
    setDirty(true)
    setForm((prev) => ({ ...prev, notifications: { ...prev.notifications, [key]: value } }))
  }

  const discard = () => {
    setForm(makeForm(settings))
    setDirty(false)
    toast('Unsaved edits discarded.', 'info', 'Settings')
  }

  const handleSave = async () => {
    if (hasErrors || !dirty) return
    const data = await saveSettings(buildPayload(form), 'Settings saved. Thresholds, alerts and AUTO irrigation use the new values.')
    if (data?.state?.settings) {
      setForm(makeForm(data.state.settings))
      setDirty(false)
    }
  }

  const handleReset = async () => {
    const data = await resetDemo()
    if (data) {
      setResetOpen(false)
      setForm(makeForm(data.state?.settings || {}))
      setDirty(false)
    }
  }

  const changeMode = (mode) => {
    if (mode === irr.mode) return
    irrigation('set_mode', { mode }, { success: mode === 'auto' ? 'Auto irrigation enabled' : 'Manual mode enabled' })
  }

  const savedNotifications = Object.values(settings.notifications || {}).filter(Boolean).length
  const enabledDraftNotifications = Object.values(form.notifications || {}).filter(Boolean).length
  const notificationCount = NOTIFICATION_FIELDS.length
  const speedOptions = [1, 2, 5, 10].map((value) => ({ value, label: `${value}×` }))
  const modeOptions = [
    { value: 'auto', label: 'Auto', icon: Sparkles },
    { value: 'manual', label: 'Manual', icon: SlidersHorizontal },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="System settings"
        title="Tune the farm to your rules."
        subtitle="Set the farm profile, moisture and climate thresholds, notification rules, irrigation mode and simulation speed. Thresholds drive AUTO irrigation, alerts and AI advice."
        actions={
          <>
            {dirty ? <Pill tone="amber" dot>Unsaved changes</Pill> : <Pill tone="green" dot>Saved</Pill>}
            <Button variant="secondary" icon={Undo2} disabled={!dirty || Boolean(pending.settings)} onClick={discard}>
              Discard
            </Button>
            <Button
              variant="primary"
              icon={Save}
              loading={Boolean(pending.settings)}
              disabled={!dirty || hasErrors}
              onClick={handleSave}
            >
              Save changes
            </Button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Left column: saved settings */}
        <div className="space-y-5 xl:col-span-2">
          {/* Farm profile */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              eyebrow="Farm profile"
              title="Who runs this farm"
              subtitle="This name, owner and place appear across the dashboard, alerts and exports."
              icon={Sprout}
            />
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <TextField
                label="Farm name"
                value={form.farmName}
                error={errors.farmName}
                onChange={(value) => setField('farmName', value)}
                placeholder="Sahyadri Sunrise Farm"
                disabled={Boolean(pending.settings)}
              />
              <TextField
                label="Farmer or owner"
                value={form.farmerName}
                error={errors.farmerName}
                onChange={(value) => setField('farmerName', value)}
                placeholder="Ramesh Patil"
                disabled={Boolean(pending.settings)}
              />
              <TextField
                label="Location"
                value={form.location}
                error={errors.location}
                onChange={(value) => setField('location', value)}
                placeholder="Nashik, Maharashtra, India"
                disabled={Boolean(pending.settings)}
              />
            </div>
            <div className="mt-4 rounded-2xl bg-[#f8faf6] px-4 py-3 text-[11.5px] font-medium leading-relaxed text-muted">
              <span className="font-extrabold text-ink">{form.farmName.trim() || 'Your farm'}</span> · {farm.areaAcres} acres ·{' '}
              {farm.zoneCount || snapshot.soil.zones.length} crop blocks · {form.location.trim() || 'Location not set'}. Map position stays at{' '}
              {farm.lat.toFixed(4)}° N, {farm.lng.toFixed(4)}° E.
            </div>
          </Card>

          {/* Thresholds */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              eyebrow="Thresholds"
              title="Limits for water, climate and soil"
              subtitle="AUTO irrigation and the alert rules read these numbers. The simulation uses them immediately after you save."
              icon={SlidersHorizontal}
              action={<Pill tone="green">12 numeric limits</Pill>}
            />

            {hasErrors && dirty ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#f3c2b4] bg-[#fff6f1] px-3.5 py-3 text-[12px] font-semibold leading-relaxed text-[#8a3d14]">
                <TriangleAlert className="mt-0.5 h-4 w-4 flex-none" />
                <div>
                  <div className="font-extrabold">Fix these before you save:</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {errorList.slice(0, 5).map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            <div className="mt-5 space-y-6">
              <div>
                <div className="flex items-center gap-2">
                  <Droplets className="h-4 w-4 text-forest-600" />
                  <GroupTitle>Soil moisture · AUTO irrigation</GroupTitle>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <NumberField
                    fieldKey="moistureStart"
                    label="Start irrigation below"
                    unit="%"
                    value={form.moistureStart}
                    error={errors.moistureStart}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('moistureStart', value)}
                    hint="AUTO opens a cycle when a block drops under this."
                  />
                  <NumberField
                    fieldKey="moistureTarget"
                    label="Stop irrigation at"
                    unit="%"
                    value={form.moistureTarget}
                    error={errors.moistureTarget}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('moistureTarget', value)}
                    hint="Cycle closes at this level. Must be start + 2 or more."
                  />
                  <NumberField
                    fieldKey="moistureCritical"
                    label="Critical moisture below"
                    unit="%"
                    value={form.moistureCritical}
                    error={errors.moistureCritical}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('moistureCritical', value)}
                    hint="Critical alert fires under this. Must be below start."
                  />
                </div>
                <div className="mt-3 rounded-2xl bg-forest-50/70 px-4 py-2.5 text-[11.5px] font-semibold text-forest-800">
                  Working band: critical under {form.moistureCritical || '—'}% · start at {form.moistureStart || '—'}% · stop at {form.moistureTarget || '—'}%
                </div>
              </div>

              <div className="border-t border-line/70 pt-5">
                <div className="flex items-center gap-2">
                  <Waves className="h-4 w-4 text-[#2563eb]" />
                  <GroupTitle>Buffer tank & rain</GroupTitle>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <NumberField
                    fieldKey="tankLow"
                    label="Low tank warning below"
                    unit="%"
                    value={form.tankLow}
                    error={errors.tankLow}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('tankLow', value)}
                    hint="Warning alert and low-level marker."
                  />
                  <NumberField
                    fieldKey="tankCritical"
                    label="Critical tank below"
                    unit="%"
                    value={form.tankCritical}
                    error={errors.tankCritical}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('tankCritical', value)}
                    hint="Critical alert under this. Must be below low level."
                  />
                  <NumberField
                    fieldKey="rainHeavy"
                    label="Heavy rain from"
                    unit="mm/h"
                    value={form.rainHeavy}
                    error={errors.rainHeavy}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('rainHeavy', value)}
                    hint="Rain alert line. Rain skip uses the rain sensor."
                  />
                </div>
                <div className="mt-4 rounded-2xl border border-line/80 bg-[#fbfcfa] px-4 py-3.5">
                  <Switch
                    checked={Boolean(form.rainSkip)}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('rainSkip', value)}
                    label="Rain skip for AUTO irrigation"
                    description="AUTO cycles hold while the rain sensor detects rain. Manual pump and valve commands still work. Saved with the Save button."
                  />
                </div>
              </div>

              <div className="border-t border-line/70 pt-5">
                <div className="flex items-center gap-2">
                  <Thermometer className="h-4 w-4 text-[#c2410c]" />
                  <GroupTitle>Climate limits</GroupTitle>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <NumberField
                    fieldKey="tempHigh"
                    label="High air temperature above"
                    unit="°C"
                    value={form.tempHigh}
                    error={errors.tempHigh}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('tempHigh', value)}
                    hint="Heat alert above this. Critical at +5°C."
                  />
                  <NumberField
                    fieldKey="tempLow"
                    label="Low air temperature below"
                    unit="°C"
                    value={form.tempLow}
                    error={errors.tempLow}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('tempLow', value)}
                    hint="Cold limit for crop range and advice."
                  />
                  <NumberField
                    fieldKey="windHigh"
                    label="High wind above"
                    unit="km/h"
                    value={form.windHigh}
                    error={errors.windHigh}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('windHigh', value)}
                    hint="Used for spray and field-work warnings."
                  />
                </div>
              </div>

              <div className="border-t border-line/70 pt-5">
                <div className="flex items-center gap-2">
                  <Leaf className="h-4 w-4 text-[#7c3aed]" />
                  <GroupTitle>Soil chemistry</GroupTitle>
                </div>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <NumberField
                    fieldKey="phMin"
                    label="Minimum soil pH"
                    unit="pH"
                    value={form.phMin}
                    error={errors.phMin}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('phMin', value)}
                    hint="Alert below this. Lime advice follows."
                  />
                  <NumberField
                    fieldKey="phMax"
                    label="Maximum soil pH"
                    unit="pH"
                    value={form.phMax}
                    error={errors.phMax}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('phMax', value)}
                    hint="Alert above this. Must be pH min + 0.5 or more."
                  />
                  <NumberField
                    fieldKey="ecHigh"
                    label="Salinity (EC) above"
                    unit="dS/m"
                    value={form.ecHigh}
                    error={errors.ecHigh}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setField('ecHigh', value)}
                    hint="Salinity advice when EC goes above this."
                  />
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Right column: live controls and system */}
        <div className="space-y-5">
          {/* Operations */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              eyebrow="Operations"
              title="Mode & speed"
              subtitle="These controls apply at once. They are separate from the Save button."
              icon={SettingsIcon}
            />

            <div className="mt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <GroupTitle>Irrigation mode</GroupTitle>
                <Pill tone={irr.mode === 'auto' ? 'green' : 'amber'} dot>
                  {irr.mode === 'auto' ? 'AUTO' : 'MANUAL'}
                </Pill>
              </div>
              <Segmented
                ariaLabel="Irrigation mode"
                options={modeOptions}
                value={irr.mode}
                onChange={changeMode}
                disabled={Boolean(pending.irrigation)}
                className="mt-3"
              />
              <p className="mt-2.5 text-[11.5px] font-medium leading-relaxed text-muted">
                {irr.mode === 'auto'
                  ? `Auto mode watches every block and starts the pump when moisture falls below ${settings.moistureStart}% and rain skip allows it.`
                  : 'Manual mode waits for you. Open Smart Irrigation to pick a zone, then open the valve and start the pump.'}
              </p>
              {irr.mode === 'manual' ? (
                <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-[#f1d6a5] bg-[#fffbf3] px-3.5 py-2.5 text-[11.5px] font-semibold leading-relaxed text-[#7a5a12]">
                  <TriangleAlert className="mt-0.5 h-4 w-4 flex-none" />
                  <span>
                    Auto irrigation is paused in Manual mode.{' '}
                    <button type="button" className="font-extrabold underline" onClick={() => navigate('/irrigation')}>
                      Open Smart Irrigation
                    </button>
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="mt-2 text-[11.5px] font-extrabold text-forest-700 hover:underline"
                  onClick={() => navigate('/irrigation')}
                >
                  Open Smart Irrigation →
                </button>
              )}
            </div>

            <div className="mt-5 border-t border-line/70 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <GroupTitle>Simulation speed</GroupTitle>
                <Pill tone={simulation.running ? 'green' : 'amber'} dot>
                  {simulation.running ? 'Running' : 'Paused'}
                </Pill>
              </div>
              <Segmented
                ariaLabel="Simulation speed"
                options={speedOptions}
                value={simulation.speed}
                onChange={(speed) => sim.setSpeed(speed)}
                disabled={Boolean(pending.sim)}
                className="mt-3"
              />
              <p className="mt-2.5 text-[11.5px] font-medium leading-relaxed text-muted">
                One tick is one simulated minute and runs every {simulation.tickIntervalSec} s. At {simulation.speed}× the farm advances{' '}
                {simulation.speed} simulated {simulation.speed === 1 ? 'minute' : 'minutes'} per loop. Tick #{fmtInt(simulation.tick)} · last tick{' '}
                {formatClock(simulation.lastTickAt)}.
              </p>
            </div>
          </Card>

          {/* Notifications */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              eyebrow="Notifications"
              title="Which alerts should fire?"
              subtitle="Rules that are off stop new alerts. Acknowledge and resolve flows stay the same."
              icon={BellRing}
              action={
                <Pill tone={enabledDraftNotifications === notificationCount ? 'green' : 'amber'}>
                  {dirty ? `${enabledDraftNotifications}/${notificationCount}` : `${savedNotifications}/${notificationCount}`} on
                </Pill>
              }
            />
            <div className="mt-5 space-y-4">
              {NOTIFICATION_FIELDS.map((item, index) => (
                <div key={item.key} className={cx(index > 0 && 'border-t border-line/60 pt-4')}>
                  <Switch
                    checked={form.notifications?.[item.key] !== false}
                    disabled={Boolean(pending.settings)}
                    onChange={(value) => setNotification(item.key, value)}
                    label={item.label}
                    description={item.description}
                  />
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#f8faf6] px-3.5 py-3 text-[11.5px] font-medium leading-relaxed text-muted">
              <Info className="mt-0.5 h-4 w-4 flex-none text-forest-600" />
              Notification switches are part of the form. Press Save changes to store them.
            </div>
          </Card>

          {/* Data & demo */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              eyebrow="Data"
              title="History export & demo reset"
              subtitle="Download stored samples as CSV, or return the whole platform to the sample farm."
              icon={Database}
            />
            <div className="mt-4 grid grid-cols-2 gap-2">
              {EXPORTS.map((range) => (
                <a key={range} href={exportUrl(range)} download className="btn btn-secondary btn-sm justify-start">
                  <FileDown className="h-3.5 w-3.5" strokeWidth={2.1} />
                  {RANGE_LABELS[range] || range}
                </a>
              ))}
            </div>
            <div className="mt-4 rounded-2xl border border-[#f3c2b4] bg-[#fff8f5] p-4">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#fee9e5] text-[#b42318]">
                  <RotateCcw className="h-4 w-4" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-extrabold text-ink">Reset demo data</div>
                  <p className="mt-0.5 text-[11.5px] font-medium leading-relaxed text-muted">
                    Deletes stored history, alerts, irrigation events and saved settings, then seeds seven days of fresh sample data and the default farm.
                  </p>
                </div>
              </div>
              <Button variant="danger" size="sm" icon={RotateCcw} className="mt-3 w-full" onClick={() => setResetOpen(true)}>
                Reset demo data…
              </Button>
            </div>
          </Card>

          {/* System info */}
          <Card className="p-5 sm:p-6">
            <SectionTitle eyebrow="System" title="About this install" icon={Server} />
            <div className="mt-3 divide-y divide-line/60">
              <InfoRow label="Engine" value={meta?.engine || 'HELIOT simulation core'} />
              <InfoRow label="Version" value={`v${meta?.version || '1.0.0'}`} />
              <InfoRow label="Simulation" value={`${simulation.status} · ${simulation.speed}× · tick ${fmtInt(simulation.tick)}`} />
              <InfoRow label="Crop blocks / sensors" value={`${meta?.zoneCount ?? snapshot.soil.zones.length} blocks · ${meta?.sensorCount ?? 13} sensor types`} />
              <InfoRow label="Stored history rows" value={fmtInt(meta?.historyRows ?? 0)} />
              <InfoRow label="Manual sensor holds" value={`${overrideCount} active`} />
              <InfoRow label="Weather modes" value={`${catalog?.weatherModes?.length || 7} simulated`} />
              <InfoRow label="Database" value="SQLite · backend/data/heliot.db" />
              <InfoRow label="Irrigation" value={farm.irrigationType || 'Drip'} />
              <InfoRow label="Water source" value={farm.waterSource || 'Farm pond'} />
            </div>
            {isNativeApp() ? (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line bg-[#fbfcfa] px-3.5 py-3">
                <div className="min-w-0">
                  <div className="text-[11.5px] font-extrabold text-ink">Farm server</div>
                  <div className="num truncate text-[11.5px] font-semibold text-muted">{getApiBase() || 'Not set'}</div>
                </div>
                <Button variant="secondary" size="sm" icon={Server} onClick={requestServerSetup}>
                  Change
                </Button>
              </div>
            ) : null}
            <div className="mt-3 flex items-start gap-2 rounded-2xl bg-forest-50/70 px-3.5 py-3 text-[11.5px] font-medium leading-relaxed text-[#3d5c4d]">
              <Clock className="mt-0.5 h-4 w-4 flex-none text-forest-600" />
              All sensors, weather, pump, valve, tank and flow meters are software-simulated. No hardware or external service is used.
            </div>
          </Card>
        </div>
      </div>

      {dirty ? (
        <div className="sticky bottom-4 z-20 mt-5 flex flex-col gap-3 rounded-2xl border border-[#efd8ae] bg-white/95 px-4 py-3.5 shadow-[0_18px_40px_-22px_rgba(8,37,27,0.45)] backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-[12.5px] font-semibold text-[#7a5a12]">
            <TriangleAlert className="mt-0.5 h-4 w-4 flex-none" />
            {hasErrors
              ? 'Some fields need a fix before you can save.'
              : 'You have unsaved changes. Save to apply them to irrigation, alerts and AI advice.'}
          </div>
          <div className="flex flex-none items-center gap-2">
            <Button variant="secondary" size="sm" icon={Undo2} disabled={Boolean(pending.settings)} onClick={discard}>
              Discard
            </Button>
            <Button variant="primary" size="sm" icon={Save} loading={Boolean(pending.settings)} disabled={hasErrors} onClick={handleSave}>
              Save changes
            </Button>
          </div>
        </div>
      ) : null}

      <Modal
        open={resetOpen}
        onClose={() => {
          if (!pending.resetDemo) setResetOpen(false)
        }}
        title="Reset all demo data?"
        subtitle="This cannot be undone. The platform returns to the sample farm."
        icon={TriangleAlert}
        tone="red"
        footer={
          <>
            <Button variant="secondary" disabled={Boolean(pending.resetDemo)} onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" icon={RotateCcw} loading={Boolean(pending.resetDemo)} onClick={handleReset}>
              Reset demo data
            </Button>
          </>
        }
      >
        <ul className="space-y-1.5 pb-3 text-[12.5px] font-medium leading-relaxed text-[#43594f]">
          <li>· Stored history, alerts and irrigation events are deleted and re-seeded with sample data.</li>
          <li>· Settings return to the default farm profile, thresholds and notifications.</li>
          <li>· Manual sensor holds, pump faults and the current cycle are cleared.</li>
          <li>· Simulation keeps its current play/pause state and speed.</li>
        </ul>
      </Modal>
    </div>
  )
}
