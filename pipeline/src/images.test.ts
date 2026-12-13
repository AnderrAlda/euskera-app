import { MAX_SVG_CHARS, Pack } from "@euskera/schema";
import { describe, expect, it } from "vitest";
import { checkSvg } from "./images";

const file = "content/images/img_x.svg";
const svg = (body: string, box = "0 0 120 120") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>`;
const messages = (r: ReturnType<typeof checkSvg>) => (Array.isArray(r) ? r.map((i) => i.message) : []);

describe("checkSvg", () => {
  it("acepta formas planas y saca el id del nombre del archivo", () => {
    const r = checkSvg(file, svg('<g stroke="#1c1b19" stroke-width="4"><path d="M0 0 L10 10" fill="none"/><circle cx="5" cy="5" r="2"></circle></g>'));
    expect(r).toMatchObject({ id: "img_x", file });
  });

  it.each([
    ["texto", '<text x="0" y="0">kafe</text>', "<text>"],
    ["imágenes enlazadas", '<image href="https://x.y/a.png"/>', "<image>"],
    ["estilos", '<style>*{}</style>', "<style>"],
    ["scripts con prefijo", '<svg:script>alert(1)</svg:script>', "<svg:script>"],
    ["manejadores", '<rect width="1" height="1" onclick="x()"/>', "onclick"],
    ["manejadores con comillas simples", "<rect width='1' onload='alert(1)'/>", "no es una etiqueta"],
    ["manejadores sin comillas", "<rect onload=alert(1)/>", "no es una etiqueta"],
    ["un > dentro de un valor", '<path d="a>b" onclick="x"/>', "no es una etiqueta"],
    ["entidades en un valor", '<rect fill="u&#114;l(#a)"/>', "no es una etiqueta"],
    ["referencias externas", '<rect width="1" height="1" fill="url(https://x.y/#a)"/>', "fuera del dibujo"],
    ["enlaces", '<g xlink:href="#a"/>', "xlink:href"],
    ["comentarios", "<!-- x -->", "no es una etiqueta"],
    ["etiquetas sin cerrar", "<g>", "falta cerrar"],
  ])("rechaza %s", (_, body, expected) => {
    expect(messages(checkSvg(file, svg(body))).join("\n")).toContain(expected);
  });

  it("rechaza DOCTYPE, entidades y una segunda raíz", () => {
    expect(messages(checkSvg(file, `<!DOCTYPE svg [<!ENTITY a "b">]>${svg("")}`)).join()).toContain("no es una etiqueta");
    expect(messages(checkSvg(file, svg("") + svg('<script/>'))).join()).toContain("un <svg> raíz");
  });

  it("exige un viewBox cuadrado desde el origen", () => {
    expect(messages(checkSvg(file, svg("", "0 0 120 80"))).join()).toContain("viewBox cuadrado");
    expect(messages(checkSvg(file, svg("", "10 10 120 120"))).join()).toContain("viewBox cuadrado");
  });

  it("rechaza lo que no es un SVG, un nombre que no vale como id y un archivo demasiado grande", () => {
    expect(messages(checkSvg(file, "<html></html>"))).toContain("debe empezar por <svg>");
    expect(messages(checkSvg(file, "")).join()).toContain("debe empezar por <svg>");
    expect(messages(checkSvg("content/images/Kafe.svg", svg(""))).join()).toContain("«Kafe»");
    expect(messages(checkSvg("content/images/kafe.png", svg(""))).join()).toContain(".svg");
    expect(messages(checkSvg(file, svg(`<path d="${"M0 0 ".repeat(MAX_SVG_CHARS)}"/>`))).join()).toContain("pesa más");
  });
});

describe("Pack.images", () => {
  const base = { version: "x", characters: [], words: [], sentences: [], units: [], stories: [], episodes: [], conversations: [], calls: [], scenes: [], grammar: [], placement: [], exams: [] };

  it("un paquete de antes, sin imágenes, sigue valiendo", () => {
    expect(Pack.safeParse(base).success).toBe(true);
  });

  it("un paquete que llega por red con un SVG fuera del subconjunto no vale", () => {
    expect(Pack.safeParse({ ...base, images: { img_x: svg("") } }).success).toBe(true);
    expect(Pack.safeParse({ ...base, images: { img_x: svg("<script>alert(1)</script>") } }).success).toBe(false);
    expect(Pack.safeParse({ ...base, images: { "../x": svg("") } }).success).toBe(false);
  });
});
