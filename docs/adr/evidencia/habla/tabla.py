"""Tabla del ADR 0006 a partir de out/medida-*.json. Uso: tabla.py [candidato ...] (por defecto, todos los medidos).

CER de habla: la CER plegada del ADR 0004 (voz/medida.py) más el pliegue de las sibilantes que un castellanohablante no
distingue: z como s y tz como ts. Además, una letra repetida cuenta como una, salvo rr. Es el pliegue que "perdona el
acento castellano" (PRODUCT.md). Los ejercicios de escucha siguen enseñando la diferencia; el de habla no la exige.

Una lectura correcta debe aceptarse y una lectura "casi" (un error de aprendiz, casi.tsv) debe rechazarse. Las casi
que con este pliegue son iguales a la frase correcta ("Ni kafe" y "Nik kafe") no cuentan: ese error no se oye.
Para cada umbral se cuenta cuántas correctas acepta y cuántas casi rechaza.

Regla contrastiva: además del umbral, la transcripción tiene que quedar más cerca de la frase objetivo que de su lectura
con el error típico (casi.tsv). Así la decisión no depende de cuántos caracteres cambia el error, sino de hacia qué
frase se parece lo que se oyó. Un empate se acepta: el audio no distingue las dos frases ("Nik kafe" y "Ni kafe" suenan
"nikafe"). En la app, las variantes con el error saldrían de los patrones del corrector."""
import glob, json, os, re, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "voz"))
from medida import fold, norm, wer

AQUI = os.path.dirname(os.path.abspath(__file__))
CASI = {}
for l in open(os.path.join(AQUI, "casi.tsv"), encoding="utf-8"):
    if l.strip() and not l.startswith("#"):
        i, t, _ = l.split("\t"); CASI.setdefault(int(i), []).append(t)
CORPUS = [l.strip() for l in open(os.path.join(AQUI, "..", "voz", "corpus.txt"), encoding="utf-8") if l.strip()]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
UMBRALES = (0, 0.05, 0.10, 0.15, 0.20)

def cer_habla(ref, hyp):
    # Una letra repetida cuenta como una ("Nik kafe" suena "nikafe" en habla seguida), salvo rr, que distingue palabras.
    sib = lambda s: list(re.sub(r"([^r])\1+", r"\1", fold(norm(s)).replace("tz", "ts").replace("z", "s")))
    return wer(sib(ref), sib(hyp))

def pct(n, d): return f"{n}/{d} ({100 * n / max(d, 1):.0f} %)"

def resumen(m):
    filas = [{**f, "cer": cer_habla(f["ref"], f["hyp"]),
              "mas_cerca_del_error": any(cer_habla(t, f["hyp"]) < cer_habla(f["ref"], f["hyp"]) for t in CASI.get(CORPUS.index(f["ref"]), []))}
             for f in m["filas"]]
    ok = [f for f in filas if f["tipo"] == "correcta"]
    casi = [f for f in filas if f["tipo"] == "casi" and cer_habla(f["ref"], f["leido"]) > 0]  # un error homófono no se oye
    s = sorted(f["s"] for f in filas)
    print(f"\n## {m['candidato']}  carga {m['carga_s']} s · latencia p50 {s[len(s) // 2]:.2f} s · p95 {s[int(len(s) * 0.95)]:.2f} s"
          f" · factor de tiempo real {sum(f['s'] for f in filas) / sum(f['dur'] for f in filas):.2f}")
    for acento in ("suave", "fuerte"):
        a = [f for f in ok if f["acento"] == acento]
        print(f"  correctas, acento {acento}: CER media {sum(f['cer'] for f in a) / len(a):.3f} · exactas {pct(sum(f['cer'] == 0 for f in a), len(a))}")
    for u in UMBRALES:
        print(f"  umbral {u:.2f}: acepta correctas suave {pct(sum(f['cer'] <= u for f in ok if f['acento'] == 'suave'), len(ok) // 2)}"
              f" · fuerte {pct(sum(f['cer'] <= u for f in ok if f['acento'] == 'fuerte'), len(ok) // 2)}"
              f" · rechaza casi {pct(sum(f['cer'] > u for f in casi), len(casi))}")
    for u in UMBRALES[2:]:
        acepta = lambda f: f["cer"] <= u and not f["mas_cerca_del_error"]
        print(f"  contrastiva {u:.2f}: acepta correctas suave {pct(sum(acepta(f) for f in ok if f['acento'] == 'suave'), len(ok) // 2)}"
              f" · fuerte {pct(sum(acepta(f) for f in ok if f['acento'] == 'fuerte'), len(ok) // 2)}"
              f" · rechaza casi {pct(sum(not acepta(f) for f in casi), len(casi))}")
    return filas

nombres = sys.argv[1:] or sorted(os.path.basename(p)[7:-5] for p in glob.glob(os.path.join(OUT, "medida-*.json")))
for n in nombres:
    filas = resumen(json.load(open(os.path.join(OUT, f"medida-{n}.json"), encoding="utf-8")))
    for f in filas:
        if f["tipo"] == "casi" and cer_habla(f["ref"], f["leido"]) > 0 and f["cer"] <= 0.20 and not f["mas_cerca_del_error"]:
            print(f"    casi aceptada ({f['acento']}-{f['voz']}, CER {f['cer']:.3f}): leído «{f['leido']}» → «{f['hyp']}»")
