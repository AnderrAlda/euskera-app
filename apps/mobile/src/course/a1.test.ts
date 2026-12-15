// A1 incluido (roadmap P71): las respuestas naturales que el corrector debe aceptar en las unidades nuevas.
import { grade } from "@euskera/core";
import { describe, expect, it } from "vitest";
import a1 from "./packs/A1.json";
import { parsePack } from "./pack";

const parsed = parsePack(a1);
if (!parsed.ok) throw new Error(parsed.error);
const sentence = (id: string) => parsed.pack.sentences.find((s) => s.id === id)!;

describe("A1, primera mitad", () => {
  it.each([
    ["s_karim_naiz", "Karim naiz."],
    ["s_kaixo_mikel", "Kaixo, Mikel naiz."],
    ["s_zu_nor", "Zu, nor zara?"],
    ["s_ane_erizaina", "Ane naiz, erizaina."],
    ["s_jon_ikaslea", "Ikaslea naiz."],
    ["s_errenterian", "Ni Errenterian bizi naiz."],
    ["s_sagar_kilo", "Kilo bat sagar nahi dut."],
    ["s_ur_botila", "Nik ur botila bat daukat."],
    ["s_nekatuta", "Ni nekatuta nago."],
    ["s_lagun_bat", "Nik lagun bat ekarriko dut."],
  ])("en euskera, %s acepta «%s» (sin pronombre, con él o en otro orden)", (id, answer) => {
    expect(grade(sentence(id), "eu", answer).kind).toBe("correct");
  });

  it.each([
    ["s_tomateak", "Estos tomates están muy buenos"],
    ["s_garestia", "Es caro, pero está bueno"],
    ["s_zenbat_da", "¿Cuánto vale?"],
    ["s_ogia_ere", "Sí, el pan también"],
    ["s_ezin_dut", "No puedo hoy, tengo que trabajar"],
    ["s_lagun_bat", "Traeré un amigo"],
    ["s_ongi_etorri", "Bienvenidas al barrio"],
  ])("en castellano, %s acepta «%s»", (id, answer) => {
    expect(grade(sentence(id), "es", answer).kind).toBe("correct");
  });

  it("ekarri es traer, no llevar, y con naiz el sujeto va sin -k", () => {
    expect(grade(sentence("s_nik_ogia"), "es", "Llevo el pan").kind).not.toBe("correct");
    expect(grade(sentence("s_karim_naiz"), "eu", "Nik Karim naiz.")).toMatchObject({ kind: "wrong" });
  });
});
