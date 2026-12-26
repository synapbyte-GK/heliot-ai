Optional: put the backend source here so the packaged desktop app can start it.

Run scripts/bundle-backend-mac.sh on a Mac to fill this folder with the backend
code and a private Python environment. The app then starts the backend by itself
when nothing answers on http://127.0.0.1:8010.

Without this folder, start the backend yourself (python run.py) before you open
the app.
