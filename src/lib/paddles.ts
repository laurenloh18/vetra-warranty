import { sql, sqlOne } from "./db";
import type { Claim, Paddle, Registration, Retailer } from "./types";
import { PUBLIC_WARRANTY_BASE } from "./types";
import {
  computeRegistrationFlags,
  warrantyWindow,
} from "./warranty";

export async function getPaddle(id: string): Promise<Paddle | null> {
  return sqlOne<Paddle>("select * from paddles where id = $1", [id.toUpperCase()]);
}

export async function getRegistration(
  paddleId: string,
): Promise<Registration | null> {
  return sqlOne<Registration>(
    `select r.*, ret.name as retailer_name, ret.city as retailer_city
     from registrations r
     join retailers ret on ret.id = r.retailer_id
     where r.paddle_id = $1`,
    [paddleId.toUpperCase()],
  );
}

export async function listRetailersByCountry(
  country: string,
): Promise<Retailer[]> {
  return sql<Retailer>(
    `select * from retailers
     where country = $1
     order by name asc`,
    [country],
  );
}

export async function getRetailer(id: number): Promise<Retailer | null> {
  return sqlOne<Retailer>("select * from retailers where id = $1", [id]);
}

export async function countPriorAttempts(paddleId: string): Promise<number> {
  const row = await sqlOne<{ n: number }>(
    "select count(*)::int as n from registration_attempts where paddle_id = $1",
    [paddleId.toUpperCase()],
  );
  return Number(row?.n ?? 0);
}

export type RegisterInput = {
  paddleId: string;
  country: string;
  retailerId: number;
  purchaseDate: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  customerUserId: number;
  receiptFilename: string;
  receiptMime: string;
  receiptData: Buffer;
};

export type RegisterResult =
  | { ok: true; registration: Registration; flags: string[] }
  | { ok: false; error: string; blocked?: boolean; flags?: string[] };

export async function registerPaddle(
  input: RegisterInput,
): Promise<RegisterResult> {
  const paddleId = input.paddleId.toUpperCase();
  const paddle = await getPaddle(paddleId);
  if (!paddle) {
    return { ok: false, error: "Paddle ID not found." };
  }
  if (paddle.status === "revoked") {
    return {
      ok: false,
      error: "This paddle has been revoked and cannot be registered.",
      blocked: true,
    };
  }
  if (paddle.replaces_paddle_id) {
    return {
      ok: false,
      error:
        "This is a replacement paddle. Coverage follows the original warranty — no new registration.",
      blocked: true,
    };
  }

  const existing = await getRegistration(paddleId);
  const retailer = await getRetailer(input.retailerId);
  if (!retailer) {
    return { ok: false, error: "Retailer not found." };
  }
  if (retailer.country !== input.country) {
    return {
      ok: false,
      error: "Selected retailer does not match the purchase country.",
      blocked: true,
    };
  }

  const priorAttempts = await countPriorAttempts(paddleId);
  const flags = computeRegistrationFlags({
    purchaseDate: input.purchaseDate,
    alreadyRegistered: Boolean(existing),
    retailerAuthorized: retailer.authorized,
    priorAttempts,
  });

  if (!retailer.authorized) {
    await sql(
      `insert into registration_attempts
       (paddle_id, country, retailer_name, purchase_date, customer_email, reason)
       values ($1, $2, $3, $4, $5, $6)`,
      [
        paddleId,
        input.country,
        retailer.name,
        input.purchaseDate,
        input.customerEmail,
        "unauthorized_retailer",
      ],
    );
    await sql(
      `insert into paddle_events (paddle_id, event_type, detail)
       values ($1, $2, $3)`,
      [
        paddleId,
        "registration_blocked",
        `Unauthorized retailer: ${retailer.name}`,
      ],
    );
    if (paddle.status === "unregistered" || paddle.status === "pending") {
      await sql(`update paddles set status = 'flagged' where id = $1`, [
        paddleId,
      ]);
    }
    return {
      ok: false,
      error:
        "This retailer is not on Vetra’s authorized list. Registration is blocked. Our team has been notified.",
      blocked: true,
      flags,
    };
  }

  if (existing) {
    await sql(
      `insert into registration_attempts
       (paddle_id, country, retailer_name, purchase_date, customer_email, reason)
       values ($1, $2, $3, $4, $5, $6)`,
      [
        paddleId,
        input.country,
        retailer.name,
        input.purchaseDate,
        input.customerEmail,
        "duplicate_registration_attempt",
      ],
    );
    await sql(
      `insert into paddle_events (paddle_id, event_type, detail)
       values ($1, $2, $3)`,
      [
        paddleId,
        "duplicate_registration_attempt",
        input.customerEmail,
      ],
    );
    await sql(`update paddles set status = 'flagged' where id = $1`, [
      paddleId,
    ]);
    return {
      ok: false,
      error:
        "This paddle is already registered. If you believe this is an error, contact Vetra support.",
      blocked: true,
      flags,
    };
  }

  const window = warrantyWindow(input.purchaseDate);
  const softFlags = flags.filter(
    (f) =>
      f !== "unauthorized_retailer" && f !== "duplicate_registration_attempt",
  );
  // Authenticated Vetra customer account — activate immediately (soft flags may still flag).
  const nextStatus = softFlags.length > 0 ? "flagged" : "registered";

  await sql(
    `insert into registrations (
       paddle_id, country, retailer_id, purchase_date,
       customer_name, customer_email, customer_phone, customer_user_id,
       receipt_filename, receipt_mime, receipt_data,
       warranty_starts_at, warranty_ends_at, flags, email_verified_at
     ) values (
       $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,now()
     )`,
    [
      paddleId,
      input.country,
      input.retailerId,
      input.purchaseDate,
      input.customerName.trim(),
      input.customerEmail.trim().toLowerCase(),
      input.customerPhone?.trim() || null,
      input.customerUserId,
      input.receiptFilename,
      input.receiptMime,
      Uint8Array.from(input.receiptData),
      window.starts,
      window.ends,
      softFlags,
    ],
  );

  await sql(`update paddles set status = $1 where id = $2`, [
    nextStatus,
    paddleId,
  ]);
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail)
     values ($1, $2, $3)`,
    [
      paddleId,
      "warranty_activated",
      softFlags.length
        ? `Registered via customer account; flags: ${softFlags.join(", ")}`
        : `Registered via customer account #${input.customerUserId}`,
    ],
  );

  const registration = await getRegistration(paddleId);
  return { ok: true, registration: registration!, flags: softFlags };
}

