import { randomBytes } from "node:crypto";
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
  FIRST_BATCH_ID,
  FIRST_BATCH_SIZE,
  QA_BATCH_ID,
  QA_BATCH_LABEL,
  QA_OTHER_EMAIL,
  QA_OTHER_NAME,
  QA_PADDLE,
  QA_PADDLE_IDS,
  QA_TESTER_EMAIL,
  QA_TESTER_NAME,
  QA_UNAUTHORIZED_RETAILER_NAME,
  FACTORY_CSV_REPLACEMENT_IDS,
  RETIRED_FROM_FACTORY_CSV_IDS,
} from "./types";
import { assertSeedMayDeleteRegistration } from "./registration-guards";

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
 *
 * Counts toward 1000/1000 use **factory batch only** (QA must not mask gaps).
 * Global NB-1/NB-2 IDs still block collisions when generating new IDs.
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

  const existingAny = await query<{ id: string }>(
    `select id from paddles where id like 'NB-1%' or id like 'NB-2%'`,
  );
  const alreadyPresent = new Set(existingAny.map((row) => row.id));

  const factoryExisting = await query<{ id: string }>(
    `select id from paddles
     where batch_id = $1 and (id like 'NB-1%' or id like 'NB-2%')`,
    [FIRST_BATCH_ID],
  );
  const greyIds = new Set<string>(
    factoryExisting.map((row) => row.id).filter((id) => id.startsWith("NB-1")),
  );
  const blueIds = new Set<string>(
    factoryExisting.map((row) => row.id).filter((id) => id.startsWith("NB-2")),
  );

  while (greyIds.size < GREY_BATCH_COUNT) {
    const id = createPaddleId("grey");
    if (alreadyPresent.has(id) || greyIds.has(id)) continue;
    greyIds.add(id);
  }
  while (blueIds.size < BLUE_BATCH_COUNT) {
    const id = createPaddleId("blue");
    if (alreadyPresent.has(id) || blueIds.has(id)) continue;
    blueIds.add(id);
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

/**
 * Keep retired SAMPLE/EXPIRED CSV IDs out of the DB.
 * Never deletes a real customer registration (non-@vetra.test). Never touches
 * production factory paddles that are not on the retired allow-list.
 */
async function removeRetiredFromFactoryCsv(query: SeedQuery): Promise<void> {
  const ids = [...RETIRED_FROM_FACTORY_CSV_IDS];
  if (ids.length === 0) return;

  const removable: string[] = [];
  for (const id of ids) {
    const paddle = await query<{ batch_id: string }>(
      `select batch_id from paddles where id = $1`,
      [id],
    );
    const reg = await query<{ customer_email: string }>(
      `select customer_email from registrations where paddle_id = $1`,
      [id],
    );
    const gate = assertSeedMayDeleteRegistration({
      reason: "retired_fixture",
      paddleId: id,
      batchId: paddle[0]?.batch_id ?? null,
      customerEmail: reg[0]?.customer_email ?? null,
      qaResetInteractive: false,
    });
    if (!gate.ok) {
      console.warn(`[seed] skip retired removal for ${id}: ${gate.why}`);
      continue;
    }
    removable.push(id);
  }

  if (removable.length === 0) return;

  await query(
    `update paddles set replaces_paddle_id = null
     where replaces_paddle_id = any($1::text[]) or id = any($1::text[])`,
    [removable],
  );
  await query(`delete from claims where paddle_id = any($1::text[])`, [
    removable,
  ]);
  await query(`delete from registrations where paddle_id = any($1::text[])`, [
    removable,
  ]);
  await query(
    `delete from registration_attempts where paddle_id = any($1::text[])`,
    [removable],
  );
  await query(
    `delete from ownership_codes where paddle_id = any($1::text[])`,
    [removable],
  );
  await query(
    `delete from paddle_events where paddle_id = any($1::text[])`,
    [removable],
  );
  await query(`delete from paddles where id = any($1::text[])`, [removable]);
}

/** QA-only registration delete — guarded; never factory. */
async function seedDeleteQaRegistration(
  query: SeedQuery,
  paddleId: string,
): Promise<void> {
  const paddle = await query<{ batch_id: string }>(
    `select batch_id from paddles where id = $1`,
    [paddleId],
  );
  const reg = await query<{ customer_email: string }>(
    `select customer_email from registrations where paddle_id = $1`,
    [paddleId],
  );
  const gate = assertSeedMayDeleteRegistration({
    reason: "qa_reset",
    paddleId,
    batchId: paddle[0]?.batch_id ?? QA_BATCH_ID,
    customerEmail: reg[0]?.customer_email ?? null,
    qaResetInteractive: qaResetInteractive(),
  });
  if (!gate.ok) {
    console.warn(`[seed] skip QA registration delete for ${paddleId}: ${gate.why}`);
    return;
  }
  await query(`delete from registrations where paddle_id = $1`, [paddleId]);
}

/**
 * Insert the three known Blue/EPP replacements for retired CSV rows.
 * Exact IDs only — runs before top-up so live does not invent different ones.
 */
async function ensureFactoryCsvReplacementIds(query: SeedQuery): Promise<void> {
  await query(
    `insert into paddle_batches (id, label, size) values ($1, $2, $3)
     on conflict (id) do nothing`,
    [
      FIRST_BATCH_ID,
      "Project Nebula — 1000 Grey (MPP) + 1000 Blue (EPP)",
      FIRST_BATCH_SIZE,
    ],
  );

  for (const id of FACTORY_CSV_REPLACEMENT_IDS) {
    const variant = variantFromPaddleId(id) ?? BLUE_VARIANT;
    await query(
      `insert into paddles (id, batch_id, product, colour, core, status, replaces_paddle_id)
       values ($1, $2, $3, $4, $5, 'unregistered', null)
       on conflict (id) do update
         set batch_id = excluded.batch_id,
             product = excluded.product,
             colour = excluded.colour,
             core = excluded.core,
             status = 'unregistered',
             replaces_paddle_id = null`,
      [
        id,
        FIRST_BATCH_ID,
        NEBULA_PRODUCT,
        variant.colour,
        variant.core,
      ],
    );
  }
}

async function ensureUnauthorizedQaRetailer(query: SeedQuery): Promise<void> {
  await query(
    `insert into retailers (name, country, city, authorized, notes)
     values ($1, 'MY', 'QA only', false, $2)
     on conflict (name, country) do update
       set authorized = false,
           city = excluded.city,
           notes = excluded.notes`,
    [
      QA_UNAUTHORIZED_RETAILER_NAME,
      "Seeded for manual QA — selecting this retailer must block registration and flag for staff.",
    ],
  );
}

/** QA tester login password — app secret only; never a shipped default. */
function qaTesterPasswordFromEnv(): string | null {
  const value = process.env.QA_TESTER_PASSWORD?.trim();
  return value ? value : null;
}

/**
 * Ensure the interactive QA customer exists.
 * - With `QA_TESTER_PASSWORD` set: create or update that login.
 * - Without it on hosted Postgres: scramble any existing fixture password so a
 *   former shipped default cannot sign in; do not create a new login.
 * - Without it locally (no DATABASE_URL): leave any existing row alone.
 */
async function ensureQaTesterAccount(query: SeedQuery): Promise<number | null> {
  const password = qaTesterPasswordFromEnv();
  const existing = await query<{ id: number }>(
    `select id from customer_users where email = $1`,
    [QA_TESTER_EMAIL],
  );

  if (password) {
    const passwordHash = await hashPassword(password);
    const rows = await query<{ id: number }>(
      `insert into customer_users (email, password_hash, name, email_verified_at)
       values ($1, $2, $3, now())
       on conflict (email) do update
         set password_hash = excluded.password_hash,
             name = excluded.name,
             email_verified_at = coalesce(customer_users.email_verified_at, now())
       returning id`,
      [QA_TESTER_EMAIL, passwordHash, QA_TESTER_NAME],
    );
    return rows[0]?.id ?? null;
  }

  if (existing[0] && process.env.DATABASE_URL) {
    const scrambled = await hashPassword(randomBytes(32).toString("hex"));
    await query(
      `update customer_users
       set password_hash = $2, name = $3
       where id = $1`,
      [existing[0].id, scrambled, QA_TESTER_NAME],
    );
    return existing[0].id;
  }

  return existing[0]?.id ?? null;
}

/**
 * Insert a QA paddle if missing. Never overwrite status / replaces / registrations
 * on later seeds — Lauren’s interactive test progress must stick.
 */
async function ensureQaPaddleRow(
  query: SeedQuery,
  paddleId: string,
  status: string,
  replacesPaddleId: string | null = null,
): Promise<void> {
  const variant = variantFromPaddleId(paddleId) ?? BLUE_VARIANT;
  await query(
    `insert into paddles (id, batch_id, status, replaces_paddle_id, product, colour, core)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (id) do update
       set batch_id = excluded.batch_id,
           product = excluded.product,
           colour = excluded.colour,
           core = excluded.core`,
    [
      paddleId,
      QA_BATCH_ID,
      status,
      replacesPaddleId,
      NEBULA_PRODUCT,
      variant.colour,
      variant.core,
    ],
  );
}

function qaResetInteractive(): boolean {
  return process.env.QA_RESET_INTERACTIVE?.trim() === "1";
}

async function ensureOwnershipForTester(
  query: SeedQuery,
  paddleId: string,
): Promise<void> {
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await query(
    `delete from ownership_codes
     where paddle_id = $1
       and purpose = 'email_verify'
       and email = $2`,
    [paddleId, QA_TESTER_EMAIL],
  );
  await query(
    `insert into ownership_codes (paddle_id, purpose, code_hash, email, expires_at)
     values ($1, 'email_verify', 'seeded_qa', $2, $3)`,
    [paddleId, QA_TESTER_EMAIL, expiresAt.toISOString()],
  );
}

async function ensureRegistration(
  query: SeedQuery,
  opts: {
    paddleId: string;
    retailerId: number;
    customerUserId: number | null;
    customerName: string;
    customerEmail: string;
    purchaseDate: string;
    warrantyStarts: string;
    warrantyEnds: string;
    status?: string;
  },
): Promise<void> {
  await ensureQaPaddleRow(query, opts.paddleId, opts.status ?? "registered");
  const existing = await query<{ id: number }>(
    "select id from registrations where paddle_id = $1",
    [opts.paddleId],
  );
  // Preserve Lauren’s (or anyone’s) registration once it exists.
  if (existing[0]) return;

  await query(
    `insert into registrations (
       paddle_id, country, retailer_id, purchase_date,
       customer_name, customer_email, customer_user_id, customer_phone,
       warranty_starts_at, warranty_ends_at, flags, email_verified_at
     ) values (
       $1, 'MY', $2, $3,
       $4, $5, $6, null,
       $7, $8, '{}', now()
     )
     on conflict (paddle_id) do nothing`,
    [
      opts.paddleId,
      opts.retailerId,
      opts.purchaseDate,
      opts.customerName,
      opts.customerEmail,
      opts.customerUserId,
      opts.warrantyStarts,
      opts.warrantyEnds,
    ],
  );
  await query(
    `update paddles set status = $2 where id = $1`,
    [opts.paddleId, opts.status ?? "registered"],
  );
}

async function ensureOpenClaim(
  query: SeedQuery,
  paddleId: string,
  customerName: string,
  customerEmail: string,
): Promise<void> {
  const existing = await query<{ id: number }>(
    "select id from claims where paddle_id = $1 limit 1",
    [paddleId],
  );
  if (existing[0]) return;
  await query(
    `insert into claims (
       paddle_id, customer_name, customer_email, description, status
     ) values ($1, $2, $3, $4, 'open')`,
    [
      paddleId,
      customerName,
      customerEmail,
      "QA seeded claim — expected one-claim-per-paddle block on a second submit.",
    ],
  );
}

/**
 * Manual QA paddles covering customer + staff flows.
 * Lives in `batch-qa-manual` so factory inventory / CSV stay untouched.
 *
 * Idempotent: creates missing fixtures only. Never wipes Lauren’s interactive
 * progress (register / claim / flag / staff link) on later page loads.
 * Optional reset: set env `QA_RESET_INTERACTIVE=1` once and reopen a QA URL
 * (then unset) — only for re-testing scenarios 1/3/4/9.
 */
async function ensureQaManualPaddles(query: SeedQuery): Promise<void> {
  await query(
    `insert into paddle_batches (id, label, size) values ($1, $2, $3)
     on conflict (id) do update set label = excluded.label, size = excluded.size`,
    [QA_BATCH_ID, QA_BATCH_LABEL, QA_PADDLE_IDS.length],
  );

  await ensureUnauthorizedQaRetailer(query);

  const retailer = await query<{ id: number }>(
    `select id from retailers
     where country = 'MY' and authorized = true
     order by id asc
     limit 1`,
  );
  if (!retailer[0]) return;
  const retailerId = retailer[0].id;

  const testerId = await ensureQaTesterAccount(query);
  const resetInteractive = qaResetInteractive();

  // 1) Unregistered — first-time register (ownership pre-authorized for QA tester).
  await ensureQaPaddleRow(query, QA_PADDLE.unregistered, "unregistered");
  if (resetInteractive) {
    await query(`delete from claims where paddle_id = $1`, [
      QA_PADDLE.unregistered,
    ]);
    await seedDeleteQaRegistration(query, QA_PADDLE.unregistered);
    await query(`update paddles set status = 'unregistered', replaces_paddle_id = null where id = $1`, [
      QA_PADDLE.unregistered,
    ]);
  }
  await ensureOwnershipForTester(query, QA_PADDLE.unregistered);

  // 2) Already registered — public NFC shows status; second register blocked.
  await ensureRegistration(query, {
    paddleId: QA_PADDLE.alreadyRegistered,
    retailerId,
    customerUserId: null,
    customerName: QA_OTHER_NAME,
    customerEmail: QA_OTHER_EMAIL,
    purchaseDate: "2026-10-01",
    warrantyStarts: "2026-10-01",
    warrantyEnds: "2027-04-01",
  });

  // 3) Unauthorized retailer target — create once; keep flagged/registered progress.
  await ensureQaPaddleRow(query, QA_PADDLE.unauthorizedTarget, "unregistered");
  if (resetInteractive) {
    await query(`delete from claims where paddle_id = $1`, [
      QA_PADDLE.unauthorizedTarget,
    ]);
    await seedDeleteQaRegistration(query, QA_PADDLE.unauthorizedTarget);
    await query(
      `delete from registration_attempts where paddle_id = $1`,
      [QA_PADDLE.unauthorizedTarget],
    );
    await query(
      `update paddles set status = 'unregistered', replaces_paddle_id = null where id = $1`,
      [QA_PADDLE.unauthorizedTarget],
    );
  }
  await ensureOwnershipForTester(query, QA_PADDLE.unauthorizedTarget);

  // 4) Claim-ready registered paddle owned by QA tester.
  await ensureRegistration(query, {
    paddleId: QA_PADDLE.claimReady,
    retailerId,
    customerUserId: testerId,
    customerName: QA_TESTER_NAME,
    customerEmail: QA_TESTER_EMAIL,
    purchaseDate: "2026-11-01",
    warrantyStarts: "2026-11-01",
    warrantyEnds: "2027-05-01",
  });
  if (resetInteractive) {
    await query(`delete from claims where paddle_id = $1`, [QA_PADDLE.claimReady]);
  }

  // 5) Claim already filed — second claim blocked.
  await ensureRegistration(query, {
    paddleId: QA_PADDLE.claimDone,
    retailerId,
    customerUserId: testerId,
    customerName: QA_TESTER_NAME,
    customerEmail: QA_TESTER_EMAIL,
    purchaseDate: "2026-10-15",
    warrantyStarts: "2026-10-15",
    warrantyEnds: "2027-04-15",
  });
  await ensureOpenClaim(
    query,
    QA_PADDLE.claimDone,
    QA_TESTER_NAME,
    QA_TESTER_EMAIL,
  );

  // 6–7) Original + staff-linked replacement (no registration on replacement).
  await ensureRegistration(query, {
    paddleId: QA_PADDLE.originalCovered,
    retailerId,
    customerUserId: testerId,
    customerName: QA_TESTER_NAME,
    customerEmail: QA_TESTER_EMAIL,
    purchaseDate: "2026-09-01",
    warrantyStarts: "2026-09-01",
    warrantyEnds: "2027-03-01",
  });
  const replacementExists = await query<{ id: string }>(
    "select id from paddles where id = $1",
    [QA_PADDLE.replacement],
  );
  if (!replacementExists[0]) {
    await ensureQaPaddleRow(
      query,
      QA_PADDLE.replacement,
      "registered",
      QA_PADDLE.originalCovered,
    );
  } else if (resetInteractive) {
    await query(
      `update paddles
       set status = 'registered', replaces_paddle_id = $2
       where id = $1`,
      [QA_PADDLE.replacement, QA_PADDLE.originalCovered],
    );
    await seedDeleteQaRegistration(query, QA_PADDLE.replacement);
  }

  // 8) Expired coverage.
  await ensureRegistration(query, {
    paddleId: QA_PADDLE.expired,
    retailerId,
    customerUserId: null,
    customerName: "QA Expired Owner",
    customerEmail: "qa.expired@vetra.test",
    purchaseDate: "2024-01-15",
    warrantyStarts: "2024-01-15",
    warrantyEnds: "2024-07-15",
  });

  // 9) Spare unregistered for staff “link replacement” practice.
  await ensureQaPaddleRow(query, QA_PADDLE.linkReady, "unregistered");
  if (resetInteractive) {
    await query(
      `update paddles set replaces_paddle_id = null, status = 'unregistered' where id = $1`,
      [QA_PADDLE.linkReady],
    );
    await seedDeleteQaRegistration(query, QA_PADDLE.linkReady);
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

  // Lauren rename: keep live retailer labels in sync without re-seeding all.
  await query(
    `update retailers
     set name = 'Vetra Official Website'
     where name = 'Vetra Official Online' and country = 'MY'`,
  );

  // Exact CSV replacements first — then top-up — then keep retired samples out.
  await ensureFactoryCsvReplacementIds(query);
  await ensureFactoryBatchTopUp(query);
  await ensureNebulaProductBackfill(query);
  await removeRetiredFromFactoryCsv(query);
  // QA fixtures only — never re-insert SAMPLE* / MEXBB into the factory batch.
  await ensureQaManualPaddles(query);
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
