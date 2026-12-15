import { describe, expect, it } from "vitest";
import { monthGrid, monthName, shiftMonth } from "./calendar";

describe("calendario de racha", () => {
  it("empieza en lunes y rellena con huecos", () => {
    // El 1 de diciembre de 2026 es martes; el 31, jueves.
    const grid = monthGrid("2026-12");
    expect(grid).toHaveLength(5);
    expect(grid[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(grid[4]).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
  });

  it("cuenta febrero bisiesto y un mes que empieza en domingo", () => {
    expect(monthGrid("2028-02").flat().filter(Boolean)).toHaveLength(29);
    expect(monthGrid("2026-11")[0].indexOf("2026-11-01" as never)).toBe(6);
  });

  it("pasa de año al cambiar de mes y nombra el mes", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(monthName("2026-12")).toBe("diciembre de 2026");
  });
});
