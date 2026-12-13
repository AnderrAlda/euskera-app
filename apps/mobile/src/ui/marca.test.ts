// La marca aplicada es la que eligió el operador en P11 (#18): Urrats, tal como está en docs/marca/propuestas.json.
import { describe, expect, it } from "vitest";
import propuestas from "../../../../docs/marca/propuestas.json";
import { cuenta, nombres } from "./nombres";
import { colors } from "./tokens";

const urrats = propuestas.find((p) => p.id === "urrats")!;

describe("marca Urrats", () => {
  it("los tokens de color son los de la propuesta, en claro y en oscuro", () => {
    expect(colors).toEqual(urrats.colors);
  });

  it("las mecánicas y la mascota llevan los nombres de la propuesta", () => {
    for (const [clave, nombre] of Object.entries(urrats.nombres)) {
      expect(nombres[clave as keyof typeof nombres], clave).toBe(nombre);
    }
    expect(nombres.mascota).toBe(urrats.mascota.nombre);
  });

  it("las cantidades usan la raíz en euskera, igual en singular y en plural", () => {
    expect(cuenta.xp(1)).toBe("1 urrats");
    expect(cuenta.xp(10)).toBe("10 urrats");
    expect(cuenta.vidas(3)).toBe("3 arnas");
    expect(cuenta.moneda(1)).toBe("1 txanpon");
    expect(cuenta.moneda(50)).toBe("50 txanpon");
  });
});
