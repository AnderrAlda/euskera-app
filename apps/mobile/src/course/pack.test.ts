import { describe, expect, it } from "vitest";
import a1 from "./packs/A1.json";
import { parsePack } from "./pack";

describe("parsePack", () => {
  it("acepta el paquete A1 incluido en la app", () => {
    const r = parsePack(a1);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.pack.units.map((u) => u.id)).toContain("u_a1_01");
  });

  it("rechaza un paquete roto y dice dónde", () => {
    const broken = structuredClone(a1) as { units: { lessons: unknown }[] };
    broken.units[0].lessons = [];
    const r = parsePack(broken);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("units.0.lessons");
  });

  it("rechaza algo que no es un paquete", () => {
    expect(parsePack(null).ok).toBe(false);
    expect(parsePack({ version: "x" }).ok).toBe(false);
  });
});
