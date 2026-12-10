#!/bin/sh
# npm run verify:fast: exporta la app a web y recorre e2e/web con Playwright. Deja capturas en .verify/web/<fecha>.
# Si pasa con el árbol sin cambios, escribe .verify/web.json con el sha de HEAD. scripts/pr-guard.mjs lo exige
# en las máquinas sin simulador de iOS (en macOS exige .verify/ios.json, de npm run verify).
set -eu
ROOT=$(git rev-parse --show-toplevel); cd "$ROOT"
OUT="$ROOT/.verify/web/$(date +%Y%m%d-%H%M%S)"; DIST="$ROOT/.verify/web-dist"
mkdir -p "$OUT"; rm -f .verify/web.json
npm run --silent typecheck
npm test --silent
rm -rf "$DIST"
# Los paquetes publicados y Supabase (Auth y progress_events) se piden al mismo origen; e2e/web/updates.spec.ts,
# account.spec.ts y sync.spec.ts los simulan
# (el servidor da 404).
(cd apps/mobile && EXPO_PUBLIC_PACKS_URL=http://127.0.0.1:8765/packs EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:8765/supabase EXPO_PUBLIC_SUPABASE_ANON_KEY=e2e npx expo export --platform web --output-dir "$DIST" >/dev/null)  # sin servidor Metro
OUT="$OUT" DIST="$DIST" npx playwright test --config e2e/web/playwright.config.ts
if [ -z "$(git status --porcelain --untracked-files=no)" ]; then
  printf '{"sha":"%s","out":"%s"}\n' "$(git rev-parse HEAD)" "$OUT" > .verify/web.json
  echo "verify:fast OK. Capturas en $OUT. Sello web para $(git rev-parse --short HEAD)."
else
  echo "verify:fast OK. Capturas en $OUT. Hay cambios sin commit: no se escribe .verify/web.json."
fi
