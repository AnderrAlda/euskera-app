# Entrada del contenedor de los jueces (ver Dockerfile.jueces).
import argparse, json
import numpy as np
import soundfile as sf

args = argparse.ArgumentParser()
args.add_argument("--judge", choices=["whisper", "wav2vec2"], required=True)
name = args.parse_args().judge

with open("/work/in.jsonl", encoding="utf-8") as f:
    wavs = [json.loads(l)["wav"] for l in f if l.strip()]
if any("/" in w for w in wavs):
    raise SystemExit("ruta no válida")

def audio16k(path):
    data, rate = sf.read(f"/work/{path}", dtype="float32")
    if rate != 16000:
        import torch, torchaudio
        data = torchaudio.functional.resample(torch.from_numpy(data), rate, 16000).numpy()
    return data

out = []
if name == "whisper":
    from faster_whisper import WhisperModel
    model = WhisperModel("/models/whisper", device="cpu", compute_type="int8")
    for w in wavs:
        segments, _ = model.transcribe(audio16k(w), language="eu", beam_size=5)
        out.append(" ".join(s.text.strip() for s in segments))
else:
    import torch
    from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
    processor = Wav2Vec2Processor.from_pretrained("/models/wav2vec2")
    model = Wav2Vec2ForCTC.from_pretrained("/models/wav2vec2").eval()
    for w in wavs:
        inputs = processor(audio16k(w), sampling_rate=16000, return_tensors="pt", padding=True)
        with torch.no_grad():
            logits = model(inputs.input_values).logits
        out.append(processor.batch_decode(torch.argmax(logits, dim=-1))[0])

with open("/work/out.jsonl", "w", encoding="utf-8") as f:
    f.writelines(json.dumps({"text": t}, ensure_ascii=False) + "\n" for t in out)
