"""Filtro automático por clip: round-trip con Whisper + comprobaciones de señal.
Uso: roundtrip.py <dir_clips> <modelo_ggml>. CORPUS=<archivo> cambia las referencias; deben estar en forma hablada
(salida del normalizador de Aholab: números y siglas en palabras), no en forma escrita."""
import array, json, os, re, subprocess, sys, tempfile, unicodedata, wave
clips, model = sys.argv[1], sys.argv[2]
corpus = os.environ.get("CORPUS") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "corpus.txt")
lines = [l.strip() for l in open(corpus, encoding="utf-8") if l.strip()]

def norm(s):  # misma normalización que el corrector (evidencia/formato/grade.ts)
    s = unicodedata.normalize("NFC", s.lower())
    return re.sub(r"\s+", " ", re.sub(r"[¿?¡!.,;:\"«»()]", " ", s)).strip().split()

def fold(words):  # para la CER: sin espacios (Whisper parte compuestos) y b/v unificadas (mismo sonido en euskera)
    return "".join(words).replace("v", "b")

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
    clip = sum(abs(v) >= 32700 for v in x) / max(n, 1)
    rms = (sum(v * v for v in x) / max(n, 1)) ** 0.5 / 32768
    win = 1600; loud = [i for i in range(0, n - win, win) if max(abs(v) for v in x[i:i + win]) > 0.02 * 32768]
    lead = (loud[0] / 16000) if loud else dur; trail = (dur - (loud[-1] + win) / 16000) if loud else dur
    return {"dur": round(dur, 2), "peak": round(peak, 3), "clip": round(clip, 5), "rms_db": round(20 * __import__("math").log10(rms + 1e-9), 1),
            "lead_s": round(lead, 2), "trail_s": round(trail, 2)}

rows, tmp = [], tempfile.mkdtemp()
for f in sorted(x for x in os.listdir(clips) if x.endswith(".wav")):
    i = int(f[:2]); ref = lines[i]; p16 = os.path.join(tmp, f)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", os.path.join(clips, f), "-ar", "16000", "-ac", "1", p16], check=True)
    hyp = subprocess.run(["whisper-cli", "-m", model, "-l", "eu", "-nt", "-np", "-f", p16], capture_output=True, text=True).stdout.strip()
    s = signal(p16); e = wer(norm(ref), norm(hyp)); c = wer(list(fold(norm(ref))), list(fold(norm(hyp))))
    cps = len(ref) / max(s["dur"] - s["lead_s"] - s["trail_s"], 0.1)  # caracteres por segundo hablado
    fails = [k for k, bad in {"cer>0.05": c > 0.05, "clipping": s["clip"] > 0.001, "silencio": s["lead_s"] > 0.8 or s["trail_s"] > 1.2,
                              "volumen": s["rms_db"] < -35, "velocidad": not 8 <= cps <= 20}.items() if bad]
    rows.append({"clip": f, "ref": ref, "hyp": hyp, "wer": round(e, 3), "cer": round(c, 3), "cps": round(cps, 1), **s, "fallos": fails})
    print(f"{f} wer={e:.2f} cer={c:.3f} cps={cps:.1f} {'OK' if not fails else 'FALLA ' + ','.join(fails)} | {hyp}", flush=True)
tot = sum(len(norm(r["ref"])) for r in rows)
print(json.dumps({"clips": len(rows), "wer_global": round(sum(r["wer"] * len(norm(r["ref"])) for r in rows) / max(tot, 1), 3),
                  "pasan": sum(not r["fallos"] for r in rows)}))
json.dump(rows, open(os.path.join(clips, "roundtrip.json"), "w"), ensure_ascii=False, indent=1)
