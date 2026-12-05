# syntax=docker/dockerfile:1
# Imagen desechable para sintetizar el corpus con HiTZ StyleTTS2-eu.
# Los pesos son pickle (.pth/.t7) y el código los carga con weights_only=False:
# se descargan al construir, pero solo se deserializan al ejecutar, sin red (ver run_styletts2.sh).
FROM --platform=linux/amd64 python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends git libsndfile1 && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.5.1 torchaudio==2.5.1 \
 && pip install --no-cache-dir soundfile munch pyyaml librosa nltk einops einops-exts "transformers<5" accelerate \
      huggingface_hub scipy git+https://github.com/resemble-ai/monotonic_align.git
WORKDIR /app
RUN git clone https://github.com/AArriandiaga/StyleTTS2_basque . && git checkout a1ac47f09ea2953dee2b3fe589427ddaaa604cf5
RUN python - <<'PY'
from huggingface_hub import hf_hub_download
import shutil, os
rev = "256069af29fefe7e56a61560251b0f91ad5aa7e9"
dst = {"config_basque_multispeaker_phoneme_wavlm.yml": "Models/eu/config.yml",
       "epoch_2nd_00030.pth": "Models/eu/epoch_2nd_00030.pth",
       "epoch_00200.pth": "Utils/ASR_basque/epoch_00200.pth",
       "step_4000000.t7": "Utils/PLBERT_phoneme/step_4000000.t7",
       "sample_antton.wav": "ref/antton.wav", "sample_maider.wav": "ref/maider.wav"}
for f, d in dst.items():
    os.makedirs(os.path.dirname(d), exist_ok=True)
    shutil.copy(hf_hub_download("HiTZ/StyleTTS2-eu", f, revision=rev), d)
PY
COPY synth.py phonemes_raw.json /app/
RUN useradd -u 1000 -M synth && chown -R synth /app
USER synth
ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HOME=/tmp
ENTRYPOINT ["python", "/app/synth.py", "--out", "/out"]
