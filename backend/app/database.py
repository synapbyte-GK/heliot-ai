"""SQLite persistence for history, alerts, irrigation events and settings."""

from __future__ import annotations

import json
import math
import sqlite3
import threading
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import numpy as np

from .farm import DEFAULT_SETTINGS

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DB_PATH = DATA_DIR / "heliot.db"
_WRITE_LOCK = threading.Lock()

RANGE_SECONDS = {
    "1h": 3600,
    "6h": 6 * 3600,
    "24h": 24 * 3600,
    "7d": 7 * 24 * 3600,
}

HISTORY_FIELDS = [
    "air_temp",
    "humidity",
    "rainfall",
    "wind_speed",
    "light",
    "pressure",
    "avg_moisture",
    "avg_soil_temp",
    "ph",
    "ec",
    "nitrogen",
    "phosphorus",
    "potassium",
    "tank_percent",
    "flow_rate",
    "water_used",
    "ndvi",
]

# Output key -> database column
HISTORY_POINT_MAP = {
    "airTemp": "air_temp",
    "humidity": "humidity",
    "rainfall": "rainfall",
    "windSpeed": "wind_speed",
    "light": "light",
    "pressure": "pressure",
    "moisture": "avg_moisture",
    "soilTemp": "avg_soil_temp",
    "ph": "ph",
    "ec": "ec",
    "nitrogen": "nitrogen",
    "phosphorus": "phosphorus",
    "potassium": "potassium",
    "tankPercent": "tank_percent",
    "flowRate": "flow_rate",
    "waterUsed": "water_used",
    "ndvi": "ndvi",
}


def now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def _connect() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=20)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    return conn


