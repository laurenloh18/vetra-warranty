import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import type pg from "pg";
import { hashPassword } from "./auth-hash";
import { createPaddleId } from "./ids";
import {
  DEMO_PADDLE_IDS,
  FIRST_BATCH_ID,
  FIRST_BATCH_SIZE,
} from "./types";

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

type GlobalDb = {
  __vetraPgPool?: pg.Pool;
  __vetraPglite?: PGlite;
};

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/**
 * Staff bootstrap never ships a known password.
 * Production / any env: set STAFF_BOOTSTRAP_EMAIL plus either
 * STAFF_BOOTSTRAP_PASSWORD_HASH or STAFF_BOOTSTRAP_PASSWORD.
 * Local/dev without those env vars skips staff seeding.
 */
async function maybeSeedStaff(
  query: <T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ) => Promise<T[]>,
): Promise<void> {
  const staffCount = await query<{ n: number }>(
    "select count(*)::int as n from staff_users",
  );
  if (Number(staffCount[0]?.n ?? 0) > 0) return;

  const email = process.env.STAFF_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const name =
    process.env.STAFF_BOOTSTRAP_NAME?.trim() || "Staff";
  const hashEnv = process.env.STAFF_BOOTSTRAP_PASSWORD_HASH?.trim();
  const passwordEnv = process.env.STAFF_BOOTSTRAP_PASSWORD?.trim();

  if (!email || (!hashEnv && !passwordEnv)) {
    if (!isProduction()) {
      console.warn(
        "[seed] No staff user created. Set STAFF_BOOTSTRAP_EMAIL and STAFF_BOOTSTRAP_PASSWORD (or _HASH) for local staff login.",
      );
    }
    return;
  }

  const passwordHash = hashEnv || (await hashPassword(passwordEnv!));
  await query(
    "insert into staff_users (email, password_hash, name) values ($1, $2, $3)",
    [email, passwordHash, name],
  );
}

export async function ensureSeeded(): Promise<void> {
  const query = await getRawQuery();

  await maybeSeedStaff(query);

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
    const ids = new Set<string>(DEMO_PADDLE_IDS);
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

  // Always ensure stable demo IDs exist (local preview + already-seeded envs).
  for (const id of DEMO_PADDLE_IDS) {
    await query(
      `insert into paddles (id, batch_id)
       values ($1, $2)
       on conflict (id) do nothing`,
      [id, FIRST_BATCH_ID],
    );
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
