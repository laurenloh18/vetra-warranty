import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import type pg from "pg";
import { hashPassword } from "./auth-hash";
import { createPaddleId } from "./ids";
import {
  DEMO_EXPIRED_PADDLE_ID,
  DEMO_ORIGINAL_COVERED_PADDLE_ID,
  DEMO_PADDLE_IDS,
  DEMO_REPLACEMENT_PADDLE_ID,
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

  await ensureExpiredWarrantyDemo(query);
  await ensureReplacementWarrantyDemo(query);
}

async function ensureExpiredWarrantyDemo(
  query: <T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ) => Promise<T[]>,
): Promise<void> {
  const existing = await query<{ id: number }>(
    "select id from registrations where paddle_id = $1",
    [DEMO_EXPIRED_PADDLE_ID],
  );
  if (existing[0]) {
    await query(`update paddles set status = 'registered' where id = $1`, [
      DEMO_EXPIRED_PADDLE_ID,
    ]);
    await query(
      `update registrations
       set warranty_starts_at = '2024-01-15',
           warranty_ends_at = '2024-07-15',
           purchase_date = '2024-01-15',
           email_verified_at = coalesce(email_verified_at, now()),
           flags = array_remove(flags, 'pending_verification')
       where paddle_id = $1`,
      [DEMO_EXPIRED_PADDLE_ID],
    );
    return;
  }

  const retailer = await query<{ id: number }>(
    `select id from retailers
     where country = 'MY' and authorized = true
     order by id asc
     limit 1`,
  );
  if (!retailer[0]) return;

  await query(
    `insert into paddles (id, batch_id, status)
     values ($1, $2, 'registered')
     on conflict (id) do update set status = 'registered'`,
    [DEMO_EXPIRED_PADDLE_ID, FIRST_BATCH_ID],
  );

  await query(
    `insert into registrations (
       paddle_id, country, retailer_id, purchase_date,
       customer_name, customer_email, customer_phone,
       warranty_starts_at, warranty_ends_at, flags, email_verified_at
     ) values (
       $1, 'MY', $2, '2024-01-15',
       'Demo Expired Owner', 'expired.demo@vetra.test', null,
       '2024-01-15', '2024-07-15', '{}', now()
     )
     on conflict (paddle_id) do nothing`,
    [DEMO_EXPIRED_PADDLE_ID, retailer[0].id],
  );
}

async function ensureReplacementWarrantyDemo(
  query: <T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ) => Promise<T[]>,
): Promise<void> {
  const retailer = await query<{ id: number }>(
    `select id from retailers
     where country = 'MY' and authorized = true
     order by id asc
     limit 1`,
  );
  if (!retailer[0]) return;

  // Original paddle with an active warranty window (purchased ~3 months before "today").
  await query(
    `insert into paddles (id, batch_id, status)
     values ($1, $2, 'registered')
     on conflict (id) do update set status = 'registered', replaces_paddle_id = null`,
    [DEMO_ORIGINAL_COVERED_PADDLE_ID, FIRST_BATCH_ID],
  );

  const originalReg = await query<{ id: number }>(
    "select id from registrations where paddle_id = $1",
    [DEMO_ORIGINAL_COVERED_PADDLE_ID],
  );
  if (!originalReg[0]) {
    await query(
      `insert into registrations (
         paddle_id, country, retailer_id, purchase_date,
         customer_name, customer_email, customer_phone,
         warranty_starts_at, warranty_ends_at, flags, email_verified_at
       ) values (
         $1, 'MY', $2, '2026-09-01',
         'Demo Replacement Owner', 'replace.demo@vetra.test', null,
         '2026-09-01', '2027-03-01', '{}', now()
       )
       on conflict (paddle_id) do nothing`,
      [DEMO_ORIGINAL_COVERED_PADDLE_ID, retailer[0].id],
    );
  } else {
    await query(
      `update registrations
       set warranty_starts_at = '2026-09-01',
           warranty_ends_at = '2027-03-01',
           purchase_date = '2026-09-01',
           email_verified_at = coalesce(email_verified_at, now()),
           flags = array_remove(flags, 'pending_verification')
       where paddle_id = $1`,
      [DEMO_ORIGINAL_COVERED_PADDLE_ID],
    );
  }

  // Replacement inherits coverage from the original — no separate registration.
  await query(
    `insert into paddles (id, batch_id, status, replaces_paddle_id)
     values ($1, $2, 'registered', $3)
     on conflict (id) do update
       set status = 'registered',
           replaces_paddle_id = excluded.replaces_paddle_id`,
    [
      DEMO_REPLACEMENT_PADDLE_ID,
      FIRST_BATCH_ID,
      DEMO_ORIGINAL_COVERED_PADDLE_ID,
    ],
  );

  // Ensure no stray registration was created on the replacement ID.
  await query(`delete from registrations where paddle_id = $1`, [
    DEMO_REPLACEMENT_PADDLE_ID,
  ]);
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
