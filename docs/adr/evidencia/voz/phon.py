import json, sys
from gradio_client import Client
MULTI = {"tʃ":"C","ts":"V","tʂ":"P","'i":"I","'e":"E","'a":"A","'o":"O","'u":"U","pʰ":"H","kʰ":"K","tʰ":"T"}
c = Client("arrandi/phonemizer-eus-esp")
out = {}
for line in open("corpus.txt", encoding="utf-8"):
    t = line.strip()
    if not t: continue
    r = c.predict(t, None, "eu", "ipa", True, api_name="/_on_click")
    raw = r[0]
    out[t] = raw
    print(repr(t), "->", repr(raw)[:160], flush=True)
json.dump(out, open("phonemes_raw.json","w"), ensure_ascii=False, indent=1)
