"""Sintetiza el corpus con Google Cloud TTS (eu-ES-Standard-B). La clave se lee de GOOGLE_TTS_API_KEY y nunca se escribe."""
import base64, json, os, sys, urllib.request
key = os.environ.get("GOOGLE_TTS_API_KEY") or sys.exit("Falta GOOGLE_TTS_API_KEY")
voice = sys.argv[1] if len(sys.argv) > 1 else "eu-ES-Standard-B"
out = f"out/google-{voice}"; os.makedirs(out, exist_ok=True)
lines = [l.strip() for l in open("corpus.txt", encoding="utf-8") if l.strip()]
chars = 0
for i, text in enumerate(lines):
    body = {"input": {"text": text}, "voice": {"languageCode": "eu-ES", "name": voice},
            "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": 24000}}
    req = urllib.request.Request("https://texttospeech.googleapis.com/v1/text:synthesize",
                                 data=json.dumps(body).encode(), headers={"Content-Type": "application/json", "X-Goog-Api-Key": key})
    with urllib.request.urlopen(req, timeout=30) as r:
        open(f"{out}/{i:02d}.wav", "wb").write(base64.b64decode(json.load(r)["audioContent"]))
    chars += len(text); print(f"{i:02d} {text}", flush=True)
print(f"{len(lines)} clips, {chars} caracteres facturables")