/** Undo a pending registration when verification email could not be sent. */
export async function abortPendingRegistration(paddleId: string): Promise<void> {
  const id = paddleId.toUpperCase();
  await sql(`delete from ownership_codes where paddle_id = $1`, [id]);
  await sql(`delete from registrations where paddle_id = $1`, [id]);
  await sql(`update paddles set status = 'unregistered' where id = $1`, [id]);
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail)
     values ($1, $2, $3)`,
    [id, "registration_aborted", "Rolled back — verification email not sent"],
  );
}

export async function markRegistrationEmailVerified(
  paddleId: string,
): Promise<boolean> {
  const id = paddleId.toUpperCase();
  const reg = await getRegistration(id);
  if (!reg) return false;
  const nextFlags = (reg.flags || []).filter((f) => f !== "pending_verification");
  const nextStatus = nextFlags.length > 0 ? "flagged" : "registered";
  await sql(
    `update registrations
     set email_verified_at = coalesce(email_verified_at, now()),
         flags = $2
     where paddle_id = $1`,
    [id, nextFlags],
  );
  await sql(`update paddles set status = $1 where id = $2`, [nextStatus, id]);
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail)
     values ($1, $2, $3)`,
    [
      id,
      "warranty_activated",
      nextFlags.length
        ? `Activated with flags: ${nextFlags.join(", ")}`
        : "Warranty activated",
    ],
  );
  return true;
}

/** Link a logged-in customer to a legacy pending registration and activate. */
export async function activatePendingForCustomer(opts: {
  paddleId: string;
  customerUserId: number;
  customerEmail: string;
}): Promise<boolean> {
  const id = opts.paddleId.toUpperCase();
  const paddle = await getPaddle(id);
  const reg = await getRegistration(id);
  if (!paddle || !reg) return false;
  if (reg.email_verified_at && paddle.status !== "pending") return true;
  if (
    reg.customer_email.trim().toLowerCase() !==
    opts.customerEmail.trim().toLowerCase()
  ) {
    return false;
  }
  await sql(
    `update registrations
     set customer_user_id = coalesce(customer_user_id, $2)
     where paddle_id = $1`,
    [id, opts.customerUserId],
  );
  return markRegistrationEmailVerified(id);
}

export async function searchPaddles(q: string): Promise<
  Array<Paddle & { customer_email?: string | null; customer_name?: string | null }>
