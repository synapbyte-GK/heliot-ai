"""Start the HELIOT.AI API server.

Default: http://127.0.0.1:8010 (this computer only).
For a phone on the same Wi-Fi, set HOST=0.0.0.0, for example:
    HOST=0.0.0.0 .venv/bin/python backend/run.py
"""

import os

import uvicorn

if __name__ == "__main__":
    host = os.environ.get("HELIOT_HOST", "127.0.0.1")
    port = int(os.environ.get("HELIOT_PORT", "8010"))
    uvicorn.run("app.main:app", host=host, port=port, log_level="info")
