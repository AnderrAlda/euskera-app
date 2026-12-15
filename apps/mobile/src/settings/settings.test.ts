import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULTS, HOUR, loadSettings, offUntil, parseSettings, pauseFor, resetSettingsSession, saveSettings, skillsOff } from "./settings";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

beforeEach(resetSettingsSession);

describe("ajustes del dispositivo (P20)", () => {
  it("sin nada guardado, todo activado y el tema del sistema", () => {
    expect(loadSettings(memory())).toEqual(DEFAULTS);
    expect(DEFAULTS).toEqual({ sound: true, vibration: true, theme: "system", listening: null, speaking: null });
  });

  it("guarda y vuelve a leer; lo que no se entiende vale lo de por defecto, campo a campo", () => {
    const s = memory();
    saveSettings({ ...DEFAULTS, sound: false, listening: "always" }, s);
    expect(loadSettings(s)).toEqual({ ...DEFAULTS, sound: false, listening: "always" });
    expect(parseSettings('{"theme":"rosa","vibration":false,"speaking":-3}')).toEqual({ ...DEFAULTS, vibration: false });
    expect(parseSettings("{no es json")).toEqual(DEFAULTS);
  });

  it("si no se puede guardar, vale para esta sesión", () => {
    const broken = { getItem: () => null, setItem: () => { throw new Error("SecurityError"); } };
    expect(saveSettings({ ...DEFAULTS, theme: "dark" }, broken)).toBe(false);
    expect(loadSettings(broken).theme).toBe("dark");
  });

  it("desactivar una hora caduca a la hora; para siempre no caduca", () => {
    const now = 1_000_000;
    const s = { ...DEFAULTS, listening: pauseFor("hour", now), speaking: pauseFor("always", now) };
    expect(s.listening).toBe(now + HOUR);
    expect(skillsOff(s, now + HOUR - 1)).toEqual({ listening: true, speaking: true });
    expect(skillsOff(s, now + HOUR)).toEqual({ listening: false, speaking: true });
    expect(skillsOff(DEFAULTS, now)).toEqual({ listening: false, speaking: false });
    expect(offUntil(s.listening, now)).toBe(now + HOUR);
    expect(offUntil(s.listening, now + HOUR)).toBeNull();
    expect(offUntil(s.speaking, now)).toBe("always");
  });
});
