# Entrada del contenedor de síntesis (ver Dockerfile). Un lote por ejecución: el modelo se carga una vez.
import json, random, sys
import numpy as np
import soundfile as sf
import torch
from inference import Synthesizer  # del repositorio de StyleTTS2-eu

M = "Models/Basque_Multispeaker_Phoneme_wavlm_normal"
REFS = {"antton": "/app/Demo/ref_antton.wav", "maider": "/app/Demo/ref_maider.wav"}

synth = Synthesizer(config=f"{M}/config_basque_multispeaker_phoneme_wavlm_800_2nd_normal.yml",
                    checkpoint=f"{M}/epoch_2nd_00030.pth", default_ref=REFS["maider"])
with open("/work/in.jsonl", encoding="utf-8") as f:
    for line in f:
        if not line.strip():
            continue
        r = json.loads(line)
        if r["voice"] not in REFS or "/" in r["out"]:
            sys.exit(f"petición no válida: {line!r}")
        random.seed(r["seed"]); np.random.seed(r["seed"]); torch.manual_seed(r["seed"])
        wav = np.asarray(synth.run(r["text"], ref=REFS[r["voice"]]), dtype=np.float32)
        sf.write(f"/work/{r['out']}", wav, 24000, subtype="PCM_16")
