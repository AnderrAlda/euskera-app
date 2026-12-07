#!/bin/sh
# Instala un APK en el emulador o el dispositivo Android conectado por adb y recorre e2e/*.yaml con Maestro.
# Lo ejecuta el job android de .github/workflows/ci.yml dentro del emulador. Deja capturas e informe en .verify/android/<fecha>.
#   sh scripts/verify-android.sh <apk>
set -eu
APK="$1"
ROOT=$(git rev-parse --show-toplevel); cd "$ROOT"
OUT="$ROOT/.verify/android/$(date +%Y%m%d-%H%M%S)"
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
mkdir -p "$OUT"

adb install -r "$APK"
maestro test e2e/*.yaml --format junit --output "$OUT/report.xml" --test-output-dir "$OUT"
echo "verify android OK. Evidencia en $OUT."