def init_db() -> None:
    with _WRITE_LOCK, _connect() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts TEXT NOT NULL,
                air_temp REAL, humidity REAL, rainfall REAL, wind_speed REAL,
                light REAL, pressure REAL, avg_moisture REAL, avg_soil_temp REAL,
                ph REAL, ec REAL, nitrogen REAL, phosphorus REAL, potassium REAL,
                tank_percent REAL, flow_rate REAL, water_used REAL, ndvi REAL,
                zone_moistures TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_history_ts ON history(ts);
            CREATE TABLE IF NOT EXISTS alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ts TEXT NOT NULL,
                rule_key TEXT NOT NULL,
                type TEXT NOT NULL,
                severity TEXT NOT NULL,
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                zone_id TEXT,
                value REAL,
                threshold REAL,
                acknowledged INTEGER NOT NULL DEFAULT 0,
                resolved INTEGER NOT NULL DEFAULT 0,
                resolved_at TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_alerts_resolved ON alerts(resolved);
            CREATE TABLE IF NOT EXISTS irrigation_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                zone_id TEXT, zone_name TEXT, started_at TEXT, ended_at TEXT,
                duration_min INTEGER, liters REAL, start_moisture REAL,
                end_moisture REAL, trigger TEXT, status TEXT, note TEXT
            );
            """
        )


# ----------------------------------------------------------------------------
# Settings
# ----------------------------------------------------------------------------

def load_settings() -> dict[str, Any]:
    merged = json.loads(json.dumps(DEFAULT_SETTINGS))
    try:
        with _connect() as conn:
            row = conn.execute("SELECT value FROM settings WHERE key = 'app'").fetchone()
        if row:
            stored = json.loads(row["value"])
            for key, value in stored.items():
                if key == "notifications" and isinstance(value, dict):
                    merged["notifications"].update(value)
                elif key in merged:
                    merged[key] = value
    except (sqlite3.Error, json.JSONDecodeError):
        pass
    return merged


def save_settings(settings: dict[str, Any]) -> None:
    with _WRITE_LOCK, _connect() as conn:
        conn.execute(
            "INSERT INTO settings(key, value) VALUES('app', ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (json.dumps(settings),),
        )


def reset_settings() -> dict[str, Any]:
    with _WRITE_LOCK, _connect() as conn:
        conn.execute("DELETE FROM settings")
    return load_settings()


# ----------------------------------------------------------------------------
# History
# ----------------------------------------------------------------------------

def history_count() -> int:
    try:
        with _connect() as conn:
            return int(conn.execute("SELECT COUNT(*) FROM history").fetchone()[0])
    except sqlite3.Error:
        return 0


def insert_history(record: dict[str, Any]) -> None:
    columns = ["ts", *HISTORY_FIELDS, "zone_moistures"]
    placeholders = ",".join("?" for _ in columns)
    values = [record.get(col) for col in columns]
    with _WRITE_LOCK, _connect() as conn:
        conn.execute(f"INSERT INTO history({','.join(columns)}) VALUES({placeholders})", values)


def _record_to_point(row: sqlite3.Row | dict[str, Any], zone_json: bool = True) -> dict[str, Any]:
    point: dict[str, Any] = {"ts": row["ts"]}
    for out_key, col in HISTORY_POINT_MAP.items():
        point[out_key] = round(float(row[col] or 0.0), 2)
    if zone_json:
        try:
            zones = json.loads(row["zone_moistures"]) if row["zone_moistures"] else {}
        except (TypeError, json.JSONDecodeError):
            zones = {}
        point["zones"] = {k: round(float(v), 2) for k, v in zones.items()}
    return point


def fetch_history(range_key: str = "6h") -> dict[str, Any]:
    range_key = range_key if range_key in RANGE_SECONDS else "6h"
    seconds = RANGE_SECONDS[range_key]
    now = datetime.now().astimezone()
    cutoff = (now - timedelta(seconds=seconds)).isoformat(timespec="seconds")
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM history WHERE ts >= ? ORDER BY ts ASC", (cutoff,)
        ).fetchall()
    if not rows:
        return {"range": range_key, "points": [], "count": 0, "stats": _history_stats([])}

    points = [_record_to_point(row, zone_json=False) for row in rows]

    # Downsample to at most 150 buckets so charts stay fast and readable.
    max_buckets = 150
    if len(points) > max_buckets:
        parsed = []
        for point in points:
            try:
                parsed.append(datetime.fromisoformat(point["ts"]).timestamp())
            except ValueError:
                parsed.append(0.0)
        start, end = min(parsed), max(parsed)
        span = max(end - start, 1.0)
        bucket_size = span / max_buckets
        numeric_keys = list(HISTORY_POINT_MAP.keys())
        buckets: dict[int, list[dict[str, Any]]] = {}
        for ts_value, point in zip(parsed, points):
            bucket = int((ts_value - start) / bucket_size)
            buckets.setdefault(bucket, []).append(point)
        sampled = []
        for bucket in sorted(buckets):
            group = buckets[bucket]
            entry: dict[str, Any] = {"ts": group[-1]["ts"]}
            for key in numeric_keys:
                entry[key] = round(float(np.mean([g[key] for g in group])), 2)
            sampled.append(entry)
        points = sampled

    return {
        "range": range_key,
        "points": points,
        "count": len(rows),
        "availableRanges": list(RANGE_SECONDS.keys()),
        "stats": _history_stats(points),
    }


def _history_stats(points: list[dict[str, Any]]) -> dict[str, Any]:
    if not points:
        return {
            "avgMoisture": 0, "avgSoilTemp": 0, "avgAirTemp": 0, "maxAirTemp": 0,
            "minAirTemp": 0, "avgHumidity": 0, "rainfallMM": 0, "waterLiters": 0,
            "maxTank": 0, "minTank": 0, "avgPh": 0, "avgEc": 0,
        }
    try:
        t0 = datetime.fromisoformat(points[0]["ts"]).timestamp()
        t1 = datetime.fromisoformat(points[-1]["ts"]).timestamp()
    except ValueError:
        t0, t1 = 0.0, 0.0
    dt_seconds = (t1 - t0) / max(len(points) - 1, 1)
    # Average flow over each interval x interval minutes = litres applied.
    flow_sum = sum(p["flowRate"] for p in points[:-1]) if len(points) > 1 else 0.0
    water_liters = flow_sum * (dt_seconds / 60.0) if dt_seconds > 0 else 0.0
    rain_mm = sum(p["rainfall"] for p in points) * (dt_seconds / 3600.0)
    return {
        "avgMoisture": round(float(np.mean([p["moisture"] for p in points])), 1),
        "avgSoilTemp": round(float(np.mean([p["soilTemp"] for p in points])), 1),
        "avgAirTemp": round(float(np.mean([p["airTemp"] for p in points])), 1),
        "maxAirTemp": round(float(np.max([p["airTemp"] for p in points])), 1),
        "minAirTemp": round(float(np.min([p["airTemp"] for p in points])), 1),
        "avgHumidity": round(float(np.mean([p["humidity"] for p in points])), 1),
        "rainfallMM": round(float(rain_mm), 1),
        "waterLiters": round(float(water_liters), 0),
        "maxTank": round(float(np.max([p["tankPercent"] for p in points])), 1),
        "minTank": round(float(np.min([p["tankPercent"] for p in points])), 1),
        "avgPh": round(float(np.mean([p["ph"] for p in points])), 2),
        "avgEc": round(float(np.mean([p["ec"] for p in points])), 2),
    }


def fetch_export_rows(range_key: str = "7d") -> list[dict[str, Any]]:
    range_key = range_key if range_key in RANGE_SECONDS else "7d"
    cutoff = (datetime.now().astimezone() - timedelta(seconds=RANGE_SECONDS[range_key])).isoformat(
        timespec="seconds"
    )
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM history WHERE ts >= ? ORDER BY ts ASC", (cutoff,)
        ).fetchall()
    output = []
    for row in rows:
        item = _record_to_point(row, zone_json=False)
        try:
            zones = json.loads(row["zone_moistures"]) if row["zone_moistures"] else {}
        except (TypeError, json.JSONDecodeError):
            zones = {}
        for zone_id in ("z1", "z2", "z3", "z4"):
            item[f"moisture_{zone_id}"] = round(float(zones.get(zone_id, 0.0)), 2)
        output.append(item)
    return output


def recent_history(limit: int = 45) -> list[dict[str, Any]]:
    try:
        with _connect() as conn:
            rows = conn.execute(
                "SELECT * FROM history ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
    except sqlite3.Error:
        return []
    rows = list(reversed(rows))
    points = []
    for row in rows:
        point = _record_to_point(row, zone_json=False)
        try:
            zones = json.loads(row["zone_moistures"]) if row["zone_moistures"] else {}
        except (TypeError, json.JSONDecodeError):
            zones = {}
        for zone_id in ("z1", "z2", "z3", "z4"):
            point[zone_id] = round(float(zones.get(zone_id, 0.0)), 2)
        points.append(point)
    return points


def seed_history() -> None:
    """Fill the database with seven days of believable sample farm history."""
    rng = np.random.default_rng(42)
    now = datetime.now().astimezone().replace(microsecond=0)

    stamps: list[datetime] = []
    for hours_ago in range(168, 2, -1):
        stamps.append(now - timedelta(hours=hours_ago))
    for minutes_ago in range(120, 0, -3):
        stamps.append(now - timedelta(minutes=minutes_ago))

    total_hours_per_day = 24.0
    end_hours = now.timestamp() / 3600.0
    day2 = 2 * total_hours_per_day

    with _WRITE_LOCK, _connect() as conn:
        for t in stamps:
            hours_ago = (now - t).total_seconds() / 3600.0
            hour = t.hour + t.minute / 60.0
            ts_hours = t.timestamp() / 3600.0

            # Sawtooth moisture: dries for ~8 h, then an irrigation refill.
            phase = ((ts_hours - end_hours + 4.5) % 8.0) / 8.0
            moisture = 47.0 - 13.0 * phase

            # A passing shower 31 hours ago.
            shower = 7.5 * math.exp(-((hours_ago - 31.0) ** 2) / 6.0)
            shower = shower if shower > 0.6 else 0.0
            moisture += shower * 0.45

            diurnal = math.sin(2 * math.pi * (hour - 9.0) / 24.0)
            air_temp = 25.0 + 6.2 * diurnal - 0.4 * (shower > 0) + rng.normal(0, 0.25)
            air_temp -= 0.035 * hours_ago  # gentle warming trend toward today
            humidity = float(
                np.clip(65.0 - 1.55 * (air_temp - 25.0) + shower * 3.0 + rng.normal(0, 1.8), 26, 96)
            )
            solar = max(0.0, math.sin(math.pi * (hour - 6.0) / 12.0))
            light = max(0.0, 94000.0 * solar * (0.9 + rng.normal(0, 0.04)))
            wind = max(1.0, 7.0 + 4.5 * solar + rng.normal(0, 1.0))
            pressure = 1013.8 + 0.7 * math.sin(ts_hours * 0.08) - 2.2 * (shower > 0) + rng.normal(0, 0.25)
            rainfall = round(shower * (0.85 + rng.random() * 0.3), 2)

            soil_temp = air_temp - 1.3 - 0.8 * diurnal + rng.normal(0, 0.1)
            ph = float(np.clip(6.76 + 0.05 * math.sin(ts_hours * 0.11) + rng.normal(0, 0.025), 5.5, 8.0))
            nitrogen = 46.0 - 2.2 * phase + rng.normal(0, 0.3)
            phosphorus = 30.0 - 1.0 * phase + rng.normal(0, 0.2)
            potassium = 205.0 - 6.0 * phase + rng.normal(0, 0.8)
            ec = 1.45 + (0.4 - moisture / 100.0) * 0.55 + rng.normal(0, 0.02)

            flowing = phase > 0.86
            flow_rate = 220.0 * (0.99 + rng.normal(0, 0.008)) if flowing else 0.0
            tank_percent = 88.0 - 46.0 * phase if phase <= 0.86 else 42.0 + (phase - 0.86) * 40.0
            tank_percent = float(np.clip(tank_percent + rng.normal(0, 0.3), 38, 92))

            zone_offsets = {"z1": 0.4, "z2": -6.5, "z3": -1.8, "z4": 5.2}
            zone_moistures = {
                zid: round(float(np.clip(moisture + offset + rng.normal(0, 0.4), 18, 72)), 2)
                for zid, offset in zone_offsets.items()
            }
            avg_moisture = float(np.mean(list(zone_moistures.values())))
            ndvi = float(np.clip(0.66 + (avg_moisture - 38.0) * 0.006 + rng.normal(0, 0.008), 0.48, 0.88))

            day_index = max(0, 6 - int(hours_ago // 24))
            water_used = 1800.0 + day_index * 2400.0 + (600.0 if phase > 0.55 else 0.0)

            conn.execute(
                """
                INSERT INTO history(
                    ts, air_temp, humidity, rainfall, wind_speed, light, pressure,
                    avg_moisture, avg_soil_temp, ph, ec, nitrogen, phosphorus,
                    potassium, tank_percent, flow_rate, water_used, ndvi, zone_moistures
                ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """,
                (
                    t.isoformat(timespec="seconds"),
                    round(float(air_temp), 2), round(float(humidity), 1), rainfall,
                    round(float(wind), 1), round(float(light), 0), round(float(pressure), 1),
                    round(avg_moisture, 2), round(float(soil_temp), 2), round(ph, 2),
                    round(float(ec), 2), round(float(nitrogen), 1), round(float(phosphorus), 1),
                    round(float(potassium), 1), round(tank_percent, 1), round(flow_rate, 1),
                    round(float(water_used), 0), round(ndvi, 3),
                    json.dumps(zone_moistures),
                ),
            )


# ----------------------------------------------------------------------------
# Alerts
# ----------------------------------------------------------------------------

def insert_alert(spec: dict[str, Any], ts: str) -> int:
    with _WRITE_LOCK, _connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO alerts(ts, rule_key, type, severity, title, message, zone_id, value, threshold)
            VALUES (?,?,?,?,?,?,?,?,?)
            """,
            (
                ts, spec["rule_key"], spec["type"], spec["severity"], spec["title"],
                spec["message"], spec.get("zone_id"), spec.get("value"), spec.get("threshold"),
            ),
        )
        return int(cur.lastrowid)


