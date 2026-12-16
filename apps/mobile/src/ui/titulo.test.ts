import { describe, expect, it } from "vitest";
import { titulo } from "./titulo";

describe("titulo (título del documento en web, WCAG 2.4.2)", () => {
  it("nombra la pantalla y la app", () => {
    expect(titulo("/")).toBe("Camino · Urrats");
    expect(titulo("/perfil")).toBe("Perfil · Urrats");
    expect(titulo("/leccion/u_a1_01/l1")).toBe("Lección · Urrats");
    expect(titulo("/practica/smart")).toBe("Práctica · Urrats");
  });
  it("sin nombre conocido queda la app", () => {
    expect(titulo("/no-existe")).toBe("Urrats");
  });
  it("todas las rutas de app/ tienen nombre", async () => {
    const { readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const dir = join(__dirname, "../app");
    const rutas = [...readdirSync(dir), ...readdirSync(join(dir, "(tabs)"))]
      .filter((f) => !f.startsWith("_") && f !== "(tabs)" && f !== "index.tsx")
      .map((f) => `/${f.replace(/\.tsx$/, "")}`);
    expect(rutas.filter((r) => titulo(r) === "Urrats")).toEqual([]);
  });
});
