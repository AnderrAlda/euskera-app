"""Filtro automático por clip: round-trip con Whisper + comprobaciones de señal.
Uso: roundtrip.py <dir_clips> <modelo>. <modelo> es un archivo ggml de whisper.cpp o hf:<repo> para un Whisper
de Hugging Face en safetensors (p. ej. hf:HiTZ/whisper-large-v3-eu; necesita torch, transformers y ~6 GB de RAM libres)
o ct2:<repo>[@revisión] para un modelo CTranslate2 (p. ej. ct2:itzune/faster-whisper-large-v3-turbo-eu-cv22.0-int8;
necesita faster-whisper y cabe en un Mac de 8 GB). CORPUS=<archivo> cambia las referencias; deben estar en forma hablada
(salida del normalizador de Aholab: números y siglas en palabras), no en forma escrita."""
import array, json, os, re, subprocess, sys, tempfile, time, unicodedata, wave
clips, model = sys.argv[1], sys.argv[2]
corpus = os.environ.get("CORPUS") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "corpus.txt")
lines = [l.strip() for l in open(corpus, encoding="utf-8") if l.strip()]

def norm(s):  # misma normalización que el corrector (evidencia/formato/grade.ts)
    s = unicodedata.normalize("NFC", s.lower())
    return re.sub(r"\s+", " ", re.sub(r"[¿?¡!.,;:\"«»()]", " ", s)).strip().split()

def fold(words):
    # Para la CER: sin espacios (Whisper parte compuestos), b/v unificadas (mismo sonido) y sin h (muda en la
    # pronunciación objetivo: el fonetizador de Aholab no da sonido a ninguna h del corpus). s/z, ts/tz, tx no se pliegan.
    return "".join(words).replace("v", "b").replace("h", "")

def wer(ref, hyp):
    d = list(range(len(hyp) + 1))
    for i, r in enumerate(ref, 1):
        prev, d[0] = d[0], i
        for j, h in enumerate(hyp, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (r != h))
    return d[len(hyp)] / max(len(ref), 1)

def signal(path16k):
    w = wave.open(path16k); n = w.getnframes(); x = array.array("h", w.readframes(n)); w.close()
    dur = n / 16000; peak = max(abs(v) for v in x) / 32768
    sat = sum(abs(v) >= 32700 for v in x) / max(n, 1)
    rms = (sum(v * v for v in x) / max(n, 1)) ** 0.5 / 32768
    win = 1600; loud = [i for i in range(0, n - win, win) if max(abs(v) for v in x[i:i + win]) > 0.02 * 32768]
    lead = (loud[0] / 16000) if loud else dur; trail = (dur - (loud[-1] + win) / 16000) if loud else dur
    return {"dur": round(dur, 2), "peak": round(peak, 3), "sat": round(sat, 5), "rms_db": round(20 * __import__("math").log10(rms + 1e-9), 1),
            "lead_s": round(lead, 2), "trail_s": round(trail, 2)}

hf = ct2 = None
if model.startswith("ct2:"):
    from faster_whisper import WhisperModel
    from huggingface_hub import snapshot_download
    repo, _, rev = model[4:].partition("@")
    ct2 = WhisperModel(snapshot_download(repo, revision=rev or None), device="cpu", compute_type="int8")
if model.startswith("hf:"):
    from transformers import pipeline  # carga solo safetensors; sin código remoto
    import torch
    dev = "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"
    hf = pipeline("automatic-speech-recognition", model=model[3:], model_kwargs={"use_safetensors": True}, device=dev,
                  torch_dtype=torch.float16 if dev != "cpu" else torch.float32)

def transcribe(p16):
    if ct2:  # se pasa el audio ya decodificado (WAV 16 kHz mono de ffmpeg): evita depender de PyAV
        import numpy as np
        w = wave.open(p16); pcm = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768; w.close()
        return " ".join(seg.text.strip() for seg in ct2.transcribe(pcm, language="eu", beam_size=5)[0]).strip()
    if hf:  # tope de tokens: evita bucles de repetición del decodificador en clips cortos
        return hf(p16, generate_kwargs={"language": "basque", "task": "transcribe", "max_new_tokens": 96})["text"].strip()
    return subprocess.run(["whisper-cli", "-m", model, "-l", "eu", "-nt", "-np", "-f", p16], capture_output=True, text=True).stdout.strip()

rows, tmp = [], tempfile.mkdtemp()
for f in sorted(x for x in os.listdir(clips) if x.endswith(".wav")):
    t0 = time.time(); i = int(f[:2]); ref = lines[i]; p16 = os.path.join(tmp, f)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", os.path.join(clips, f), "-ar", "16000", "-ac", "1", p16], check=True)
    hyp = transcribe(p16)
    s = signal(p16); e = wer(norm(ref), norm(hyp)); c = wer(list(fold(norm(ref))), list(fold(norm(hyp))))
    cps = len(ref) / max(s["dur"] - s["lead_s"] - s["trail_s"], 0.1)  # caracteres por segundo hablado
    fails = [k for k, bad in {"cer>0.05": c > 0.05, "saturación": s["sat"] > 0.001, "silencio": s["lead_s"] > 0.8 or s["trail_s"] > 1.2,
                              "volumen": s["rms_db"] < -35, "velocidad": not 8 <= cps <= 20}.items() if bad]
    rows.append({"clip": f, "ref": ref, "hyp": hyp, "wer": round(e, 3), "cer": round(c, 3), "cps": round(cps, 1), **s, "fallos": fails})
    print(f"{time.time() - t0:5.1f}s {f} wer={e:.2f} cer={c:.3f} cps={cps:.1f} {'OK' if not fails else 'FALLA ' + ','.join(fails)} | {hyp}", flush=True)
tot = sum(len(norm(r["ref"])) for r in rows)
print(json.dumps({"clips": len(rows), "wer_global": round(sum(r["wer"] * len(norm(r["ref"])) for r in rows) / max(tot, 1), 3),
                  "pasan": sum(not r["fallos"] for r in rows)}))
tag = re.sub(r"[^A-Za-z0-9._-]", "_", os.path.basename(model))
json.dump(rows, open(os.path.join(clips, f"roundtrip-{tag}.json"), "w"), ensure_ascii=False, indent=1)
