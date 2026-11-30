import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Db = ReturnType<typeof drizzle<typeof schema>>;

// Reuse one client across dev hot reloads so each reload does not open a new pool.
const globalForDb = globalThis as unknown as { db?: Db; proxyDb?: Db };

// Lazy so `next build` and plain imports work with no DATABASE_URL; only a real query needs it.
export function getDb(): Db {
  if (globalForDb.db) return globalForDb.db;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  const db = drizzle({ client: postgres(process.env.DATABASE_URL), schema });
  globalForDb.db = db;
  return db;
}

/** The Proxy's own client: one connection and a 3 s connect timeout (the default is 30 s), so a public request falls
 * back fast when the database is down. */
export function getProxyDb(): Db {
  if (globalForDb.proxyDb) return globalForDb.proxyDb;
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  const db = drizzle({ client: postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 3 }), schema });
  globalForDb.proxyDb = db;
  return db;
}
