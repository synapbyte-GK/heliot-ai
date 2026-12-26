import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  CheckCircle2,
  Clock,
  CloudRain,
  Droplets,
  FlaskConical,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useHeliot } from '../context/HeliotContext.jsx'
import { Button, Card, EmptyState, PageHeader, Pill, ProgressBar, SectionTitle, Segmented } from '../components/ui.jsx'
import { CategoryIcon } from '../lib/icons.jsx'
import { ChartTooltip } from '../components/charts.jsx'
import {
  CATEGORY_META,
  PRIORITY_META,
  SCHEDULE_STATUS_META,
  cx,
  fmt,
  fmtInt,
  formatDate,
  formatTime,
  timeAgo,
} from '../lib/utils.js'

const FILTERS = [
  { value: 'All', label: 'All' },
  { value: 'Irrigation', label: 'Irrigation' },
  { value: 'Crop Care', label: 'Crop care' },
  { value: 'Nutrient', label: 'Nutrient' },
  { value: 'Weather', label: 'Weather' },
  { value: 'Alert', label: 'Anomaly' },
]

const ZONE_STATUS_TONE = {
  Critical: 'red',
  'Needs water': 'amber',
  'Below target': 'lime',
  Stable: 'green',
}

function RecommendationCard({ rec, featured = false }) {
  const meta = CATEGORY_META[rec.category] || CATEGORY_META.Irrigation
  const priority = PRIORITY_META[rec.priority] || PRIORITY_META.low
  const Icon = CategoryIcon
  return (
    <Card
      className={cx(
        'relative overflow-hidden p-5 transition-shadow',
        rec.priority === 'high' ? 'border-[#f3d6ca]' : '',
        featured && 'ring-1 ring-[#cfe4c5]',
      )}
    >
      {rec.priority === 'high' ? (
        <span className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[#f08a68] to-[#e0523c]" />
      ) : null}
      <div className="flex items-start gap-3.5">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl" style={{ background: meta.bg, color: meta.color }}>
          <Icon category={rec.category} className="h-5 w-5" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip" style={{ background: priority.bg, color: priority.text }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: priority.dot }} />
                {priority.label}
              </span>
              <span className="text-[11px] font-extrabold uppercase tracking-[0.09em]" style={{ color: meta.color }}>{rec.category}</span>
            </div>
            <span className="flex items-center gap-1.5 text-[10.5px] font-bold text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-forest-500" />
              {rec.confidence}% confidence
            </span>
          </div>
          <h3 className="mt-2.5 text-[16px] font-extrabold leading-snug tracking-tight text-ink">{rec.title}</h3>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#4c6157]">{rec.detail}</p>
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-[#f7faf4] px-3.5 py-3 ring-1 ring-[#e9f0e3]">
            <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-lg bg-forest-700 text-lime-glow">
              <CheckCircle2 className="h-3 w-3" strokeWidth={2.4} />
            </span>
            <p className="text-[12px] font-semibold leading-relaxed text-[#2f4638]">
              <span className="font-extrabold text-forest-800">Do this: </span>
              {rec.action}
            </p>
          </div>
        </div>
      </div>
    </Card>
  )
}

export default function AIAdvisor() {
  const { snapshot } = useHeliot()
  const navigate = useNavigate()
  const { ai, soil, irrigation: irr } = snapshot
  const [filter, setFilter] = useState('All')
  const summary = ai.summary || {}
  const recs = ai.recommendations || []
  const schedule = ai.schedule || []
  const anomalies = ai.anomalies || []
  const model = ai.model || {}
  const features = model.features || []
  const zones = soil.zones
  const generatedLabel = ai.generatedAt ? `${formatTime(ai.generatedAt)} · ${timeAgo(ai.generatedAt)}` : 'Live'

  const counts = useMemo(() => {
    const base = { All: recs.length }
    for (const rec of recs) base[rec.category] = (base[rec.category] || 0) + 1
    return base
  }, [recs])

  const filtered = filter === 'All' ? recs : recs.filter((rec) => rec.category === filter)
  const featureData = useMemo(
    () => [...features].sort((a, b) => a.importance - b.importance),
    [features],
  )
  const maxNeed = Math.max(...(summary.perZone || []).map((z) => z.liters), 1)
  const perZone = summary.perZone || []

  const filterOptions = FILTERS.map((item) => ({
    value: item.value,
    label: `${item.label}${counts[item.value] ? ` (${counts[item.value]})` : ''}`,
  }))

  return (
    <div>
      <PageHeader
        eyebrow="FieldSense AI"
        title="Decisions that explain themselves."
        subtitle="A local Random Forest model predicts water demand, an Isolation Forest flags odd sensor patterns, and an agronomic rule engine turns both into clear actions for your farm."
        actions={
          <>
            <Pill tone="lime" dot>Model R² {fmt(model.r2 ?? 0, 3)}</Pill>
            <Button variant="secondary" icon={SlidersHorizontal} onClick={() => navigate('/sensors')}>
              Test a scenario
            </Button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        {/* AI brief */}
        <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#08251b] via-[#0d3d2c] to-[#16593f] p-6 text-white shadow-[0_24px_55px_-30px_rgba(8,37,27,0.7)] sm:p-7 xl:col-span-2">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-lime-glow/15 blur-3xl" />
            <div className="absolute bottom-0 left-1/3 h-52 w-52 rounded-full bg-[#62d49c]/10 blur-3xl" />
            <svg className="absolute right-5 top-5 h-44 w-44 opacity-[0.08]" viewBox="0 0 180 180" fill="none" aria-hidden="true">
              <circle cx="90" cy="90" r="52" stroke="#fff" strokeWidth="1.2" />
              <circle cx="90" cy="90" r="74" stroke="#fff" strokeWidth="1.2" strokeDasharray="3 7" />
              <circle cx="90" cy="90" r="86" stroke="#fff" strokeWidth="1" />
              <path d="M14 120C54 96 104 132 168 88" stroke="#fff" strokeWidth="1.2" />
            </svg>
          </div>

          <div className="relative flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.13em] text-lime-glow/90">
                <Sparkles className="h-3 w-3" />
                AI field brief
              </span>
              <span className="text-[10.5px] font-semibold text-emerald-50/45">Updated {generatedLabel}</span>
            </div>
            <span className="rounded-full border border-lime-glow/25 bg-lime-glow/10 px-2.5 py-1 text-[10.5px] font-extrabold text-lime-glow">
              {summary.confidence}% confidence
            </span>
          </div>

          <h2 className="display relative mt-4 max-w-2xl text-[30px] font-semibold leading-[1.12] sm:text-[36px]">{summary.headline}</h2>
          <p className="relative mt-3 max-w-2xl text-[13px] leading-relaxed text-emerald-50/70">
            {summary.rainHold
              ? `Rain is expected to supply most of the demand in the next 24 hours. Keeping the pump off could save about ${fmtInt(summary.expectedSavingsLiters)} L (${fmtInt(summary.totalNeedLiters)} L estimated demand).`
              : `The model estimates ${fmtInt(summary.totalNeedLiters)} L of crop water demand across ${zones.length} blocks over the next 24 hours. The buffer tank currently covers ${summary.tankCoversPercent}% of that demand, so up to ${summary.tankFillsNeeded} refill${summary.tankFillsNeeded === 1 ? '' : 's'} may be needed.`}
          </p>

          <div className="relative mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { icon: Droplets, label: '24 h water demand', value: `${fmtInt(summary.totalNeedLiters)} L`, hint: `${summary.perZone?.length || 0} crop blocks` },
              { icon: sparkIcon(summary.rainHold), label: summary.rainHold ? 'Rain hold' : 'Tank coverage', value: summary.rainHold ? 'Active' : `${summary.tankCoversPercent}%`, hint: summary.rainHold ? `${fmt(summary.forecastRainMM, 1)} mm expected` : `${summary.tankFillsNeeded} refill${summary.tankFillsNeeded === 1 ? '' : 's'} needed` },
              { icon: ShieldCheck, label: 'Model confidence', value: `${summary.confidence}%`, hint: `R² ${fmt(model.r2 ?? 0, 3)} on hold-out` },
              { icon: Activity, label: 'Anomaly check', value: anomalies.length === 0 ? 'All clear' : `${anomalies.length} flagged`, hint: anomalies.length === 0 ? `${model.trainingSamples ? '2,400' : '2,400'} training rows` : 'Review sensor readings' },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-white/[0.09] bg-white/[0.065] px-3.5 py-3 backdrop-blur-sm">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-emerald-50/50">
                  <item.icon className="h-3 w-3 text-lime-glow" />
                  {item.label}
                </div>
                <div className="num mt-1.5 text-[18px] font-extrabold leading-none text-white">{item.value}</div>
                <div className="mt-1 text-[10px] font-medium text-emerald-50/45">{item.hint}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Per-zone demand */}
        <Card className="flex flex-col p-5 sm:p-6">
          <SectionTitle
            eyebrow="Water demand forecast"
            title="Next 24 hours by block"
            subtitle="Predicted litres, with the model's uncertainty range."
          />
          <div className="mt-4 flex-1 space-y-3.5">
            {perZone.map((zone) => {
              const z = zones.find((item) => item.id === zone.zoneId)
              const meta = CATEGORY_META.Irrigation
              return (
                <div key={zone.zoneId}>
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 flex-none rounded-full" style={{ background: z?.color || '#1d8459' }} />
                        <span className="truncate text-[12.5px] font-extrabold text-ink">{zone.zoneName}</span>
                        <Pill tone={ZONE_STATUS_TONE[zone.status] || 'green'}>{zone.status}</Pill>
                      </div>
                      <div className="mt-0.5 pl-4 text-[10.5px] font-medium text-muted">{zone.crop} · moisture {fmt(zone.moisture, 1)}%</div>
                    </div>
                    <div className="flex-none text-right">
                      <div className="num text-[16px] font-extrabold leading-none text-ink">{fmtInt(zone.liters)} L</div>
                      <div className="num mt-0.5 text-[10px] font-semibold text-muted">{fmtInt(zone.low)}–{fmtInt(zone.high)} L</div>
                    </div>
                  </div>
                  <ProgressBar value={(zone.liters / maxNeed) * 100} color={z?.color || meta.color} className="mt-2 h-2" track="#eef2eb" />
                </div>
              )
            })}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-line/70 pt-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.11em] text-muted">Total forecast</div>
              <div className="num mt-0.5 text-[19px] font-extrabold text-ink">{fmtInt(summary.totalNeedLiters)} L</div>
            </div>
            <div className="flex items-center gap-1.5 rounded-full bg-[#f4f8f2] px-2.5 py-1.5 text-[10.5px] font-bold text-[#4c6157]">
              <TrendingUp className="h-3.5 w-3.5 text-forest-600" />
              {fmt(summary.forecastRainMM, 1)} mm rain expected
            </div>
          </div>
        </Card>
      </div>

      {/* Recommendations + side column */}
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <div className="mb-3.5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="eyebrow mb-1.5">Action list</div>
              <h2 className="text-[22px] font-extrabold tracking-tight text-ink">Smart recommendations</h2>
              <p className="mt-1 text-[13px] text-muted">Ranked by urgency. Each one shows the reason and the next step.</p>
            </div>
            <span className="hidden text-[11.5px] font-semibold text-muted sm:block">{recs.length} insights generated this tick</span>
          </div>
          <div className="scroll-thin -mx-1 mb-4 overflow-x-auto px-1 pb-1">
            <Segmented ariaLabel="Recommendation category" options={filterOptions} value={filter} onChange={setFilter} size="sm" />
          </div>
          <div className="space-y-3.5">
            {filtered.length === 0 ? (
              <Card className="p-4">
                <EmptyState
                  icon={CategoryIcon}
                  title={filter === 'Alert' ? 'No sensor anomalies right now' : `No ${filter.toLowerCase()} advice right now`}
                  message={
                    filter === 'Alert'
                      ? 'Every sensor reading sits inside its expected range and normal farm pattern. Try a manual sensor override to test anomaly detection.'
                      : 'The AI has no advice in this category for the current field conditions. Pick another category or wait for the next update.'
                  }
                />
              </Card>
            ) : (
              filtered.map((rec, index) => <RecommendationCard key={rec.id} rec={rec} featured={filter === 'All' && index === 0} />)
            )}
          </div>
        </div>

        <div className="space-y-5">
          {/* Schedule */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              eyebrow="Plan"
              title="Irrigation schedule"
              subtitle="Next two watering windows, chosen for low evaporation."
              action={<Pill tone={summary.rainHold ? 'blue' : 'green'} dot>{summary.rainHold ? 'Rain hold' : 'On track'}</Pill>}
            />
            <div className="mt-4 space-y-2.5">
              {schedule.length === 0 ? (
                <p className="rounded-2xl bg-[#f8faf6] px-4 py-5 text-center text-[12.5px] text-muted">Preparing the next schedule…</p>
              ) : (
                schedule.map((slot) => {
                  const meta = SCHEDULE_STATUS_META[slot.status] || SCHEDULE_STATUS_META.optional
                  return (
                    <div key={slot.id} className="rounded-2xl border border-line/80 bg-[#fbfcfa] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={cx('flex h-8 w-8 flex-none items-center justify-center rounded-xl text-[10px] font-extrabold', slot.status === 'active' ? 'bg-forest-700 text-lime-glow' : 'bg-white text-forest-700 ring-1 ring-line/70')}>
                            {slot.timeLabel === 'Now' ? <Droplets className="h-3.5 w-3.5" /> : slot.dayLabel === 'Today' ? 'T' : 'M'}
                          </span>
                          <div>
                            <div className="text-[12.5px] font-extrabold leading-tight text-ink">{slot.timeLabel} · {slot.zoneName}</div>
                            <div className="mt-0.5 text-[10.5px] font-semibold text-muted">{slot.dayLabel} · {slot.label}</div>
                          </div>
                        </div>
                        <span className="chip" style={{ background: meta.bg, color: meta.text }}>{meta.label}</span>
                      </div>
                      <p className="mt-2 text-[11.5px] font-medium leading-relaxed text-muted">{slot.reason}</p>
                      <div className="mt-2 flex items-center gap-4 text-[10.5px] font-bold text-[#4c6157]">
                        <span className="flex items-center gap-1"><Clock className="h-3 w-3 text-forest-600" /> {slot.durationMin > 0 ? `${slot.durationMin} sim min` : 'No pump time'}</span>
                        <span className="flex items-center gap-1"><Droplets className="h-3 w-3 text-forest-600" /> {slot.liters > 0 ? `${fmtInt(slot.liters)} L` : '0 L'}</span>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
            <Button variant="secondary" size="sm" iconRight={ArrowUpRight} onClick={() => navigate('/irrigation')} className="mt-4 w-full">
              Open irrigation control
            </Button>
          </Card>

          {/* Anomalies */}
          <Card className="p-5 sm:p-6">
            <SectionTitle
              eyebrow="Sensor health"
              title="Anomaly check"
              subtitle="Isolation Forest plus physical range rules on every tick."
              action={<Pill tone={anomalies.length === 0 ? 'green' : 'red'} dot>{anomalies.length === 0 ? 'All clear' : `${anomalies.length} flagged`}</Pill>}
            />
            {anomalies.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#cfe3d5] bg-[#f6fbf7] px-4 py-5 text-center">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-forest-600 shadow-sm">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div className="mt-2.5 text-[13px] font-extrabold text-ink">All 13 virtual sensors look normal</div>
                <p className="mx-auto mt-1 max-w-[250px] text-[11.5px] font-medium leading-relaxed text-muted">
                  No reading is outside its physical range or far from the usual farm pattern.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                {anomalies.map((anomaly) => (
                  <div key={anomaly.id} className="rounded-2xl border border-[#f3d6ca] bg-[#fff8f5] p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <TriangleAlert className="h-4 w-4 flex-none text-[#c2410c]" />
                        <span className="text-[12.5px] font-extrabold text-ink">{anomaly.label}{anomaly.zoneName ? ` · ${anomaly.zoneName}` : ''}</span>
                      </div>
                      <span className="chip bg-white text-[9.5px] text-[#9a4a2a]">{anomaly.method === 'range' ? 'Range rule' : 'Isolation Forest'}</span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] font-medium leading-relaxed text-[#6d4637]">{anomaly.message}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-semibold text-muted">
                      <span>Value <span className="num font-extrabold text-ink">{anomaly.unit === 'lux' ? fmtInt(anomaly.value) : fmt(anomaly.value, 2)} {anomaly.unit}</span></span>
                      <span>Expected <span className="font-bold text-ink">{anomaly.expected}</span></span>
                      {anomaly.zScore !== null && anomaly.zScore !== undefined ? <span>z-score <span className="num font-extrabold text-ink">{fmt(anomaly.zScore, 1)}</span></span> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-3 text-[10.5px] font-medium leading-relaxed text-muted">
              Anomaly flags check the reading itself. Agronomic limits for moisture, pH, EC and nutrients are handled separately in the recommendations.
            </p>
          </Card>
        </div>
      </div>

      {/* Model explainability */}
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="p-5 sm:p-6 xl:col-span-2">
          <SectionTitle
            eyebrow="Explainable AI"
            title="What drives the water-demand forecast"
            subtitle="Feature importance from the Random Forest. Longer bars have more influence on predicted litres."
            action={<Pill tone="green">{model.algorithm || 'Random Forest'}</Pill>}
          />
          <div className="mt-4 h-[280px] w-full">
            {featureData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={featureData} layout="vertical" margin={{ top: 0, right: 28, left: 8, bottom: 0 }}>
                  <CartesianGrid stroke="#edf2ea" strokeDasharray="3 6" horizontal={false} />
                  <XAxis type="number" domain={[0, Math.max(...featureData.map((f) => f.importance)) * 1.18]} tickFormatter={(v) => `${Math.round(v * 100)}%`} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#80938a', fontWeight: 600 }} />
                  <YAxis type="category" dataKey="label" width={128} axisLine={false} tickLine={false} tick={{ fontSize: 11.5, fill: '#3f564b', fontWeight: 700 }} />
                  <Tooltip cursor={{ fill: 'rgba(42,163,108,0.06)' }} content={<ChartTooltip valueFormatter={(value) => `${fmt(value * 100, 1)}% of total importance`} />} />
                  <Bar dataKey="importance" name="Importance" fill="#2aa36c" radius={[0, 8, 8, 0]} maxBarSize={18} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-2xl bg-[#fafcf9] text-sm text-muted">Model explanation is loading…</div>
            )}
          </div>
        </Card>

        <Card className="flex flex-col p-5 sm:p-6">
          <SectionTitle
            eyebrow="Model card"
            title="FieldSense Demand Model"
            subtitle="Trained locally on simulated farm data — no cloud AI service."
          />
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {[
              { label: 'Algorithm', value: model.algorithm || 'Random Forest', small: true },
              { label: 'Hold-out R²', value: fmt(model.r2 ?? 0, 3) },
              { label: 'Mean abs. error', value: `${fmtInt(model.mae ?? 0)} L` },
              { label: 'Training rows', value: fmtInt(model.trainingSamples ?? 0) },
              { label: 'Test rows', value: fmtInt(model.testSamples ?? 0) },
              { label: 'Features', value: fmtInt(features.length || 0) },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-line/70 px-3.5 py-3">
                <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{item.label}</div>
                <div className={cx('num mt-1 font-extrabold text-ink', item.small ? 'text-[12.5px] leading-snug' : 'text-[16px]')}>{item.value}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-2.5 rounded-2xl bg-[#f8faf6] p-4">
            <div className="flex items-start gap-2.5">
              <BrainCircuit className="mt-0.5 h-4 w-4 flex-none text-forest-600" />
              <p className="text-[11.5px] font-medium leading-relaxed text-[#4c6157]">
                <span className="font-extrabold text-ink">Inputs:</span> soil moisture and temperature, air temperature, humidity, 24 h rain forecast, wind, light, crop water factor and field area.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <Activity className="mt-0.5 h-4 w-4 flex-none text-forest-600" />
              <p className="text-[11.5px] font-medium leading-relaxed text-[#4c6157]">
                <span className="font-extrabold text-ink">Anomaly model:</span> {model.anomalyDetector || 'Isolation Forest + range rules'}.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <FlaskConical className="mt-0.5 h-4 w-4 flex-none text-forest-600" />
              <p className="text-[11.5px] font-medium leading-relaxed text-[#4c6157]">
                <span className="font-extrabold text-ink">Advice engine:</span> 25+ agronomic rules covering irrigation, crop stage, nutrients, pH, salinity and weather risk.
              </p>
            </div>
          </div>
          <div className="mt-auto flex items-center justify-between gap-2 border-t border-line/70 pt-4 text-[10.5px] font-semibold text-muted">
            <span>Trained {formatDate(model.lastTrained || new Date())} at {formatTime(model.lastTrained || new Date())}</span>
            <span className="flex items-center gap-1 text-forest-700"><span className="h-1.5 w-1.5 rounded-full bg-forest-500" /> Ready</span>
          </div>
        </Card>
      </div>
    </div>
  )
}

function sparkIcon(rainHold) {
  return rainHold ? CloudRain : Sprout
}
