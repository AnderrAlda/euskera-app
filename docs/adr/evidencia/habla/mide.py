"""Transcribe todos los clips de out/clips.json con un candidato y guarda la transcripción y el tiempo de cada clip.

Uso: mide.py <candidato>, con <candidato> una clave de CANDIDATOS. Escribe out/medida-<candidato>.json.
Todos corren en CPU con 2 hilos. Ningún candidato carga pickle: CTranslate2, safetensors, ggml u ONNX."""
import json, os, sys, time, wave
import numpy as np
from huggingface_hub import hf_hub_download, snapshot_download

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
HILOS = 2

def juez1():  # ADR 0004, juez 1. Whisper large-v3-turbo ajustado a euskera, CTranslate2 int8.
    from faster_whisper import WhisperModel
    m = WhisperModel(snapshot_download("itzune/faster-whisper-large-v3-turbo-eu-cv22.0-int8", revision="515327f4f03e7d5b36156259a9d6911def6a84ac"), device="cpu", compute_type="int8", cpu_threads=HILOS)
    return lambda x: " ".join(s.text.strip() for s in m.transcribe(x, language="eu", beam_size=5)[0])

def juez2():  # ADR 0004, juez 2. wav2vec2 XLSR-53 con CTC, sin modelo de lenguaje.
    import torch
    from transformers import pipeline
    torch.set_num_threads(HILOS)
    p = pipeline("automatic-speech-recognition", model="stefan-it/wav2vec2-large-xlsr-53-basque", model_kwargs={"use_safetensors": True}, device="cpu")
    return lambda x: p(x)["text"]

def juez2_int8():  # El juez 2 con los pesos de las capas lineales en int8, como iría en el dispositivo.
    import io, torch
    from transformers import pipeline
    torch.set_num_threads(HILOS)
    p = pipeline("automatic-speech-recognition", model="stefan-it/wav2vec2-large-xlsr-53-basque", model_kwargs={"use_safetensors": True}, device="cpu")
    p.model = torch.ao.quantization.quantize_dynamic(p.model, {torch.nn.Linear}, dtype=torch.qint8)
    b = io.BytesIO(); torch.save(p.model.state_dict(), b); print(f"pesos int8: {b.tell() / 2**20:.0f} MiB", flush=True)
    return lambda x: p(x)["text"]

def whisper_small_ggml():  # En el dispositivo con whisper.cpp (whisper.rn en React Native). Whisper small ajustado a euskera.
    from pywhispercpp.model import Model
    m = Model(hf_hub_download("xezpeleta/whisper-small-eu", "ggml-small.eu.bin", revision="d18280337b13312fdcdda6aabfd599ff94c4a7c5"),
              n_threads=HILOS, language="eu", print_progress=False, print_realtime=False)
    return lambda x: " ".join(s.text.strip() for s in m.transcribe(x))

def parakeet_onnx():  # En el dispositivo con ONNX Runtime. Parakeet TDT 0.6B ajustado a euskera, codificador int8.
    import onnx_asr, onnxruntime
    d = snapshot_download("xezpeleta/parakeet-tdt-0.6b-v3-basque-onnx-asr", revision="fb5705777bbcf444267d2d3907ebb181c2c2f55c",
                          allow_patterns=["config.json", "vocab.txt", "decoder_joint-model.onnx", "encoder-model.int8.onnx"])
    # El repo trae el codificador en int8 y el decodificador en fp32; onnx-asr aplica la cuantización a los dos archivos.
    local = os.path.join(OUT, "parakeet"); os.makedirs(local, exist_ok=True)
    for dst, src in {"encoder-model.onnx": "encoder-model.int8.onnx", "decoder_joint-model.onnx": "decoder_joint-model.onnx",
                     "config.json": "config.json", "vocab.txt": "vocab.txt"}.items():
        if not os.path.exists(os.path.join(local, dst)): os.symlink(os.path.join(d, src), os.path.join(local, dst))
    so = onnxruntime.SessionOptions(); so.intra_op_num_threads = HILOS
    m = onnx_asr.load_model("nemo-conformer-tdt", local, sess_options=so)
    return lambda x: m.recognize(x)

CANDIDATOS = {"juez1": juez1, "juez2": juez2, "juez2_int8": juez2_int8, "whisper_small_ggml": whisper_small_ggml, "parakeet_onnx": parakeet_onnx}

def pcm(path):
    with wave.open(path) as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768

nombre = sys.argv[1]
t0 = time.time(); transcribe = CANDIDATOS[nombre](); carga = time.time() - t0
clips = json.load(open(os.path.join(OUT, "clips.json"), encoding="utf-8"))
transcribe(pcm(os.path.join(OUT, clips[0]["wav"])))  # calentamiento: la primera llamada no cuenta en la latencia
filas = []
for c in clips:
    x = pcm(os.path.join(OUT, c["wav"]))
    t = time.time(); hyp = transcribe(x).strip(); s = time.time() - t
    filas.append({**c, "hyp": hyp, "s": round(s, 3), "dur": round(len(x) / 16000, 2)})
    print(f"{s:5.2f}s {c['wav']} | {c['leido']} | {hyp}", flush=True)
json.dump({"candidato": nombre, "carga_s": round(carga, 1), "filas": filas}, open(os.path.join(OUT, f"medida-{nombre}.json"), "w"), ensure_ascii=False, indent=1)
