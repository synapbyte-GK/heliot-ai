# HELIOT.AI

AI-based smart farming platform: a React dashboard with a FastAPI and
scikit-learn backend for soil, weather, irrigation, alerts and AI advice.

Live demo: https://heliot-ai.onrender.com

## Features

- **Overview** – farm status, key readings and quick actions
- **Soil** – soil moisture and temperature for each zone
- **Weather** – weather station data and forecast, with weather mode changes
- **Irrigation** – pump control, automatic irrigation and watering schedule
- **Farm Map** – map of the zones with live readings
- **AI Advisor** – scikit-learn based advice, anomaly detection and watering slots
- **Alerts** – warnings and events, with acknowledge and clear actions
- **Analytics** – history charts and CSV export
- **Virtual Sensors** – set sensor values by hand and release them
- **Settings** – farm settings and demo data reset
- **Server Setup** – server address for the mobile app

The app runs a simulation with 7 days of sample history. It has no real
hardware connection.

## Tech stack

| Part | Tools |
| --- | --- |
| Backend | Python 3.13, FastAPI, Uvicorn, NumPy, pandas, scikit-learn, SQLite |
| Frontend | React 19, Vite, Tailwind CSS, Recharts, Leaflet, React Router |
| Android | Capacitor 9 |
| Desktop | Electron (macOS, Windows, Linux) |
| Hosting | Render (free web service, `render.yaml`) |

## Project structure

```
backend/          FastAPI API, simulation, AI engine and SQLite database
frontend/         React dashboard (Vite) and Android project
desktop/          Electron app for macOS and Windows
render.yaml       Render web service blueprint
DEPLOY.md         Steps to deploy online
MOBILE_AND_DESKTOP.md  Steps to build the Android and desktop apps
```

## Run locally

### Backend

```bash
python -m venv .venv
.venv/bin/pip install -r backend/requirements.txt   # Windows: .venv\Scripts\pip
.venv/bin/python backend/run.py                     # Windows: .venv\Scripts\python
```

The API starts on `http://127.0.0.1:8010`. Set `HELIOT_HOST=0.0.0.0` to
allow other devices on the same network, for example a phone.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The website starts on `http://127.0.0.1:5173` and sends `/api` requests to the
backend on port 8010.

## API

All endpoints are under `/api`:

- `GET /api/health` – server status
- `GET /api/state` – full farm state
- `POST /api/simulation/control` – start, pause or reset the simulation
- `POST /api/simulation/scenario` – change the scenario
- `POST /api/simulation/fault` – add or remove a fault
- `POST /api/weather/mode` – change the weather mode
- `POST /api/irrigation` – control the pump
- `POST /api/sensors/set`, `POST /api/sensors/release` – virtual sensors
- `GET /api/history`, `GET /api/history/export` – history data and CSV export
- `GET /api/alerts`, `POST /api/alerts/...` – alerts

## Deploy

The app runs as one Render web service: FastAPI serves the API and the built
website in `frontend/dist` from the same address. See [DEPLOY.md](DEPLOY.md).

## Android and desktop apps

The web dashboard is wrapped as a native Android app (Capacitor) and a desktop
app (Electron). Both connect to the FastAPI backend over HTTP. See
[MOBILE_AND_DESKTOP.md](MOBILE_AND_DESKTOP.md).

## Notes

- The free Render plan has no permanent disk. On every restart the database is
  made again with 7 days of sample history. Settings changes are lost.
- The free Render service sleeps after about 15 minutes without visitors. The
  first visit after that takes up to a minute.
