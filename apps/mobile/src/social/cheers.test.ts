import { describe, expect, it } from "vitest";
import { nextOccasion, occasionLabel, occasions } from "./cheers";

const p = (streak: number, badges: string[] = []) => ({ streak, badges });

describe("felicitar (P50)", () => {
  it("los logros de un perfil: la racha marcada más alta y las insignias, de la última a la primera", () => {
    expect(occasions(p(0))).toEqual([]);
    expect(occasions(p(2))).toEqual([]);
    expect(occasions(p(3))).toEqual(["racha:3"]);
    expect(occasions(p(13, ["Lehen urratsa", "Txinparta"]))).toEqual(["racha:7", "insignia:Txinparta", "insignia:Lehen urratsa"]);
    expect(occasions(p(400))).toEqual(["racha:365"]);
  });

  it("propone el primer logro sin felicitar", () => {
    const friend = p(8, ["Txinparta"]);
    expect(nextOccasion(friend, new Set())).toBe("racha:7");
    expect(nextOccasion(friend, new Set(["racha:7"]))).toBe("insignia:Txinparta");
    expect(nextOccasion(friend, new Set(["racha:7", "insignia:Txinparta"]))).toBeNull();
  });

  it("no propone insignias con nombres que el servidor no acepta", () => {
    expect(occasions(p(0, ["x".repeat(52), ""]))).toEqual([]);
  });

  it("cuenta el logro en palabras", () => {
    expect(occasionLabel("racha:7")).toBe("su racha de 7 días");
    expect(occasionLabel("racha:30", "tu")).toBe("tu racha de 30 días");
    expect(occasionLabel("insignia:Txinparta")).toBe("la insignia Txinparta");
    expect(occasionLabel("otra:cosa")).toBe("un logro");
  });
});