> {
  const term = q.trim().toUpperCase();
  if (!term) return [];
  return sql(
    `select p.*, r.customer_email, r.customer_name
     from paddles p
     left join registrations r on r.paddle_id = p.id
     where p.id = $1
        or upper(coalesce(r.customer_email, '')) = $2
        or upper(coalesce(r.customer_name, '')) like $3
     order by p.created_at desc
     limit 50`,
    [term, term.toLowerCase(), `%${term}%`],
  );
}

export async function listFlaggedPaddles(): Promise<
  Array<{
    id: string;
    status: string;
    flags: string[] | null;
    customer_email: string | null;
    created_at: string | Date;
  }>
> {
  return sql(
    `select p.id, p.status, r.flags, r.customer_email, p.created_at
     from paddles p
     left join registrations r on r.paddle_id = p.id
     where p.status = 'flagged'
     order by p.created_at desc
     limit 100`,
  );
}

export async function revokePaddle(
  paddleId: string,
  staffEmail: string,
  reason: string,
): Promise<void> {
  await sql(`update paddles set status = 'revoked' where id = $1`, [
    paddleId.toUpperCase(),
  ]);
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail, staff_email)
     values ($1, $2, $3, $4)`,
    [paddleId.toUpperCase(), "revoked", reason, staffEmail],
  );
}

export async function clearPaddleFlag(
  paddleId: string,
  staffEmail: string,
): Promise<void> {
  const reg = await getRegistration(paddleId);
  const status = !reg
    ? "unregistered"
    : reg.email_verified_at
      ? (reg.flags || []).length > 0
        ? "flagged"
        : "registered"
      : "pending";
  await sql(`update paddles set status = $1 where id = $2`, [
    status,
    paddleId.toUpperCase(),
  ]);
  if (reg) {
    await sql(`update registrations set flags = '{}' where paddle_id = $1`, [
      paddleId.toUpperCase(),
    ]);
  }
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail, staff_email)
     values ($1, $2, $3, $4)`,
    [paddleId.toUpperCase(), "flag_cleared", "Cleared by staff", staffEmail],
  );
}

export async function getPaddleEvents(paddleId: string) {
  return sql(
    `select * from paddle_events where paddle_id = $1 order by created_at desc limit 50`,
    [paddleId.toUpperCase()],
  );
}

export async function factoryCsvRows(batchId?: string): Promise<
  Array<{ id: string; url: string }>
> {
  const rows = batchId
    ? await sql<{ id: string }>(
        `select id from paddles where batch_id = $1 order by id`,
        [batchId],
      )
    : await sql<{ id: string }>(`select id from paddles order by id`);
  return rows.map((r) => ({
    id: r.id,
    url: `${PUBLIC_WARRANTY_BASE}/${r.id}`,
  }));
}

export async function batchStats() {
  return sqlOne<{
    batch_id: string;
    label: string;
    size: number;
    paddle_count: number;
    registered: number;
    flagged: number;
    revoked: number;
  }>(
    `select b.id as batch_id, b.label, b.size,
            count(p.id)::int as paddle_count,
            count(*) filter (where p.status = 'registered')::int as registered,
            count(*) filter (where p.status = 'flagged')::int as flagged,
            count(*) filter (where p.status = 'revoked')::int as revoked
     from paddle_batches b
     left join paddles p on p.batch_id = b.id
     group by b.id, b.label, b.size
     order by b.created_at
     limit 1`,
  );
}

/** One claim lifetime per paddle / registration. */
const MAX_CLAIMS_PER_PADDLE = 1;
const MAX_CLAIM_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_CLAIM_PHOTO_BYTES_PER_PADDLE = 4 * 1024 * 1024;
const MAX_CLAIM_PHOTO_BYTES_GLOBAL = 100 * 1024 * 1024;

export async function getClaimForPaddle(
  paddleId: string,
): Promise<Claim | null> {
  return sqlOne<Claim>(
    `select id, paddle_id, customer_name, customer_email, description,
            photo_filename, photo_mime, status, staff_notes, created_at, updated_at
     from claims
     where paddle_id = $1
     order by created_at asc
     limit 1`,
    [paddleId.toUpperCase()],
  );
}

