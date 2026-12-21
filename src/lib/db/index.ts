import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { currentSandbox } from "../runtime/public-demo";
import { singleton } from "../runtime/singletons";
import * as schema from "./schema";
import { seed } from "./seed";

export type Db = BetterSQLite3Database<typeof schema>;

export function openDatabase(file: string): { db: Db; sqlite: Database.Database } {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const sqlite = new Database(file);
  try {
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("busy_timeout = 5000");
    const db = drizzle(sqlite, { schema });
    migrate(db, { migrationsFolder: resolve(process.cwd(), "drizzle") });
    for (const action of ["UPDATE", "DELETE"]) {
      sqlite.exec(
        `CREATE TRIGGER IF NOT EXISTS ledger_no_${action.toLowerCase()} BEFORE ${action} ON ledger_entries
         BEGIN SELECT RAISE(ABORT, 'ledger_entries is append-only'); END;`,
      );
    }
    seed(db);
    return { db, sqlite };
  } catch (error) {
    sqlite.close();
    throw error;
  }
}

export const getDb = (): Db =>
  // A hosted-demo visitor gets a campus in memory. The override lets automated checks use a throwaway database.
  singleton("db", () =>
    openDatabase(currentSandbox() ? ":memory:" : resolve(process.cwd(), process.env.SWIGGY_CAMPUS_DB || "data/swiggy-campus.db")),
  ).db;
