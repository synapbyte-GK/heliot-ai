import {
  Activity,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSun,
  Droplets,
  FlaskConical,
  Flame,
  Gauge,
  Leaf,
  Moon,
  Sun,
  Thermometer,
  TriangleAlert,
  Waves,
  Wind,
  Zap,
  Sprout,
} from 'lucide-react'

export function WeatherIcon({ condition = 'Sunny', className = 'h-6 w-6', strokeWidth = 1.9 }) {
  const value = String(condition || '').toLowerCase()
  let Icon = CloudSun
  if (value.includes('thunder') || value.includes('storm')) Icon = CloudLightning
  else if (value.includes('heavy rain')) Icon = CloudRain
  else if (value.includes('rain')) Icon = CloudRain
  else if (value.includes('overcast')) Icon = Cloud
  else if (value.includes('partly')) Icon = CloudSun
  else if (value.includes('night') || value.includes('clear night')) Icon = Moon
  else if (value.includes('heat')) Icon = Flame
  else if (value.includes('sun') || value.includes('clear')) Icon = Sun
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden="true" />
}

export const SENSOR_ICONS = {
  moisture: Droplets,
  temp: Thermometer,
  ph: FlaskConical,
  nitrogen: Leaf,
  phosphorus: Leaf,
  potassium: Leaf,
  ec: Zap,
  humidity: Waves,
  rainfall: CloudRain,
  windSpeed: Wind,
  light: Sun,
  pressure: Gauge,
}

export function SensorIcon({ sensor, className = 'h-5 w-5', ...rest }) {
  const Icon = SENSOR_ICONS[sensor] || Activity
  return <Icon className={className} {...rest} />
}

export const ALERT_ICONS = {
  low_moisture: Droplets,
  high_temperature: Thermometer,
  low_tank: Waves,
  heavy_rain: CloudRain,
  abnormal_ph: FlaskConical,
  irrigation_failure: TriangleAlert,
  sensor_anomaly: Activity,
}

export function AlertIcon({ type, className = 'h-5 w-5', ...rest }) {
  const Icon = ALERT_ICONS[type] || TriangleAlert
  return <Icon className={className} {...rest} />
}

export const CATEGORY_ICONS = {
  Irrigation: Droplets,
  'Crop Care': Sprout,
  Nutrient: FlaskConical,
  Weather: CloudSun,
  Alert: TriangleAlert,
}

export function CategoryIcon({ category, className = 'h-5 w-5', ...rest }) {
  const Icon = CATEGORY_ICONS[category] || Leaf
  return <Icon className={className} {...rest} />
}

export const CROP_ICONS = {
  Tomato: Sprout,
  Onion: Leaf,
  Grapes: Sprout,
  Maize: Leaf,
}
