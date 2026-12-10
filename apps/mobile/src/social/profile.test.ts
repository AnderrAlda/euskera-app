import { describe, expect, it } from "vitest";
import { inviteLink, inviteMessage, namePattern, publicSummary } from "./profile";

describe("perfil público (P48)", () => {
  it("resume racha, XP, nivel e insignias ganadas", () => {
    const summary = publicSummary({
      streak: 3,
      xp: 120,
      level: { cefr: "A2", score: 215 },
      achievements: [
        { earned: [{ name: "Lehen urratsa" }, { name: "Bidean" }] },
        { earned: [] },
        { earned: [{ name: "Txinparta" }] },
      ],
    });
    expect(summary).toEqual({ streak: 3, xp: 120, cefr: "A2", level_score: 215, badges: ["Lehen urratsa", "Bidean", "Txinparta"] });
  });

  it("sin paquete todavía no publica nivel", () => {
    expect(publicSummary({ streak: 0, xp: 0, level: null, achievements: [] })).toEqual({ streak: 0, xp: 0, badges: [] });
  });

  it("busca por nombre sin comodines del usuario y con un mínimo de 2 letras", () => {
    expect(namePattern("  Ane ")).toBe("%Ane%");
    expect(namePattern("a%_\\b")).toBe("%a\\%\\_\\\\b%");
    expect(namePattern(" a ")).toBeNull();
  });

  it("arma el enlace de invitación y su texto propio", () => {
    const link = inviteLink("https://euskera.app/", "abc123def456");
    expect(link).toBe("https://euskera.app/amigo?c=abc123def456");
    expect(inviteMessage(link)).toContain(link);
    expect(inviteMessage(link)).toContain("Ikasi nirekin");
  });
});
