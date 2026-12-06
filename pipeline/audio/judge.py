"""Filtro automático por clip del ADR 0004: señal y dos jueces ASR independientes.
Uso: judge.py <jobs.json> <salida.json>. Cada trabajo: {"wav": ruta, "ref": texto hablado}.
Un clip pasa si la señal es buena, los dos jueces dan CER plegada <= 0,05 y al menos uno da 0.
Los sesgos medidos de un juez (sesgos_jueces.tsv) se corrigen solo en ese juez; entonces el otro tiene que dar 0."""
import array, json, math, os, re, subprocess, sys, tempfile, wave
import numpy as np
from faster_whisper import WhisperModel
from huggingface_hub import snapshot_download
from transformers import pipeline
from medida import cer, norm

J1 = ("itzune/faster-whisper-large-v3-turbo-eu-cv22.0-int8", "515327f4f03e7d5b36156259a9d6911def6a84ac")
J2 = ("stefan-it/wav2vec2-large-xlsr-53-basque", "ac4e27d2d376a5ed919b381ec99d7a86b37c0a6b")
whisper = WhisperModel(snapshot_download(J1[0], revision=J1[1]), device="cpu", compute_type="int8")
ctc = pipeline("automatic-speech-recognition", model=J2[0], revision=J2[1], model_kwargs={"use_safetensors": True}, device="cpu")

def _sesgos():
    rows = [l.rstrip("\n").split("\t") for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "sesgos_jueces.tsv"), encoding="utf-8")]
    return [(juez, oye, dice) for juez, oye, dice, _ in (r for r in rows if r[0] and not r[0].startswith("#"))]
SESGOS = _sesgos()

def unbias(juez, hyp, ref):
    """Corrige en la transcripción de un juez sus sesgos medidos, solo donde la referencia dice la forma correcta."""
    out, said = " ".join(norm(hyp)), " ".join(norm(ref))
    for j, oye, dice in SESGOS:
        if j == juez and re.search(rf"\b{dice}", said):
            out = re.sub(rf"\b{oye}", dice, out)
    return out, out != " ".join(norm(hyp))

def pcm16k(path):
    tmp = os.path.join(tempfile.mkdtemp(), "a.wav")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", path, "-ar", "16000", "-ac", "1", tmp], check=True)
    w = wave.open(tmp); x = array.array("h", w.readframes(w.getnframes())); w.close()
    return x

def signal(x, ref):
    n = len(x); dur = n / 16000
    sat = sum(abs(v) >= 32700 for v in x) / max(n, 1)
    rms = (sum(v * v for v in x) / max(n, 1)) ** 0.5 / 32768
    win = 1600; loud = [i for i in range(0, n - win, win) if max(abs(v) for v in x[i:i + win]) > 0.02 * 32768]
    lead = loud[0] / 16000 if loud else dur
    trail = dur - (loud[-1] + win) / 16000 if loud else dur
    cps = len(ref) / max(dur - lead - trail, 0.1)
    fails = [k for k, bad in {"saturación": sat > 0.001, "silencio": lead > 0.8 or trail > 1.2,
                              "volumen": 20 * math.log10(rms + 1e-9) < -35, "velocidad": not 8 <= cps <= 20}.items() if bad]
    return {"dur": round(dur, 2), "cps": round(cps, 1), "fallos": fails}

rows = []
for j in json.load(open(sys.argv[1], encoding="utf-8")):
    x = pcm16k(j["wav"]); f = np.array(x, dtype=np.float32) / 32768
    h1 = " ".join(s.text.strip() for s in whisper.transcribe(f, language="eu", beam_size=5)[0]).strip()
    h2 = ctc({"raw": f, "sampling_rate": 16000})["text"].strip()
    h2c, sesgo = unbias("wav2vec2", h2, j["ref"])
    c1, c2 = cer(j["ref"], h1), cer(j["ref"], h2c)
    s = signal(x, j["ref"])
    fails = s["fallos"] + (["jueces discrepan"] if max(c1, c2) > 0.05 else []) + (["ningún juez exacto"] if min(c1, c2) > 0 else []) \
        + (["sesgo corregido sin whisper exacto"] if sesgo and c1 > 0 else [])
    rows.append({"wav": j["wav"], "ref": j["ref"], "juez1": h1, "cer1": round(c1, 3), "juez2": h2, "cer2": round(c2, 3), "sesgo": sesgo, **s, "fallos": fails})
    print(f"{'OK' if not fails else 'FALLA ' + ','.join(fails)} cer={c1:.3f}/{c2:.3f} | {j['ref']} | {h1} | {h2}", flush=True)
json.dump(rows, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
