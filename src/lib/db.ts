import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { assertEmailConfiguredForHosted } from "./mail";
import { ensureSeeded } from "./seed";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

// Hosted apps must have outbound email before serving ownership flows
assertEmailConfiguredForHosted();

type GlobalDb = {
  __vetraPgPool?: pg.Pool;
  __vetraPglite?: PGlite;
  __vetraPglitePromise?: Promise<PGlite>;
  __vetraSeedPromise?: Promise<void>;
};

const g = globalThis as unknown as GlobalDb;

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ready();
  if (databaseUrl !== "") {
    const pool = g.__vetraPgPool!;
    return (await pool.query(text, params)).rows as T[];
  }
  const db = g.__vetraPglite!;
  return (await db.query<T>(text, params)).rows;
}

export async function sqlOne<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await sql<T>(text, params);
  return rows[0] ?? null;
}

async function ready(): Promise<void> {
  if (databaseUrl !== "") {
    g.__vetraPgPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
  } else {
    g.__vetraPglitePromise ??= startLocal().catch((error: unknown) => {
      g.__vetraPglitePromise = undefined;
      throw error;
    });
    await g.__vetraPglitePromise;
  }
  g.__vetraSeedPromise ??= ensureSeeded().catch((error: unknown) => {
    g.__vetraSeedPromise = undefined;
    throw error;
  });
  await g.__vetraSeedPromise;
}

async function startLocal(): Promise<PGlite> {
  if (g.__vetraPglite) return g.__vetraPglite;
  const db = new PGlite();
  const migrationsDir = path.join(process.cwd(), "migrations");
  const files = (await readdir(migrationsDir).catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(path.join(migrationsDir, file), "utf8"));
  }
  g.__vetraPglite = db;
  return db;
}
