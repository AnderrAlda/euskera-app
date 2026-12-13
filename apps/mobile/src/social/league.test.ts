import { ELITE_TIER, LEAGUE_RULES } from "@euskera/core";
import { describe, expect, it } from "vitest";
import { ligas } from "../ui/nombres";
import { daysLeft, lastWeekText, leagueName, rowLabel } from "./league";

describe("liga en la app (P49)", () => {
  it("hay un nombre por liga y el último es el torneo de élite", () => {
    expect(ligas).toHaveLength(LEAGUE_RULES.TIERS);
    expect(leagueName(0)).toBe("Gailurra Jaizkibel");
    expect(leagueName(ELITE_TIER)).toBe("Torneo de élite Hiru Erregeen Mahaia");
  });

  it("cuenta los días que quedan, con el de hoy", () => {
    expect(daysLeft("2026-12-07", "2026-12-07")).toBe(7);
    expect(daysLeft("2026-12-07", "2026-12-13")).toBe(1);
    expect(daysLeft("2026-12-07", "2026-12-20")).toBe(1);
    expect(daysLeft("2026-12-07", "2026-11-20")).toBe(7);
  });

  it("lee cada fila entera, con la zona", () => {
    const row = { id: "a", name: "Ane", avatar: null, xp: 120, rank: 2, zone: "up", me: true } as const;
    expect(rowLabel(row)).toBe("Puesto 2, tú, 120 urrats, zona de ascenso");
    expect(rowLabel({ ...row, name: null, me: false, zone: "down", xp: 1 })).toBe("Puesto 2, Sin nombre, 1 urrats, zona de descenso");
    expect(rowLabel({ ...row, zone: "stay" })).toBe("Puesto 2, tú, 120 urrats");
  });

  it("cuenta cómo acabó la semana pasada solo si fue la anterior", () => {
    expect(lastWeekText({ week: "2026-11-30", tier: 1, rank: 3, next: 2 }, "2026-12-07")).toBe("La semana pasada quedaste 3.º en Gailurra Larrun y subes a Gailurra Anboto.");
    expect(lastWeekText({ week: "2026-11-30", tier: 1, rank: 20, next: 0 }, "2026-12-07")).toBe("La semana pasada quedaste 20.º en Gailurra Larrun y bajas a Gailurra Jaizkibel.");
    expect(lastWeekText({ week: "2026-11-30", tier: 1, rank: 9, next: 1 }, "2026-12-07")).toBe("La semana pasada quedaste 9.º en Gailurra Larrun y sigues en ella.");
    expect(lastWeekText({ week: "2026-11-23", tier: 1, rank: 9, next: 1 }, "2026-12-07")).toBeNull();
    expect(lastWeekText(null, "2026-12-07")).toBeNull();
  });
});
