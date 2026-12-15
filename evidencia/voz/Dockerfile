# syntax=docker/dockerfile:1
# Contenedor de síntesis (ADR 0004): StyleTTS2-eu de HiTZ/Aholab con las voces Antton y Maider.
# Los pesos solo existen en pickle y el código los carga con weights_only=False: esta imagen se ejecuta SIEMPRE
# con `docker run --network none --read-only --cap-drop ALL` y una sola carpeta escribible (/work); lo hace
# pipeline/src/audio/container.ts. La red solo se usa al construir la imagen, para bajar código y pesos en
# revisiones fijadas (ARG obligatorios). Las dependencias de Python son las de requirements.txt de ese commit.
#
#   docker build -t euskera-voz-sintesis -f evidencia/voz/Dockerfile \
#     --build-arg STYLETTS2_EU_COMMIT=<sha> --build-arg HF_REVISION=<sha> --build-arg STYLETTS2_COMMIT=<sha> evidencia/voz
#
# Contrato: lee /work/in.jsonl ({"text","voice":"maider"|"antton","seed","out"} por línea) y escribe
# /work/<out> en WAV PCM de 16 bits, un canal, 24 kHz.
# Sin probar en el servidor de desarrollo (no caben los modelos): se prueba en la VM del job de contenido.
FROM python:3.11-slim-bookworm

ARG STYLETTS2_EU_REPO=https://github.com/AArriandiaga/StyleTTS2_basque
ARG STYLETTS2_EU_COMMIT
ARG HF_MODEL=HiTZ/StyleTTS2-eu
ARG HF_REVISION
ARG STYLETTS2_COMMIT
ARG STYLETTS2_JDC=https://github.com/yl4579/StyleTTS2/raw/${STYLETTS2_COMMIT}/Utils/JDC/bst.t7
# Sin revisiones fijadas no se construye: los pesos son pickle y el código se ejecuta tal cual.
RUN test -n "$STYLETTS2_EU_COMMIT" && test -n "$HF_REVISION" && test -n "$STYLETTS2_COMMIT" \
 || (echo "faltan --build-arg STYLETTS2_EU_COMMIT, HF_REVISION y STYLETTS2_COMMIT (commits o revisiones fijas)" && exit 1)

RUN apt-get update && apt-get install -y --no-install-recommends git espeak-ng libsndfile1 curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
RUN git clone "$STYLETTS2_EU_REPO" /app && git -C /app checkout "$STYLETTS2_EU_COMMIT"
WORKDIR /app
RUN pip install --no-cache-dir -r requirements.txt huggingface_hub soundfile numpy
RUN python - <<PY
from huggingface_hub import hf_hub_download
m = "Models/Basque_Multispeaker_Phoneme_wavlm_normal"
for name, dest in [
    ("config_basque_multispeaker_phoneme_wavlm_800_2nd_normal.yml", m),
    ("epoch_2nd_00030.pth", m),
    ("epoch_00200.pth", "Utils/ASR_basque"),
    ("step_4000000.t7", "Utils/PLBERT_phoneme"),
    ("Demo/ref_antton.wav", "."),
    ("Demo/ref_maider.wav", "."),
]:
    hf_hub_download("$HF_MODEL", name, revision="$HF_REVISION", local_dir=dest if dest != "." else "/app")
PY
RUN mkdir -p Utils/JDC && curl -fsSL "$STYLETTS2_JDC" -o Utils/JDC/bst.t7
COPY sintesis.py /app/sintesis.py

ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HOME=/tmp
USER 65534:65534
ENTRYPOINT ["python", "/app/sintesis.py"]
