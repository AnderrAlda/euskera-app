"""Medida compartida por roundtrip.py y veredicto.py: normalización, plegado, grafías equivalentes y tasas de error."""
import os, re, unicodedata

def norm(s):  # misma normalización que el corrector (evidencia/formato/grade.ts)
    s = unicodedata.normalize("NFC", s.lower())
    return re.sub(r"\s+", " ", re.sub(r"[¿?¡!.,;:\"«»()]", " ", s)).strip().split()

def _equivalencias():
    """grafias_equivalentes.tsv: <patrón regex sobre una palabra> TAB <forma batua> TAB <motivo>. Se aplica a la
    transcripción y a la referencia, así que solo cambia el resultado cuando un juez escribe otra grafía del mismo sonido."""
    rows = []
    for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "grafias_equivalentes.tsv"), encoding="utf-8"):
        if line.strip() and not line.startswith("#"):
            pat, rep, _ = line.rstrip("\n").split("\t")
            rows.append((re.compile(pat), rep))
    return rows
EQUIV = _equivalencias()

def equiv(words):
    out = []
    for w in words:
        for pat, rep in EQUIV: w = pat.sub(rep, w)
        out.append(w)
    return out

def fold(words):
    # Para la CER: grafías equivalentes, sin espacios (Whisper parte compuestos), b/v unificadas (mismo sonido) y sin h
    # (muda en la pronunciación objetivo: el fonetizador de Aholab no da sonido a ninguna h del corpus).
    # s/z, ts/tz y tx no se pliegan: la app enseña esas diferencias.
    return "".join(equiv(words)).replace("v", "b").replace("h", "")

def wer(ref, hyp):  # distancia de edición normalizada; sobre listas de palabras es WER, sobre caracteres es CER
    d = list(range(len(hyp) + 1))
    for i, r in enumerate(ref, 1):
        prev, d[0] = d[0], i
        for j, h in enumerate(hyp, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (r != h))
    return d[len(hyp)] / max(len(ref), 1)

def cer(ref, hyp):
    return wer(list(fold(norm(ref))), list(fold(norm(hyp))))
