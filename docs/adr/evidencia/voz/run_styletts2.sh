#!/bin/sh
# Construye la imagen (con red) y sintetiza (sin red, solo /out escribible).
# La imagen y la caché de construcción se borran al salir, también si algo falla.
set -eu
cd "$(dirname "$0")"
mkdir -p out
cleanup() { docker rmi -f eu-tts-probe:desechable >/dev/null 2>&1 || true; docker builder prune -f >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker build --platform linux/amd64 -t eu-tts-probe:desechable .
docker run --rm --platform linux/amd64 \
  --network none --read-only --tmpfs /tmp:rw,size=1g \
  --cap-drop ALL --security-opt no-new-privileges --pids-limit 256 --memory 8g \
  -v "$PWD/out:/out:rw" eu-tts-probe:desechable
