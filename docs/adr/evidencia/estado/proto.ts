// Prototipo desechable: progreso como registro de eventos + estado derivado puro.
type Ev =
  | { id: string; day: string; type: "lesson_done"; xp: number; coins: number }
  | { id: string; day: string; type: "spend"; coins: number; item: string }
  | { id: string; day: string; type: "streak_shield_used" };
const merge = (...logs: Ev[][]) => [...new Map(logs.flat().map((e) => [e.id, e])).values()];
const addDays = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
function derive(log: Ev[], today: string) {
  const days = new Set(log.filter((e) => e.type === "lesson_done").map((e) => e.day));
  const shield = new Set(log.filter((e) => e.type === "streak_shield_used").map((e) => e.day));
  let streak = 0, d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d) || shield.has(d)) { if (days.has(d)) streak++; d = addDays(d, -1); }
  const xp = log.reduce((s, e) => s + (e.type === "lesson_done" ? e.xp : 0), 0);
  const coins = log.reduce((s, e) => s + (e.type === "lesson_done" ? e.coins : e.type === "spend" ? -e.coins : 0), 0);
  return { streak, xp, coins };
}
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const L = (id: string, day: string): Ev => ({ id, day, type: "lesson_done", xp: 10, coins: 50 });

// 1) Convergencia: mismo estado con duplicados y en cualquier orden.
const phone = [L("a", "2026-12-01"), L("b", "2026-12-02")];
const offlineMountain = [L("c", "2026-12-03"), L("d", "2026-12-04")]; // hecho sin red, subido el 5
const tablet = [L("b", "2026-12-02"), L("e", "2026-12-05")];
const ref = JSON.stringify(derive(merge(phone, offlineMountain, tablet), "2026-12-05"));
let same = true;
for (let i = 0; i < 1000; i++) same &&= JSON.stringify(derive(merge(shuffle([...tablet, ...phone, ...offlineMountain, ...phone])), "2026-12-05")) === ref;
console.log("1) convergencia en 1000 órdenes con duplicados:", same, ref);
// 2) Días offline cuentan para la racha aunque se suban después.
console.log("2) racha solo con lo subido a tiempo:", derive(merge(phone, tablet), "2026-12-05").streak, "| tras subir lo del monte:", derive(merge(phone, tablet, offlineMountain), "2026-12-05").streak);
// 3) Invariante saldo >= 0 con dos dispositivos gastando sin red.
const base = [L("x", "2026-12-01"), L("y", "2026-12-01"), L("z", "2026-12-01")]; // 150 monedas
const devA = [...base, { id: "sA", day: "2026-12-02", type: "spend", coins: 100, item: "shield" } as Ev];
const devB = [...base, { id: "sB", day: "2026-12-02", type: "spend", coins: 100, item: "xp_boost" } as Ev];
console.log("3) saldo A:", derive(devA, "2026-12-02").coins, "B:", derive(devB, "2026-12-02").coins, "tras fusionar:", derive(merge(devA, devB), "2026-12-02").coins);
// 4) Corrección: gastos en orden canónico; el que deja saldo < 0 se anula (no concede el objeto).
function deriveCoins(log: Ev[]) {
  const sorted = [...log].sort((p, q) => (p.day + p.id < q.day + q.id ? -1 : 1));
  let coins = 0; const granted: string[] = [], voided: string[] = [];
  for (const e of sorted) {
    if (e.type === "lesson_done") coins += e.coins;
    if (e.type === "spend") { if (coins >= e.coins) { coins -= e.coins; granted.push(e.item); } else voided.push(e.item); }
  }
  return { coins, granted, voided };
}
const r = JSON.stringify(deriveCoins(merge(devA, devB)));
let conv = true; for (let i = 0; i < 1000; i++) conv &&= JSON.stringify(deriveCoins(shuffle(merge(devB, devA)))) === r;
console.log("4) con anulación canónica:", r, "| converge en 1000 órdenes:", conv);
