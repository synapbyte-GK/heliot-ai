"""FastAPI application for HELIOT.AI - Smart Farming Solutions."""

from __future__ import annotations

import csv
import io
import os
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal

from fastapi import Body, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import database as db
from .ai_engine import init_ai_engine
from .farm import ALERT_TYPE_META, SENSOR_DEFS, WEATHER_MODES
from .simulator import Simulator

CATALOG = {
    "sensors": SENSOR_DEFS,
    "weatherModes": [
        {"key": key, **meta} for key, meta in WEATHER_MODES.items()
    ],
    "alertTypes": [
        {"key": key, **meta} for key, meta in ALERT_TYPE_META.items()
    ],
}


def _loop(sim: Simulator) -> None:
    """Background simulation loop. Runs until the server stops."""
    while True:
        time.sleep(sim._loop_interval)
        if sim.running:
            try:
                sim.advance(sim.speed)
            except Exception as exc:  # pragma: no cover - defensive logging
                print(f"[HELIOT] simulation tick failed: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    if db.history_count() == 0:
        db.seed_history()
    if not db.fetch_events(1):
        db.seed_events()
    init_ai_engine()
    sim = Simulator()
    app.state.sim = sim
    thread = threading.Thread(target=_loop, args=(sim,), daemon=True, name="heliot-sim")
    thread.start()
    yield


app = FastAPI(
    title="HELIOT.AI API",
    description="Software-simulated smart farming, irrigation and AI decision platform.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(ValueError)
async def value_error_handler(_request: Request, exc: ValueError) -> JSONResponse:
    return JSONResponse(status_code=409, content={"detail": str(exc)})


def get_sim(request: Request) -> Simulator:
    return request.app.state.sim


def payload(sim: Simulator) -> dict[str, Any]:
    data = sim.snapshot()
    data["catalog"] = CATALOG
    return data


# ----------------------------------------------------------------------------
# Request models
# ----------------------------------------------------------------------------

class SimControlRequest(BaseModel):
    action: Literal["start", "pause", "reset", "set_speed"]
    speed: int | None = None


class ScenarioRequest(BaseModel):
    scenario: Literal["normal", "dry_spell", "heavy_rain", "heatwave", "optimal"]


class WeatherModeRequest(BaseModel):
    mode: str


class FaultRequest(BaseModel):
    pumpFailure: bool


class IrrigationRequest(BaseModel):
    action: Literal[
        "set_mode", "set_zone", "pump_on", "pump_off",
        "valve_open", "valve_close", "refill",
    ]
    mode: str | None = None
    zoneId: str | None = None


class SensorSetRequest(BaseModel):
    zoneId: str | None = None
    sensor: str
    value: float = Field(allow_inf_nan=False)


class ReleaseRequest(BaseModel):
    keys: list[str] | None = None
    all: bool = False


# ----------------------------------------------------------------------------
# State and health
# ----------------------------------------------------------------------------

@app.get("/api/health")
def health(request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    return {
        "status": "ok",
        "app": "HELIOT.AI",
        "version": "1.0.0",
        "simulation": "running" if sim.running else "paused",
        "speed": sim.speed,
        "tick": sim.tick_count,
    }


@app.get("/api/state")
def state(request: Request) -> dict[str, Any]:
    return payload(get_sim(request))


# ----------------------------------------------------------------------------
# Simulation controls
# ----------------------------------------------------------------------------

@app.post("/api/simulation/control")
def simulation_control(body: SimControlRequest, request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    sim.set_simulation(body.action, body.speed)
    return {"ok": True, "state": payload(sim)}


@app.post("/api/simulation/scenario")
def simulation_scenario(body: ScenarioRequest, request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    sim.apply_scenario(body.scenario)
    return {"ok": True, "state": payload(sim)}


@app.post("/api/simulation/fault")
def simulation_fault(body: FaultRequest, request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    sim.set_fault(body.pumpFailure)
    return {"ok": True, "state": payload(sim)}


@app.post("/api/weather/mode")
def weather_mode(body: WeatherModeRequest, request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    sim.set_weather_mode(body.mode)
    return {"ok": True, "state": payload(sim)}


# ----------------------------------------------------------------------------
# Irrigation commands
# ----------------------------------------------------------------------------

@app.post("/api/irrigation")
def irrigation(body: IrrigationRequest, request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    sim.irrigation_command(
        body.action, {"mode": body.mode, "zoneId": body.zoneId}
    )
    return {"ok": True, "state": payload(sim)}


# ----------------------------------------------------------------------------
# Virtual sensors
# ----------------------------------------------------------------------------

@app.post("/api/sensors/set")
def sensor_set(body: SensorSetRequest, request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    sim.set_sensor_override(body.zoneId, body.sensor, body.value)
    return {"ok": True, "state": payload(sim)}


@app.post("/api/sensors/release")
def sensor_release(body: ReleaseRequest, request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    sim.release_overrides(body.keys, body.all)
    return {"ok": True, "state": payload(sim)}


# ----------------------------------------------------------------------------
# History and analytics
# ----------------------------------------------------------------------------

@app.get("/api/history")
def history(range: str = Query("6h")) -> dict[str, Any]:
    return db.fetch_history(range)


EXPORT_COLUMNS = [
    "ts", "airTemp", "humidity", "rainfall", "windSpeed", "light", "pressure",
    "moisture", "soilTemp", "ph", "ec", "nitrogen", "phosphorus", "potassium",
    "tankPercent", "flowRate", "waterUsed", "ndvi",
    "moisture_z1", "moisture_z2", "moisture_z3", "moisture_z4",
]


@app.get("/api/history/export")
def history_export(range: str = Query("7d")) -> Response:
    rows = db.fetch_export_rows(range)
    if not rows:
        raise HTTPException(status_code=404, detail="No history is stored for this range yet.")
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=EXPORT_COLUMNS, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow({col: row.get(col, "") for col in EXPORT_COLUMNS})
    filename = f"heliot-history-{range}.csv"
    return Response(
        content=buffer.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ----------------------------------------------------------------------------
# Alerts
# ----------------------------------------------------------------------------

@app.get("/api/alerts")
def alerts(
    status: Literal["all", "active", "resolved"] = Query("all"),
    limit: int = Query(120, ge=1, le=500),
) -> dict[str, Any]:
    return {
        "alerts": db.fetch_alerts(status, limit),
        "counts": db.alert_counts(),
        "status": status,
    }


@app.post("/api/alerts/acknowledge-all")
def alerts_ack_all(request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    sim.acknowledge_all_alerts()
    return {"ok": True, "counts": db.alert_counts(), "state": payload(sim)}


@app.post("/api/alerts/clear-resolved")
def alerts_clear_resolved() -> dict[str, Any]:
    removed = db.clear_resolved_alerts()
    return {"ok": True, "removed": removed, "counts": db.alert_counts(), "alerts": db.fetch_alerts("all", 120)}


@app.post("/api/alerts/{alert_id}/acknowledge")
def alert_ack(alert_id: int, request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    if not sim.acknowledge_alert(alert_id):
        raise HTTPException(status_code=404, detail="Alert not found.")
    return {"ok": True, "counts": db.alert_counts(), "state": payload(sim)}


# ----------------------------------------------------------------------------
# Settings and demo data
# ----------------------------------------------------------------------------

@app.get("/api/settings")
def settings_get(request: Request) -> dict[str, Any]:
    return {"settings": get_sim(request).settings, "catalog": CATALOG}


@app.put("/api/settings")
def settings_put(request: Request, updates: dict[str, Any] = Body(...)) -> dict[str, Any]:
    sim = get_sim(request)
    sim.update_settings(updates)
    return {"ok": True, "state": payload(sim)}


@app.post("/api/data/reset")
def data_reset(request: Request) -> dict[str, Any]:
    sim = get_sim(request)
    sim.reset_full_demo()
    return {"ok": True, "state": payload(sim)}


# ----------------------------------------------------------------------------
# Web app hosting: serve the built frontend from this server when it exists.
# This lets one public server (for example Render) run the site and the API.
# ----------------------------------------------------------------------------

WEB_DIR = Path(
    os.environ.get("HELIOT_STATIC_DIR")
    or Path(__file__).resolve().parents[2] / "frontend" / "dist"
).resolve()

if (WEB_DIR / "index.html").is_file():
    if (WEB_DIR / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=WEB_DIR / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def web_app(full_path: str) -> FileResponse:
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found.")
        if full_path:
            candidate = (WEB_DIR / full_path).resolve()
            if WEB_DIR in candidate.parents and candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(WEB_DIR / "index.html")


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=False)
