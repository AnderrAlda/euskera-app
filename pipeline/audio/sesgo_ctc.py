"""Mide si una discrepancia del juez wav2vec2 es del audio o del juez: puntúa con CTC dos lecturas de cada clip.
Uso: sesgo_ctc.py "nombre|clip.wav|lectura correcta|lectura del juez" ...
Pásale los clips sospechosos y controles sintetizados con el fonema de la lectura del juez. Si el juez prefiere su
lectura casi igual en los dos, el sesgo es suyo. Cada entrada de sesgos_jueces.tsv lleva esta medida."""
import sys, subprocess, tempfile, wave, numpy as np, torch
from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
M, R = "stefan-it/wav2vec2-large-xlsr-53-basque", "ac4e27d2d376a5ed919b381ec99d7a86b37c0a6b"
proc = Wav2Vec2Processor.from_pretrained(M, revision=R); model = Wav2Vec2ForCTC.from_pretrained(M, revision=R, use_safetensors=True).eval()
def load(p):
    t = tempfile.mktemp(suffix=".wav"); subprocess.run(["ffmpeg","-loglevel","error","-y","-i",p,"-ar","16000","-ac","1",t], check=True)
    w = wave.open(t); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768; w.close(); return x
for name, path, a, b in [l.split("|") for l in sys.argv[1:]]:
    x = proc(load(path), sampling_rate=16000, return_tensors="pt").input_values
    with torch.no_grad(): lp = model(x).logits.log_softmax(-1)[0]
    def nll(t):
        y = proc.tokenizer(t.lower(), return_tensors="pt").input_ids[0]
        return torch.nn.functional.ctc_loss(lp.unsqueeze(1), y.unsqueeze(0), torch.tensor([lp.shape[0]]), torch.tensor([len(y)]), blank=proc.tokenizer.pad_token_id, reduction="sum").item()
    print(f"{name:28s} -logP({a!r})={nll(a):7.2f}  -logP({b!r})={nll(b):7.2f}  ventaja de la lectura correcta: {nll(b)-nll(a):+6.2f}")
