import { beforeEach, describe, expect, it } from "vitest";
import { hasOnboarded, loadAnswers, parseAnswers, resetSession, saveAnswers, type Answers } from "./answers";

const ok: Answers = { reason: "familia", minutes: 10, level: "olvidado" };

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
}

describe("parseAnswers", () => {
  it("acepta unas respuestas completas", () => {
    expect(parseAnswers(JSON.stringify(ok))).toEqual(ok);
  });

  it("rechaza lo que falta, lo desconocido y el JSON roto", () => {
    expect(parseAnswers(null)).toBeNull();
    expect(parseAnswers("{")).toBeNull();
    expect(parseAnswers("null")).toBeNull();
    expect(parseAnswers(JSON.stringify({ ...ok, minutes: 20 }))).toBeNull();
    expect(parseAnswers(JSON.stringify({ ...ok, reason: "ocio" }))).toBeNull();
    expect(parseAnswers(JSON.stringify({ reason: "trabajo", minutes: 5 }))).toBeNull();
  });
});

describe("guardar en el dispositivo", () => {
  let storage: MemoryStorage;
  beforeEach(() => {
    storage = new MemoryStorage();
    resetSession();
  });

  it("sin respuestas, el onboarding está por hacer", () => {
    expect(hasOnboarded(storage)).toBe(false);
    expect(loadAnswers(storage)).toBeNull();
  });

  it("lo guardado se lee igual tras reiniciar", () => {
    expect(saveAnswers(ok, storage)).toBe(true);
    resetSession();
    expect(hasOnboarded(storage)).toBe(true);
    expect(loadAnswers(storage)).toEqual(ok);
  });

  it("unas respuestas corruptas cuentan como no hechas", () => {
    storage.setItem("euskera.onboarding.v1", "basura");
    expect(hasOnboarded(storage)).toBe(false);
  });

  it("si el dispositivo no deja leer ni escribir, lo respondido vale para esta sesión", () => {
    const broken = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(hasOnboarded(broken)).toBe(false);
    expect(saveAnswers(ok, broken)).toBe(false);
    expect(hasOnboarded(broken)).toBe(true);
    expect(saveAnswers(ok, undefined)).toBe(false);
    expect(loadAnswers(undefined)).toEqual(ok);
  });
});
