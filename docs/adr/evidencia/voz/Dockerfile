# syntax=docker/dockerfile:1
# Imagen desechable para sintetizar el corpus con HiTZ StyleTTS2-eu.
# Los pesos son pickle (.pth/.t7) y el código los carga con weights_only=False:
# se descargan al construir, pero solo se deserializan al ejecutar, sin red (ver run_styletts2.sh).
FROM python:3.12-slim
# gcc: monotonic_align se compila desde el código fuente.
RUN apt-get update && apt-get install -y --no-install-recommends git libsndfile1 gcc libc6-dev && rm -rf /var/lib/apt/lists/*
# torch se fija con un archivo de restricciones en TODAS las instalaciones. Sin él, accelerate>=1.16 arrastra
# torch>=2.6 con CUDA, y en torch>=2.6 torch.load usa weights_only=True por defecto, que no carga estos checkpoints.
RUN printf 'torch==2.5.1\ntorchaudio==2.5.1\n' > /constraints.txt
ENV PIP_CONSTRAINT=/constraints.txt PIP_ROOT_USER_ACTION=ignore PIP_DISABLE_PIP_VERSION_CHECK=1
RUN pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.5.1 torchaudio==2.5.1 \
 && pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu \
      soundfile munch pyyaml librosa nltk einops einops-exts "transformers<5" accelerate huggingface_hub scipy \
      matplotlib pandas tqdm typing-extensions \
      git+https://github.com/resemble-ai/monotonic_align.git \
 && python -c "import torch; assert torch.__version__.startswith('2.5.1'), torch.__version__; print('torch', torch.__version__)"
WORKDIR /app
RUN git clone https://github.com/AArriandiaga/StyleTTS2_basque . && git checkout a1ac47f09ea2953dee2b3fe589427ddaaa604cf5
# Descarga directa a /tmp/hf y renombrado al destino: sin copia en la caché de HF (los pesos ocupan ~2,8 GB).
RUN python - <<'PY' && rm -rf /tmp/hf /root/.cache/huggingface
from huggingface_hub import hf_hub_download
import os
rev = "256069af29fefe7e56a61560251b0f91ad5aa7e9"
dst = {"config_basque_multispeaker_phoneme_wavlm.yml": "Models/eu/config.yml",
       "epoch_2nd_00030.pth": "Models/eu/epoch_2nd_00030.pth",
       "epoch_00200.pth": "Utils/ASR_basque/epoch_00200.pth",
       "step_4000000.t7": "Utils/PLBERT_phoneme/step_4000000.t7",
       "sample_antton.wav": "ref/antton.wav", "sample_maider.wav": "ref/maider.wav"}
for f, d in dst.items():
    os.makedirs(os.path.dirname(d), exist_ok=True)
    os.replace(hf_hub_download("HiTZ/StyleTTS2-eu", f, revision=rev, local_dir="/tmp/hf"), d)
PY
COPY synth.py phonemes_raw.json /app/
RUN useradd -u 1000 -M synth
USER synth
ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HOME=/tmp NUMBA_CACHE_DIR=/tmp/numba MPLCONFIGDIR=/tmp/mpl
ENTRYPOINT ["python", "/app/synth.py", "--out", "/out"]
