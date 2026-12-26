"""AI decision layer for HELIOT.AI.

Combines a scikit-learn Random Forest water-demand model, an Isolation Forest
sensor anomaly detector and an agronomic rule engine. Everything runs locally
on simulated data, so no external AI service is needed.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split

FEATURES = [
    "soil_moisture",
    "soil_temp",
    "air_temp",
    "humidity",
    "rain_forecast_mm",
    "wind_speed",
    "solar_index",
    "crop_coeff",
    "area_acres",
]

FEATURE_LABELS = {
    "soil_moisture": "Soil moisture",
    "soil_temp": "Soil temperature",
    "air_temp": "Air temperature",
    "humidity": "Relative humidity",
    "rain_forecast_mm": "Rain forecast",
    "wind_speed": "Wind speed",
    "solar_index": "Light intensity",
    "crop_coeff": "Crop water factor",
    "area_acres": "Field area",
}

_MODEL: RandomForestRegressor | None = None
_ISO: IsolationForest | None = None
_MODEL_INFO: dict[str, Any] = {}
_ISO_STATS: dict[str, np.ndarray] = {}
_TRAINING_SAMPLES = 2400


def _rule_target(df: pd.DataFrame) -> np.ndarray:
    """Physically informed crop water balance used to label training data."""
    ref_et = np.clip(
        3.0
        + 0.065 * (df["air_temp"] - 24.0)
        + 0.035 * (df["solar_index"] - 6.0)
        - 0.022 * (df["humidity"] - 55.0)
        + 0.025 * (df["wind_speed"] - 8.0),
        2.0,
        9.2,
    )
    deficit_mm = np.clip((0.42 - df["soil_moisture"] / 100.0) * 38.0, 0.0, 22.0)
    available_rain = df["rain_forecast_mm"] * 0.75
    net_mm = np.clip(
        ref_et * df["crop_coeff"] * 0.85 + deficit_mm * 0.55 - available_rain, 0.0, 30.0
    )
    # Drip systems wet part of the field, so 0.82 converts mm over the field to litres.
    return net_mm * df["area_acres"] * 4047.0 * 0.82


def init_ai_engine() -> dict[str, Any]:
    """Train the water-demand model once at application start."""
    global _MODEL, _ISO, _MODEL_INFO, _ISO_STATS
    if _MODEL is not None:
        return _MODEL_INFO

    rng = np.random.default_rng(2026)
    n = _TRAINING_SAMPLES
    air_temp = rng.uniform(12, 46, n)
    soil_temp = np.clip(air_temp - 1.0 + rng.normal(0, 2.2, n), 14, 38)
    solar_index = rng.uniform(0, 11, n)
    data = pd.DataFrame(
        {
            "soil_moisture": rng.uniform(20, 65, n),
            "soil_temp": soil_temp,
            "air_temp": air_temp,
            "humidity": rng.uniform(20, 96, n),
            "rain_forecast_mm": np.where(rng.random(n) < 0.55, 0.0, rng.uniform(0.5, 60, n)),
            "wind_speed": rng.uniform(2, 50, n),
            "solar_index": solar_index,
            "crop_coeff": rng.choice([0.78, 0.9, 1.05, 1.12], n),
            "area_acres": rng.uniform(0.6, 1.6, n),
        }
    )
    target = _rule_target(data) + rng.normal(0, 160, n)
    target = np.clip(target, 0, None)

    x_train, x_test, y_train, y_test = train_test_split(
        data, target, test_size=0.2, random_state=42
    )
    model = RandomForestRegressor(
        n_estimators=100, max_depth=10, min_samples_leaf=3, random_state=42, n_jobs=1
    )
    model.fit(x_train, y_train)
    predictions = model.predict(x_test)
    importances = model.feature_importances_

    # Isolation Forest for multivariate sensor anomaly detection.
    m = 900
    normal = np.column_stack(
        [
            rng.uniform(28, 62, m),      # soil moisture
            rng.uniform(18, 34, m),      # soil temperature
            rng.uniform(15, 40, m),      # air temperature
            rng.uniform(25, 95, m),      # humidity
            np.where(rng.random(m) < 0.85, 0.0, rng.uniform(0.4, 22, m)),  # rain
            rng.uniform(3, 35, m),       # wind
            rng.uniform(0, 103000, m),   # light
            rng.uniform(1002, 1022, m),  # pressure
        ]
    )
    iso = IsolationForest(n_estimators=100, contamination=0.03, random_state=11, n_jobs=1)
    iso.fit(normal)
    _ISO_STATS = {"mean": normal.mean(axis=0), "std": normal.std(axis=0) + 1e-6}

    _MODEL = model
    _ISO = iso
    _MODEL_INFO = {
        "name": "FieldSense Demand Model",
        "algorithm": "Random Forest Regressor",
        "version": "1.4",
        "trainingSamples": int(len(x_train)),
        "testSamples": int(len(x_test)),
        "r2": round(float(r2_score(y_test, predictions)), 4),
        "mae": round(float(mean_absolute_error(y_test, predictions)), 1),
        "features": sorted(
            [
                {
                    "key": key,
                    "label": FEATURE_LABELS[key],
                    "importance": round(float(imp), 4),
                }
                for key, imp in zip(FEATURES, importances)
            ],
            key=lambda item: item["importance"],
            reverse=True,
        ),
        "lastTrained": datetime.now().astimezone().isoformat(timespec="seconds"),
        "status": "ready",
        "anomalyDetector": "Isolation Forest + physical range rules",
    }
    return _MODEL_INFO


def model_info() -> dict[str, Any]:
    return init_ai_engine()


# ----------------------------------------------------------------------------
# Anomaly detection
# ----------------------------------------------------------------------------

ANOMALY_FEATURES = [
    {
        "key": "soil_moisture", "label": "Soil moisture", "unit": "%", "kind": "soil",
        "low": 2.0, "high": 98.5, "normal": "5 - 95%",
    },
    {
        "key": "soil_temp", "label": "Soil temperature", "unit": "°C", "kind": "soil",
        "low": 6.0, "high": 44.0, "normal": "12 - 38°C",
    },
    {
        "key": "air_temp", "label": "Air temperature", "unit": "°C", "kind": "weather",
        "low": 2.0, "high": 47.0, "normal": "8 - 46°C",
    },
    {
        "key": "humidity", "label": "Relative humidity", "unit": "%", "kind": "weather",
        "low": 10.0, "high": 99.5, "normal": "18 - 98%",
    },
    {
        "key": "rainfall", "label": "Rainfall sensor", "unit": "mm/h", "kind": "weather",
        "low": -0.1, "high": 58.0, "normal": "0 - 55 mm/h",
    },
    {
        "key": "wind_speed", "label": "Wind sensor", "unit": "km/h", "kind": "weather",
        "low": -0.1, "high": 70.0, "normal": "0 - 65 km/h",
    },
    {
        "key": "light", "label": "Light sensor", "unit": "lux", "kind": "weather",
        "low": -1.0, "high": 118000.0, "normal": "0 - 120,000 lux",
    },
    {
        "key": "pressure", "label": "Pressure sensor", "unit": "hPa", "kind": "weather",
        "low": 975.0, "high": 1040.0, "normal": "985 - 1035 hPa",
    },
]
_ANOMALY_KEYS = [item["key"] for item in ANOMALY_FEATURES]


def _fmt_value(value: float, unit: str) -> str:
    if unit == "lux":
        return f"{value:,.0f} lux"
    if unit in ("%",):
        return f"{value:.1f}%"
    if unit in ("pH",):
        return f"{value:.2f}"
    if unit == "dS/m":
        return f"{value:.2f} dS/m"
    return f"{value:.1f} {unit}".strip()


def _detect_anomalies(
    zones: list[dict[str, Any]],
    weather: dict[str, Any],
    settings: dict[str, Any],
) -> list[dict[str, Any]]:
    if _ISO is None:
        init_ai_engine()
    assert _ISO is not None
    anomalies: list[dict[str, Any]] = []
    seen_weather: set[str] = set()
    mean = _ISO_STATS["mean"]
    std = _ISO_STATS["std"]

    for zi, zone in enumerate(zones):
        s = zone["sensors"]
        values = [
            s["moisture"], s["temp"], weather["temp"], weather["humidity"],
            weather["rainfall"], weather["windSpeed"], weather["light"], weather["pressure"],
        ]
        zscores = (np.array(values, dtype=float) - mean) / std
        iso_flag = _ISO.predict([values])[0] == -1

        for idx, meta in enumerate(ANOMALY_FEATURES):
            value = float(values[idx])
            key = meta["key"]
            if meta["kind"] == "weather":
                if zi != 0 or key in seen_weather:
                    continue
            out_of_range = value < meta["low"] or value > meta["high"]
            statistical = iso_flag and abs(zscores[idx]) >= 2.9
            if not (out_of_range or statistical):
                continue
            if meta["kind"] == "weather":
                seen_weather.add(key)
            zone_id = None if meta["kind"] == "weather" else zone["id"]
            zone_name = None if meta["kind"] == "weather" else zone["name"]
            if out_of_range:
                reason = f"outside the physical range for this sensor"
            else:
                reason = "unusual compared with the normal farm pattern"
            anomalies.append(
                {
                    "id": f"{zone['id']}-{key}",
                    "zoneId": zone_id,
                    "zoneName": zone_name,
                    "sensor": key,
                    "label": meta["label"],
                    "value": round(value, 2),
                    "unit": meta["unit"],
                    "expected": meta["normal"],
                    "zScore": round(float(zscores[idx]), 2),
                    "severity": "warning",
                    "method": "range" if out_of_range else "isolation_forest",
                    "message": (
                        f"{meta['label']} reads {_fmt_value(value, meta['unit'])}. "
                        f"That is {reason}. Normal range: {meta['normal']}."
                    ),
                }
            )

    # Agronomic plausibility checks that the physical range rules do not cover.
    for zone in zones:
        s = zone["sensors"]
        checks = [
            (
                "ph", "Soil pH", s["ph"], "pH", 4.6, 9.0,
                f"5.4 - 8.2 (alert limits {settings['phMin']:.1f} - {settings['phMax']:.1f})",
                "Check the pH probe calibration and take a second sample.",
            ),
            (
                "ec", "Electrical conductivity", s["ec"], "dS/m", -0.01, max(3.5, settings["ecHigh"] + 0.9),
                "< 3.5 dS/m", "Flush the root zone and re-check salinity.",
            ),
            (
                "nitrogen", "Nitrogen (N)", s["nitrogen"], "mg/kg", 10.0, 101.0,
                "> 12 mg/kg", "Re-test the soil and check the nutrient probe.",
            ),
            (
                "phosphorus", "Phosphorus (P)", s["phosphorus"], "mg/kg", 5.0, 81.0,
                "> 6 mg/kg", "Re-test the soil and check the nutrient probe.",
            ),
            (
                "potassium", "Potassium (K)", s["potassium"], "mg/kg", 45.0, 351.0,
                "> 50 mg/kg", "Re-test the soil and check the nutrient probe.",
            ),
        ]
        existing = {a["sensor"] for a in anomalies if a["zoneId"] == zone["id"]}
        for key, label, value, unit, low, high, expected, hint in checks:
            if key in existing:
                continue
            if value < low or value > high or (key == "ph" and (value < 4.6 or value > 9.0)):
                anomalies.append(
                    {
                        "id": f"{zone['id']}-{key}",
                        "zoneId": zone["id"],
                        "zoneName": zone["name"],
                        "sensor": key,
                        "label": label,
                        "value": round(float(value), 2),
                        "unit": unit,
                        "expected": expected,
                        "zScore": None,
                        "severity": "warning",
                        "method": "range",
                        "message": (
                            f"{label} in {zone['name']} reads {_fmt_value(value, unit)}. "
                            f"Expected {expected}. {hint}"
                        ),
                    }
                )
    severity_rank = {"critical": 0, "warning": 1}
    anomalies.sort(key=lambda a: severity_rank.get(a["severity"], 1))
    return anomalies


# ----------------------------------------------------------------------------
# Main generator
# ----------------------------------------------------------------------------

def _short_crop_title(zone: dict[str, Any]) -> tuple[str, str]:
    crop = zone["crop"]
    tips = {
        "Tomato": (
            "Support steady moisture for tomato fruit set",
            "Keep the next cycles short and even. Mulch beds to slow surface drying, "
            "and remove any fruit with blossom-end rot.",
        ),
        "Onion": (
            "Keep onion bulbs growing evenly",
            "Hold soil moisture near the target for the next two weeks. Plan to stop "
            "irrigation about 14 days before harvest so bulbs cure well.",
        ),
        "Grapes": (
            "Keep grape canopies open and dry",
            "Remove excess shoots and monitor for powdery mildew. Re-check the drip "
            "emitters on the upper rows after each cycle.",
        ),
        "Maize": (
            "Scout maize whorls for fall armyworm",
            "Inspect 10 plants in 5 spots. Treat only if you find fresh leaf damage "
            "or live larvae, and side-dress nitrogen before the next irrigation.",
        ),
    }
    return tips.get(crop, (f"Scout the {crop} block this week", zone.get("cropTip", "")))


def _next_window(now: datetime, hour: int, minute: int = 0) -> datetime:
    candidate = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if candidate <= now:
        candidate += timedelta(days=1)
    return candidate


def _next_two_windows(now: datetime) -> list[datetime]:
    candidates: list[datetime] = []
    for day_offset in (0, 1, 2):
        for hour in (6, 18):
            candidate = (now + timedelta(days=day_offset)).replace(
                hour=hour, minute=0, second=0, microsecond=0
            )
            if candidate > now:
                candidates.append(candidate)
    return sorted(candidates)[:2]


def generate_ai(
    zones: list[dict[str, Any]],
    weather: dict[str, Any],
    irr: dict[str, Any],
    settings: dict[str, Any],
    now: datetime,
) -> dict[str, Any]:
    """Create predictions, recommendations, schedule and anomaly report."""
    info = init_ai_engine()
    assert _MODEL is not None

    start_threshold = float(settings["moistureStart"])
    target = float(settings["moistureTarget"])
    critical = float(settings["moistureCritical"])
    rain_skip = bool(settings.get("rainSkip", True))

    forecast = weather.get("forecast", [])
    # Each forecast entry covers two hours. Expected rain = rate x chance x hours.
    forecast_rain_mm = float(
        sum(float(f.get("rainfall", 0)) * float(f.get("rainChance", 0)) / 100.0 * 2.0 for f in forecast)
    )
    rain_chance_max = float(max([f.get("rainChance", 0) for f in forecast[:6]] or [0]))
    rainfall_now = float(weather.get("rainfall", 0.0))
    raining = bool(weather.get("rainDetected", False)) or rainfall_now >= 0.5
    heavy_rain_expected = forecast_rain_mm >= float(settings["rainHeavy"]) or rain_chance_max >= 80
    rain_hold = rain_skip and (raining or heavy_rain_expected)
    mode = str(weather.get("mode", "auto"))

    # Feature row shared by the farm-level weather inputs.
    rain_feature = float(np.clip(max(forecast_rain_mm, rainfall_now * 2.0), 0.0, 60.0))
    solar_index = float(np.clip(weather.get("light", 0.0) / 10000.0, 0.0, 12.0))

    per_zone: list[dict[str, Any]] = []
    feature_frame_rows: list[dict[str, float]] = []
    for zone in zones:
        s = zone["sensors"]
        row = {
            "soil_moisture": float(s["moisture"]),
            "soil_temp": float(s["temp"]),
            "air_temp": float(weather["temp"]),
            "humidity": float(weather["humidity"]),
            "rain_forecast_mm": rain_feature,
            "wind_speed": float(weather["windSpeed"]),
            "solar_index": solar_index,
            "crop_coeff": float(zone["kc"]),
            "area_acres": float(zone["area"]),
        }
        feature_frame_rows.append(row)
        frame = pd.DataFrame([row], columns=FEATURES)
        liters = float(max(0.0, _MODEL.predict(frame)[0]))
        uncertainty = 0.07 + (0.05 if rain_chance_max > 35 else 0.0) + (0.03 if heavy_rain_expected else 0.0)
        if s["moisture"] < critical:
            status = "Critical"
        elif s["moisture"] < start_threshold:
            status = "Needs water"
        elif s["moisture"] < target:
            status = "Below target"
        else:
            status = "Stable"
        per_zone.append(
            {
                "zoneId": zone["id"],
                "zoneName": zone["name"],
                "crop": zone["crop"],
                "moisture": round(float(s["moisture"]), 1),
                "liters": int(round(liters / 10.0) * 10),
                "low": int(round(liters * (1 - uncertainty) / 10.0) * 10),
                "high": int(round(liters * (1 + uncertainty) / 10.0) * 10),
                "durationMin": int(max(8, min(45, math.ceil((target - s["moisture"]) / zone["gainRate"])))),
                "status": status,
                "statusScore": 0 if status == "Critical" else 1 if status == "Needs water" else 2 if status == "Below target" else 3,
            }
        )
        per_zone[-1].pop("statusScore")

    total_need = int(sum(z["liters"] for z in per_zone))
    urgent_pred = min(per_zone, key=lambda z: z["moisture"])
    urgent_zone = next(z for z in zones if z["id"] == urgent_pred["zoneId"])
    anomaly_list = _detect_anomalies(zones, weather, settings)
    anomaly_count = len(anomaly_list)
    confidence = int(np.clip(round(88 + 10 * info["r2"] - 2 * anomaly_count), 78, 98))

    usable_tank = max(1000.0, float(irr.get("tankLevel", 0.0)))
    tank_fills = int(math.ceil(total_need / usable_tank)) if total_need > 0 and usable_tank > 0 else 0
    tank_pct_of_need = int(round(100.0 * usable_tank / total_need)) if total_need > 0 else 0

    if rain_hold:
        headline = "Rain is on the way - keep irrigation on hold"
    elif urgent_pred["moisture"] < start_threshold:
        headline = f"Irrigate {urgent_pred['zoneName']} within 24 hours"
    elif any(z["moisture"] < target for z in per_zone):
        below = next(z for z in per_zone if z["moisture"] < target)
        headline = f"Plan a short cycle for {below['zoneName']} today"
    else:
        headline = "Soil moisture is on track for the next 24 hours"

    summary = {
        "totalNeedLiters": total_need,
        "perZone": per_zone,
        "confidence": confidence,
        "headline": headline,
        "urgentZoneId": urgent_pred["zoneId"],
        "urgentZoneName": urgent_pred["zoneName"],
        "tankFillsNeeded": tank_fills,
        "tankCoversPercent": tank_pct_of_need,
        "forecastRainMM": round(forecast_rain_mm, 1),
        "rainChanceMax": int(round(rain_chance_max)),
        "rainHold": rain_hold,
        "expectedSavingsLiters": int(round(total_need * 0.8 / 10.0) * 10) if rain_hold else 0,
    }

    # ------------------------------------------------------------------
    # Recommendations
    # ------------------------------------------------------------------
    recs: list[dict[str, Any]] = []

    def add_rec(
        category: str,
        priority: str,
        title: str,
        detail: str,
        action: str,
        conf: int | None = None,
        zone_id: str | None = None,
    ) -> None:
        rec_id = f"{category.lower().replace(' ', '-')}-{len(recs) + 1}"
        recs.append(
            {
                "id": rec_id,
                "category": category,
                "priority": priority,
                "title": title,
                "detail": detail,
                "action": action,
                "confidence": int(conf if conf is not None else confidence),
                "zoneId": zone_id,
            }
        )

    # 1. Rain / irrigation core decision.
    if rain_hold:
        if raining:
            reason = (
                f"The rain sensor reads {rainfall_now:.1f} mm/h at the farm. "
                f"Soil is being recharged without pump energy."
            )
        else:
            reason = (
                f"The 24 hour forecast shows about {forecast_rain_mm:.0f} mm of rain "
                f"with a {int(round(rain_chance_max))}% peak chance in the next 12 hours."
            )
        add_rec(
            "Irrigation",
            "high",
            "Rain is watering your farm - irrigation is paused",
            f"{reason} Auto mode will hold the pump until the rain passes and moisture is re-checked.",
            "No pumping needed now. Check the moisture trend 2-3 hours after the rain stops.",
            94,
        )
    elif urgent_pred["moisture"] < critical:
        add_rec(
            "Irrigation",
            "high",
            f"Irrigate {urgent_pred['zoneName']} now - moisture is critical",
            f"{urgent_zone['crop']} is at {urgent_pred['moisture']:.1f}%, below the critical "
            f"line of {critical:.0f}%. The model estimates {urgent_pred['liters']:,} L of water "
            f"demand over the next 24 hours for this block.",
            f"Run the next cycle on {urgent_pred['zoneName']} without delay. Keep Auto mode on "
            f"so the pump stops at {target:.0f}% moisture.",
            96,
            urgent_pred["zoneId"],
        )
    elif urgent_pred["moisture"] < start_threshold:
        add_rec(
            "Irrigation",
            "high",
            f"Irrigate {urgent_pred['zoneName']} within 24 hours",
            f"{urgent_zone['crop']} is at {urgent_pred['moisture']:.1f}%, below the "
            f"{start_threshold:.0f}% start line. The model estimates {urgent_pred['liters']:,} L "
            f"of demand for this block over the next 24 hours.",
            f"Let Auto mode run a cycle on {urgent_pred['zoneName']}, or switch to Manual and "
            f"give it a short cycle before the evening.",
            95,
            urgent_pred["zoneId"],
        )
    elif irr.get("currentCycle"):
        cycle = irr["currentCycle"]
        z = next((zz for zz in zones if zz["id"] == cycle["zoneId"]), None)
        if z:
            gain_rate = max(z["gainRate"], 0.1)
            remain = max(1, math.ceil((target - z["sensors"]["moisture"]) / gain_rate))
            add_rec(
                "Irrigation",
                "medium",
                f"Irrigation in progress on {z['name']}",
                f"Moisture is {z['sensors']['moisture']:.1f}% and rising toward the "
                f"{target:.0f}% target. The controller needs about {remain} more simulated "
                f"minutes to finish this cycle.",
                "Let the cycle finish. The controller closes the valve and stops the pump "
                "automatically at the target.",
                93,
                z["id"],
            )
    else:
        driest = min(zones, key=lambda z: z["sensors"]["moisture"])
        add_rec(
            "Irrigation",
            "low",
            "Soil moisture is holding steady",
            f"All four zones are above the {start_threshold:.0f}% start line. The driest "
            f"block is {driest['name']} at {driest['sensors']['moisture']:.1f}%. "
            f"Estimated 24 hour demand is {total_need:,} L across the farm.",
            "No action needed. Auto mode keeps checking every zone and starts when one drops "
            f"below {start_threshold:.0f}%.",
            92,
            driest["id"],
        )

    # Plan-ahead irrigation hint for stable-but-below-target soil.
    if (
        not rain_hold
        and urgent_pred["moisture"] >= start_threshold
        and any(z["moisture"] < target for z in per_zone)
    ):
        below = next(z for z in per_zone if z["moisture"] < target)
        add_rec(
            "Irrigation",
            "medium",
            f"Plan a short cycle for {below['zoneName']}",
            f"{below['zoneName']} is at {below['moisture']:.1f}%, under the {target:.0f}% target "
            f"but above the start line. About {below['durationMin']} minutes of drip would "
            f"refill the root zone.",
            f"Use the recommended morning or evening window, or leave Auto mode on to act when "
            f"moisture crosses {start_threshold:.0f}%.",
            91,
            below["zoneId"],
        )

    # 2. Weather risks.
    air_temp = float(weather["temp"])
    humidity = float(weather["humidity"])
    wind = float(weather["windSpeed"])
    if mode == "storm":
        add_rec(
            "Weather",
            "high",
            "Secure the field before the storm passes",
            f"Thunderstorm conditions: rain {rainfall_now:.1f} mm/h, wind {wind:.0f} km/h and "
            f"pressure {weather['pressure']:.0f} hPa. Heavy rain can pool in low rows and "
            f"lodging risk is high for maize.",
            "Open field drains, stake tall crops and keep the pump off until the storm clears.",
            94,
        )
    elif air_temp > float(settings["tempHigh"]) or mode == "heatwave":
        add_rec(
            "Weather",
            "high",
            "Protect crops from heat stress",
            f"Air temperature is {air_temp:.1f}°C with {humidity:.0f}% humidity. Heat and dry "
            f"air can raise evaporation above 8 mm per day and stress flowering tomato.",
            "Run irrigation in the early morning, spread mulch on bare beds and avoid field "
            "work between 12:00 and 16:00.",
            93,
        )
    elif air_temp > float(settings["tempHigh"]) - 3:
        add_rec(
            "Weather",
            "medium",
            "Warm afternoon ahead - watch crop water use",
            f"Air temperature is {air_temp:.1f}°C and rising. Evaporation will be higher "
            f"than the seasonal average this afternoon.",
            "Prefer an early morning or evening cycle. Check that the mulch layer is intact.",
            88,
        )

    if wind > float(settings["windHigh"]):
        add_rec(
            "Weather",
            "medium",
            "Delay foliar sprays until the wind drops",
            f"Wind speed is {wind:.0f} km/h, above the safe spraying limit of "
            f"{settings['windHigh']:.0f} km/h. Spray drift will be high.",
            "Postpone spraying until wind falls below 20 km/h, usually early morning or after dusk.",
            90,
        )

    if humidity >= 80 or raining:
        if 14 <= air_temp <= 34:
            add_rec(
                "Crop Care",
                "medium",
                "Watch for fungal disease pressure",
                f"Relative humidity is {humidity:.0f}% with a temperature of {air_temp:.1f}°C. "
                f"Leaf wetness favours blight, downy mildew and powdery mildew.",
                "Scout lower leaves and fruit clusters early. Avoid overhead watering and keep "
                "the canopy ventilated.",
                87,
            )

    # 3. Crop care for the most stressed block.
    crop_title, crop_action = _short_crop_title(urgent_zone)
    add_rec(
        "Crop Care",
        "medium" if urgent_pred["moisture"] < target else "low",
        crop_title,
        f"{urgent_zone['name']} ({urgent_zone['variety']}, {urgent_zone['area']} acres) is at "
        f"{urgent_zone['stage']} on {urgent_zone['soil']} soil. Current moisture: "
        f"{urgent_zone['sensors']['moisture']:.1f}%.",
        crop_action,
        88,
        urgent_zone["id"],
    )

    # 4. Nutrients, pH and salinity.
    deficit_zones: list[tuple[dict[str, Any], list[str], list[str]]] = []
    for zone in zones:
        s = zone["sensors"]
        missing, notes = [], []
        if s["nitrogen"] < 42:
            missing.append("N")
            notes.append(f"N {s['nitrogen']:.0f} mg/kg (target > 42)")
        if s["phosphorus"] < 26:
            missing.append("P")
            notes.append(f"P {s['phosphorus']:.0f} mg/kg (target > 26)")
        if s["potassium"] < 170:
            missing.append("K")
            notes.append(f"K {s['potassium']:.0f} mg/kg (target > 170)")
        if missing:
            deficit_zones.append((zone, missing, notes))

    if deficit_zones:
        worst = max(deficit_zones, key=lambda item: len(item[1]))
        zone, missing, notes = worst
        severe = any(
            (zone["sensors"]["nitrogen"] < 32)
            or (zone["sensors"]["phosphorus"] < 18)
            or (zone["sensors"]["potassium"] < 120)
            for _ in [0]
        )
        add_rec(
            "Nutrient",
            "high" if severe or len(missing) >= 2 else "medium",
            f"Correct {' + '.join(missing)} deficit in {zone['name']}",
            f"Soil tests show {', '.join(notes)}. Low nutrient status limits root growth and "
            f"lowers water-use efficiency for {zone['crop']}.",
            "Apply a balanced water-soluble NPK blend through fertigation within 2 days, then "
            "re-test the block.",
            90,
            zone["id"],
        )
    else:
        avg_n = float(np.mean([z["sensors"]["nitrogen"] for z in zones]))
        avg_p = float(np.mean([z["sensors"]["phosphorus"] for z in zones]))
        avg_k = float(np.mean([z["sensors"]["potassium"] for z in zones]))
        add_rec(
            "Nutrient",
            "low",
            "Nutrient levels are balanced across the farm",
            f"Farm averages are N {avg_n:.0f} mg/kg, P {avg_p:.0f} mg/kg and K {avg_k:.0f} mg/kg. "
            f"All blocks are above their sufficiency targets.",
            "Continue the current fertigation plan and re-test soil in 7 days.",
            89,
        )

    ph_zones = [
        z for z in zones if z["sensors"]["ph"] < settings["phMin"] or z["sensors"]["ph"] > settings["phMax"]
    ]
    if ph_zones:
        z = ph_zones[0]
        ph_val = z["sensors"]["ph"]
        alkaline = ph_val > settings["phMax"]
        add_rec(
            "Nutrient",
            "high" if abs(ph_val - (settings["phMax"] if alkaline else settings["phMin"])) > 0.4 else "medium",
            f"Rebalance soil pH in {z['name']}",
            f"pH is {ph_val:.2f}, outside the safe band of {settings['phMin']:.1f} - "
            f"{settings['phMax']:.1f}. {'Alkaline' if alkaline else 'Acidic'} soil locks up "
            f"phosphorus and micronutrients.",
            "Apply gypsum plus organic matter and re-test in 7 days."
            if alkaline
            else "Apply agricultural lime and re-test in 7 days.",
            88,
            z["id"],
        )

    high_ec_zones = [z for z in zones if z["sensors"]["ec"] > settings["ecHigh"]]
    watch_ec_zones = [z for z in zones if 1.8 <= z["sensors"]["ec"] <= settings["ecHigh"]]
    if high_ec_zones:
        z = max(high_ec_zones, key=lambda zz: zz["sensors"]["ec"])
        add_rec(
            "Nutrient",
            "high",
            f"Flush salts from {z['name']}",
            f"Electrical conductivity is {z['sensors']['ec']:.2f} dS/m, above the "
            f"{settings['ecHigh']:.1f} dS/m salinity limit. Salt build-up reduces water uptake.",
            "Apply a leaching irrigation with fresh water and re-check EC after 24 hours.",
            91,
            z["id"],
        )
    elif watch_ec_zones:
        z = max(watch_ec_zones, key=lambda zz: zz["sensors"]["ec"])
        add_rec(
            "Nutrient",
            "low",
            f"Watch salinity in {z['name']}",
            f"Electrical conductivity is {z['sensors']['ec']:.2f} dS/m. It is safe for now but "
            f"close to the 2.0 dS/m watch level for {z['crop']}.",
            "Keep leaching rains in mind and re-check EC at the next fertigation.",
            84,
            z["id"],
        )

    if anomaly_list:
        first = anomaly_list[0]
        add_rec(
            "Alert",
            "high",
            f"Check the {first['label'].lower()} sensor reading",
            first["message"],
            "Inspect or recalibrate the virtual sensor, then release the manual override if one is active.",
            92,
            first.get("zoneId"),
        )

    # 5. Forward-looking water outlook.
    if not rain_hold and total_need > 0:
        add_rec(
            "Irrigation",
            "low",
            "Tomorrow's water outlook",
            f"The model estimates {total_need:,} L across {sum(z['area'] for z in zones):.1f} acres "
            f"over the next 24 hours. Your buffer tank holds enough for {tank_pct_of_need}% of that "
            f"demand, so up to {tank_fills} refill(s) may be needed.",
            "Follow the recommended windows and let Auto mode execute each cycle. Refill the "
            "buffer tank when it drops below 25%.",
            90,
        )

    priority_rank = {"high": 0, "medium": 1, "low": 2}
    recs.sort(key=lambda r: priority_rank.get(r["priority"], 3))
    recs = recs[:9]

    # ------------------------------------------------------------------
    # Irrigation schedule
    # ------------------------------------------------------------------
    windows = _next_two_windows(now)
    sorted_preds = sorted(per_zone, key=lambda z: z["moisture"])
    zone_by_id = {z["id"]: z for z in zones}

    schedule: list[dict[str, Any]] = []
    forecast_hold = rain_skip and (raining or rain_chance_max >= 60 or forecast_rain_mm >= float(settings["rainHeavy"]))

    cycle = irr.get("currentCycle")
    if cycle:
        cz = zone_by_id.get(cycle["zoneId"])
        if cz:
            est_total = int(max(8, min(45, math.ceil((target - cycle["startMoisture"]) / cz["gainRate"]))))
            remaining = max(1, est_total - int(cycle.get("ticks", 0)))
            schedule.append(
                {
                    "id": "active",
                    "timeISO": now.isoformat(timespec="seconds"),
                    "timeLabel": "Now",
                    "dayLabel": "Live",
                    "label": "Active cycle",
                    "zoneId": cz["id"],
                    "zoneName": cz["name"],
                    "crop": cz["crop"],
                    "durationMin": remaining,
                    "liters": int(round(remaining * float(irr.get("targetFlow", 220)) / 10.0) * 10),
                    "status": "active",
                    "reason": f"Lifting moisture from {cycle['startMoisture']:.1f}% toward {target:.0f}%",
                }
            )

    first_zone = zone_by_id[sorted_preds[0]["zoneId"]]
    second_pred = next(
        (p for p in sorted_preds[1:] if p["zoneId"] != first_zone["id"] and p["moisture"] < target),
        None,
    )

    def _duration(zone_obj: dict[str, Any], moisture: float) -> int:
        return int(max(8, min(45, math.ceil((target - moisture) / zone_obj["gainRate"]))))

    def _slot_payload(when: datetime, index: int) -> dict[str, Any]:
        day_label = "Today" if when.date() == now.date() else "Tomorrow"
        return {
            "id": f"slot-{index}",
            "timeISO": when.isoformat(timespec="seconds"),
            "timeLabel": when.strftime("%H:%M"),
            "dayLabel": day_label,
            "label": "Morning window" if when.hour < 12 else "Evening window",
        }

    for i, when in enumerate(windows):
        slot = _slot_payload(when, i)
        if forecast_hold:
            zone_target = first_zone if i == 0 else (zone_by_id[second_pred["zoneId"]] if second_pred else first_zone)
            schedule.append(
                {
                    **slot,
                    "zoneId": zone_target["id"],
                    "zoneName": zone_target["name"],
                    "crop": zone_target["crop"],
                    "durationMin": 0,
                    "liters": 0,
                    "status": "skipped",
                    "reason": "Rain expected - cycle held to save water",
                }
            )
        elif i == 0:
            m = first_zone["sensors"]["moisture"]
            if m < target:
                dur = _duration(first_zone, m)
                schedule.append(
                    {
                        **slot,
                        "zoneId": first_zone["id"],
                        "zoneName": first_zone["name"],
                        "crop": first_zone["crop"],
                        "durationMin": dur,
                        "liters": int(round(dur * float(irr.get("targetFlow", 220)) / 10.0) * 10),
                        "status": "recommended",
                        "reason": f"Raise {first_zone['name']} from {m:.1f}% to the {target:.0f}% target",
                    }
                )
            else:
                schedule.append(
                    {
                        **slot,
                        "zoneId": None,
                        "zoneName": "All zones",
                        "crop": "No cycle needed",
                        "durationMin": 0,
                        "liters": 0,
                        "status": "optional",
                        "reason": f"Driest zone is at {m:.1f}%, above the {target:.0f}% target",
                    }
                )
        else:
            if second_pred:
                z = zone_by_id[second_pred["zoneId"]]
                m = z["sensors"]["moisture"]
                dur = _duration(z, m)
                schedule.append(
                    {
                        **slot,
                        "zoneId": z["id"],
                        "zoneName": z["name"],
                        "crop": z["crop"],
                        "durationMin": dur,
                        "liters": int(round(dur * float(irr.get("targetFlow", 220)) / 10.0) * 10),
                        "status": "recommended" if m < target - 4 else "optional",
                        "reason": f"Conditional refill: lift {z['name']} from {m:.1f}% toward {target:.0f}%",
                    }
                )
            else:
                schedule.append(
                    {
                        **slot,
                        "zoneId": None,
                        "zoneName": "All zones",
                        "crop": "Monitoring only",
                        "durationMin": 0,
                        "liters": 0,
                        "status": "optional",
                        "reason": f"No block is below the {target:.0f}% target. Auto mode keeps watching.",
                    }
                )

    return {
        "model": info,
        "summary": summary,
        "recommendations": recs,
        "schedule": schedule,
        "anomalies": anomaly_list,
        "anomalyCount": anomaly_count,
        "anomalyStatus": "attention" if anomaly_list else "clear",
        "generatedAt": now.isoformat(timespec="seconds"),
    }
