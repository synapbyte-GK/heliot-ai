# HELIOT.AI apps: Android and macOS

The web dashboard is wrapped as a native Android app (Capacitor) and a desktop
app for macOS and Windows (Electron). Both show the same 10 screens and talk to
the FastAPI backend over HTTP.

## 1. Start the backend first

The apps are only the user interface. They need the HELIOT.AI backend.

- Same computer (Mac app): `cd backend && ../.venv/bin/python run.py`
  The app uses `http://127.0.0.1:8010` by default.
- Phone (Android app): the phone must reach the computer that runs the backend.
  Start the backend for the local network:

  ```bash
  # macOS / Linux
  HELIOT_HOST=0.0.0.0 .venv/bin/python backend/run.py
  ```

  ```powershell
  # Windows PowerShell
  $env:HELIOT_HOST="0.0.0.0"; .venv\Scripts\python.exe backend\run.py
  ```

  Then open `http://<computer-ip>:8010` on the phone browser to check the
  connection. Allow port 8010 in the computer firewall if Windows asks.

## 2. Android app

Project: `frontend/android` (Capacitor 9, app id `ai.heliot.farm`).

- First start on the phone: the app shows a **Server address** screen.
  Enter `http://<computer-ip>:8010`, for example `http://192.168.1.10:8010`.
  Emulator: use `http://10.0.2.2:8010`.
  You can change the address later in **System Settings → Farm server**.
- Plain HTTP to the local backend is allowed (cleartext is on).

Rebuild the web part and sync after frontend changes:

```bash
cd frontend
npm run build
npx cap sync android
```

Build the APK (needs Android Studio, Android SDK 37 and JDK 21):

```bash
cd frontend
npx cap open android
```

In Android Studio: **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
The debug APK is written to
`frontend/android/app/build/outputs/apk/debug/app-debug.apk`.
For a release APK or Play Store bundle, use **Build → Generate Signed App
Bundle / APK** and create a keystore.

To bake the server address into the build, set it before `npm run build`:

```bash
VITE_API_BASE=http://192.168.1.10:8010 npm run build && npx cap sync android
```

Icons and splash screens come from `frontend/assets` (made by
`node desktop/scripts/make-icon.cjs`). Regenerate with:

```bash
cd frontend
npx @capacitor/assets generate --android --iconBackgroundColor '#a6de55' --splashBackgroundColor '#08251b'
```

## 3. macOS app (Electron)

Project: `desktop/`. One code base builds for macOS, Windows and Linux.

Run it from source (needs Node.js):

```bash
cd frontend && npm run build
cd ../desktop && npm install && npm start
```

`npm start` copies `frontend/dist` to `desktop/web`, opens the app, and starts
the backend from the project if nothing answers on port 8010.

Build the Mac app (must be done on a Mac; Apple tools cannot build a `.dmg` on
Windows):

```bash
# optional: bundle the backend inside the app so it starts by itself
bash desktop/resources/backend/bundle-backend-mac.sh

cd desktop
npm install
npm run dist:mac
```

Output in `desktop/release`: `HELIOT.AI-1.0.0-arm64.dmg`,
`HELIOT.AI-1.0.0.dmg` and `.zip` files.

- The build is not signed (no Apple Developer account is set). On the Mac,
  right-click the app → **Open** the first time.
- If you bundled the backend, the app starts it automatically
  (`resources/backend`). Without it, start the backend yourself; the app
  connects to `http://127.0.0.1:8010`.
- To change the server, open **System Settings → Farm server → Change**.

The same folder also builds a Windows installer: `npm run dist:win`
(output `desktop/release/HELIOT.AI Setup 1.0.0.exe`).
