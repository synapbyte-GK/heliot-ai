import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as ChartRechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapContainer, Marker, Polygon, TileLayer, Tooltip as LeafletTooltip, useMap } from 'react-leaflet'
import {
  CalendarDays,
  Crosshair,
  Layers,
  Map as MapIcon,
  MapPin,
  Radio,
  Satellite,
  Sprout,
} from 'lucide-react'
import { useHeliot } from '../context/HeliotContext.jsx'
import { Button, Card, Gauge, PageHeader, Pill, ProgressBar, SectionTitle, Segmented } from '../components/ui.jsx'
import { ChartTooltip } from '../components/charts.jsx'
import { cx, fmt, formatDate, moistureTone, ndviColor } from '../lib/utils.js'

function MapFocus({ focus }) {
  const map = useMap()
  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize()
      if (focus?.bounds) {
        map.fitBounds(focus.bounds, {
          padding: focus.zoneId ? [55, 55] : [36, 36],
          maxZoom: focus.zoneId ? 16 : 15.5,
          animate: true,
        })
      }
    }, 100)
    return () => window.clearTimeout(timer)
  }, [focus, map])
  return null
}

function makeStationIcon(svg) {
  return L.divIcon({
    className: 'map-div-icon',
    html: `<div style="width:36px;height:36px;border-radius:13px;background:#0c3a2a;border:2px solid #b9e769;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 18px -8px rgba(8,37,27,.65)">${svg}</div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  })
}

const WEATHER_SVG =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#b9e769" stroke-width="2" stroke-linecap="round"><path d="M12 12V5"/><circle cx="12" cy="3.5" r="1.2" fill="#b9e769"/><path d="M8 16a4 4 0 0 1 8 0"/><path d="M5 19a8 8 0 0 1 14 0"/><path d="M12 12v7"/></svg>'
const PUMP_SVG =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#b9e769" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="9" width="14" height="10" rx="2.5"/><path d="M8 9V6h8v3"/><path d="M12 12v4M10 14h4"/></svg>'

const HEALTH_TONE = { Excellent: 'green', Good: 'lime', Moderate: 'amber', Stressed: 'red' }

export default function FarmMap() {
  const { snapshot } = useHeliot()
  const { farm, soil, weather, settings } = snapshot
  const zones = soil.zones
  const thresholds = soil.thresholds
  const [selectedZoneId, setSelectedZoneId] = useState(zones[0].id)
  const [focus, setFocus] = useState({ bounds: farm.boundary, zoneId: null, nonce: 1 })
  const [base, setBase] = useState('map')
  const [layers, setLayers] = useState({ ndvi: true, labels: true, stations: true })
  const [chartReadyKey, setChartReadyKey] = useState('')

  const selectedZone = zones.find((z) => z.id === selectedZoneId) || zones[0]
  const avgNdvi = soil.average.ndvi
  const icons = useMemo(
    () => ({ weather: makeStationIcon(WEATHER_SVG), pump: makeStationIcon(PUMP_SVG) }),
    [],
  )

  const focusZone = (zone) => {
    setSelectedZoneId(zone.id)
    setFocus({ bounds: zone.polygon, zoneId: zone.id, nonce: Date.now() })
  }
  const fitFarm = () => setFocus({ bounds: farm.boundary, zoneId: null, nonce: Date.now() })
  const toggleLayer = (key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }))

  const tile =
    base === 'satellite' ? (
      <TileLayer
        key="satellite"
        url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        attribution="Tiles &copy; Esri, Maxar, Earthstar Geographics"
        maxZoom={19}
      />
    ) : (
      <TileLayer
        key="osm"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors"
        maxZoom={19}
      />
    )

  const ndviChartData = zones.map((zone) => ({
    name: zone.name,
    short: zone.name.split(' ')[0],
    ndvi: zone.ndvi,
    fill: ndviColor(zone.ndvi),
  }))

  const selectedTone = moistureTone(selectedZone.sensors.moisture, thresholds)

  return (
    <div>
      <PageHeader
        eyebrow="Farm map & GIS"
        title="See the farm from above."
        subtitle="An interactive OpenStreetMap view of Sahyadri Sunrise Farm with field boundaries, crop zones and a simulated satellite vegetation layer. Everything is virtual — no hardware or real satellite feed is used."
        actions={
          <>
            <Pill tone="green" dot>Simulated Sentinel-2 pass · 19 Dec 2026</Pill>
            <Button variant="secondary" icon={Crosshair} onClick={fitFarm}>
              Fit farm view
            </Button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-3">
        {/* Map card */}
        <Card className="overflow-hidden xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:px-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl bg-forest-50 text-forest-700">
                <MapPin className="h-[18px] w-[18px]" strokeWidth={2} />
              </span>
              <div>
                <h2 className="text-[15px] font-extrabold leading-tight text-ink">{farm.name}</h2>
                <p className="mt-0.5 text-[11.5px] font-medium text-muted">
                  {farm.location} · {farm.lat.toFixed(4)}° N, {farm.lng.toFixed(4)}° E
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden rounded-full bg-[#f4f7f2] px-2.5 py-1.5 text-[10.5px] font-bold text-[#53665c] sm:inline">{farm.areaAcres} acres</span>
              <span className="hidden rounded-full bg-[#f4f7f2] px-2.5 py-1.5 text-[10.5px] font-bold text-[#53665c] sm:inline">{zones.length} zones</span>
              <Pill tone="lime">NDVI {fmt(selectedZone.ndvi, 2)} · {selectedZone.vegetation}</Pill>
            </div>
          </div>

          <div className="relative h-[540px] w-full sm:h-[600px]">
            <MapContainer
              center={farm.center || [farm.lat, farm.lng]}
              zoom={15}
              minZoom={12}
              maxZoom={18}
              scrollWheelZoom={false}
              zoomControl
              className="h-full w-full"
            >
              {tile}
              <MapFocus focus={focus} />

              {/* Farm boundary */}
              <Polygon
                positions={farm.boundary}
                pathOptions={{ color: '#b9e769', weight: 2.4, dashArray: '7 7', fill: false }}
              />

              {zones.map((zone) => {
                const selected = zone.id === selectedZoneId
                const fill = layers.ndvi ? ndviColor(zone.ndvi) : zone.color
                return (
                  <Polygon
                    key={zone.id}
                    positions={zone.polygon}
                    pathOptions={{
                      color: selected ? '#ffffff' : layers.ndvi ? 'rgba(255,255,255,0.85)' : zone.color,
                      weight: selected ? 4 : 2,
                      fillColor: fill,
                      fillOpacity: layers.ndvi ? (selected ? 0.68 : 0.5) : selected ? 0.42 : 0.26,
                      dashArray: selected ? null : '1 0',
                    }}
                    eventHandlers={{ click: () => setSelectedZoneId(zone.id) }}
                  >
                    <LeafletTooltip direction="top" offset={[0, -8]} opacity={1}>
                      <div className="min-w-[168px]">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[12.5px] font-extrabold text-ink">{zone.name}</span>
                          <span className="rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold" style={{ background: `${ndviColor(zone.ndvi)}18`, color: ndviColor(zone.ndvi) }}>
                            {zone.vegetation}
                          </span>
                        </div>
                        <div className="mt-1 text-[10.5px] font-semibold text-muted">{zone.crop} · {zone.stage}</div>
                        <div className="mt-2 grid grid-cols-2 gap-2 text-[10.5px]">
                          <div className="rounded-lg bg-[#f5f8f3] px-2 py-1.5">
                            <div className="font-semibold text-muted">Moisture</div>
                            <div className="num mt-0.5 font-extrabold text-ink">{fmt(zone.sensors.moisture, 1)}%</div>
                          </div>
                          <div className="rounded-lg bg-[#f5f8f3] px-2 py-1.5">
                            <div className="font-semibold text-muted">NDVI</div>
                            <div className="num mt-0.5 font-extrabold text-ink">{fmt(zone.ndvi, 2)}</div>
                          </div>
                        </div>
                        {layers.labels ? <div className="mt-1.5 text-[9.5px] font-semibold text-muted">Click to select this block</div> : null}
                      </div>
                    </LeafletTooltip>
                  </Polygon>
                )
              })}

              {layers.stations ? (
                <>
                  <Marker position={[farm.markers.weather.lat, farm.markers.weather.lng]} icon={icons.weather} zIndexOffset={500}>
                    <LeafletTooltip direction="top" offset={[0, -18]} opacity={1}>
                      <div>
                        <div className="text-[12px] font-extrabold text-ink">{farm.markers.weather.name}</div>
                        <div className="mt-0.5 text-[10.5px] font-semibold text-muted">{fmt(weather.temp, 1)}°C · {Math.round(weather.humidity)}% RH · wind {fmt(weather.windSpeed, 1)} km/h</div>
                      </div>
                    </LeafletTooltip>
                  </Marker>
                  <Marker position={[farm.markers.pump.lat, farm.markers.pump.lng]} icon={icons.pump} zIndexOffset={500}>
                    <LeafletTooltip direction="top" offset={[0, -18]} opacity={1}>
                      <div>
                        <div className="text-[12px] font-extrabold text-ink">{farm.markers.pump.name}</div>
                        <div className="mt-0.5 text-[10.5px] font-semibold text-muted">Pump {snapshot.irrigation.pumpOn ? 'ON' : 'OFF'} · valve {snapshot.irrigation.valveOpen ? 'OPEN' : 'CLOSED'}</div>
                      </div>
                    </LeafletTooltip>
                  </Marker>
                </>
              ) : null}
            </MapContainer>

            {/* Layer controls */}
            <div className="absolute right-3 top-3 z-[500] w-[190px] rounded-2xl border border-line bg-white/95 p-2 shadow-[0_16px_36px_-20px_rgba(8,37,27,0.5)] backdrop-blur">
              <div className="flex items-center gap-1.5 px-1.5 pb-1.5 pt-0.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-muted">
                <Layers className="h-3 w-3" /> Map layers
              </div>
              <Segmented
                ariaLabel="Base map"
                size="sm"
                value={base}
                onChange={setBase}
                className="w-full justify-between !bg-[#f0f4ed]"
                options={[
                  { value: 'map', label: 'Map', icon: MapIcon },
                  { value: 'satellite', label: 'Satellite', icon: Satellite },
                ]}
              />
              <div className="mt-2 space-y-1">
                {[
                  { key: 'ndvi', label: 'NDVI vegetation', icon: Sprout },
                  { key: 'labels', label: 'Zone tooltips', icon: MapPin },
                  { key: 'stations', label: 'Sensor stations', icon: Radio },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleLayer(item.key)}
                    className={cx(
                      'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[11px] font-bold transition-colors',
                      layers[item.key] ? 'bg-forest-50 text-forest-800' : 'text-[#7d8f85] hover:bg-[#f4f7f2]',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <item.icon className="h-3.5 w-3.5" />
                      {item.label}
                    </span>
                    <span className={cx('flex h-4 w-7 items-center rounded-full p-0.5 transition-colors', layers[item.key] ? 'bg-forest-600' : 'bg-[#d5dfd2]')}>
                      <span className={cx('h-3 w-3 rounded-full bg-white shadow-sm transition-transform', layers[item.key] ? 'translate-x-3' : 'translate-x-0')} />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* NDVI legend */}
            {layers.ndvi ? (
              <div className="pointer-events-none absolute bottom-4 left-3 z-[500] w-[210px] rounded-2xl border border-line bg-white/95 p-3 shadow-[0_16px_36px_-20px_rgba(8,37,27,0.5)] backdrop-blur">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-[0.1em] text-muted">
                  <span>Simulated NDVI</span>
                  <span className="num text-ink">{fmt(avgNdvi, 2)}</span>
                </div>
                <div className="mt-2 h-2.5 w-full rounded-full" style={{ background: 'linear-gradient(90deg, #dc2626 0%, #eab308 35%, #65a30d 65%, #15803d 100%)' }} />
                <div className="num mt-1.5 flex justify-between text-[9.5px] font-bold text-muted">
                  <span>0.45</span>
                  <span>0.60</span>
                  <span>0.75</span>
                  <span>0.90</span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-line/70 pt-2 text-[9.5px] font-semibold text-muted">
                  <span>Red = stressed</span>
                  <span>Dark green = dense</span>
                </div>
              </div>
            ) : null}

            <div className="pointer-events-none absolute bottom-4 right-3 z-[500] hidden rounded-xl border border-line bg-white/90 px-2.5 py-1.5 text-[9.5px] font-semibold text-muted backdrop-blur sm:block">
              Farm boundary shown as a dashed lime line
            </div>
          </div>
        </Card>

        {/* Zone panel */}
        <div className="space-y-5">
          <Card className="p-5">
            <SectionTitle
              eyebrow="Field zones"
              title="Pick a block to inspect"
              subtitle="The map moves to the selected zone. Click a polygon to select it in place."
            />
            <div className="mt-4 space-y-2">
              {zones.map((zone) => {
                const selected = zone.id === selectedZoneId
                const tone = moistureTone(zone.sensors.moisture, thresholds)
                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => focusZone(zone)}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all duration-200',
                      selected ? 'border-forest-500 bg-forest-50/70 shadow-[0_6px_18px_-14px_rgba(8,37,27,0.4)]' : 'border-line/75 bg-[#fbfcfa] hover:border-[#c4d7c0] hover:bg-white',
                    )}
                  >
                    <span className="relative flex h-11 w-11 flex-none items-center justify-center rounded-2xl" style={{ background: `${ndviColor(zone.ndvi)}18`, color: ndviColor(zone.ndvi) }}>
                      <Sprout className="h-5 w-5" strokeWidth={2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-extrabold text-ink">{zone.name}</span>
                        {zone.isActive ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-forest-500" /> : null}
                      </span>
                      <span className="mt-0.5 block truncate text-[10.5px] font-semibold text-muted">{zone.crop} · {zone.area} ac · {zone.stage}</span>
                    </span>
                    <span className="flex-none text-right">
                      <span className="num block text-[14px] font-extrabold leading-none" style={{ color: ndviColor(zone.ndvi) }}>{fmt(zone.ndvi, 2)}</span>
                      <span className="mt-1 block text-[9.5px] font-bold uppercase tracking-[0.06em] text-muted">NDVI · {tone.label}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl" style={{ background: `${selectedZone.color}18`, color: selectedZone.color }}>
                  <Sprout className="h-5 w-5" strokeWidth={2} />
                </span>
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-forest-600">Selected block</div>
                  <h3 className="mt-0.5 text-[16px] font-extrabold leading-tight text-ink">{selectedZone.name}</h3>
                </div>
              </div>
              <Pill tone={HEALTH_TONE[selectedZone.vegetation] || 'green'} dot>{selectedZone.vegetation}</Pill>
            </div>

            <div className="mt-4 flex items-center gap-4 rounded-2xl bg-[#f8faf6] p-3.5">
              <Gauge value={selectedZone.ndvi} max={1} size={110} stroke={10} color={ndviColor(selectedZone.ndvi)} track="#e6ede2">
                <span className="num text-[24px] font-extrabold leading-none text-ink">{fmt(selectedZone.ndvi, 2)}</span>
                <span className="mt-0.5 text-[9.5px] font-bold uppercase tracking-[0.1em] text-muted">NDVI</span>
              </Gauge>
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-extrabold text-ink">Vegetation health: {selectedZone.vegetation.toLowerCase()}</div>
                <p className="mt-1 text-[11px] font-medium leading-relaxed text-muted">
                  Index blends live moisture and nutrient status. 0.64+ is healthy canopy cover for this crop stage.
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-[10px] font-bold text-muted">NDWI</span>
                  <ProgressBar value={selectedZone.ndwi * 100} color="#3b82f6" className="h-1.5 flex-1" />
                  <span className="num text-[10.5px] font-extrabold text-ink">{fmt(selectedZone.ndwi, 2)}</span>
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {[
                { label: 'Soil moisture', value: `${fmt(selectedZone.sensors.moisture, 1)}%`, hint: selectedZone.statusLabel, color: selectedTone.hex },
                { label: 'Crop & variety', value: selectedZone.crop, hint: selectedZone.variety },
                { label: 'Field area', value: `${selectedZone.area} acres`, hint: selectedZone.soil },
                { label: 'Growth stage', value: selectedZone.stage, hint: `Sown ${formatDate(selectedZone.plantedOn)}` },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl border border-line/70 px-3.5 py-3">
                  <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{item.label}</div>
                  <div className="mt-1 truncate text-[13px] font-extrabold" style={{ color: item.color || '#143128' }}>{item.value}</div>
                  <div className="mt-0.5 truncate text-[10.5px] font-medium text-muted">{item.hint}</div>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-forest-50/80 px-3.5 py-3">
              <CalendarDays className="mt-0.5 h-3.5 w-3.5 flex-none text-forest-600" />
              <p className="text-[11.5px] font-medium leading-relaxed text-[#3f5a4c]">
                Harvest window: <span className="font-extrabold text-ink">{selectedZone.harvest}</span>. {selectedZone.cropTip}
              </p>
            </div>
          </Card>
        </div>
      </div>

      {/* NDVI chart + crop calendar */}
      <div className="mt-5 grid gap-5 lg:grid-cols-5">
        <Card className="p-5 sm:p-6 lg:col-span-2">
          <SectionTitle
            eyebrow="Vegetation index"
            title="NDVI by field zone"
            subtitle="Simulated canopy greenness from the latest satellite pass."
            action={<Pill tone="green">Pass · 19 Dec</Pill>}
          />
          <div className="mt-4 h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ndviChartData} margin={{ top: 10, right: 6, left: -22, bottom: 0 }}>
                <CartesianGrid stroke="#edf2ea" strokeDasharray="3 6" vertical={false} />
                <XAxis dataKey="short" axisLine={false} tickLine={false} dy={9} tick={{ fontSize: 11.5, fontWeight: 700, fill: '#53665c' }} />
                <YAxis domain={[0.4, 0.92]} ticks={[0.4, 0.5, 0.6, 0.7, 0.8, 0.9]} axisLine={false} tickLine={false} width={46} tick={{ fontSize: 11, fill: '#80938a', fontWeight: 600 }} />
                <ChartRechartsTooltip cursor={{ fill: 'rgba(42,163,108,0.05)' }} content={<ChartTooltip valueFormatter={(value) => fmt(value, 2)} />} />
                <ReferenceLine y={0.64} stroke="#f3a51f" strokeDasharray="5 5" strokeWidth={1.3} />
                <Bar dataKey="ndvi" name="NDVI" radius={[9, 9, 3, 3]} maxBarSize={46} isAnimationActive={false}>
                  {ndviChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 rounded-2xl bg-[#f8faf6] px-3.5 py-3 text-[11px] font-medium leading-relaxed text-muted">
            <span className="font-extrabold text-ink">Reading the chart:</span> dashed line at 0.64 is the healthy-canopy threshold. Lower NDVI blocks usually have lower moisture, nitrogen or both.
          </div>
        </Card>

        <Card className="overflow-hidden lg:col-span-3">
          <div className="p-5 pb-4 sm:p-6 sm:pb-4">
            <SectionTitle
              eyebrow="Crop calendar"
              title="Crops, stages and harvest windows"
              subtitle="Sample crop plan for the four blocks on the farm map."
              action={<Pill tone="green" dot>Sentinel-2 simulated · 4% cloud</Pill>}
            />
          </div>
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead>
                <tr className="border-y border-line bg-[#fafcf8] text-[10px] font-extrabold uppercase tracking-[0.11em] text-muted">
                  <th className="px-6 py-3">Zone</th>
                  <th className="px-4 py-3">Crop</th>
                  <th className="px-4 py-3">Growth stage</th>
                  <th className="px-4 py-3">Sown</th>
                  <th className="px-4 py-3">Harvest</th>
                  <th className="px-4 py-3">NDVI</th>
                  <th className="px-6 py-3 text-right">Health</th>
                </tr>
              </thead>
              <tbody>
                {zones.map((zone) => (
                  <tr
                    key={zone.id}
                    onClick={() => setSelectedZoneId(zone.id)}
                    className={cx('cursor-pointer border-b border-line/70 text-[12.5px] last:border-b-0 hover:bg-[#fafcf8]', zone.id === selectedZoneId && 'bg-forest-50/50')}
                  >
                    <td className="px-6 py-3.5">
                      <span className="flex items-center gap-2 font-extrabold text-ink">
                        <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: ndviColor(zone.ndvi) }} />
                        {zone.name}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-ink">{zone.crop}</div>
                      <div className="mt-0.5 text-[10.5px] font-medium text-muted">{zone.variety}</div>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#4c6157]">{zone.stage}</td>
                    <td className="num px-4 py-3.5 font-semibold text-[#4c6157]">{formatDate(zone.plantedOn, { year: undefined })}</td>
                    <td className="px-4 py-3.5 font-semibold text-[#4c6157]">{zone.harvest}</td>
                    <td className="num px-4 py-3.5 font-extrabold" style={{ color: ndviColor(zone.ndvi) }}>{fmt(zone.ndvi, 2)}</td>
                    <td className="px-6 py-3.5 text-right">
                      <Pill tone={HEALTH_TONE[zone.vegetation] || 'green'}>{zone.vegetation}</Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-[#fafcf8] px-5 py-3 text-[10.5px] font-semibold text-muted sm:px-6">
            <span>Basemap: OpenStreetMap · Optional layer: Esri World Imagery</span>
            <span>NDVI, NDWI and the satellite pass are simulated from live sensors</span>
          </div>
        </Card>
      </div>
    </div>
  )
}
