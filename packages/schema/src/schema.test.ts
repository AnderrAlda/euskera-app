import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { Pack } from "./index";

// La muestra vive junto al ADR 0003; se lee in situ, sin copiarla.
const muestra = new URL("../../../docs/adr/evidencia/formato/sample.yaml", import.meta.url);
const base = () => parse(readFileSync(muestra, "utf8"));

// Rechazo por la razón correcta: algún fallo cuya ruta empieza por la del campo mutado.
const rechazaEn = (p: unknown, ruta: (string | number)[]) => {
  const r = Pack.safeParse(p);
  expect(r.success).toBe(false);
  if (r.success) return;
  const hit = r.error.issues.some((i) => ruta.every((seg, k) => i.path[k] === seg));
  expect(hit, JSON.stringify(r.error.issues.map((i) => i.path))).toBe(true);
};

describe("Pack", () => {
  it("acepta el paquete de muestra", () => {
    const r = Pack.safeParse(base());
    expect(r.success, r.success ? "" : JSON.stringify(r.error.issues)).toBe(true);
  });

  const lesson = ["units", 0, "lessons", 0];

  it("rechaza una historia sin título", () => {
    const p = base();
    delete p.stories[0].title;
    rechazaEn(p, ["stories", 0, "title"]);
  });

  it("rechaza un episodio sin título", () => {
    const p = base();
    delete p.episodes[0].title;
    rechazaEn(p, ["episodes", 0, "title"]);
  });

  it("rechaza una conversación sin título", () => {
    const p = base();
    delete p.conversations[0].title;
    rechazaEn(p, ["conversations", 0, "title"]);
  });

  it("rechaza un simulacro de examen sin título", () => {
    const p = base();
    delete p.exams[0].title;
    rechazaEn(p, ["exams", 0, "title"]);
  });

  it("rechaza una parte de examen que no existe en las pruebas", () => {
    const p = base();
    p.exams[0].sections[0].part = "dictation";
    rechazaEn(p, ["exams", 0, "sections", 0, "part"]);
  });

  it("rechaza dos opciones correctas", () => {
    const p = base();
    p.units[0].lessons[0].exercises[2].options[1].correct = true;
    rechazaEn(p, [...lesson, "exercises", 2, "options"]);
  });

  it("rechaza un tipo de ejercicio inventado", () => {
    const p = base();
    p.units[0].lessons[0].exercises[0].kind = "dictado";
    rechazaEn(p, [...lesson, "exercises", 0, "kind"]);
  });

  it("rechaza el nivel C1", () => {
    const p = base();
    p.units[0].cefr = "C1";
    rechazaEn(p, ["units", 0, "cefr"]);
  });

  it("rechaza una explicación vacía", () => {
    const p = base();
    p.sentences[1].explanations[0].why = "no";
    rechazaEn(p, ["sentences", 1, "explanations", 0, "why"]);
  });
});

describe("Pack.audio (ADR 0004)", () => {
  const file = `${"a".repeat(64)}.wav`;
  const audio = (over: Record<string, unknown> = {}) => ({
    engine: "falso-1", placeholder: true, publishable: false, pending: ["calidad"],
    voices: { maider: { credit: "StyleTTS2-eu, Aholab (HiTZ)" } },
    clips: { s_kaixo: { file, voice: "maider" } },
    ...over,
  });

  it("acepta un manifiesto de audio", () => {
    expect(Pack.safeParse({ ...base(), audio: audio() }).success).toBe(true);
  });

  it("rechaza un clip que no se nombra por su hash", () => {
    rechazaEn({ ...base(), audio: audio({ clips: { s_kaixo: { file: "kaixo.wav", voice: "maider" } } }) }, ["audio", "clips"]);
  });

  it("rechaza un clip con una voz sin crédito", () => {
    rechazaEn({ ...base(), audio: audio({ clips: { s_kaixo: { file, voice: "antton" } } }) }, ["audio"]);
  });

  it.each([
    ["audio de relleno", { placeholder: true, pending: [] }],
    ["pasos del filtro pendientes", { placeholder: false, pending: ["calidad"] }],
  ])("no deja marcar como publicable un paquete con %s", (_, over) => {
    rechazaEn({ ...base(), audio: audio({ ...over, publishable: true }) }, ["audio"]);
  });
});
