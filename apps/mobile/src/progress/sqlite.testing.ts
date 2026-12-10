/// <reference types="node" />
// Ayuda de los tests: no la importa la app.
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { Db } from "./log";

// El mismo subconjunto de la API de expo-sqlite, sobre el SQLite de Node, para probar el SQL de verdad.
export function open(path: string): Db & { close(): void } {
  const db = new DatabaseSync(path);
  return {
    close: () => db.close(),
    execAsync: async (sql: string) => db.exec(sql),
    runAsync: (async (sql: string, ...params: SQLInputValue[]) => {
      const r = db.prepare(sql).run(...params);
      return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
    }) as Db["runAsync"],
    getAllAsync: (async (sql: string, ...params: SQLInputValue[]) => db.prepare(sql).all(...params)) as Db["getAllAsync"],
    getFirstAsync: (async (sql: string, ...params: SQLInputValue[]) => db.prepare(sql).get(...params) ?? null) as Db["getFirstAsync"],
    // Igual que SQLiteDatabase.withTransactionAsync de expo-sqlite: no es exclusiva.
    withTransactionAsync: async (task: () => Promise<void>) => {
      try {
        db.exec("BEGIN");
        await task();
        db.exec("COMMIT");
      } catch (e) {
        try {
          db.exec("ROLLBACK");
        } catch { /* ya no había transacción */ }
        throw e;
      }
    },
  };
}

