"""Genera las lecturas con acento castellano: voces de Piper en español leen las frases en euskera.

Uso: sintetiza.py <carpeta_de_voces>. Escribe out/<acento>-<voz>/NN.wav (16 kHz mono) y out/clips.json.

Dos acentos:
- fuerte: el fonetizador de español lee la ortografía vasca (z como θ, j como jota). Es un aprendiz que lee como lee el castellano.
- suave: el fonetizador de euskera da los fonemas, pero sin distinguir la s apical de la laminal (s/z, ts/tz), que es lo
  que un castellanohablante no distingue. Es un aprendiz que conoce las reglas.

Cada acento lee las 30 frases de voz/corpus.txt bien leídas y las 12 de casi.tsv con un error de aprendiz."""
import json, os, subprocess, sys, wave
import imageio_ffmpeg
import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

AQUI = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(AQUI, "out")
VOCES = {"davefx": ("es_ES-davefx-medium.onnx", 0), "sharvard_f": ("es_ES-sharvard-medium.onnx", 1)}
SIN_APICAL = str.maketrans({"̺": None, "̻": None, "ɟ": "ʝ"})  # s̺/s̻ -> s; ɟ no está en las voces españolas

corpus = [l.strip() for l in open(os.path.join(AQUI, "..", "voz", "corpus.txt"), encoding="utf-8") if l.strip()]
casi = [l.rstrip("\n").split("\t") for l in open(os.path.join(AQUI, "casi.tsv"), encoding="utf-8") if l.strip() and not l.startswith("#")]
lecturas = [("correcta", i, t, t) for i, t in enumerate(corpus)] + [("casi", int(i), corpus[int(i)], t) for i, t, _ in casi]

def audio(voz, acento, texto, speaker):
    voz.config.espeak_voice = "es" if acento == "fuerte" else "eu"
    frases = voz.phonemize(texto)
    if acento == "suave":
        frases = [[p.translate(SIN_APICAL) for p in f if p.translate(SIN_APICAL)] for f in frases]
    cfg = SynthesisConfig(speaker_id=speaker)
    return np.concatenate([voz.phoneme_ids_to_audio(voz.phonemes_to_ids(f), cfg) for f in frases])

clips = []
for nombre, (archivo, speaker) in VOCES.items():
    voz = PiperVoice.load(os.path.join(sys.argv[1], archivo))
    for acento in ("fuerte", "suave"):
        d = os.path.join(OUT, f"{acento}-{nombre}"); os.makedirs(d, exist_ok=True)
        for n, (tipo, i, ref, leido) in enumerate(lecturas):
            crudo, wav16 = os.path.join(d, f"{n:02d}.22k.wav"), os.path.join(d, f"{n:02d}.wav")
            x = audio(voz, acento, leido, speaker)
            with wave.open(crudo, "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(voz.config.sample_rate)
                w.writeframes((x.clip(-1, 1) * 32767).astype("<i2").tobytes())
            subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-y", "-i", crudo, "-ar", "16000", "-ac", "1", wav16], check=True)
            os.remove(crudo)
            clips.append({"wav": os.path.relpath(wav16, OUT), "tipo": tipo, "acento": acento, "voz": nombre, "ref": ref, "leido": leido})
        print(f"{acento}-{nombre}: {len(lecturas)} clips", flush=True)
json.dump(clips, open(os.path.join(OUT, "clips.json"), "w"), ensure_ascii=False, indent=1)
