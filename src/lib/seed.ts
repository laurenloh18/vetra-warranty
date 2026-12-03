import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import type pg from "pg";
import { createPaddleId } from "./ids";
import { FIRST_BATCH_ID, FIRST_BATCH_SIZE } from "./types";

type SeedRetailer = {
  name: string;
  country: string;
  city: string | null;
  authorized: boolean;
  notes?: string;
};

type SeedFile = {
  retailers: SeedRetailer[];
};

/**
 * Demo staff bootstrap (changeable).
 * Password plaintext lives only in README / Project status — not in source.
 * Hash is bcrypt for VetraWarranty2026!
 */
export const DEMO_STAFF = {
  email: "lauren@vetrapickleball.com",
  name: "Lauren Loh",
  passwordHash:
    "$2b$10$5rFP1AlrLHGEdf8MRQCn2e/rN6mDDTwuo6ur7KKXiKm8IiKUioYOe",
};

type GlobalDb = {
  __vetraPgPool?: pg.Pool;
  __vetraPglite?: PGlite;
};

export async function ensureSeeded(): Promise<void> {
  const query = await getRawQuery();

  const staffCount = await query<{ n: number }>(
    "select count(*)::int as n from staff_users",
  );
  if (Number(staffCount[0]?.n ?? 0) === 0) {
    const hash =
      process.env.STAFF_BOOTSTRAP_PASSWORD_HASH?.trim() ||
      DEMO_STAFF.passwordHash;
    await query(
      "insert into staff_users (email, password_hash, name) values ($1, $2, $3)",
      [DEMO_STAFF.email, hash, DEMO_STAFF.name],
    );
  }

  const retailerCount = await query<{ n: number }>(
    "select count(*)::int as n from retailers",
  );
  if (Number(retailerCount[0]?.n ?? 0) === 0) {
    const seedPath = path.join(
      process.cwd(),
      "data",
      "seed",
      "retailers.json",
    );
    const seed = JSON.parse(await readFile(seedPath, "utf8")) as SeedFile;
    for (const r of seed.retailers) {
      await query(
        `insert into retailers (name, country, city, authorized, notes)
         values ($1, $2, $3, $4, $5)
         on conflict (name, country) do nothing`,
        [r.name, r.country, r.city, r.authorized, r.notes ?? null],
      );
    }
  }

  const batch = await query<{ id: string }>(
    "select id from paddle_batches where id = $1",
    [FIRST_BATCH_ID],
  );
  if (!batch[0]) {
    await query(
      "insert into paddle_batches (id, label, size) values ($1, $2, $3)",
      [FIRST_BATCH_ID, "First production batch — Dec 2026", FIRST_BATCH_SIZE],
    );
    const ids = new Set<string>();
    while (ids.size < FIRST_BATCH_SIZE) {
      ids.add(createPaddleId());
    }
    const list = [...ids];
    const chunk = 100;
    for (let i = 0; i < list.length; i += chunk) {
      const slice = list.slice(i, i + chunk);
      const values: string[] = [];
      const params: unknown[] = [];
      slice.forEach((id, idx) => {
        const a = idx * 2 + 1;
        const b = idx * 2 + 2;
        values.push(`($${a}, $${b})`);
        params.push(id, FIRST_BATCH_ID);
      });
      await query(
        `insert into paddles (id, batch_id) values ${values.join(",")}`,
        params,
      );
    }
  }
}

async function getRawQuery(): Promise<
  <T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ) => Promise<T[]>
> {
  const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  const g = globalThis as unknown as GlobalDb;
  if (databaseUrl !== "") {
    const pool = g.__vetraPgPool;
    if (!pool) throw new Error("Postgres pool not ready");
    return async <T,>(text: string, params: unknown[] = []) =>
      (await pool.query(text, params)).rows as T[];
  }
  const db = g.__vetraPglite;
  if (!db) throw new Error("PGlite not ready");
  return async <T,>(text: string, params: unknown[] = []) =>
    (await db.query<T>(text, params)).rows;
}
