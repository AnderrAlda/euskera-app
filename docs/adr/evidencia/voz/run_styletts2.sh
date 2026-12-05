#!/bin/sh
# Construye la imagen (con red) y sintetiza (sin red, solo /out escribible). Después borra la imagen.
set -eu
cd "$(dirname "$0")"
mkdir -p out
docker build --platform linux/amd64 -t eu-tts-probe:desechable .
docker run --rm --platform linux/amd64 \
  --network none --read-only --tmpfs /tmp:rw,size=1g \
  --cap-drop ALL --security-opt no-new-privileges --pids-limit 256 --memory 8g \
  -v "$PWD/out:/out:rw" eu-tts-probe:desechable
docker rmi eu-tts-probe:desechable
docker builder prune -f
