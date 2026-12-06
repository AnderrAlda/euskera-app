"""Fonetiza textos con el fonetizador público de Aholab (Space arrandi/phonemizer-eus-esp).
Uso: phon.py <textos.json> <salida.json>. Escribe {texto: fonemas} tras cada texto, así un corte no pierde lo hecho.
El Space se duerme y a veces corta la conexión: cada texto se reintenta con espera creciente."""
import json, sys, time
from gradio_client import Client

texts, out = json.load(open(sys.argv[1], encoding="utf-8")), sys.argv[2]
done = {}
client = None
for t in texts:
    for attempt in range(1, 6):
        try:
            client = client or Client("arrandi/phonemizer-eus-esp", verbose=False)
            done[t] = client.predict(t, None, "eu", "ipa", True, api_name="/_on_click")[0]
            break
        except Exception as e:  # red o Space dormido: reconectar y esperar
            client = None
            print(f"fonetizador: {type(e).__name__} con {t!r}; intento {attempt + 1} en {20 * attempt} s", flush=True)
            if attempt == 5: raise
            time.sleep(20 * attempt)
    json.dump(done, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
