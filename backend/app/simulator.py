"""Software-only farm simulator: sensors, weather, pump, valve, tank and alerts."""

from __future__ import annotations

import copy
import json
import math
import random
import threading
from collections import deque
from datetime import datetime, timedelta
from typing import Any

import numpy as np

from . import database as db
from .ai_engine import generate_ai
from .farm import (
    ALERT_SEVERITY_RANK,
    ALERT_TYPE_META,
    FARM,
    NUMERIC_SETTINGS,
    SENSOR_LOOKUP,
    TANK_CAPACITY,
    TANK_INITIAL,
    TARGET_FLOW,
    WEATHER_MODES,
    ZONES,
)


def _now() -> datetime:
    return datetime.now().astimezone().replace(microsecond=0)


def _iso(dt: datetime) -> str:
    return dt.isoformat(timespec="seconds")


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


class Simulator:
    """Owns all runtime state. One background thread calls advance() at intervals."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.settings: dict[str, Any] = db.load_settings()
        self._loop_interval = 1.5
        self._init_runtime(started_at=_now(), load_recent=True)

    # ------------------------------------------------------------------
    # Setup / reset
    # ------------------------------------------------------------------

    def _init_runtime(self, started_at: datetime, load_recent: bool = True) -> None:
        self.running = True
        self.speed = 1
        self.tick_count = 0
        self.started_at = _iso(started_at)
        self.last_tick_at = _iso(started_at)

        self.mode = "auto"
        self.weather_mode = "auto"
        self.pump_on = False
        self.valve_open = False
        self.flow_rate = 0.0
        self.pressure = 0.0
        self.pump_rpm = 0
        self.tank_capacity = TANK_CAPACITY
        self.tank_level = TANK_INITIAL
        self.target_flow = TARGET_FLOW
        self.min_tank_reserve = max(100.0, self.tank_capacity * 0.015)
        self.water_used_today = 0.0
        self.water_day = started_at.date()
        self.current_cycle: dict[str, Any] | None = None
        self.events: list[dict[str, Any]] = db.fetch_events(12)

        self.selected_zone_id = "z1"
        self.active_zone_id: str | None = None
        self.overrides: dict[str, float] = {}
        self.faults: dict[str, bool] = {"pumpFailure": False}
        self.zero_flow_ticks = 0
        self.status = "Idle"
        self.alerts_runtime: dict[str, dict[str, Any]] = {}
        self._history_count = db.history_count()

        self.zones: list[dict[str, Any]] = []
        for meta in ZONES:
            zone = {k: copy.deepcopy(v) for k, v in meta.items() if k != "initial"}
            zone["sensors"] = {k: float(v) for k, v in meta["initial"].items()}
            zone["basePh"] = float(meta["initial"]["ph"])
            zone["baseEc"] = float(meta["initial"]["ec"])
            self.zones.append(zone)

        self.weather: dict[str, Any] = {}
        self._update_weather(started_at)
        self._apply_overrides()
        self.ai: dict[str, Any] = {}
        if load_recent:
            self.recent: deque[dict[str, Any]] = deque(db.recent_history(45), maxlen=60)
        else:
            self.recent = deque(maxlen=60)
        self._recompute_now(started_at)

    def _reset_runtime(self) -> None:
        """Reset the simulation, keeping running state and speed."""
        with self._lock:
            running, speed = self.running, self.speed
            now = _now()
            db.resolve_all_alerts(_iso(now))
            self._init_runtime(started_at=now, load_recent=True)
            self.running, self.speed = running, speed
            self._recompute_now(now)

    def reset_full_demo(self) -> None:
        with self._lock:
            running, speed = self.running, self.speed
            now = _now()
            db.reset_demo_data()
            self.settings = db.load_settings()
            self._init_runtime(started_at=now, load_recent=True)
            self.running, self.speed = running, speed
            self._recompute_now(now)

    # ------------------------------------------------------------------
    # Small helpers
    # ------------------------------------------------------------------

    def _find_zone(self, zone_id: str | None) -> dict[str, Any] | None:
        if not zone_id:
            return None
        return next((z for z in self.zones if z["id"] == zone_id), None)

    def _active_zone(self) -> dict[str, Any] | None:
        return self._find_zone(self.active_zone_id)

    def _thresholds(self) -> dict[str, float]:
        s = self.settings
        return {
            "start": float(s["moistureStart"]),
            "target": float(s["moistureTarget"]),
            "critical": float(s["moistureCritical"]),
            "rainSkip": bool(s.get("rainSkip", True)),
        }

    def _rain_block(self) -> bool:
        t = self._thresholds()
        raining = bool(self.weather.get("rainDetected", False)) or float(self.weather.get("rainfall", 0)) >= 0.5
        return t["rainSkip"] and raining

    def _zone_ndvi(self, zone: dict[str, Any]) -> float:
        s = zone["sensors"]
        nutrient_idx = (
            0.5 * min(s["nitrogen"], 60.0) / 60.0
            + 0.25 * min(s["phosphorus"], 40.0) / 40.0
            + 0.25 * min(s["potassium"], 260.0) / 260.0
        )
        ndvi = 0.42 + 0.0045 * s["moisture"] + 0.12 * nutrient_idx
        if zone["crop"] == "Grapes":
            ndvi += 0.02
        return round(float(np.clip(ndvi, 0.32, 0.92)), 3)

    def _ndvi_label(self, ndvi: float) -> str:
        if ndvi >= 0.72:
            return "Excellent"
        if ndvi >= 0.64:
            return "Good"
        if ndvi >= 0.55:
            return "Moderate"
        return "Stressed"

    # ------------------------------------------------------------------
    # Weather simulation
    # ------------------------------------------------------------------

    def _raw_weather(self, mode: str, hour: float, tick: int) -> dict[str, float | str]:
        solar = max(0.0, math.sin(math.pi * (hour - 6.0) / 12.0)) if 6.0 <= hour <= 18.0 else 0.0
        diurnal = math.sin(2 * math.pi * (hour - 9.0) / 24.0)
        noise = lambda sd=1.0: float(np.random.normal(0, sd))  # noqa: E731
        uv = 0.0

        if mode == "clear":
            temp = 26.0 + 6.0 * diurnal + noise(0.15)
            humidity = 56.0 - 1.6 * (temp - 25.0) + noise(1.2)
            light = 102000.0 * solar
            wind = 5.5 + 5.5 * solar + noise(0.7)
            pressure = 1015.0 + 0.5 * math.sin(tick * 0.04) + noise(0.2)
            rainfall = 0.0
            condition = "Sunny" if solar > 0.08 else "Clear night"
            uv = 11.0 * solar
        elif mode == "partly_cloudy":
            temp = 25.6 + 6.0 * diurnal + noise(0.2)
            humidity = 64.0 - 1.5 * (temp - 25.0) + noise(1.4)
            light = 80000.0 * solar * (0.9 + 0.08 * math.sin(tick * 0.21))
            wind = 7.5 + 5.0 * solar + noise(0.8)
            pressure = 1013.0 + 0.6 * math.sin(tick * 0.04) + noise(0.2)
            rainfall = 0.0
            condition = "Partly cloudy" if solar > 0.05 else "Clear night"
            uv = 8.5 * solar
        elif mode == "cloudy":
            temp = 23.2 + 4.8 * diurnal + noise(0.2)
            humidity = 79.0 - 1.1 * (temp - 23.0) + noise(1.6)
            light = 38000.0 * solar + noise(300) if solar > 0 else 0.0
            wind = 10.0 + 3.0 * solar + noise(0.9)
            pressure = 1010.0 + 0.8 * math.sin(tick * 0.05) + noise(0.3)
            rainfall = 0.0
            condition = "Overcast"
            uv = 3.5 * solar
        elif mode == "rainy":
            temp = 21.5 + 3.4 * diurnal + noise(0.2)
            humidity = _clamp(90.0 + 5.0 * diurnal + noise(1.5), 82, 98)
            light = 25000.0 * solar * (0.8 + 0.1 * math.sin(tick * 0.1))
            wind = 14.0 + 4.0 * solar + noise(1.2)
            pressure = 1006.0 + 1.0 * math.sin(tick * 0.05) + noise(0.3)
            rainfall = _clamp(7.0 + 3.2 * math.sin(tick * 0.17) + noise(0.8), 1.2, 13.5)
            condition = "Light rain" if rainfall < 8.0 else "Moderate rain"
            uv = 1.8 * solar
        elif mode == "storm":
            temp = 20.5 + 3.0 * diurnal + noise(0.25)
            humidity = _clamp(95.0 + noise(1.5), 88, 99)
            light = 15000.0 * solar * (0.75 + 0.14 * math.sin(tick * 0.3))
            wind = _clamp(36.0 + 8.0 * math.sin(tick * 0.19) + noise(2.0), 24, 60)
            pressure = 999.0 + 1.6 * math.sin(tick * 0.15) + noise(0.4)
            rainfall = _clamp(25.0 + 9.5 * math.sin(tick * 0.23) + noise(1.6), 15.5, 42.0)
            condition = "Thunderstorm"
            uv = 1.0 * solar
        elif mode == "heatwave":
            temp = 40.0 + 4.0 * diurnal + noise(0.3)
            humidity = _clamp(34.0 - 1.0 * (temp - 38.0) + noise(1.0), 14, 46)
            light = 112000.0 * solar
            wind = 7.0 + 3.0 * solar + noise(0.8)
            pressure = 1007.0 + 0.6 * math.sin(tick * 0.04) + noise(0.2)
            rainfall = 0.0
            condition = "Heatwave"
            uv = 12.0 * solar
        else:  # auto
            temp = 25.0 + 6.0 * diurnal + noise(0.2)
            humidity = _clamp(66.0 - 1.6 * (temp - 25.0) + noise(1.5), 28, 92)
            partly = (tick // 18) % 3 == 0
            light = 95000.0 * solar * (0.76 if partly else 1.0)
            wind = 6.0 + 5.0 * solar + noise(0.8)
            pressure = 1013.8 + 0.6 * math.sin(tick * 0.04) + noise(0.2)
            rainfall = 0.0
            if solar > 0.12:
                condition = "Partly cloudy" if partly else "Sunny"
            else:
                condition = "Clear night"
            uv = (8.0 if partly else 10.5) * solar

        return {
            "temp": round(temp, 1),
            "humidity": round(float(_clamp(humidity, 8, 100)), 0),
            "rainfall": round(max(0.0, float(rainfall)), 2),
            "windSpeed": round(max(0.0, float(wind)), 1),
            "light": round(max(0.0, float(light)), 0),
            "pressure": round(float(pressure), 1),
            "condition": condition,
            "uvBase": float(uv),
        }

    def _forecast_conditions(self, mode: str, index: int) -> tuple[int, float]:
        if mode == "storm":
            return int(_clamp(92 - index, 62, 96)), 0.0  # rainfall comes from raw value
        if mode == "rainy":
            return int(_clamp(84 - index * 2, 54, 88)), 0.0
        if mode == "cloudy":
            return 36 + (index % 3) * 4, 0.0
        if mode == "partly_cloudy":
            return 16 + (index % 3) * 3, 0.0
        if mode == "heatwave":
            return 3, 0.0
        if mode == "clear":
            return 4, 0.0
        return 8 + (index * 3) % 8, 0.0

    def _update_weather(self, now: datetime) -> None:
        hour = now.hour + now.minute / 60.0 + now.second / 3600.0
        raw = self._raw_weather(self.weather_mode, hour, self.tick_count)
        self.weather = {
            "mode": self.weather_mode,
            "temp": float(raw["temp"]),
            "humidity": float(raw["humidity"]),
            "rainfall": float(raw["rainfall"]),
            "windSpeed": float(raw["windSpeed"]),
            "light": float(raw["light"]),
            "pressure": float(raw["pressure"]),
            "condition": str(raw["condition"]),
            "uvBase": float(raw["uvBase"]),
        }

        forecast = []
        for i in range(1, 13):
            t = now.replace(second=0, microsecond=0) + timedelta(hours=2 * i)
            f_hour = t.hour + t.minute / 60.0
            f_tick = self.tick_count + i * 9
            f_raw = self._raw_weather(self.weather_mode, f_hour, f_tick)
            chance, _ = self._forecast_conditions(self.weather_mode, i)
            f_rain = float(f_raw["rainfall"]) if self.weather_mode in ("rainy", "storm") else 0.0
            f_condition = str(f_raw["condition"])
            if self.weather_mode == "auto":
                f_condition = "Partly cloudy" if i % 3 == 0 else ("Sunny" if 0.12 < math.sin(math.pi * ((t.hour + t.minute / 60.0) - 6.0) / 12.0) else "Clear night")
                if not (6 <= (t.hour + t.minute / 60.0) <= 18):
                    f_condition = "Clear night"
            forecast.append(
                {
                    "timeISO": _iso(t),
                    "timeLabel": t.strftime("%H:%M"),
                    "temp": round(float(f_raw["temp"]), 1),
                    "condition": f_condition,
                    "rainChance": int(chance),
                    "rainfall": round(f_rain, 2),
                    "humidity": int(round(float(f_raw["humidity"]))),
                    "windSpeed": round(float(f_raw["windSpeed"]), 1),
                    "light": round(float(f_raw["light"]), 0),
                }
            )
        self.weather["forecast"] = forecast
        self._finalize_weather()

    def _finalize_weather(self) -> None:
        w = self.weather
        if not w:
            return
        for key, digits in (
            ("temp", 1), ("humidity", 0), ("rainfall", 2), ("windSpeed", 1),
            ("light", 0), ("pressure", 1),
        ):
            w[key] = round(float(w[key]), digits)
        temp = float(w["temp"])
        humidity = float(w["humidity"])
        wind = float(w["windSpeed"])
        light = float(w["light"])
        w["rainDetected"] = bool(float(w["rainfall"]) >= 0.5)
        if temp >= 27:
            feels = temp + 0.05 * (humidity - 45.0)
        else:
            feels = temp - 0.02 * max(0.0, wind - 5.0)
        w["feelsLike"] = round(feels, 1)
        w["dewPoint"] = round(temp - (100.0 - humidity) / 5.0, 1)
        w["uvIndex"] = int(round(_clamp(light / 10000.0, 0.0, 12.0)))
        w["windDirection"] = int((120 + self.tick_count * 4) % 360)
        w["daylight"] = bool(6.0 <= (datetime.now().astimezone().hour + datetime.now().astimezone().minute / 60.0) <= 18.0)
        w["mode"] = self.weather_mode
        w["modeLabel"] = WEATHER_MODES.get(self.weather_mode, {}).get("label", self.weather_mode)

        # If a manual rain override contradicts the selected sky condition, show rain.
        if w["rainDetected"] and w["condition"] in (
            "Sunny", "Clear night", "Partly cloudy", "Overcast", "Heatwave",
        ):
            rain = float(w["rainfall"])
            heavy = float(self.settings["rainHeavy"])
            if rain >= heavy * 1.5:
                w["condition"] = "Heavy rain"
            elif rain >= 8.0:
                w["condition"] = "Moderate rain"
            else:
                w["condition"] = "Light rain"

    def _apply_overrides(self) -> None:
        for key, value in self.overrides.items():
            try:
                if key.startswith("weather."):
                    field = key.split(".", 1)[1]
                    if field in ("temp", "humidity", "rainfall", "windSpeed", "light", "pressure"):
                        self.weather[field] = float(value)
                elif "." in key:
                    zone_id, field = key.split(".", 1)
                    zone = self._find_zone(zone_id)
                    if zone and field in zone["sensors"]:
                        zone["sensors"][field] = float(value)
            except (ValueError, TypeError):
                continue
        self._finalize_weather()

    # ------------------------------------------------------------------
    # Irrigation hardware / controller
    # ------------------------------------------------------------------

    def _start_cycle(self, zone: dict[str, Any], trigger: str, now: datetime) -> None:
        self.active_zone_id = zone["id"]
        self.valve_open = True
        self.pump_on = True
        self.zero_flow_ticks = 0
        self.current_cycle = {
            "zoneId": zone["id"],
            "zoneName": zone["name"],
            "crop": zone["crop"],
            "startedAt": _iso(now),
            "startMoisture": round(float(zone["sensors"]["moisture"]), 1),
            "ticks": 0,
            "liters": 0.0,
            "trigger": trigger,
        }

    def _finish_cycle(
        self, status: str, now: datetime, note: str = "", stop_actuators: bool = True
    ) -> dict[str, Any] | None:
        cycle = self.current_cycle
        if not cycle:
            return None
        zone = self._find_zone(cycle["zoneId"])
        end_moisture = float(zone["sensors"]["moisture"]) if zone else float(cycle["startMoisture"])
        default_notes = {
            "completed": "Target moisture reached",
            "rain_delay": "Rain detected - cycle stopped to save water",
            "tank_empty": "Buffer tank ran empty",
            "fault": "Pump did not deliver water",
            "stopped": "Stopped by operator",
        }
        event = {
            "zoneId": cycle["zoneId"],
            "zoneName": cycle["zoneName"],
            "startedAt": cycle["startedAt"],
            "endedAt": _iso(now),
            "durationMin": int(max(1, cycle["ticks"])),
            "liters": round(float(cycle["liters"]), 0),
            "startMoisture": round(float(cycle["startMoisture"]), 1),
            "endMoisture": round(end_moisture, 1),
            "trigger": cycle["trigger"],
            "status": status,
            "note": note or default_notes.get(status, ""),
        }
        try:
            event["id"] = db.insert_event(event)
        except Exception:
            event["id"] = int(now.timestamp() * 1000)
        self.events.insert(0, event)
        self.events = self.events[:12]
        self.current_cycle = None
        if stop_actuators:
            self.pump_on = False
            self.valve_open = False
            self.flow_rate = 0.0
            self.pressure = 0.0
            self.pump_rpm = 0
            self.zero_flow_ticks = 0
            self.active_zone_id = None if self.mode == "auto" else self.selected_zone_id
        return event

    def _update_flow(self, count_zero: bool = True) -> None:
        tank_ok = self.tank_level > 0.5
        if self.pump_on and self.valve_open and tank_ok and not self.faults["pumpFailure"]:
            jitter = random.uniform(0.985, 1.015)
            self.flow_rate = round(self.target_flow * jitter, 1)
            self.pressure = round(2.15 + random.uniform(-0.07, 0.07), 2)
            self.pump_rpm = 2850
            self.zero_flow_ticks = 0
        else:
            self.flow_rate = 0.0
            self.pressure = 0.0
            self.pump_rpm = 1800 if self.pump_on else 0
            if self.pump_on and self.valve_open:
                if count_zero:
                    self.zero_flow_ticks += 1
            else:
                self.zero_flow_ticks = 0

    def _controller(self, now: datetime) -> None:
        thresholds = self._thresholds()
        start, target, critical = thresholds["start"], thresholds["target"], thresholds["critical"]
        rain_block = self._rain_block()
        demand = [z for z in self.zones if z["sensors"]["moisture"] < start]
        tank_empty = self.tank_level <= self.min_tank_reserve

        if self.mode == "auto":
            if self.faults["pumpFailure"]:
                if self.current_cycle:
                    self._finish_cycle("fault", now, "Pump failed during an automatic cycle")
                self.pump_on = False
                self.valve_open = False
                self.flow_rate = 0.0
                self.zero_flow_ticks = 0
                self.active_zone_id = None
                if demand and not rain_block:
                    self.status = "Fault - pump not delivering water"
                elif rain_block:
                    self.status = "Rain delay - irrigation paused"
                else:
                    self.status = "Monitoring - pump fault active"
                return

            if self.current_cycle:
                zone = self._active_zone()
                if zone is None:
                    self._finish_cycle("stopped", now, "Zone not found")
                elif zone["sensors"]["moisture"] >= target:
                    self._finish_cycle("completed", now)
                elif rain_block:
                    self._finish_cycle("rain_delay", now)
                elif self.tank_level <= 0:
                    self._finish_cycle("tank_empty", now)
                elif self.current_cycle["ticks"] >= 45:
                    self._finish_cycle("stopped", now, "Safety limit of 45 simulated minutes reached")

            if self.current_cycle is None:
                if not demand:
                    self.pump_on = False
                    self.valve_open = False
                    self.active_zone_id = None
                    self.status = "Monitoring - moisture optimal"
                elif rain_block:
                    self.pump_on = False
                    self.valve_open = False
                    self.active_zone_id = None
                    self.status = "Rain delay - waiting for rain to pass"
                elif tank_empty:
                    self.pump_on = False
                    self.valve_open = False
                    self.active_zone_id = None
                    self.status = "Tank empty - refill needed"
                else:
                    target_zone = min(demand, key=lambda z: (z["sensors"]["moisture"], z["id"]))
                    self._start_cycle(target_zone, "auto", now)

            if self.current_cycle:
                active = self._active_zone()
                if active:
                    self.status = f"Irrigating {active['name']}"
        else:
            # Manual mode: the operator controls pump and valve through the API.
            if self.current_cycle and not (self.pump_on and self.valve_open):
                self._finish_cycle("stopped", now, "Stopped by operator", stop_actuators=False)
            if self.pump_on and self.valve_open:
                zone = self._active_zone()
                if zone is None:
                    self.active_zone_id = self.selected_zone_id
                    zone = self._active_zone()
                if zone and self.current_cycle is None:
                    self._start_cycle(zone, "manual", now)
                if self.current_cycle and self.current_cycle["ticks"] >= 90:
                    self._finish_cycle("stopped", now, "Safety limit of 90 simulated minutes reached")
                if zone:
                    self.status = f"Manual irrigation - {zone['name']}"
            elif self.valve_open:
                self.status = "Valve open - pump off"
            else:
                self.status = "Manual mode - idle"

    def _natural_dynamics(self, now: datetime) -> None:
        w = self.weather
        air_temp = float(w["temp"])
        humidity = float(w["humidity"])
        wind = float(w["windSpeed"])
        light = float(w["light"])
        raining = bool(w["rainDetected"])
        rainfall = float(w["rainfall"])

        # Evapotranspiration multiplier relative to a mild reference day.
        et = (
            0.52
            + 0.032 * (air_temp - 24.0)
            + 0.008 * (wind - 8.0)
            - 0.010 * (humidity - 55.0)
            + 0.004 * (light / 1000.0 - 50.0)
        )
        et = _clamp(et, 0.22, 2.6)
        rain_gain = rainfall * 0.022 * (0.85 + 0.3 * random.random()) if raining else 0.0
        cloud_damp = 0.78 if (raining or self.weather_mode in ("cloudy", "rainy", "storm")) else 1.0

        for zone in self.zones:
            s = zone["sensors"]
            dry = zone["dryRate"] * et * cloud_damp
            moisture = s["moisture"] - dry + rain_gain
            s["moisture"] = round(_clamp(moisture, 3.0, 96.0), 3)

            target_soil_temp = air_temp - 1.2 - (0.5 if raining else 0.0)
            s["temp"] = round(
                _clamp(s["temp"] + (target_soil_temp - s["temp"]) * 0.065 + random.gauss(0, 0.025), 8.0, 48.0),
                3,
            )

            base_ph = float(zone["basePh"])
            s["ph"] = round(_clamp(s["ph"] + (base_ph - s["ph"]) * 0.004 + random.gauss(0, 0.003), 3.5, 9.5), 3)

            s["nitrogen"] = round(_clamp(s["nitrogen"] - 0.011 * et - (0.008 if raining else 0.0), 8.0, 110.0), 3)
            s["phosphorus"] = round(_clamp(s["phosphorus"] - 0.005 * et, 4.0, 90.0), 3)
            s["potassium"] = round(_clamp(s["potassium"] - 0.017 * et - (0.012 if raining else 0.0), 35.0, 360.0), 3)

            base_ec = float(zone["baseEc"])
            ec_target = base_ec + (42.0 - s["moisture"]) * 0.010 + (s["nitrogen"] - 45.0) * 0.004
            s["ec"] = round(
                _clamp(s["ec"] + (ec_target - s["ec"]) * 0.018 + random.gauss(0, 0.003) - (0.004 if raining else 0.0), 0.15, 4.5),
                3,
            )

    def _post_dynamics(self, now: datetime) -> None:
        # Detect a dry-running pump (blocked line, empty tank or injected fault).
        if self.pump_on and self.valve_open and self.zero_flow_ticks >= 2 and self.mode == "manual":
            tank_empty = self.tank_level <= 1.0
            status = "tank_empty" if tank_empty else "fault"
            note = "Buffer tank ran empty during a manual cycle" if tank_empty else "Pump did not deliver water"
            self._finish_cycle(status, now, note)
            self.status = "Tank empty - refill needed" if tank_empty else "Fault - no water flow"
        elif self.current_cycle and self.tank_level <= 0.0:
            self._finish_cycle("tank_empty", now)
            self.status = "Tank empty - refill needed"

    def _step(self, now: datetime, compute_ai: bool = True) -> None:
        self._update_day(now)
        self._update_weather(now)
        self._apply_overrides()
        self._controller(now)
        self._update_flow(count_zero=True)

        flow = self.flow_rate
        if flow > 0.0:
            zone = self._active_zone()
            if zone:
                zone["sensors"]["moisture"] = round(
                    _clamp(zone["sensors"]["moisture"] + zone["gainRate"], 3.0, 96.0), 3
                )
            self.tank_level = max(0.0, self.tank_level - flow)
            self.water_used_today += flow
            if self.current_cycle:
                self.current_cycle["ticks"] += 1
                self.current_cycle["liters"] += flow
        # A held moisture override is re-applied below, but water still leaves the tank.
        self._natural_dynamics(now)
        self._apply_overrides()
        self._post_dynamics(now)
        self._evaluate_alerts(now)
        if compute_ai:
            self._refresh_ai(now)

        record = self._history_record(now)
        try:
            db.insert_history(record)
            self._history_count += 1
        except Exception:
            pass
        self.recent.append(self._recent_point(record))
        self.tick_count += 1
        self.last_tick_at = _iso(now)

    def _update_day(self, now: datetime) -> None:
        if now.date() != self.water_day:
            self.water_day = now.date()
            self.water_used_today = 0.0

    def advance(self, steps: int = 1) -> None:
        if not self.running:
            return
        with self._lock:
            if not self.running:
                return
            steps = max(1, int(steps))
            now = _now()
            for i in range(steps):
                self._step(now, compute_ai=(i == steps - 1))

    def _recompute_now(self, now: datetime) -> None:
        """Refresh derived state after an input change, without advancing physics."""
        self._apply_overrides()
        self._controller(now)
        self._update_flow(count_zero=False)
        self._evaluate_alerts(now)
        self._refresh_ai(now)

    # ------------------------------------------------------------------
    # History
    # ------------------------------------------------------------------

    def _history_record(self, now: datetime) -> dict[str, Any]:
        sensors = [z["sensors"] for z in self.zones]
        avg = lambda key: float(np.mean([s[key] for s in sensors]))  # noqa: E731
        zone_moistures = {z["id"]: round(float(z["sensors"]["moisture"]), 2) for z in self.zones}
        return {
            "ts": _iso(now),
            "air_temp": round(float(self.weather["temp"]), 2),
            "humidity": round(float(self.weather["humidity"]), 1),
            "rainfall": round(float(self.weather["rainfall"]), 2),
            "wind_speed": round(float(self.weather["windSpeed"]), 1),
            "light": round(float(self.weather["light"]), 0),
            "pressure": round(float(self.weather["pressure"]), 1),
            "avg_moisture": round(avg("moisture"), 2),
            "avg_soil_temp": round(avg("temp"), 2),
            "ph": round(avg("ph"), 2),
            "ec": round(avg("ec"), 2),
            "nitrogen": round(avg("nitrogen"), 1),
            "phosphorus": round(avg("phosphorus"), 1),
            "potassium": round(avg("potassium"), 1),
            "tank_percent": round(self.tank_level / self.tank_capacity * 100.0, 1),
            "flow_rate": round(float(self.flow_rate), 1),
            "water_used": round(float(self.water_used_today), 0),
            "ndvi": round(float(np.mean([self._zone_ndvi(z) for z in self.zones])), 3),
            "zone_moistures": json.dumps(zone_moistures),
        }

    def _recent_point(self, record: dict[str, Any]) -> dict[str, Any]:
        try:
            zones = json.loads(record["zone_moistures"])
        except (KeyError, TypeError, json.JSONDecodeError):
            zones = {}
        point = {
            "ts": record["ts"],
            "airTemp": record["air_temp"],
            "humidity": record["humidity"],
            "rainfall": record["rainfall"],
            "windSpeed": record["wind_speed"],
            "light": record["light"],
            "pressure": record["pressure"],
            "moisture": record["avg_moisture"],
            "soilTemp": record["avg_soil_temp"],
            "ph": record["ph"],
            "ec": record["ec"],
            "nitrogen": record["nitrogen"],
            "phosphorus": record["phosphorus"],
            "potassium": record["potassium"],
            "tankPercent": record["tank_percent"],
            "flowRate": record["flow_rate"],
            "waterUsed": record["water_used"],
            "ndvi": record["ndvi"],
        }
        for zone_id in ("z1", "z2", "z3", "z4"):
            point[zone_id] = round(float(zones.get(zone_id, 0.0)), 2)
        return point

    # ------------------------------------------------------------------
    # Alerts
    # ------------------------------------------------------------------

    def _notification_enabled(self, alert_type: str) -> bool:
        meta = ALERT_TYPE_META.get(alert_type)
        if not meta:
            return False
        prefs = self.settings.get("notifications", {})
        return bool(prefs.get(meta["notificationKey"], True))

    def _alert_specs(self) -> list[dict[str, Any]]:
        s = self.settings
        w = self.weather
        specs: list[dict[str, Any]] = []
        start = float(s["moistureStart"])
        target = float(s["moistureTarget"])
        critical = float(s["moistureCritical"])

        # 1. Low soil moisture and 5. Abnormal soil pH, per zone.
        for zone in self.zones:
            z = zone["sensors"]
            moisture = float(z["moisture"])
            if moisture < start and self._notification_enabled("low_moisture"):
                is_critical = moisture < critical
                threshold = critical if is_critical else start
                if is_critical:
                    title = f"Critically low soil moisture in {zone['name']}"
                    message = (
                        f"{zone['crop']} soil moisture is {moisture:.1f}%, below the critical line of "
                        f"{critical:.0f}%. Irrigate this block now and check that the pump and valve are working."
                    )
                else:
                    title = f"Low soil moisture in {zone['name']}"
                    message = (
                        f"{zone['crop']} soil moisture is {moisture:.1f}%, below the {start:.0f}% start line. "
                        f"Auto mode will irrigate when the pump, valve and tank are ready."
                    )
                specs.append(
                    {
                        "rule_key": f"low_moisture:{zone['id']}",
                        "type": "low_moisture",
                        "severity": "critical" if is_critical else "warning",
                        "title": title,
                        "message": message,
                        "zone_id": zone["id"],
                        "value": round(moisture, 1),
                        "threshold": threshold,
                    }
                )

            ph = float(z["ph"])
            ph_min, ph_max = float(s["phMin"]), float(s["phMax"])
            if (ph < ph_min or ph > ph_max) and self._notification_enabled("abnormal_ph"):
                too_low = ph < ph_min
                offset = (ph_min - ph) if too_low else (ph - ph_max)
                is_critical = offset >= 0.5
                direction = "too acidic" if too_low else "too alkaline"
                advice = (
                    "Apply agricultural lime and re-test in 7 days."
                    if too_low
                    else "Apply gypsum with organic matter and re-test in 7 days."
                )
                specs.append(
                    {
                        "rule_key": f"abnormal_ph:{zone['id']}",
                        "type": "abnormal_ph",
                        "severity": "critical" if is_critical else "warning",
                        "title": f"Soil pH too {'low' if too_low else 'high'} in {zone['name']}",
                        "message": (
                            f"Soil pH is {ph:.2f}, {direction} for the safe range "
                            f"{ph_min:.1f} - {ph_max:.1f}. {advice}"
                        ),
                        "zone_id": zone["id"],
                        "value": round(ph, 2),
                        "threshold": ph_min if too_low else ph_max,
                    }
                )

        # 2. High temperature.
        temp = float(w["temp"])
        temp_high = float(s["tempHigh"])
        if temp > temp_high and self._notification_enabled("high_temperature"):
            is_critical = temp > temp_high + 5.0
            specs.append(
                {
                    "rule_key": "high_temperature",
                    "type": "high_temperature",
                    "severity": "critical" if is_critical else "warning",
                    "title": f"High temperature - {temp:.1f}°C",
                    "message": (
                        f"Air temperature is {temp:.1f}°C at {w['humidity']:.0f}% humidity, above the "
                        f"{temp_high:.0f}°C threshold. Irrigate early, add mulch and protect field workers "
                        f"from midday heat."
                    ),
                    "zone_id": None,
                    "value": round(temp, 1),
                    "threshold": temp_high,
                }
            )

        # 3. Low water tank.
        tank_pct = self.tank_level / self.tank_capacity * 100.0
        tank_low, tank_critical = float(s["tankLow"]), float(s["tankCritical"])
        if tank_pct < tank_low and self._notification_enabled("low_tank"):
            is_critical = tank_pct < tank_critical
            specs.append(
                {
                    "rule_key": "low_tank",
                    "type": "low_tank",
                    "severity": "critical" if is_critical else "warning",
                    "title": "Critical water level in buffer tank" if is_critical else "Buffer tank water level is low",
                    "message": (
                        f"The tank is at {tank_pct:.1f}% ({self.tank_level:,.0f} L of "
                        f"{self.tank_capacity:,.0f} L). "
                        + (
                            "Refill now. The pump will stop at the reserve level to avoid running dry."
                            if is_critical
                            else "Plan a refill soon so irrigation is not interrupted."
                        )
                    ),
                    "zone_id": None,
                    "value": round(tank_pct, 1),
                    "threshold": tank_critical if is_critical else tank_low,
                }
            )

        # 4. Heavy rainfall.
        rainfall = float(w["rainfall"])
        rain_heavy = float(s["rainHeavy"])
        if rainfall >= rain_heavy and self._notification_enabled("heavy_rain"):
            is_critical = rainfall >= rain_heavy * 1.65
            specs.append(
                {
                    "rule_key": "heavy_rain",
                    "type": "heavy_rain",
                    "severity": "critical" if is_critical else "warning",
                    "title": f"Heavy rainfall - {rainfall:.1f} mm/h",
                    "message": (
                        f"The rain gauge reads {rainfall:.1f} mm/h, above the {rain_heavy:.0f} mm/h "
                        f"heavy-rain line. Check field drains and young transplants. "
                        f"{'Auto irrigation is paused while the rain sensor is wet.' if s.get('rainSkip', True) else 'Rain skip is off, so check the pump manually.'}"
                    ),
                    "zone_id": None,
                    "value": round(rainfall, 1),
                    "threshold": rain_heavy,
                }
            )

        # 6. Irrigation system failure.
        demand = [z for z in self.zones if z["sensors"]["moisture"] < start]
        sensor_dry = self.pump_on and self.valve_open and self.zero_flow_ticks >= 2
        auto_fault = self.mode == "auto" and self.faults["pumpFailure"] and bool(demand) and not self._rain_block()
        if (sensor_dry or auto_fault) and self._notification_enabled("irrigation_failure"):
            busy_zone = self._active_zone() or (min(demand, key=lambda z: z["sensors"]["moisture"]) if demand else None)
            zone_name = busy_zone["name"] if busy_zone else "the farm"
            specs.append(
                {
                    "rule_key": "irrigation_failure",
                    "type": "irrigation_failure",
                    "severity": "critical",
                    "title": "Irrigation system failure",
                    "message": (
                        f"The pump is ON and the valve is OPEN, but the flow sensor reads 0 L/min while "
                        f"{zone_name} needs water. Check the pump, prime and filter. If a simulated "
                        f"pump fault is active, clear it in Virtual Sensors and restart the cycle."
                    ),
                    "zone_id": busy_zone["id"] if busy_zone else None,
                    "value": 0.0,
                    "threshold": 1.0,
                }
            )

        # Target is used in moisture message context; keeps linter quiet if edited later.
        _ = target
        return specs

    def _evaluate_alerts(self, now: datetime) -> None:
        ts = _iso(now)
        specs = {spec["rule_key"]: spec for spec in self._alert_specs()}
        new_runtime: dict[str, dict[str, Any]] = {}
        for rule_key, spec in specs.items():
            existing = self.alerts_runtime.get(rule_key)
            if existing:
                changed = (
                    existing["severity"] != spec["severity"]
                    or existing["title"] != spec["title"]
                    or existing["message"] != spec["message"]
                )
                existing.update(
                    {
                        "type": spec["type"],
                        "severity": spec["severity"],
                        "title": spec["title"],
                        "message": spec["message"],
                        "value": spec.get("value"),
                        "threshold": spec.get("threshold"),
                    }
                )
                if changed:
                    try:
                        db.update_alert(existing["id"], spec)
                    except Exception:
                        pass
                new_runtime[rule_key] = existing
            else:
                entry = {
                    "id": 0,
                    "ts": ts,
                    "ruleKey": rule_key,
                    "type": spec["type"],
                    "severity": spec["severity"],
                    "title": spec["title"],
                    "message": spec["message"],
                    "zoneId": spec.get("zone_id"),
                    "value": spec.get("value"),
                    "threshold": spec.get("threshold"),
                    "acknowledged": False,
                    "resolved": False,
                }
                try:
                    entry["id"] = db.insert_alert(spec, ts)
                except Exception:
                    entry["id"] = -abs(hash(rule_key)) % 100000
                new_runtime[rule_key] = entry

        for rule_key in list(self.alerts_runtime.keys()):
            if rule_key not in specs:
                try:
                    db.resolve_alert(rule_key, ts)
                except Exception:
                    pass
        self.alerts_runtime = new_runtime

    def _sorted_active_alerts(self) -> list[dict[str, Any]]:
        return sorted(
            self.alerts_runtime.values(),
            key=lambda a: (ALERT_SEVERITY_RANK.get(a["severity"], 9), a["id"]),
        )

    # ------------------------------------------------------------------
    # AI refresh
    # ------------------------------------------------------------------

    def _refresh_ai(self, now: datetime) -> None:
        irr_ctx = {
            "mode": self.mode,
            "pumpOn": self.pump_on,
            "valveOpen": self.valve_open,
            "activeZoneId": self.active_zone_id,
            "flowRate": self.flow_rate,
            "targetFlow": self.target_flow,
            "tankPercent": self.tank_level / self.tank_capacity * 100.0,
            "tankLevel": self.tank_level,
            "tankCapacity": self.tank_capacity,
            "currentCycle": self.current_cycle,
            "faults": dict(self.faults),
        }
        try:
            self.ai = generate_ai(self.zones, self.weather, irr_ctx, self.settings, now)
        except Exception as exc:  # keep the simulator alive even if AI fails
            self.ai = {
                "model": {"name": "FieldSense Demand Model", "status": "error", "error": str(exc)},
                "summary": {
                    "totalNeedLiters": 0, "perZone": [], "confidence": 0,
                    "headline": "AI engine is temporarily unavailable", "urgentZoneId": None,
                    "urgentZoneName": None, "tankFillsNeeded": 0, "tankCoversPercent": 0,
                    "forecastRainMM": 0, "rainChanceMax": 0, "rainHold": False,
                    "expectedSavingsLiters": 0,
                },
                "recommendations": [],
                "schedule": [],
                "anomalies": [],
                "anomalyCount": 0,
                "anomalyStatus": "clear",
                "generatedAt": _iso(now),
            }

    # ------------------------------------------------------------------
    # Commands (called from API routes)
    # ------------------------------------------------------------------

    def set_simulation(self, action: str, speed: int | None = None) -> None:
        with self._lock:
            now = _now()
            if action == "start":
                if not self.running:
                    self.running = True
                    self.started_at = _iso(now)
            elif action == "pause":
                self.running = False
            elif action == "reset":
                self._reset_runtime()
                return
            elif action == "set_speed":
                if speed is None or int(speed) not in (1, 2, 5, 10):
                    raise ValueError("Speed must be 1, 2, 5 or 10.")
                self.speed = int(speed)
                return
            else:
                raise ValueError("Unknown simulation action.")
            self._recompute_now(now)

    def apply_scenario(self, scenario: str) -> None:
        with self._lock:
            now = _now()
            valid = {"normal", "dry_spell", "heavy_rain", "heatwave", "optimal"}
            if scenario not in valid:
                raise ValueError("Unknown scenario.")
            self.overrides = {}
            self.faults["pumpFailure"] = False
            self._abort_cycle(now, "Field scenario changed")
            seed_map = {
                "normal": {"moisture": [42.5, 31.2, 37.8, 50.6]},
                "dry_spell": {"moisture": [25.0, 20.5, 27.0, 30.0]},
                "heavy_rain": {"moisture": [40.0, 36.0, 39.0, 45.0]},
                "heatwave": {"moisture": [31.0, 28.0, 33.0, 35.0]},
                "optimal": {"moisture": [46.5, 45.0, 47.5, 49.5]},
            }
            modes = {
                "normal": "auto",
                "dry_spell": "clear",
                "heavy_rain": "storm",
                "heatwave": "heatwave",
                "optimal": "partly_cloudy",
            }
            for zone, moisture in zip(self.zones, seed_map[scenario]["moisture"]):
                zone["sensors"]["moisture"] = float(moisture)
            self.weather_mode = modes[scenario]
            self.tick_count = 0 if scenario in ("heavy_rain", "normal") else self.tick_count
            self._update_weather(now)
            self._apply_overrides()
            self._recompute_now(now)

    def _abort_cycle(self, now: datetime, note: str) -> None:
        if self.current_cycle:
            self._finish_cycle("stopped", now, note)
        self.pump_on = False
        self.valve_open = False
        self.flow_rate = 0.0
        self.pressure = 0.0
        self.pump_rpm = 0
        self.zero_flow_ticks = 0
        self.active_zone_id = None if self.mode == "auto" else self.selected_zone_id

    def set_weather_mode(self, mode: str) -> None:
        with self._lock:
            if mode not in WEATHER_MODES:
                raise ValueError("Unknown weather mode.")
            now = _now()
            self.weather_mode = mode
            for key in [k for k in self.overrides if k.startswith("weather.")]:
                self.overrides.pop(key, None)
            self._update_weather(now)
            self._apply_overrides()
            self._recompute_now(now)

    def set_fault(self, pump_failure: bool) -> None:
        with self._lock:
            now = _now()
            self.faults["pumpFailure"] = bool(pump_failure)
            self._recompute_now(now)

    def set_sensor_override(self, zone_id: str | None, sensor: str, value: float) -> None:
        with self._lock:
            if sensor in SENSOR_LOOKUP["soil"]:
                zone = self._find_zone(zone_id)
                if not zone:
                    raise ValueError("Choose a valid field zone for this sensor.")
                meta = SENSOR_LOOKUP["soil"][sensor]
                key = f"{zone['id']}.{sensor}"
            elif sensor in SENSOR_LOOKUP["weather"]:
                meta = SENSOR_LOOKUP["weather"][sensor]
                key = f"weather.{sensor}"
            else:
                raise ValueError("Unknown sensor.")
            try:
                numeric = float(value)
            except (TypeError, ValueError):
                raise ValueError("Sensor value must be a number.")
            if numeric != numeric or numeric in (float("inf"), float("-inf")):
                raise ValueError("Sensor value must be a finite number.")
            numeric = round(_clamp(numeric, float(meta["min"]), float(meta["max"])), 4)
            if sensor == "rainfall":
                numeric = round(max(0.0, numeric), 2)
            now = _now()
            self.overrides[key] = numeric
            self._apply_overrides()
            self._recompute_now(now)

    def release_overrides(self, keys: list[str] | None = None, release_all: bool = False) -> None:
        with self._lock:
            now = _now()
            if release_all:
                self.overrides = {}
            else:
                for key in keys or []:
                    if key in self.overrides:
                        self.overrides.pop(key, None)
            self._update_weather(now)
            self._apply_overrides()
            self._recompute_now(now)

    def irrigation_command(self, action: str, payload: dict[str, Any] | None = None) -> None:
        payload = payload or {}
        with self._lock:
            now = _now()
            if action == "set_mode":
                mode = payload.get("mode")
                if mode not in ("auto", "manual"):
                    raise ValueError("Mode must be 'auto' or 'manual'.")
                if mode == self.mode:
                    return
                self._abort_cycle(now, "Switched irrigation mode")
                self.mode = mode
                if mode == "manual":
                    self.active_zone_id = self.selected_zone_id
                    self.status = "Manual mode - idle"
                else:
                    self.active_zone_id = None
                    self.status = "Auto mode - monitoring"
                self._recompute_now(now)
                return

            if action == "set_zone":
                zone_id = payload.get("zoneId")
                zone = self._find_zone(zone_id)
                if not zone:
                    raise ValueError("Unknown field zone.")
                if self.mode != "manual":
                    raise ValueError("Zone selection is automatic in Auto mode.")
                if self.pump_on:
                    raise ValueError("Stop the pump before you change the zone.")
                self._abort_cycle(now, "Zone changed by operator")
                self.selected_zone_id = self.active_zone_id = zone["id"]
                self.status = f"Manual mode - {zone['name']} selected"
                self._recompute_now(now)
                return

            if action == "pump_on":
                if self.mode != "manual":
                    raise ValueError("Switch to Manual mode to control the pump directly.")
                if self.pump_on:
                    return
                if not self.valve_open:
                    raise ValueError("Open the solenoid valve before you start the pump.")
                if self.faults["pumpFailure"]:
                    raise ValueError("A simulated pump fault is active. Clear it in Virtual Sensors first.")
                if self.tank_level <= self.min_tank_reserve:
                    raise ValueError("The buffer tank is too low. Refill the tank first.")
                zone = self._active_zone() or self._find_zone(self.selected_zone_id) or self.zones[0]
                self.active_zone_id = zone["id"]
                self.pump_on = True
                self._start_cycle(zone, "manual", now)
                self._recompute_now(now)
                return

            if action == "pump_off":
                if self.mode != "manual":
                    raise ValueError("Switch to Manual mode to control the pump directly.")
                if self.current_cycle:
                    self._finish_cycle("stopped", now, "Stopped by operator", stop_actuators=False)
                self.pump_on = False
                self._recompute_now(now)
                return

            if action == "valve_open":
                if self.mode != "manual":
                    raise ValueError("Switch to Manual mode to control the valve directly.")
                self.valve_open = True
                self._recompute_now(now)
                return

            if action == "valve_close":
                if self.mode != "manual":
                    raise ValueError("Switch to Manual mode to control the valve directly.")
                if self.pump_on:
                    raise ValueError("Stop the pump before you close the valve.")
                self.valve_open = False
                self._recompute_now(now)
                return

            if action == "refill":
                self.tank_level = self.tank_capacity
                self._recompute_now(now)
                return

            raise ValueError("Unknown irrigation command.")

    def update_settings(self, updates: dict[str, Any]) -> None:
        with self._lock:
            if not isinstance(updates, dict):
                raise ValueError("Settings must be an object.")
            new = copy.deepcopy(self.settings)
            for key, value in updates.items():
                if key == "notifications":
                    if not isinstance(value, dict):
                        raise ValueError("Notification settings must be an object.")
                    for nk, nv in value.items():
                        if nk not in new["notifications"]:
                            raise ValueError(f"Unknown notification setting: {nk}")
                        new["notifications"][nk] = bool(nv)
                elif key in ("farmName", "farmerName", "location"):
                    text = str(value).strip()
                    if not text:
                        raise ValueError("Farm name, farmer name and location cannot be empty.")
                    new[key] = text[:80]
                elif key == "rainSkip":
                    new[key] = bool(value)
                elif key in NUMERIC_SETTINGS:
                    try:
                        numeric = float(value)
                    except (TypeError, ValueError):
                        raise ValueError(f"{key} must be a number.")
                    low, high = NUMERIC_SETTINGS[key]
                    if numeric < low or numeric > high:
                        raise ValueError(f"{key} must be between {low} and {high}.")
                    new[key] = round(numeric, 2)
                else:
                    raise ValueError(f"Unknown setting: {key}")

            if new["moistureTarget"] < new["moistureStart"] + 2:
                raise ValueError("The stop target must be at least 2 points above the start threshold.")
            if new["moistureCritical"] >= new["moistureStart"]:
                raise ValueError("The critical moisture level must be below the start threshold.")
            if new["tankCritical"] >= new["tankLow"]:
                raise ValueError("The critical tank level must be below the low tank warning level.")
            if new["phMax"] <= new["phMin"] + 0.5:
                raise ValueError("The maximum soil pH must be above the minimum soil pH.")
            if new["tempLow"] >= new["tempHigh"]:
                raise ValueError("The low temperature limit must be below the high temperature limit.")

            db.save_settings(new)
            self.settings = new
            now = _now()
            self._recompute_now(now)

    def acknowledge_alert(self, alert_id: int) -> bool:
        with self._lock:
            ok = db.acknowledge_alert(alert_id)
            for entry in self.alerts_runtime.values():
                if entry["id"] == alert_id:
                    entry["acknowledged"] = True
            return ok

    def acknowledge_all_alerts(self) -> None:
        with self._lock:
            db.acknowledge_all_alerts()
            for entry in self.alerts_runtime.values():
                entry["acknowledged"] = True

    # ------------------------------------------------------------------
    # Snapshot for the frontend
    # ------------------------------------------------------------------

    def _public_zone(self, zone: dict[str, Any]) -> dict[str, Any]:
        s = self.settings
        sensors = {key: round(float(value), 2) for key, value in zone["sensors"].items()}
        moisture = sensors["moisture"]
        if moisture < float(s["moistureCritical"]):
            status, status_label = "critical", "Critical"
        elif moisture < float(s["moistureStart"]):
            status, status_label = "dry", "Needs water"
        elif moisture <= 65.0:
            status, status_label = "optimal", "Optimal"
        else:
            status, status_label = "wet", "Saturated"
        ndvi = self._zone_ndvi(zone)
        ndwi = round(float(_clamp((moisture - 15.0) / 80.0, 0.05, 0.9)), 3)
        return {
            "id": zone["id"],
            "name": zone["name"],
            "crop": zone["crop"],
            "variety": zone["variety"],
            "stage": zone["stage"],
            "area": zone["area"],
            "color": zone["color"],
            "soil": zone["soil"],
            "plantedOn": zone["plantedOn"],
            "harvest": zone["harvest"],
            "kc": zone["kc"],
            "center": zone["center"],
            "polygon": zone["polygon"],
            "cropTip": zone["cropTip"],
            "basePh": zone["basePh"],
            "baseEc": zone["baseEc"],
            "sensors": sensors,
            "ndvi": ndvi,
            "ndwi": ndwi,
            "vegetation": self._ndvi_label(ndvi),
            "status": status,
            "statusLabel": status_label,
            "isActive": bool(self.current_cycle and self.current_cycle["zoneId"] == zone["id"] and self.pump_on and self.valve_open),
            "isSelected": zone["id"] == (self.active_zone_id or self.selected_zone_id),
        }

    def _farm_score(self, avg: dict[str, float], active_alerts: list[dict[str, Any]], tank_pct: float) -> tuple[int, str]:
        s = self.settings
        score = 100.0
        for zone in self.zones:
            m = zone["sensors"]["moisture"]
            if m < float(s["moistureCritical"]):
                score -= 15
            elif m < float(s["moistureStart"]):
                score -= 7
            elif m < float(s["moistureTarget"]):
                score -= 2
            elif m > 75:
                score -= 4
            ph = zone["sensors"]["ph"]
            if ph < float(s["phMin"]) or ph > float(s["phMax"]):
                score -= 6
            z = zone["sensors"]
            if z["nitrogen"] < 42 or z["phosphorus"] < 26 or z["potassium"] < 170:
                score -= 4
            if z["ec"] > float(s["ecHigh"]):
                score -= 5
        temp = float(self.weather.get("temp", 25))
        if temp > float(s["tempHigh"]):
            score -= 8
        if tank_pct < float(s["tankLow"]):
            score -= 6
        if tank_pct < float(s["tankCritical"]):
            score -= 6
        if self.weather.get("condition") == "Thunderstorm":
            score -= 4
        score -= 2 * len(self.ai.get("anomalies", [])) if self.ai else 0
        score = int(round(_clamp(score, 30, 100)))
        if score >= 85:
            label = "Thriving"
        elif score >= 70:
            label = "Healthy"
        elif score >= 55:
            label = "Needs attention"
        else:
            label = "Stressed"
        return score, label

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            s = self.settings
            zones = [self._public_zone(z) for z in self.zones]
            sensors_all = [z["sensors"] for z in self.zones]
            avg = {
                "moisture": round(float(np.mean([x["moisture"] for x in sensors_all])), 1),
                "temp": round(float(np.mean([x["temp"] for x in sensors_all])), 1),
                "ph": round(float(np.mean([x["ph"] for x in sensors_all])), 2),
                "ec": round(float(np.mean([x["ec"] for x in sensors_all])), 2),
                "nitrogen": round(float(np.mean([x["nitrogen"] for x in sensors_all])), 1),
                "phosphorus": round(float(np.mean([x["phosphorus"] for x in sensors_all])), 1),
                "potassium": round(float(np.mean([x["potassium"] for x in sensors_all])), 1),
                "ndvi": round(float(np.mean([z["ndvi"] for z in zones])), 3),
            }
            tank_pct = round(self.tank_level / self.tank_capacity * 100.0, 1)
            active_alerts = self._sorted_active_alerts()
            score, score_label = self._farm_score(avg, active_alerts, tank_pct)

            cycle_out = None
            if self.current_cycle:
                c = self.current_cycle
                zone = self._active_zone()
                current_m = zone["sensors"]["moisture"] if zone else c["startMoisture"]
                span = max(0.5, float(s["moistureTarget"]) - float(c["startMoisture"]))
                progress = _clamp((current_m - float(c["startMoisture"])) / span * 100.0, 0.0, 100.0)
                cycle_out = {
                    "zoneId": c["zoneId"],
                    "zoneName": c["zoneName"],
                    "crop": c["crop"],
                    "startedAt": c["startedAt"],
                    "startMoisture": c["startMoisture"],
                    "currentMoisture": round(float(current_m), 1),
                    "targetMoisture": float(s["moistureTarget"]),
                    "elapsedMin": int(c["ticks"]),
                    "liters": round(float(c["liters"]), 0),
                    "trigger": c["trigger"],
                    "progressPercent": round(progress, 1),
                }

            weather = copy.deepcopy(self.weather)
            weather["mode"] = self.weather_mode
            weather["modeLabel"] = WEATHER_MODES.get(self.weather_mode, {}).get("label", self.weather_mode)

            farm = {
                **FARM,
                "name": s["farmName"],
                "farmerName": s["farmerName"],
                "location": s["location"],
            }
            alert_counts_db = {"active": 0, "resolved": 0, "critical": 0, "warning": 0, "acknowledged": 0, "total": 0}
            try:
                alert_counts_db = db.alert_counts()
            except Exception:
                pass

            active_zone = self._active_zone()
            return {
                "serverTime": _iso(_now()),
                "farm": farm,
                "simulation": {
                    "status": "running" if self.running else "paused",
                    "running": self.running,
                    "speed": self.speed,
                    "tick": self.tick_count,
                    "lastTickAt": self.last_tick_at,
                    "startedAt": self.started_at,
                    "tickIntervalSec": self._loop_interval,
                    "simMinutesPerTick": 1,
                },
                "weather": weather,
                "soil": {
                    "zones": zones,
                    "average": avg,
                    "thresholds": {
                        "start": float(s["moistureStart"]),
                        "target": float(s["moistureTarget"]),
                        "critical": float(s["moistureCritical"]),
                        "phMin": float(s["phMin"]),
                        "phMax": float(s["phMax"]),
                        "ecHigh": float(s["ecHigh"]),
                    },
                },
                "irrigation": {
                    "mode": self.mode,
                    "status": self.status,
                    "statusText": self.status,
                    "pumpOn": self.pump_on,
                    "pumpLabel": "ON" if self.pump_on else "OFF",
                    "valveOpen": self.valve_open,
                    "valveLabel": "OPEN" if self.valve_open else "CLOSED",
                    "flowing": bool(self.flow_rate > 0.0),
                    "flowRate": round(float(self.flow_rate), 1),
                    "targetFlow": float(self.target_flow),
                    "pressure": round(float(self.pressure), 2),
                    "pumpRpm": int(self.pump_rpm),
                    "pumpPowerKw": 1.5 if self.pump_on else 0.0,
                    "tankLevel": round(float(self.tank_level), 0),
                    "tankCapacity": float(self.tank_capacity),
                    "tankPercent": tank_pct,
                    "waterUsedToday": round(float(self.water_used_today), 0),
                    "activeZoneId": self.active_zone_id,
                    "activeZoneName": active_zone["name"] if active_zone else None,
                    "selectedZoneId": self.selected_zone_id,
                    "currentCycle": cycle_out,
                    "cycleProgress": cycle_out["progressPercent"] if cycle_out else 0.0,
                    "faults": dict(self.faults),
                    "zeroFlowTicks": self.zero_flow_ticks,
                    "startThreshold": float(s["moistureStart"]),
                    "targetMoisture": float(s["moistureTarget"]),
                    "rainSkip": bool(s.get("rainSkip", True)),
                    "reserveLevel": round(self.min_tank_reserve, 0),
                    "events": [dict(e) for e in self.events],
                },
                "ai": copy.deepcopy(self.ai),
                "alerts": {
                    "active": active_alerts,
                    "activeCount": len(active_alerts),
                    "criticalCount": sum(1 for a in active_alerts if a["severity"] == "critical"),
                    "warningCount": sum(1 for a in active_alerts if a["severity"] == "warning"),
                    "acknowledgedCount": sum(1 for a in active_alerts if a["acknowledged"]),
                    "history": alert_counts_db,
                },
                "settings": copy.deepcopy(s),
                "overrides": {k: round(float(v), 4) for k, v in self.overrides.items()},
                "farmHealth": {"score": score, "label": score_label},
                "recent": [dict(p) for p in self.recent],
                "meta": {
                    "historyRows": self._history_count,
                    "version": "1.0.0",
                    "engine": "HELIOT simulation core",
                    "zoneCount": len(self.zones),
                    "sensorCount": 13,
                },
            }
