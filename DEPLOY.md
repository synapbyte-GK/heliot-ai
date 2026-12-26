# Deploy HELIOT.AI online

The app runs as one web service: the FastAPI backend serves the API (`/api/...`)
and the built website from `frontend/dist` on the same address. Because the API
and the site share one address, no CORS or API URL settings are needed.

`render.yaml` in the project root describes a free Render web service.

## Step 1: Put the code on GitHub

Create an empty GitHub repository, then from the project root:

```bash
git init
git add .
git commit -m "HELIOT.AI smart farming platform"
git branch -M main
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

Before you push, build the website so the server has the latest files:

```bash
cd frontend && npm run build
```

`frontend/dist` is in the repository on purpose. Render only runs Python, so
the built website must already be there. Build again and push after every
frontend change.

## Step 2: Create the Render service

1. Make a free account at https://render.com and sign in with GitHub.
2. Choose **New → Blueprint**, pick your repository, and apply it.
   Render reads `render.yaml` and creates a free web service named `heliot-ai`.
   - Build command: `pip install -r backend/requirements.txt`
   - Start command: `cd backend && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
3. Wait for the deploy to finish. The public URL looks like
   `https://heliot-ai.onrender.com`.

Without a Blueprint, choose **New → Web Service** and enter the same build and
start commands, runtime Python, plan Free.

## Notes

- The free plan sleeps after about 15 minutes without visitors. The first visit
  after that takes up to a minute to wake up.
- The free plan has no permanent disk. On every restart the SQLite file in
  `backend/data` is made again and filled with 7 days of sample history. Farm
  settings and history changes made in the browser are lost on restart.
- Settings → "Reset demo data" still works.
- Android and desktop apps can connect to the same public URL:
  enter `https://heliot-ai.onrender.com` as the server address.
