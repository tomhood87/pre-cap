// The database: Supabase Postgres when `POSTGRES_URL` is set (Vercel's
// Supabase integration sets it, pooled), otherwise an embedded PGlite under
// `.data/` for local runs, migrated on first use.

import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";
// Types.
//
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
// Properties.
//
export type Db = PostgresJsDatabase<typeof schema>;
// Main variables.
//
const MIGRATIONS = path.join(process.cwd(), "drizzle");
const globalForDb = globalThis as typeof globalThis & { precapDb?: Promise<Db> };
// Functions.
//
const connect = async function connect(): Promise<Db> {
  const url = process.env.POSTGRES_URL?.trim();

  if (url) {
    const [{ default: postgres }, { drizzle }, { attachDatabasePool }] = await Promise.all([
      import("postgres"),
      import("drizzle-orm/postgres-js"),
      import("@vercel/functions"),
    ]);
    // Supabase's pooler runs in transaction mode: no prepared statements.
    // Vercel pauses idle function instances; a connection left open across a
    // pause is dead on resume and a query on it hangs until the function
    // times out. So: close idle connections quickly, let Vercel keep the
    // instance up until they're closed, and bound connection attempts.
    const client = postgres(url, {
      prepare: false,
      max: 5,
      idle_timeout: 5,
      max_lifetime: 60 * 10,
      connect_timeout: 10,
      ssl: url.includes("localhost") ? false : "require",
    });
    attachDatabasePool(client);
    return drizzle(client, { schema });
  }

  if (process.env.VERCEL_ENV === "production") {
    throw new Error("POSTGRES_URL is not set");
  }

  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const dir = process.env.PRECAP_PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  mkdirSync(path.dirname(dir), { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as Db;
};

/** One connection pool per server instance (and per dev-server reload). */
export const getDb = function getDb(): Promise<Db> {
  globalForDb.precapDb ??= connect().catch((error: unknown) => {
    globalForDb.precapDb = undefined;
    throw error;
  });
  return globalForDb.precapDb;
};

export const hasDatabase = function hasDatabase(): boolean {
  return Boolean(process.env.POSTGRES_URL?.trim()) || process.env.VERCEL_ENV !== "production";
};

export { schema };