def update_alert(alert_id: int, spec: dict[str, Any]) -> None:
    with _WRITE_LOCK, _connect() as conn:
        conn.execute(
            "UPDATE alerts SET severity=?, title=?, message=?, value=?, threshold=? WHERE id=?",
            (
                spec["severity"], spec["title"], spec["message"], spec.get("value"),
                spec.get("threshold"), alert_id,
            ),
        )


def resolve_alert(rule_key: str, ts: str) -> None:
    with _WRITE_LOCK, _connect() as conn:
        conn.execute(
            "UPDATE alerts SET resolved=1, resolved_at=? WHERE rule_key=? AND resolved=0",
            (ts, rule_key),
        )


def resolve_all_alerts(ts: str) -> None:
    with _WRITE_LOCK, _connect() as conn:
        conn.execute(
            "UPDATE alerts SET resolved=1, resolved_at=? WHERE resolved=0", (ts,)
        )


def fetch_alerts(status: str = "all", limit: int = 120) -> list[dict[str, Any]]:
    limit = max(1, min(int(limit), 500))
    query = "SELECT * FROM alerts"
    params: list[Any] = []
    if status == "active":
        query += " WHERE resolved = 0"
    elif status == "resolved":
        query += " WHERE resolved = 1"
    query += " ORDER BY resolved ASC, CASE severity WHEN 'critical' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END, id DESC LIMIT ?"
    params.append(limit)
    with _connect() as conn:
        rows = conn.execute(query, params).fetchall()
    return [
        {
            "id": row["id"],
            "ts": row["ts"],
            "ruleKey": row["rule_key"],
            "type": row["type"],
            "severity": row["severity"],
            "title": row["title"],
            "message": row["message"],
            "zoneId": row["zone_id"],
            "value": row["value"],
            "threshold": row["threshold"],
            "acknowledged": bool(row["acknowledged"]),
            "resolved": bool(row["resolved"]),
            "resolvedAt": row["resolved_at"],
        }
        for row in rows
    ]


