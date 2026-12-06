#!/usr/bin/env bash
# Reejecuta toda la evidencia del ADR 0006: entorno, voces, lecturas con acento, los 4 candidatos y la tabla.
# Uso: ./run.sh [candidato ...]. ENTORNO=<carpeta> cambia dónde van el entorno de Python y las voces.
set -euo pipefail
cd "$(dirname "$0")"
ENTORNO=${ENTORNO:-/tmp/euskera-app-habla}
PY=$ENTORNO/.venv/bin/python
[ $# -gt 0 ] || set -- juez1 juez2 juez2_int8 whisper_small_ggml parakeet_onnx

if [ ! -x "$PY" ]; then
  uv venv -q -p 3.12 "$ENTORNO/.venv"
  uv pip install -q -p "$PY" --index-url https://download.pytorch.org/whl/cpu torch
  uv pip install -q -p "$PY" transformers faster-whisper pywhispercpp "onnx-asr[cpu,hub]" piper-tts imageio-ffmpeg numpy
fi

mkdir -p "$ENTORNO/voces"
for v in davefx/medium/es_ES-davefx-medium sharvard/medium/es_ES-sharvard-medium; do
  for ext in onnx onnx.json; do
    f=$ENTORNO/voces/$(basename "$v").$ext
    [ -s "$f" ] || curl -sfL -o "$f" "https://huggingface.co/rhasspy/piper-voices/resolve/main/es/es_ES/$v.$ext"
  done
done

[ -s out/clips.json ] || "$PY" sintetiza.py "$ENTORNO/voces"
for c in "$@"; do
  [ -s "out/medida-$c.json" ] || "$PY" mide.py "$c"
done
"$PY" tabla.py "$@"
