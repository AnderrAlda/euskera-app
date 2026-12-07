import { describe, expect, it } from "vitest";
import { colors, contrastPairs, type ColorToken, type Scheme } from "./tokens";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("contraste WCAG de los tokens", () => {
  for (const scheme of Object.keys(colors) as Scheme[]) {
    it(`${scheme}: cada par cumple su mínimo`, () => {
      for (const { fg, bg, min } of contrastPairs) {
        const r = ratio(colors[scheme][fg], colors[scheme][bg]);
        expect(r, `${scheme}: ${fg} sobre ${bg} (${r.toFixed(2)} < ${min})`).toBeGreaterThanOrEqual(min);
      }
    });
  }

  it("todo token aparece en algún par", () => {
    const usados = new Set<ColorToken>(contrastPairs.flatMap((p) => [p.fg, p.bg]));
    for (const token of Object.keys(colors.light) as ColorToken[]) {
      expect(usados.has(token), `${token} no está en ningún par`).toBe(true);
    }
  });

  it("ambas paletas tienen los mismos tokens y hex válidos", () => {
    expect(Object.keys(colors.dark).sort()).toEqual(Object.keys(colors.light).sort());
    for (const p of Object.values(colors)) for (const v of Object.values(p)) expect(v).toMatch(/^#[0-9a-f]{6}$/);
  });
});
