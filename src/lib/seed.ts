import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import type pg from "pg";
import { hashPassword } from "./auth-hash";
import { createPaddleId } from "./ids";
import {
  BLUE_VARIANT,
  GREY_VARIANT,
  NEBULA_PRODUCT,
  variantFromPaddleId,
} from "./product";
import {
  DEMO_BLUE_PADDLE_ID,
  DEMO_EXPIRED_PADDLE_ID,
  DEMO_GREY_PADDLE_ID,
  DEMO_ORIGINAL_COVERED_PADDLE_ID,
  DEMO_PADDLE_IDS,
  DEMO_REPLACEMENT_PADDLE_ID,
  FIRST_BATCH_ID,
  FIRST_BATCH_SIZE,
} from "./types";

const GREY_BATCH_COUNT = 1000;
const BLUE_BATCH_COUNT = 1000;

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

type SeedQuery = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

/**
 * Ensure `batch-2026-01` has at least 1000 Grey (NB-1…) + 1000 Blue (NB-2…).
 * Idempotent top-up: never deletes existing paddles, demos, or registrations.
 * If a prior boot created the batch row but timed out mid-insert, later boots
 * finish the missing IDs instead of skipping forever.
 */
async function ensureFactoryBatchTopUp(query: SeedQuery): Promise<void> {
  await query(
    `insert into paddle_batches (id, label, size) values ($1, $2, $3)
     on conflict (id) do nothing`,
    [
      FIRST_BATCH_ID,
      "Project Nebula — 1000 Grey (MPP) + 1000 Blue (EPP)",
      FIRST_BATCH_SIZE,
    ],
  );

  // Load all Nebula colour IDs (any batch) so generated IDs never collide on PK.
  const existing = await query<{ id: string }>(
    `select id from paddles where id like 'NB-1%' or id like 'NB-2%'`,
  );
  const alreadyPresent = new Set(existing.map((row) => row.id));

  const greyIds = new Set<string>(
    [...alreadyPresent].filter((id) => id.startsWith("NB-1")),
  );
  const blueIds = new Set<string>(
    [...alreadyPresent].filter((id) => id.startsWith("NB-2")),
  );

  // Demos count toward the 1000-per-colour totals (same as the original seed).
  for (const id of DEMO_PADDLE_IDS) {
    if (id.startsWith("NB-1")) greyIds.add(id);
    if (id.startsWith("NB-2")) blueIds.add(id);
  }

  while (greyIds.size < GREY_BATCH_COUNT) {
    greyIds.add(createPaddleId("grey"));
  }
  while (blueIds.size < BLUE_BATCH_COUNT) {
    blueIds.add(createPaddleId("blue"));
  }

  const rows: Array<{
    id: string;
    product: string;
    colour: string;
    core: string;
  }> = [
    ...[...greyIds]
      .filter((id) => !alreadyPresent.has(id))
      .map((id) => ({
        id,
        product: NEBULA_PRODUCT,
        colour: GREY_VARIANT.colour,
        core: GREY_VARIANT.core,
      })),
    ...[...blueIds]
      .filter((id) => !alreadyPresent.has(id))
      .map((id) => ({
        id,
        product: NEBULA_PRODUCT,
        colour: BLUE_VARIANT.colour,
        core: BLUE_VARIANT.core,
      })),
  ];

  if (rows.length === 0) return;

  const chunk = 50;
  for (let i = 0; i < rows.length; i += chunk) {
    const slice = rows.slice(i, i + chunk);
    const values: string[] = [];
    const params: unknown[] = [];
    slice.forEach((row, idx) => {
      const base = idx * 5;
      values.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`,
      );
      params.push(
        row.id,
        FIRST_BATCH_ID,
        row.product,
        row.colour,
        row.core,
      );
    });
    await query(
      `insert into paddles (id, batch_id, product, colour, core)
       values ${values.join(",")}
       on conflict (id) do nothing`,
      params,
    );
  }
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

  await ensureFactoryBatchTopUp(query);

  // Always ensure stable demo IDs exist with correct Nebula catalogue fields.
  for (const id of DEMO_PADDLE_IDS) {
    const variant = variantFromPaddleId(id) ?? BLUE_VARIANT;
    await query(
      `insert into paddles (id, batch_id, product, colour, core)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update
         set product = excluded.product,
             colour = excluded.colour,
             core = excluded.core`,
      [
        id,
        FIRST_BATCH_ID,
        NEBULA_PRODUCT,
        variant.colour,
        variant.core,
      ],
    );
  }

  await ensureNebulaProductBackfill(query);

  // Seed demo ownership pre-authorizations so customers can register the
  // Project Nebula sample paddles without opening registration to anyone
  // who knows a paddle ID.
  const demoOwnerEmail = "demo.owner@vetra.test";
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  for (const paddleId of [DEMO_GREY_PADDLE_ID, DEMO_BLUE_PADDLE_ID]) {
    await query(
      `delete from ownership_codes
       where paddle_id = $1
         and purpose = 'email_verify'
         and email = $2`,
      [paddleId, demoOwnerEmail],
    );
    await query(
      `insert into ownership_codes (paddle_id, purpose, code_hash, email, expires_at)
       values ($1, 'email_verify', 'seeded_demo', $2, $3)`,
      [paddleId, demoOwnerEmail, expiresAt.toISOString()],
    );
  }

  await ensureExpiredWarrantyDemo(query);
  await ensureReplacementWarrantyDemo(query);
}

/** Backfill product/colour/core on paddles seeded before Nebula columns existed. */
async function ensureNebulaProductBackfill(
  query: <T = Record<string, unknown>>(
    text: string,
    params?: unknown[],
  ) => Promise<T[]>,
): Promise<void> {
  await query(
    `update paddles
     set product = $1,
         colour = $2,
         core = $3
     where (product is null or colour is null or core is null)
       and id like 'NB-1%'`,
    [NEBULA_PRODUCT, GREY_VARIANT.colour, GREY_VARIANT.core],
  );
  await query(
    `update paddles
     set product = $1,
         colour = $2,
         core = $3
     where (product is null or colour is null or core is null)
       and id like 'NB-2%'`,
    [NEBULA_PRODUCT, BLUE_VARIANT.colour, BLUE_VARIANT.core],
  );
  // Legacy VP / odd IDs without a colour digit → Blue catalogue default.
  await query(
    `update paddles
     set product = coalesce(product, $1),
         colour = coalesce(colour, $2),
         core = coalesce(core, $3)
     where product is null or colour is null or core is null`,
    [NEBULA_PRODUCT, BLUE_VARIANT.colour, BLUE_VARIANT.core],
  );

  // Ensure preferred Grey + Blue demos are present for Try Live.
  for (const [id, variant] of [
    [DEMO_GREY_PADDLE_ID, GREY_VARIANT],
    [DEMO_BLUE_PADDLE_ID, BLUE_VARIANT],
  ] as const) {
    await query(
      `insert into paddles (id, batch_id, product, colour, core)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do update
         set product = excluded.product,
             colour = excluded.colour,
             core = excluded.core`,
      [id, FIRST_BATCH_ID, NEBULA_PRODUCT, variant.colour, variant.core],
    );
  }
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
