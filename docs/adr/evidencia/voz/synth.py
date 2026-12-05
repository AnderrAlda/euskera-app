"""Sintetiza el corpus con StyleTTS2-eu. Solo dentro del contenedor de run_styletts2.sh."""
import argparse, json, os, re, sys, time
sys.path.insert(0, "/app"); os.chdir("/app")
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

ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); a = ap.parse_args()
raw = json.load(open("phonemes_raw.json", encoding="utf-8"))
synth = Synthesizer(config="Models/eu/config.yml", checkpoint="Models/eu/epoch_2nd_00030.pth", default_ref="ref/antton.wav")
synth._phonemize = lambda text: to_model_input(raw[text])  # fonemas precalculados: sin red ni binario externo
for voice in ("antton", "maider"):
    os.makedirs(f"{a.out}/styletts2-{voice}", exist_ok=True)
    for i, text in enumerate(raw):
        t0 = time.time()
        synth.save(synth.run(text, ref=f"ref/{voice}.wav"), f"{a.out}/styletts2-{voice}/{i:02d}.wav")
        print(f"{voice} {i:02d} {time.time() - t0:.1f}s {text}", flush=True)
