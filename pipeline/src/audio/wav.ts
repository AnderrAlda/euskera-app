// WAV PCM de 16 bits y un canal: el formato de los clips del paquete. Un trozo `eutx` opcional lleva el texto
// hablado; solo lo usan el motor y el juez falsos, que no oyen nada.
export type Pcm = { rate: number; samples: Int16Array };

export function encodeWav({ rate, samples }: Pcm, text?: string): Uint8Array {
  const extra = text === undefined ? new Uint8Array() : new TextEncoder().encode(text);
  const pad = extra.length % 2;
  const textChunk = text === undefined ? 0 : 8 + extra.length + pad;
  const data = samples.length * 2;
  const out = new Uint8Array(44 + textChunk + data);
  const v = new DataView(out.buffer);
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, "RIFF"); v.setUint32(4, out.length - 8, true); ascii(8, "WAVE");
  ascii(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  let at = 36;
  if (text !== undefined) {
    ascii(at, "eutx"); v.setUint32(at + 4, extra.length, true); out.set(extra, at + 8); at += textChunk;
  }
  ascii(at, "data"); v.setUint32(at + 4, data, true);
  samples.forEach((s, i) => v.setInt16(at + 8 + i * 2, s, true));
  return out;
}

export function decodeWav(bytes: Uint8Array): Pcm & { text?: string } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("no es un WAV");
  let rate = 0, text: string | undefined, samples: Int16Array | undefined;
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = tag(at), size = v.getUint32(at + 4, true), body = at + 8;
    if (id === "fmt ") {
      if (v.getUint16(body, true) !== 1 || v.getUint16(body + 2, true) !== 1 || v.getUint16(body + 14, true) !== 16) {
        throw new Error("el WAV no es PCM de 16 bits y un canal");
      }
      rate = v.getUint32(body + 4, true);
    } else if (id === "eutx") {
      text = new TextDecoder().decode(bytes.subarray(body, body + size));
    } else if (id === "data") {
      samples = new Int16Array(Math.floor(Math.min(size, bytes.length - body) / 2));
      for (let i = 0; i < samples.length; i++) samples[i] = v.getInt16(body + i * 2, true);
    }
    at = body + size + (size % 2);
  }
  if (!rate || !samples) throw new Error("WAV sin formato o sin datos");
  return { rate, samples, text };
}
