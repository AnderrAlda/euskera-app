import { AudioManifest } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { equivalenceProblems, fold, foldedCer, judgesPass, parseEquivalences } from "./cer";
import { FakeJudge, FakeSynthesizer, MemoryStore, clipFile, engineVoice, type SynthRequest } from "./engines";
import { audioManifest, generateAudio, type ClipRequest } from "./generate";
import { checkSignal } from "./signal";
import { decodeWav, encodeWav } from "./wav";

const pcm = async (text: string, sabotage?: "saturar" | "mudo") =>
  decodeWav((await new FakeSynthesizer(() => sabotage).synthesize([{ text, voice: "maider", seed: 0 }]))[0]);
const silence = (s: number) => new Int16Array(Math.round(s * 16000));
const tone = (s: number, amp: number) => Int16Array.from({ length: Math.round(s * 16000) }, (_, i) => Math.round(amp * Math.sin(i / 10)));
const join = (...parts: Int16Array[]) => { const out = new Int16Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

describe("wav", () => {
  it("ida y vuelta con el texto del motor falso", () => {
    const samples = Int16Array.from([0, 1, -1, 32767, -32768]);
    expect(decodeWav(encodeWav({ rate: 24000, samples }, "Kaixo, zer moduz?"))).toEqual({ rate: 24000, samples, text: "Kaixo, zer moduz?" });
    expect(decodeWav(encodeWav({ rate: 16000, samples }))).toMatchObject({ rate: 16000, text: undefined });
  });
});

describe("checkSignal", () => {
  const text = "Gaur mendira goaz"; // 15 letras
  it("acepta un clip limpio", async () => {
    expect(checkSignal(await pcm(text), text).problems).toEqual([]);
  });
  it("rechaza un clip saturado", async () => {
    expect(checkSignal(await pcm(text, "saturar"), text).problems).toContain("saturación");
  });
  it("rechaza un clip mudo", async () => {
    expect(checkSignal(await pcm(text, "mudo"), text).problems).toContain("sin voz");
  });
  it.each([
    ["silencio inicial", join(silence(0.9), tone(1.2, 9000), silence(0.2)), /silencio inicial de 0.9 s/],
    ["silencio final", join(silence(0.2), tone(1.2, 9000), silence(1.3)), /silencio final de 1.3 s/],
    ["volumen bajo", join(silence(0.2), tone(1.2, 300), silence(0.2)), /volumen de -4\d/],
    ["demasiado rápido", join(silence(0.2), tone(0.5, 9000), silence(0.2)), /30 caracteres por segundo/],
    ["demasiado lento", join(silence(0.2), tone(2.5, 9000), silence(0.2)), /6 caracteres por segundo/],
  ])("rechaza %s", (_, samples, problem) => {
    expect(checkSignal({ rate: 16000, samples }, text).problems.join("; ")).toMatch(problem);
  });
});

describe("CER plegada", () => {
  it("pliega espacios, mayúsculas, puntuación, b/v y h", () => {
    expect(fold("Hori bai, Vitoria!")).toBe("oribaibitoria");
    expect(foldedCer("Kafe bat, mesedez.", "kafebat mesedez")).toBe(0);
  });
  it("no pliega ts/tz, tx ni s/z: la app enseña esas diferencias", () => {
    for (const [a, b] of [["etxe", "etse"], ["hotz", "hots"], ["zu", "su"]]) expect(foldedCer(a, b)).toBeGreaterThan(0);
  });
  it("aplica la tabla de grafías equivalentes a las dos transcripciones", () => {
    const table = parseEquivalences("# patrón\tbatua\tmotivo\nkuadrill(\\p{L}*)\tkoadril$1\tl palatal tras i\n");
    expect(foldedCer("Koadrilarekin nago", "kuadrillarekin nago")).toBeGreaterThan(0);
    expect(foldedCer("Koadrilarekin nago", "kuadrillarekin nago", table)).toBe(0);
    expect(equivalenceProblems(table, ["Koadrila handia da"])).toEqual([]);
    expect(equivalenceProblems(parseEquivalences("etx(e)\tetse\tmal\n"), ["Etxe berria"])).toEqual(["la grafía etx(e) cambia la palabra batua «etxe» en «etse»"]);
  });
  it("una fila sin motivo no vale", () => {
    expect(() => parseEquivalences("kuadrilla\tkoadrila\n")).toThrow(/motivo/);
  });
  it.each([
    [[0, 0], true], [[0, 0.05], true], [[0.03, 0.03], false], [[0, 0.06], false],
  ])("jueces %j → %s", (cers, ok) => expect(judgesPass(cers)).toBe(ok));
});

describe("generateAudio", () => {
  const requests: ClipRequest[] = [
    { id: "s_kafe", text: "Kafe bat, mesedez.", voice: engineVoice("eu-female-1") },
    { id: "s_zer", text: "Zer hartuko duzu?", voice: engineVoice("eu-male-1") },
  ];
  const judges = () => [new FakeJudge("whisper"), new FakeJudge("wav2vec2")] as [FakeJudge, FakeJudge];

  it("la segunda vez no genera ningún clip", async () => {
    const store = new MemoryStore();
    const first = new FakeSynthesizer();
    const a = await generateAudio(requests, { synth: first, judges: judges(), store });
    expect(a.generated).toHaveLength(2);
    expect(a.clips.s_zer).toEqual({ file: clipFile("Zer hartuko duzu?", "antton", "falso-1"), voice: "antton" });
    const again = new FakeSynthesizer();
    const b = await generateAudio(requests, { synth: again, judges: judges(), store });
    expect(again.calls).toEqual([]);
    expect(b.generated).toEqual([]);
    expect(b.clips).toEqual(a.clips);
  });

  it("rechaza un clip saturado y lo regenera con otra semilla", async () => {
    const store = new MemoryStore();
    const synth = new FakeSynthesizer((r) => (r.text.startsWith("Kafe") && r.seed === 0 ? "saturar" : undefined));
    const r = await generateAudio(requests, { synth, judges: judges(), store });
    expect(r.rejected).toEqual([{ id: "s_kafe", voice: "maider", seed: 0, problems: ["saturación"] }]);
    expect(synth.calls.filter((c) => c.text.startsWith("Kafe")).map((c) => c.seed)).toEqual([0, 1]);
    expect(store.clips.get(r.clips.s_kafe.file)?.report).toMatchObject({ seed: 1, voice: "maider", pending: ["calidad"] });
    expect(r.failed).toEqual([]);
  });

  it("si los jueces no lo entienden con su voz, prueba la otra; la segunda vez reutiliza esa", async () => {
    const store = new MemoryStore();
    const bad = (r: SynthRequest) => (r.voice === "maider" ? "mudo" : undefined);
    const r = await generateAudio(requests.slice(0, 1), { synth: new FakeSynthesizer(bad), judges: judges(), store });
    expect(r.rejected.map((a) => `${a.voice}${a.seed}`)).toEqual(["maider0", "maider1", "maider2"]);
    expect(r.clips.s_kafe.voice).toBe("antton");
    const again = new FakeSynthesizer();
    expect((await generateAudio(requests.slice(0, 1), { synth: again, judges: judges(), store })).clips.s_kafe.voice).toBe("antton");
    expect(again.calls).toEqual([]);
  });

  it("un clip que ningún intento salva no se guarda y queda como fallo", async () => {
    const store = new MemoryStore();
    const deaf = new FakeJudge("wav2vec2", (t) => t.replace("mesedez", "mesedes"));
    const r = await generateAudio(requests, { synth: new FakeSynthesizer(), judges: [new FakeJudge("whisper"), deaf], store });
    expect(r.failed).toEqual([{ id: "s_kafe", text: "Kafe bat, mesedez." }]);
    expect(r.rejected).toHaveLength(6);
    expect(r.rejected[0].problems[0]).toMatch(/^jueces: whisper 0.000, wav2vec2 0.071$/);
    expect(Object.keys(r.clips)).toEqual(["s_zer"]);
    expect(store.clips.size).toBe(1);
  });

  it("el manifiesto lleva crédito por voz y no es publicable con audio de relleno", async () => {
    const synth = new FakeSynthesizer();
    const m = audioManifest(await generateAudio(requests, { synth, judges: judges(), store: new MemoryStore() }), synth);
    expect(AudioManifest.parse(m)).toMatchObject({ engine: "falso-1", placeholder: true, publishable: false, pending: ["calidad"] });
    expect(Object.keys(m.voices)).toEqual(["antton", "maider"]);
    expect(m.voices.maider.credit).toMatch(/StyleTTS2-eu.*CC BY 4\.0/);
  });
});

describe("withAudio", () => {
  it("añade el manifiesto y cambia la versión del paquete según el audio", async () => {
    const { readFileSync } = await import("node:fs");
    const { withAudio } = await import("../compile");
    const a1 = JSON.parse(readFileSync(new URL("../../../apps/mobile/src/course/packs/A1.json", import.meta.url), "utf8"));
    const synth = new FakeSynthesizer();
    const reqs = a1.sentences.map((s: { id: string; eu: string; spoken?: string }) => ({ id: s.id, text: s.spoken ?? s.eu, voice: "maider" as const }));
    const m = audioManifest(await generateAudio(reqs, { synth, judges: [new FakeJudge("a"), new FakeJudge("b")], store: new MemoryStore() }), synth);
    const pack = withAudio(a1, m);
    expect(pack.audio?.clips).toEqual(m.clips);
    expect(Object.keys(m.clips)).toHaveLength(a1.sentences.length);
    expect(pack.version).toMatch(/^[0-9a-f]{12}$/);
    expect(pack.version).not.toBe(a1.version);
    expect(withAudio(pack, m).version).toBe(pack.version);
    expect(withAudio(a1, { ...m, engine: "falso-2" }).version).not.toBe(pack.version);
  });
});

describe("contenedores", () => {
  it("corren sin red, de solo lectura, sin capacidades y con una sola carpeta escribible", async () => {
    const { ContainerJudge, ContainerSynthesizer, sandboxArgs } = await import("./container");
    const args = sandboxArgs("img", "/w", [], "1000:1000").join(" ");
    for (const flag of ["--network none", "--read-only", "--cap-drop ALL", "--security-opt no-new-privileges", "--user 1000:1000", "-v /w:/work:rw img"]) expect(args).toContain(flag);
    expect(args.match(/-v /g)).toHaveLength(1);

    // Con un `docker` simulado que hace lo que haría la imagen.
    const { readFileSync, writeFileSync } = await import("node:fs");
    const work = (a: string[]) => a[a.indexOf("-v") + 1].split(":")[0];
    const synth = new ContainerSynthesizer("synth", "styletts2-eu@sha256:abc", (a) => {
      const reqs = readFileSync(`${work(a)}/in.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l));
      reqs.forEach((r, i) => writeFileSync(`${work(a)}/${r.out}`, encodeWav({ rate: 24000, samples: Int16Array.of(i) }, r.text)));
    });
    const wavs = await synth.synthesize([{ text: "Kaixo", voice: "maider", seed: 0 }, { text: "Agur", voice: "antton", seed: 2 }]);
    expect(wavs.map((w) => decodeWav(w).text)).toEqual(["Kaixo", "Agur"]);
    const judge = new ContainerJudge("whisper", "judges", (a) => {
      expect(a.slice(-2)).toEqual(["--judge", "whisper"]);
      writeFileSync(`${work(a)}/out.jsonl`, ["kaixo", "agur"].map((text) => JSON.stringify({ text })).join("\n"));
    });
    expect(await judge.transcribe(wavs)).toEqual(["kaixo", "agur"]);
  });
});

describe("robustez", () => {
  it("un WAV ilegible es un intento rechazado, no una caída", async () => {
    const synth = new FakeSynthesizer();
    const broken = { version: synth.version, placeholder: true, calls: 0,
      async synthesize(b: SynthRequest[]) { return this.calls++ ? synth.synthesize(b) : b.map(() => new Uint8Array(4)); } };
    const r = await generateAudio([{ id: "s", text: "Kafe bat, mesedez.", voice: "maider" }], { synth: broken, judges: [new FakeJudge("a"), new FakeJudge("b")], store: new MemoryStore() });
    expect(r.rejected[0].problems[0]).toMatch(/^WAV ilegible/);
    expect(r.clips.s).toBeDefined();
  });

  it("DirStore no deja temporales y el clip aparece entero", async () => {
    const { mkdtempSync, readdirSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { DirStore } = await import("./engines");
    const store = new DirStore(mkdtempSync(`${tmpdir()}/euskera-audio-test-`));
    await store.put("a.wav", Uint8Array.of(1, 2), { ok: true });
    expect(readdirSync(store.dir).sort()).toEqual(["a.json", "a.wav"]);
    expect(await store.has("a.wav")).toBe(true);
  });
});