def alert_counts() -> dict[str, int]:
    with _connect() as conn:
        row = conn.execute(
            """
            SELECT
              SUM(CASE WHEN resolved = 0 THEN 1 ELSE 0 END) AS active,
              SUM(CASE WHEN resolved = 1 THEN 1 ELSE 0 END) AS resolved,
              SUM(CASE WHEN resolved = 0 AND severity = 'critical' THEN 1 ELSE 0 END) AS critical,
              SUM(CASE WHEN resolved = 0 AND severity = 'warning' THEN 1 ELSE 0 END) AS warning,
              SUM(CASE WHEN resolved = 0 AND acknowledged = 1 THEN 1 ELSE 0 END) AS acknowledged,
              COUNT(*) AS total
            FROM alerts
            """
        ).fetchone()
    return {key: int(row[key] or 0) for key in row.keys()}


def acknowledge_alert(alert_id: int) -> bool:
    with _WRITE_LOCK, _connect() as conn:
        cur = conn.execute("UPDATE alerts SET acknowledged=1 WHERE id=?", (alert_id,))
        return cur.rowcount > 0


def acknowledge_all_alerts() -> None:
    with _WRITE_LOCK, _connect() as conn:
        conn.execute("UPDATE alerts SET acknowledged=1 WHERE resolved=0")


