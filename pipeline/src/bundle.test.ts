import { describe, expect, it } from "vitest";
import { audioModule } from "./bundle";

describe("audioModule", () => {
  const a = `${"a".repeat(64)}.wav`, b = `${"b".repeat(64)}.wav`;

  it("nombra cada clip con un require literal, ordenado y sin repetir", () => {
    const code = audioModule([b, a, b]);
    expect(code.match(/require\(/g)).toHaveLength(2);
    expect(code.indexOf(a)).toBeLessThan(code.indexOf(b));
    expect(code).toContain(`"${a}": require("../../../assets/audio/${a}"),`);
  });

  it("sin clips da un mapa vacío", () => {
    expect(audioModule([])).toContain("export const clips: Readonly<Record<string, number>> = {\n};");
  });
});
