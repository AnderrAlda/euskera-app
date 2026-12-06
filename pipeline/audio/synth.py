"""Sintetiza clips con StyleTTS2-eu. Solo dentro del contenedor aislado (sin red, pesos pickle).
Uso: synth.py <jobs.json> <dir_salida>. Cada trabajo: {"out": "<hash>.wav", "phonemes": "<fonemas de Aholab>",
"voice": "antton"|"maider", "seed": int}. La semilla fija el ruido de la difusión: otra semilla da otra toma."""
import json, os, random, re, sys, time
sys.path.insert(0, "/app"); os.chdir("/app")
import numpy as np, torch
from inference import Synthesizer

# Mismo colapso de fonemas multicarácter que phonemizer/eu_phonemizer.py (use_single_char=True).
MULTI = {"tʃ": "C", "ts": "V", "tʂ": "P", "'i": "I", "'e": "E", "'a": "A", "'o": "O", "'u": "U", "pʰ": "H", "kʰ": "K", "tʰ": "T"}

def to_model_input(raw: str) -> str:
    """Fonemas del Space de Aholab (separados por espacio, palabras por doble espacio) -> entrada del modelo."""
    out = []
    for w in (w for w in raw.split("  ") if w.strip()):
        body, punct = re.match(r"^(.*?)([,.!?;:]*)$", w.strip()).groups()
        out.append("".join(MULTI.get(p, p) for p in body.split()))
        out += list(punct)
    return " ".join(out)

jobs, out = json.load(open(sys.argv[1], encoding="utf-8")), sys.argv[2]
synth = Synthesizer(config="Models/eu/config.yml", checkpoint="Models/eu/epoch_2nd_00030.pth", ref="ref/antton.wav")
synth._phonemize = to_model_input  # recibe los fonemas ya calculados: sin red ni binario externo
for j in jobs:
    t0 = time.time()
    random.seed(j["seed"]); np.random.seed(j["seed"]); torch.manual_seed(j["seed"])
    synth.save(synth.run(j["phonemes"], ref=f"ref/{j['voice']}.wav"), os.path.join(out, j["out"]))
    print(f"{time.time() - t0:.1f}s {j['voice']} seed={j['seed']} {j['out']}", flush=True)
