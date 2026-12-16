import { parseLocalDay } from "@euskera/core";
import { describe, expect, it } from "vitest";
import { eventId, instant, type ProgressEvent } from "@euskera/core";
import { other, pairStatus, practisedDays, type Pair } from "./pair";

const ANE = "ane";
const JON = "jon";
const pair: Pair = {
  id: "p", inviter: ANE, partner: JON, status: "active", started_at: "2026-12-08T12:00:00+00:00",
  inviter_p: { id: ANE, display_name: "Ane", avatar: null }, partner_p: null,
};

describe("pairStatus", () => {
  it("la racha sube cuando los dos practican el mismo día, y el reto suma los días de los dos", () => {
    const days = [
      { user_id: ANE, day: "2026-12-07" }, { user_id: JON, day: "2026-12-07" }, // antes de la pareja
      { user_id: ANE, day: "2026-12-08" }, { user_id: JON, day: "2026-12-08" },
      { user_id: ANE, day: "2026-12-09" }, { user_id: JON, day: "2026-12-09" },
      { user_id: ANE, day: "2026-12-10" },
    ];
    const s = pairStatus(pair, days, JON, parseLocalDay("2026-12-10"));
    expect(s.streak).toBe(2);
    expect(s.today).toEqual({ mine: false, theirs: true });
    expect(s.week).toMatchObject({ mine: 2, theirs: 3, total: 5, done: false });
    expect(pairStatus(pair, [...days, { user_id: JON, day: "2026-12-10" }], JON, parseLocalDay("2026-12-10")).streak).toBe(3);
    // Lo practicado en este dispositivo cuenta aunque aún no haya llegado al servidor.
    expect(pairStatus(pair, days, JON, parseLocalDay("2026-12-10"), new Set([parseLocalDay("2026-12-10")]))).toMatchObject({ streak: 3, today: { mine: true } });
  });
});

describe("other", () => {
  it("da la otra persona, sea quien invitó o la invitada", () => {
    expect(other(pair, ANE)).toEqual({ id: JON, player: null });
    expect(other(pair, JON)).toEqual({ id: ANE, player: pair.inviter_p });
  });
});

describe("practisedDays", () => {
  it("cuenta los días con una lección o una práctica terminada, no las respuestas", () => {
    const at = instant(0);
    const log: ProgressEvent[] = [
      { id: eventId("a"), day: parseLocalDay("2026-12-09"), at, type: "lesson_done", lesson: "u/l1", xp: 10, perfect: false, combo: 0 },
      { id: eventId("b"), day: parseLocalDay("2026-12-10"), at, type: "practice_done" },
      { id: eventId("c"), day: parseLocalDay("2026-12-11"), at, type: "answer", verdict: "correct", words: [], tags: [] },
    ];
    expect([...practisedDays(log)]).toEqual(["2026-12-09", "2026-12-10"]);
  });
});
