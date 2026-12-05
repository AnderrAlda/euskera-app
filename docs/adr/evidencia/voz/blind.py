"""Paquete de escucha a ciegas: las mismas 10 frases de cada opción, con nombres anónimos. Uso: blind.py out/opcionA out/opcionB ..."""
import json, os, random, shutil, sys
opts = sys.argv[1:]; rng = random.Random(20261205)
idx = sorted(rng.sample(range(30), 10)); labels = rng.sample("ABCDEFGH", len(opts))
os.makedirs("escucha", exist_ok=True); key = {}
for lab, opt in zip(labels, opts):
    key[lab] = opt
    for i in idx: shutil.copy(f"{opt}/{i:02d}.wav", f"escucha/{lab}-{i:02d}.wav")
json.dump(key, open("escucha_clave.json", "w"), indent=1)
print("Escucha escucha/*.wav sin abrir escucha_clave.json hasta decidir.")
