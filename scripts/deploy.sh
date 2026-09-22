#!/usr/bin/env sh

set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJECT_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
cd "$PROJECT_DIR"

for command_name in node pnpm pm2; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    echo "Fehler: $command_name wurde nicht gefunden." >&2
    exit 1
  fi
done

if [ ! -f .env ]; then
  echo "Fehler: $PROJECT_DIR/.env fehlt. Erstelle sie aus .env.example." >&2
  exit 1
fi

NODE_SUPPORTED=$(node -p 'const [major,minor]=process.versions.node.split(".").map(Number); Number(major>22||(major===22&&minor>=12))')
if [ "$NODE_SUPPORTED" != "1" ]; then
  echo "Fehler: Node.js 22.12 oder neuer wird benötigt." >&2
  exit 1
fi

pnpm install --frozen-lockfile
pnpm build

for build_file in \
  "$PROJECT_DIR/apps/frontend/dist/index.html" \
  "$PROJECT_DIR/apps/backend/dist/server.js" \
  "$PROJECT_DIR/apps/collaboration/dist/server.js" \
  "$PROJECT_DIR/apps/worker/dist/worker.js"
do
  if [ ! -f "$build_file" ]; then
    echo "Fehler: Build-Datei fehlt: $build_file" >&2
    exit 1
  fi
done

node --env-file=.env apps/backend/dist/migrate.js
pm2 startOrReload ecosystem.config.cjs --update-env
pm2 save

if command -v nginx >/dev/null 2>&1; then
  sudo nginx -t
  sudo systemctl reload nginx
fi

echo "Witch Town Medical Department wurde erfolgreich aktualisiert."
