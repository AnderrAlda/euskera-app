"""Veredicto por clip con dos jueces ASR independientes. Uso: veredicto.py <dir_clips> <json_juez_1> <json_juez_2>.

Un clip pasa si: (1) ninguna comprobación de señal falla, (2) los dos jueces dan CER plegada <= 0,05 y (3) al menos
uno da CER 0. La condición (3) impide que un sufijo equivocado pase en una frase larga, donde un solo carácter
queda por debajo de 0,05. La CER se recalcula desde las transcripciones guardadas, con la tabla de equivalencias actual."""
import json, os, sys
from medida import cer

d, j1, j2 = sys.argv[1], sys.argv[2], sys.argv[3]
load = lambda p: {r["clip"]: r for r in json.load(open(os.path.join(d, p), encoding="utf-8"))}
a, b = load(j1), load(j2)
ok = 0
for k in sorted(a):
    ca, cb = cer(a[k]["ref"], a[k]["hyp"]), cer(b[k]["ref"], b[k]["hyp"])
    senal = [f for f in a[k]["fallos"] if not f.startswith("cer")]
    motivos = senal + (["discrepa"] if max(ca, cb) > 0.05 else []) + (["ninguno_exacto"] if min(ca, cb) > 0 else [])
    ok += not motivos
    print(f"{k} juez1={ca:.3f} juez2={cb:.3f} {'PASA' if not motivos else 'REGENERAR ' + ','.join(motivos)} | {a[k]['ref']}")
print(json.dumps({"clips": len(a), "pasan": ok}))
