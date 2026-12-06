import "server-only";
import { PGlite } from "@electric-sql/pglite";
import { SCHEMA, rlsSql } from "./schema";
import { seed } from "./seed";

export interface Tx {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

const g = globalThis as unknown as { __piqDb?: Promise<PGlite> };

async function init(): Promise<PGlite> {
  // In-memory by default so every server start is a clean, reproducible demo; set PGLITE_DATA_DIR to persist.
  const db = new PGlite(process.env.PGLITE_DATA_DIR || undefined);
  const { rows } = await db.query<{ t: string | null }>("select to_regclass('public.tenants')::text as t");
  if (!rows[0]?.t) {
    await db.exec(SCHEMA);
    await db.exec(rlsSql());
    await seed(db);
  }
  return db;
}

export function getDb(): Promise<PGlite> {
  if (!g.__piqDb) g.__piqDb = init().catch((e) => { g.__piqDb = undefined; throw e; });
  return g.__piqDb;
}

/** Run fn inside a transaction as the restricted app role, scoped to one college by Postgres RLS. */
export async function withTenant<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!tenantId) throw new Error("tenant scope required");
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.query("set local role app_user");
    await tx.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
    return fn(tx as unknown as Tx);
  });
}

/** System scope (sessions, tenant registry, global market data). Never used for tenant-owned rows. */
export async function withSystem<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => fn(tx as unknown as Tx));
}

export async function rows<T>(tx: Tx, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await tx.query<T>(sql, params)).rows;
}

export async function one<T>(tx: Tx, sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await tx.query<T>(sql, params)).rows[0];
}