export async function createClaim(input: {
  paddleId: string;
  customerName: string;
  customerEmail: string;
  description: string;
  photoFilename?: string;
  photoMime?: string;
  photoData?: Buffer;
}): Promise<{ ok: true; claim: Claim } | { ok: false; error: string }> {
  const paddleId = input.paddleId.toUpperCase();
  const paddle = await getPaddle(paddleId);
  if (!paddle) return { ok: false, error: "Paddle not found." };
  if (paddle.replaces_paddle_id) {
    return {
      ok: false,
      error:
        "Claims stay with the original paddle. This replacement inherits that coverage.",
    };
  }
  const reg = await getRegistration(paddleId);
  if (!reg) {
    return {
      ok: false,
      error: "Only registered paddles can submit warranty claims.",
    };
  }
  if (!reg.email_verified_at || paddle.status === "pending") {
    return {
      ok: false,
      error:
        "Activate this warranty with your Vetra account before submitting a claim.",
    };
  }
  if (paddle.status === "revoked") {
    return { ok: false, error: "This paddle’s warranty has been revoked." };
  }

  const claimCount = await sqlOne<{ n: number }>(
    "select count(*)::int as n from claims where paddle_id = $1",
    [paddleId],
  );
  if (Number(claimCount?.n ?? 0) >= MAX_CLAIMS_PER_PADDLE) {
    return {
      ok: false,
      error:
        "A claim has already been submitted for this paddle. We'll be in contact soon.",
    };
  }

  if (input.photoData && input.photoData.length > MAX_CLAIM_PHOTO_BYTES) {
    return { ok: false, error: "Claim photo must be under 2MB." };
  }

  if (input.photoData) {
    const used = await sqlOne<{ bytes: string | number }>(
      `select coalesce(sum(octet_length(photo_data)), 0) as bytes
       from claims where paddle_id = $1`,
      [paddleId],
    );
    const usedBytes = Number(used?.bytes ?? 0);
    if (usedBytes + input.photoData.length > MAX_CLAIM_PHOTO_BYTES_PER_PADDLE) {
      return {
        ok: false,
        error: "Claim photo storage quota exceeded for this paddle.",
      };
    }
    const globalUsed = await sqlOne<{ bytes: string | number }>(
      `select coalesce(sum(octet_length(photo_data)), 0) as bytes from claims`,
    );
    if (
      Number(globalUsed?.bytes ?? 0) + input.photoData.length >
      MAX_CLAIM_PHOTO_BYTES_GLOBAL
    ) {
      return {
        ok: false,
        error: "Claim photo storage quota exceeded. Try again later.",
      };
    }
  }

  const rows = await sql<{ id: number }>(
    `insert into claims (
       paddle_id, customer_name, customer_email, description,
       photo_filename, photo_mime, photo_data
     ) values ($1,$2,$3,$4,$5,$6,$7)
     returning id`,
    [
      paddleId,
      input.customerName.trim(),
      input.customerEmail.trim().toLowerCase(),
      input.description.trim(),
      input.photoFilename ?? null,
      input.photoMime ?? null,
      input.photoData ? Uint8Array.from(input.photoData) : null,
    ],
  );
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail)
     values ($1, $2, $3)`,
    [paddleId, "claim_submitted", `Claim #${rows[0].id}`],
  );
  const claim = await sqlOne<Claim>("select * from claims where id = $1", [
    rows[0].id,
  ]);
  return { ok: true, claim: claim! };
}

export async function listClaims(status?: string): Promise<Claim[]> {
  if (status) {
    return sql<Claim>(
      `select * from claims where status = $1 order by created_at desc limit 100`,
      [status],
    );
  }
  return sql<Claim>(
    `select * from claims order by created_at desc limit 100`,
  );
}

export async function updateClaimStatus(
  id: number,
  status: string,
  staffEmail: string,
  notes?: string,
): Promise<void> {
  await sql(
    `update claims set status = $1, staff_notes = coalesce($2, staff_notes), updated_at = now()
     where id = $3`,
    [status, notes ?? null, id],
  );
  const claim = await sqlOne<Claim>("select paddle_id from claims where id = $1", [
    id,
  ]);
  if (claim) {
    await sql(
      `insert into paddle_events (paddle_id, event_type, detail, staff_email)
       values ($1, $2, $3, $4)`,
      [claim.paddle_id, "claim_updated", `Claim #${id} → ${status}`, staffEmail],
    );
  }
}

export async function getReceipt(paddleId: string) {
  return sqlOne<{
    receipt_filename: string;
    receipt_mime: string;
    receipt_data: Buffer | Uint8Array;
  }>(
    `select receipt_filename, receipt_mime, receipt_data from registrations where paddle_id = $1`,
    [paddleId.toUpperCase()],
  );
}
