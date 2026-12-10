/// <reference types="node" />
import { eventId, instant, parseLocalDay, type ProgressEvent } from "@euskera/core";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { append, migrate, readAll, wipe, Wiped } from "../progress/log";
import { open } from "../progress/sqlite.testing";
import { syncOnce, toRow, type Remote, type ServerRow } from "../progress/sync";
import { AVATARS, buildExport, cleanName, isName, serverEvents } from "./data";

const day = parseLocalDay("2026-12-10");
const answer = (id: string, at: number): ProgressEvent => ({ id: eventId(id), day, at: instant(at), type: "answer", verdict: "correct", words: ["kafe"], tags: [] });

async function device() {
  const db = open(join(mkdtempSync(join(tmpdir(), "euskera-app-data-")), "progress.db"));
  await migrate(db);
  return db;
}

const remoteWith = (events: ProgressEvent[]): Remote => {
  const rows: ServerRow[] = events.map((e, i) => ({ ...toRow(e), received_at: new Date(1000 + i).toISOString() }));
  return {
    push: async () => {},
    pull: async (since, offset, limit) => rows.slice(offset, offset + limit),
  };
};

describe("exportar los datos (P43)", () => {
  it("une lo del dispositivo y lo de la cuenta sin repetir, en orden, con el perfil y las preferencias", () => {
    const a = answer("a", 30), b = answer("b", 10), c = answer("c", 20);
    const data = buildExport({
      local: [a, b],
      server: [toRow(b), toRow(c)],
      account: { email: "ane@example.eus", displayName: "Ane", avatar: "katua" },
      preferences: { reason: "familia", minutes: 10, level: "cero" },
      at: new Date("2026-12-10T12:00:00Z"),
    });
    expect(data.format).toBe("euskera-app/export@1");
    expect(data.exportedAt).toBe("2026-12-10T12:00:00.000Z");
    expect(data.events.map((e) => e.id)).toEqual(["b", "c", "a"]);
    expect(data.account).toEqual({ email: "ane@example.eus", displayName: "Ane", avatar: "katua" });
    expect(data.preferences?.reason).toBe("familia");
  });

  it("sin cuenta exporta lo del dispositivo", () => {
    const data = buildExport({ local: [answer("a", 1)], server: [], account: null, preferences: null, at: new Date(0) });
    expect(data.account).toBeNull();
    expect(data.events).toHaveLength(1);
  });

  it("baja todos los eventos de la cuenta por páginas, también los de tipos que esta versión no conoce", async () => {
    const many = Array.from({ length: 1203 }, (_, i) => answer(`e${String(i).padStart(4, "0")}`, i));
    const remote = remoteWith(many);
    const got = await serverEvents(remote);
    expect(got).toHaveLength(1203);
    expect(got[1202]!.id).toBe("e1202");
  });
});

describe("borrar los datos del dispositivo (P43)", () => {
  it("vacía el registro y lo sincronizado", async () => {
    const db = await device();
    await append(db, [answer("a", 1), answer("b", 2)]);
    await syncOnce(db, "u1", remoteWith([]));
    await wipe(db);
    expect(await readAll(db)).toEqual([]);
    expect(await db.getAllAsync("SELECT * FROM synced")).toEqual([]);
    expect(await db.getAllAsync("SELECT * FROM sync_cursor")).toEqual([]);
  });
});

describe("perfil (P43)", () => {
  it("el nombre se recorta y va de 1 a 40 caracteres", () => {
    expect(cleanName("  Ane  ")).toBe("Ane");
    expect(isName("Ane")).toBe(true);
    expect(isName("")).toBe(false);
    expect(isName("x".repeat(40))).toBe(true);
    expect(isName("x".repeat(41))).toBe(false);
  });
  it("los avatares son los que admite el servidor", () => {
    expect(AVATARS.map((a) => a.id)).toEqual(["ardia", "behia", "arranoa", "katua", "txakurra", "zuhaitza"]);
  });
});

describe("borrar mientras sincroniza (P43)", () => {
  it("una ronda que bajaba antes del borrado no vuelve a escribir en el dispositivo", async () => {
    const db = await device();
    await append(db, [answer("a", 1)]);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const remote: Remote = {
      push: async () => {},
      pull: async (since, offset) => {
        if (offset > 0) return [];
        await gate;
        return [{ ...toRow(answer("de-la-cuenta", 2)), received_at: new Date(5000).toISOString() }];
      },
    };
    const round = syncOnce(db, "u1", remote);
    await new Promise((r) => setTimeout(r, 20));
    await wipe(db);
    release();
    await expect(round).rejects.toBeInstanceOf(Wiped);
    expect(await readAll(db)).toEqual([]);
    expect(await db.getAllAsync("SELECT * FROM synced")).toEqual([]);
    expect(await db.getAllAsync("SELECT * FROM sync_cursor")).toEqual([]);
  });
});
