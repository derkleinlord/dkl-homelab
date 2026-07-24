#!/usr/bin/env bash

set -Eeuo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "Fehler: Node.js wurde nicht gefunden." >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "Fehler: npm wurde nicht gefunden." >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 22 )); then
  echo "Fehler: Node.js 22 oder neuer wird benötigt." >&2
  echo "Installiert ist: $(node --version)" >&2
  echo "Aktualisiere Node.js und führe das Skript danach erneut aus." >&2
  exit 1
fi

if [[ ! -f ".env" ]]; then
  echo "Fehler: Die Datei .env fehlt." >&2
  echo "Erstelle sie zuerst mit: cp .env.example .env" >&2
  exit 1
fi

# Synchronisiert auch neu hinzugefügte Workspace-Abhängigkeiten.
npm install --include=dev

if [[ ! -x "node_modules/.bin/tsc" ]] ||
   [[ ! -x "node_modules/.bin/vite" ]] ||
   [[ ! -x "node_modules/.bin/pm2" ]]; then
  echo "Build-Abhängigkeiten fehlen. Installiere Produktions- und Entwicklungsabhängigkeiten ..."
  npm install --include=dev
fi

if [[ ! -x "node_modules/.bin/tsc" ]] ||
   [[ ! -x "node_modules/.bin/vite" ]] ||
   [[ ! -x "node_modules/.bin/pm2" ]]; then
  echo "Fehler: tsc, Vite oder PM2 fehlt weiterhin in node_modules/.bin." >&2
  echo "Prüfe die Ausgabe von 'npm install --include=dev'." >&2
  exit 1
fi

echo "Erstelle den Produktions-Build ..."
npm run build

BACKEND_ENTRY="$PROJECT_DIR/apps/backend/dist/server.js"
FRONTEND_BUILD="$PROJECT_DIR/apps/frontend/dist/index.html"

if [[ ! -f "$BACKEND_ENTRY" ]]; then
  echo "Fehler: Der Backend-Build wurde nicht gefunden:" >&2
  echo "  $BACKEND_ENTRY" >&2
  echo "Prüfe die Ausgabe von 'npm run build' und die Backend-tsconfig.json." >&2
  exit 1
fi

if [[ ! -f "$FRONTEND_BUILD" ]]; then
  echo "Fehler: Der Frontend-Build wurde nicht gefunden:" >&2
  echo "  $FRONTEND_BUILD" >&2
  echo "Prüfe die Ausgabe von 'npm run build' und die Vite-Konfiguration." >&2
  exit 1
fi

echo "Starte oder aktualisiere den PM2-Prozess ..."
npm exec -- pm2 startOrRestart ecosystem.config.cjs --env production

echo "Speichere die aktuelle PM2-Prozessliste ..."
npm exec -- pm2 save

echo "DKL Homelab wurde erfolgreich gebaut und neu gestartet."