def clear_resolved_alerts() -> int:
    with _WRITE_LOCK, _connect() as conn:
        cur = conn.execute("DELETE FROM alerts WHERE resolved=1")
        return cur.rowcount


# ----------------------------------------------------------------------------
# Irrigation events
# ----------------------------------------------------------------------------

def insert_event(event: dict[str, Any]) -> int:
    with _WRITE_LOCK, _connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO irrigation_events(
                zone_id, zone_name, started_at, ended_at, duration_min, liters,
                start_moisture, end_moisture, trigger, status, note
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?)
            """,
            (
                event["zoneId"], event["zoneName"], event["startedAt"], event["endedAt"],
                event["durationMin"], event["liters"], event["startMoisture"],
                event["endMoisture"], event["trigger"], event["status"], event.get("note", ""),
            ),
        )
        return int(cur.lastrowid)


def fetch_events(limit: int = 12) -> list[dict[str, Any]]:
    with _connect() as conn:
        rows = conn.execute(
            "SELECT * FROM irrigation_events ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [
        {
            "id": row["id"],
            "zoneId": row["zone_id"],
            "zoneName": row["zone_name"],
            "startedAt": row["started_at"],
            "endedAt": row["ended_at"],
            "durationMin": row["duration_min"],
            "liters": round(float(row["liters"] or 0), 0),
            "startMoisture": round(float(row["start_moisture"] or 0), 1),
            "endMoisture": round(float(row["end_moisture"] or 0), 1),
            "trigger": row["trigger"],
            "status": row["status"],
            "note": row["note"] or "",
        }
        for row in rows
    ]


def seed_events(now: datetime | None = None) -> None:
    """Create a few sample completed cycles so the activity table is never empty."""
    now = now or datetime.now().astimezone().replace(microsecond=0)
    samples = [
        ("z2", "Riverside", now - timedelta(hours=7, minutes=22), 22, 4840, 30.8, 46.3),
        ("z2", "Riverside", now - timedelta(hours=15, minutes=40), 24, 5280, 29.6, 46.8),
        ("z3", "Hilltop", now - timedelta(days=1, hours=2), 18, 3960, 36.9, 46.1),
        ("z2", "Riverside", now - timedelta(days=1, hours=5), 21, 4620, 31.0, 46.4),
    ]
    for zone_id, zone_name, started, minutes, liters, start_m, end_m in samples:
        event = {
            "zoneId": zone_id,
            "zoneName": zone_name,
            "startedAt": started.isoformat(timespec="seconds"),
            "endedAt": (started + timedelta(minutes=minutes)).isoformat(timespec="seconds"),
            "durationMin": minutes,
            "liters": liters,
            "startMoisture": start_m,
            "endMoisture": end_m,
            "trigger": "auto",
            "status": "completed",
            "note": "Target moisture reached",
        }
        insert_event(event)


def reset_demo_data() -> None:
    """Delete history, alerts, events and settings, then seed fresh sample data."""
    with _WRITE_LOCK, _connect() as conn:
        conn.execute("DELETE FROM history")
        conn.execute("DELETE FROM alerts")
        conn.execute("DELETE FROM irrigation_events")
        conn.execute("DELETE FROM settings")
        conn.execute("DELETE FROM sqlite_sequence WHERE name IN ('history','alerts','irrigation_events')")
    seed_history()
    seed_events()
