#!/bin/sh
# npm run verify:fast: exporta la app a web y recorre e2e/web con Playwright. Deja capturas en .verify/web/<fecha>.
# No escribe .verify/ios.json: un PR solo se marca como listo con npm run verify en el simulador de iOS.
set -eu
ROOT=$(git rev-parse --show-toplevel); cd "$ROOT"
OUT="$ROOT/.verify/web/$(date +%Y%m%d-%H%M%S)"; DIST="$ROOT/.verify/web-dist"
mkdir -p "$OUT"
node scripts/check-lockfile.mjs
npm run --silent typecheck
npm test --silent
rm -rf "$DIST"
(cd apps/mobile && npx expo export --platform web --output-dir "$DIST" >/dev/null)  # sin servidor Metro
OUT="$OUT" DIST="$DIST" npx playwright test --config e2e/web/playwright.config.ts
echo "verify:fast OK. Capturas en $OUT"
