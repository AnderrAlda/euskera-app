#!/bin/sh
# npm run verify: pasa el pipeline de contenido (sin cambiar content/), compila la app en Release (JS embebido, sin Metro), la instala en un simulador de iOS limpio,
# recorre e2e/*.yaml con Maestro y graba vídeo. Deja capturas, vídeo e informe en .verify/ios/<fecha>.
# Si pasa con el árbol sin cambios, escribe .verify/ios.json con el sha de HEAD; scripts/pr-guard.mjs lo exige
# para marcar un PR como listo. Al terminar, pase o falle, apaga el simulador y para Metro y la grabación.
set -eu
ROOT=$(git rev-parse --show-toplevel); cd "$ROOT"
OUT="$ROOT/.verify/ios/$(date +%Y%m%d-%H%M%S)"; BUILD="$ROOT/.verify/ios-build"
DEVICE="${VERIFY_DEVICE:-iPhone 16}"
export JAVA_HOME="${JAVA_HOME:-$(brew --prefix openjdk@17)}"
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
MAESTRO="$(command -v maestro || echo "$HOME/.maestro/maestro/bin/maestro")"
mkdir -p "$OUT"; rm -f .verify/ios.json

UDID=$(xcrun simctl list devices available -j | node -e '
  const d = JSON.parse(require("fs").readFileSync(0, "utf8")).devices;
  const m = Object.entries(d).filter(([r]) => r.includes("iOS")).flatMap(([, l]) => l).find((x) => x.name === process.argv[1]);
  if (!m) { console.error(`No hay simulador "${process.argv[1]}" (VERIFY_DEVICE)`); process.exit(1); }
  console.log(m.udid);' "$DEVICE")

REC=""
cleanup() {
  [ -n "$REC" ] && kill -INT "$REC" 2>/dev/null && wait "$REC" 2>/dev/null || true
  xcrun simctl shutdown "$UDID" 2>/dev/null || true
  pkill -f "expo start" 2>/dev/null || true; pkill -f "@expo/cli.*start" 2>/dev/null || true
  pkill -f "Simulator.app" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

node scripts/check-lockfile.mjs
npm run --silent typecheck
npm test --silent

echo "== Contenido (pipeline: unidades de content/ y lote adversario)"
npm run --silent content -- verify

echo "== Compilando (Release, simulador)"
(cd apps/mobile && CI=1 npx expo prebuild --platform ios >"$OUT/prebuild.log" 2>&1) || { tail -30 "$OUT/prebuild.log"; exit 1; }
xcodebuild -workspace apps/mobile/ios/Euskera.xcworkspace -scheme Euskera -configuration Release \
  -sdk iphonesimulator -destination "id=$UDID" -derivedDataPath "$BUILD" build >"$OUT/build.log" 2>&1 \
  || { grep -E "error:|BUILD FAILED" "$OUT/build.log" | tail -30; exit 1; }
APP="$BUILD/Build/Products/Release-iphonesimulator/Euskera.app"

echo "== Simulador $DEVICE"
xcrun simctl shutdown "$UDID" 2>/dev/null || true
xcrun simctl erase "$UDID"
xcrun simctl boot "$UDID"
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"
xcrun simctl io "$UDID" recordVideo --codec=h264 --force "$OUT/video.mp4" 2>/dev/null &
REC=$!

echo "== Maestro"
"$MAESTRO" --device "$UDID" test e2e/*.yaml --format junit --output "$OUT/report.xml" --test-output-dir "$OUT"

if [ -z "$(git status --porcelain --untracked-files=no)" ]; then
  printf '{"sha":"%s","device":"%s","out":"%s"}\n' "$(git rev-parse HEAD)" "$DEVICE" "$OUT" > .verify/ios.json
  echo "verify OK en $DEVICE. Evidencia en $OUT. PR verificable para $(git rev-parse --short HEAD)."
else
  echo "verify OK en $DEVICE. Evidencia en $OUT. Hay cambios sin commit: no se escribe .verify/ios.json."
fi
