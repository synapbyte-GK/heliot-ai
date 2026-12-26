#!/bin/bash
# Run this on a Mac before "npm run dist:mac".
# It copies the backend source into the app resources and builds a private
# Python environment there. The packaged app then starts the backend itself.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
DEST="$HERE/backend-src"

rm -rf "$DEST"
mkdir -p "$DEST"
cp -R "$ROOT/backend/app" "$DEST/app"
cp "$ROOT/backend/run.py" "$ROOT/backend/requirements.txt" "$DEST/"

python3 -m venv "$HERE/.venv"
"$HERE/.venv/bin/python" -m pip install --upgrade pip
"$HERE/.venv/bin/python" -m pip install -r "$DEST/requirements.txt"

echo "Backend bundled. Now run: npm run dist:mac"
