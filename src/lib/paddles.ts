import { sql, sqlOne } from "./db";
import type { Claim, Paddle, Registration, Retailer } from "./types";
import { PUBLIC_WARRANTY_BASE } from "./types";
import {
  computeRegistrationFlags,
  isWarrantyActive,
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
  customerPhone: string;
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
    await recordRegistrationAttempt({
      paddleId,
      country: input.country,
      retailerName: retailer.name,
      purchaseDate: input.purchaseDate,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      reason: "unauthorized_retailer",
      receiptFilename: input.receiptFilename,
      receiptMime: input.receiptMime,
      receiptData: input.receiptData,
    });
    await sql(
      `insert into paddle_events (paddle_id, event_type, detail)
       values ($1, $2, $3)`,
      [
        paddleId,
        "registration_blocked",
        `Unauthorized retailer: ${retailer.name} · ${input.customerName} <${input.customerEmail}>`,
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
        "This retailer is not on Vetra's authorized list, and registration has been blocked. Our team has been notified and will be in contact with you.",
      blocked: true,
      flags,
    };
  }

  if (existing) {
    await recordRegistrationAttempt({
      paddleId,
      country: input.country,
      retailerName: retailer.name,
      purchaseDate: input.purchaseDate,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      reason: "duplicate_registration_attempt",
      receiptFilename: input.receiptFilename,
      receiptMime: input.receiptMime,
      receiptData: input.receiptData,
    });
    await sql(
      `insert into paddle_events (paddle_id, event_type, detail)
       values ($1, $2, $3)`,
      [
        paddleId,
        "duplicate_registration_attempt",
        `${input.customerName} <${input.customerEmail}>`,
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

  // Ownership gate: only allow registration when the paddle has been
  // pre-authorized for the signed-in customer email.
  // This prevents arbitrary users from registering any unregistered paddle
  // just by knowing / scanning its ID.
  const normalizedCustomerEmail = input.customerEmail.trim().toLowerCase();
  const ownership = await sqlOne<{ id: number }>(
    `select id from ownership_codes
     where paddle_id = $1
       and purpose = 'email_verify'
       and email = $2
       and consumed_at is null
       and expires_at > now()
     order by created_at desc
     limit 1`,
    [paddleId, normalizedCustomerEmail],
  );

  if (!ownership) {
    await recordRegistrationAttempt({
      paddleId,
      country: input.country,
      retailerName: retailer.name,
      purchaseDate: input.purchaseDate,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      reason: "missing_ownership_verification",
      receiptFilename: input.receiptFilename,
      receiptMime: input.receiptMime,
      receiptData: input.receiptData,
    });
    await sql(
      `insert into paddle_events (paddle_id, event_type, detail)
       values ($1, $2, $3)`,
      [
        paddleId,
        "registration_blocked",
        `Registration blocked — ownership verification missing · ${input.customerName} <${input.customerEmail}>`,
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
        "Registration is blocked. If this paddle is yours, contact Vetra support.",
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
      normalizedCustomerEmail,
      input.customerPhone.trim(),
      input.customerUserId,
      input.receiptFilename,
      input.receiptMime,
      Uint8Array.from(input.receiptData),
      window.starts,
      window.ends,
      softFlags,
    ],
  );

  // Consume the pre-authorization so the same paddle/email pair can't register
  // again.
  await sql(
    `update ownership_codes
     set consumed_at = now()
     where paddle_id = $1
       and purpose = 'email_verify'
       and email = $2
       and consumed_at is null`,
    [paddleId, normalizedCustomerEmail],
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

/**
 * Undo a *pending* registration when verification email could not be sent.
 * Hard guard: only deletes if the row still has `pending_verification`.
 * Completed customer warranties are never removed here (staff revoke does not
 * delete registration rows either).
 */
export async function abortPendingRegistration(paddleId: string): Promise<void> {
  const id = paddleId.toUpperCase();
  const reg = await getRegistration(id);
  if (!reg) return;
  const flags = reg.flags || [];
  if (!flags.includes("pending_verification")) {
    return;
  }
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

/** Link a verified logged-in customer to a legacy pending registration and activate. */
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
  // Require the customer account email itself to be verified.
  const account = await sqlOne<{ email_verified_at: string | Date | null }>(
    `select email_verified_at from customer_users where id = $1`,
    [opts.customerUserId],
  );
  if (!account?.email_verified_at) return false;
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
    customer_name: string | null;
    customer_email: string | null;
    customer_phone: string | null;
    attempt_reason: string | null;
    submitted_at: string | Date | null;
    created_at: string | Date;
  }>
> {
  return sql(
    `select p.id,
            p.status,
            r.flags,
            coalesce(r.customer_name, a.customer_name) as customer_name,
            coalesce(r.customer_email, a.customer_email) as customer_email,
            coalesce(r.customer_phone, a.customer_phone) as customer_phone,
            a.reason as attempt_reason,
            coalesce(a.created_at, r.created_at) as submitted_at,
            p.created_at
     from paddles p
     left join registrations r on r.paddle_id = p.id
     left join lateral (
       select customer_name, customer_email, customer_phone, reason, created_at
       from registration_attempts
       where paddle_id = p.id
       order by created_at desc
       limit 1
     ) a on true
     where p.status = 'flagged'
     order by coalesce(a.created_at, r.created_at, p.created_at) desc
     limit 100`,
  );
}

export type RegistrationAttemptRow = {
  id: number;
  paddle_id: string;
  country: string | null;
  retailer_name: string | null;
  purchase_date: string | Date | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  reason: string;
  receipt_filename: string | null;
  created_at: string | Date;
};

async function recordRegistrationAttempt(opts: {
  paddleId: string;
  country: string;
  retailerName: string;
  purchaseDate: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  reason: string;
  receiptFilename: string;
  receiptMime: string;
  receiptData: Buffer;
}): Promise<void> {
  await sql(
    `insert into registration_attempts
       (paddle_id, country, retailer_name, purchase_date,
        customer_name, customer_email, customer_phone, reason,
        receipt_filename, receipt_mime, receipt_data)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      opts.paddleId,
      opts.country,
      opts.retailerName,
      opts.purchaseDate,
      opts.customerName,
      opts.customerEmail,
      opts.customerPhone.trim() || null,
      opts.reason,
      opts.receiptFilename,
      opts.receiptMime,
      Uint8Array.from(opts.receiptData),
    ],
  );
}

export async function listRegistrationAttempts(
  paddleId: string,
): Promise<RegistrationAttemptRow[]> {
  return sql<RegistrationAttemptRow>(
    `select id, paddle_id, country, retailer_name, purchase_date,
            customer_name, customer_email, customer_phone, reason,
            receipt_filename, created_at
     from registration_attempts
     where paddle_id = $1
     order by created_at desc
     limit 50`,
    [paddleId.toUpperCase()],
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

/**
 * Clear soft flags on an existing registration and set paddle to registered
 * (or pending if email not verified yet). Does not create a registration from
 * a blocked attempt — use `staffResolveFlagged` for that.
 */
export async function clearPaddleFlag(
  paddleId: string,
  staffEmail: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const id = paddleId.toUpperCase();
  const reg = await getRegistration(id);
  if (!reg) {
    return {
      ok: false,
      error:
        "No registration on file. Edit the attempt details and use Approve & register.",
    };
  }
  await sql(`update registrations set flags = '{}' where paddle_id = $1`, [id]);
  const status = reg.email_verified_at ? "registered" : "pending";
  await sql(`update paddles set status = $1 where id = $2`, [status, id]);
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail, staff_email)
     values ($1, $2, $3, $4)`,
    [id, "flag_cleared", "Cleared by staff", staffEmail],
  );
  return { ok: true };
}

export type StaffResolveFlaggedInput = {
  paddleId: string;
  staffEmail: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  purchaseDate: string;
  retailerId: number;
  country?: string;
};

/**
 * Staff approve a flagged paddle: update or create the registration with the
 * edited fields, clear flags, set status to registered. For attempt-only
 * (unauthorized) cases, copies receipt from the latest attempt.
 */
export async function staffResolveFlagged(
  input: StaffResolveFlaggedInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const id = input.paddleId.toUpperCase();
  const paddle = await getPaddle(id);
  if (!paddle) return { ok: false, error: "Paddle not found." };
  if (paddle.status === "revoked") {
    return { ok: false, error: "Revoked paddles cannot be registered." };
  }

  const name = input.customerName.trim();
  const email = input.customerEmail.trim().toLowerCase();
  const phone = input.customerPhone.trim();
  if (!name || !email || !email.includes("@") || !phone) {
    return {
      ok: false,
      error: "Customer name, email, and phone are required.",
    };
  }

  const retailer = await getRetailer(input.retailerId);
  if (!retailer) return { ok: false, error: "Retailer not found." };
  if (!retailer.authorized) {
    return {
      ok: false,
      error: "Pick an authorized retailer before approving.",
    };
  }

  const country = (input.country || retailer.country || "MY").trim();
  if (retailer.country !== country) {
    return {
      ok: false,
      error: "Selected retailer does not match the purchase country.",
    };
  }

  const purchaseDate =
    typeof input.purchaseDate === "string"
      ? input.purchaseDate.slice(0, 10)
      : String(input.purchaseDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate)) {
    return { ok: false, error: "Purchase date must be yyyy-mm-dd." };
  }

  const window = warrantyWindow(purchaseDate);
  const existing = await getRegistration(id);
  const customerUser = await sqlOne<{ id: number }>(
    `select id from customer_users
     where lower(email) = $1 and email_verified_at is not null`,
    [email],
  );

  if (existing) {
    await sql(
      `update registrations
       set country = $2,
           retailer_id = $3,
           purchase_date = $4,
           customer_name = $5,
           customer_email = $6,
           customer_phone = $7,
           customer_user_id = coalesce($8, customer_user_id),
           warranty_starts_at = $9,
           warranty_ends_at = $10,
           flags = '{}',
           email_verified_at = coalesce(email_verified_at, now())
       where paddle_id = $1`,
      [
        id,
        country,
        input.retailerId,
        purchaseDate,
        name,
        email,
        phone,
        customerUser?.id ?? null,
        window.starts,
        window.ends,
      ],
    );
  } else {
    const attempt = await sqlOne<{
      id: number;
      receipt_filename: string | null;
      receipt_mime: string | null;
      receipt_data: Buffer | Uint8Array | null;
    }>(
      `select id, receipt_filename, receipt_mime, receipt_data
       from registration_attempts
       where paddle_id = $1
       order by created_at desc
       limit 1`,
      [id],
    );
    if (!attempt?.receipt_data) {
      return {
        ok: false,
        error:
          "No blocked attempt receipt on file. Customer must re-submit, or a registration must already exist.",
      };
    }
    await sql(
      `insert into registrations (
         paddle_id, country, retailer_id, purchase_date,
         customer_name, customer_email, customer_phone, customer_user_id,
         receipt_filename, receipt_mime, receipt_data,
         warranty_starts_at, warranty_ends_at, flags, email_verified_at
       ) values (
         $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'{}',now()
       )`,
      [
        id,
        country,
        input.retailerId,
        purchaseDate,
        name,
        email,
        phone,
        customerUser?.id ?? null,
        attempt.receipt_filename || "receipt",
        attempt.receipt_mime || "image/jpeg",
        Uint8Array.from(attempt.receipt_data),
        window.starts,
        window.ends,
      ],
    );
  }

  await sql(`update paddles set status = 'registered' where id = $1`, [id]);
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail, staff_email)
     values ($1, $2, $3, $4)`,
    [
      id,
      existing ? "flag_cleared" : "staff_approved_registration",
      existing
        ? "Flag cleared / registration updated by staff"
        : `Staff approved registration for ${name} <${email}>`,
      input.staffEmail,
    ],
  );
  return { ok: true };
}

export async function getPaddleEvents(paddleId: string) {
  return sql(
    `select * from paddle_events where paddle_id = $1 order by created_at desc limit 50`,
    [paddleId.toUpperCase()],
  );
}

export async function factoryCsvRows(batchId?: string): Promise<
  Array<{
    id: string;
    product: string;
    colour: string;
    core: string;
    url: string;
  }>
> {
  // Factory export is the Nebula NFC set (NB- only). Legacy VP demos stay resolvable but are not programmed chips.
  const rows = batchId
    ? await sql<{
        id: string;
        product: string | null;
        colour: string | null;
        core: string | null;
      }>(
        // Grey (NB-1…) then Blue (NB-2…), sorted by paddle_id within colour —
        // matches Lauren’s supplier CSV layout.
        `select id, product, colour, core from paddles
         where batch_id = $1 and id like 'NB-%'
         order by id`,
        [batchId],
      )
    : await sql<{
        id: string;
        product: string | null;
        colour: string | null;
        core: string | null;
      }>(
        `select id, product, colour, core from paddles
         where id like 'NB-%'
         order by id`,
      );
  return rows.map((r) => ({
    id: r.id,
    product: r.product || "Project Nebula",
    colour: r.colour || "",
    core: r.core || "",
    url: `${PUBLIC_WARRANTY_BASE}/${r.id}`,
  }));
}

export async function batchStats() {
  return sqlOne<{
    batch_id: string;
    label: string;
    size: number;
    paddle_count: number;
    /** Clean registered status only. */
    registered: number;
    /** Paddles with an activated warranty (registered or flagged). */
    warranty_registered: number;
    /** Distinct verified owner emails across all batches. */
    registered_customers: number;
    flagged: number;
    revoked: number;
  }>(
    `select b.id as batch_id, b.label, b.size,
            count(p.id) filter (where p.id like 'NB-%')::int as paddle_count,
            count(*) filter (where p.status = 'registered')::int as registered,
            count(*) filter (
              where p.status in ('registered', 'flagged')
            )::int as warranty_registered,
            (
              select count(distinct lower(r.customer_email))::int
              from registrations r
              where r.email_verified_at is not null
                and lower(r.customer_email) not like '%@vetra.test'
            ) as registered_customers,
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
  if (!isWarrantyActive(reg.warranty_ends_at, paddle.status)) {
    return {
      ok: false,
      error: "This paddle’s warranty coverage has ended.",
    };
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

export type ClaimListRow = Claim & {
  replacement_paddle_id: string | null;
};

export async function listClaims(status?: string): Promise<ClaimListRow[]> {
  if (status) {
    return sql<ClaimListRow>(
      `select c.*, rp.id as replacement_paddle_id
       from claims c
       left join paddles rp on rp.replaces_paddle_id = c.paddle_id
       where c.status = $1
       order by c.created_at desc
       limit 100`,
      [status],
    );
  }
  return sql<ClaimListRow>(
    `select c.*, rp.id as replacement_paddle_id
     from claims c
     left join paddles rp on rp.replaces_paddle_id = c.paddle_id
     order by c.created_at desc
     limit 100`,
  );
}

export type RegistrationListRow = {
  paddle_id: string;
  paddle_status: string;
  batch_id: string;
  batch_label: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  purchase_date: string | Date;
  registered_at: string | Date;
  warranty_starts_at: string | Date;
  warranty_ends_at: string | Date;
  flags: string[] | null;
};

/** Recent warranty registrations across factory + QA batches. */
export async function listRegistrations(
  limit = 100,
): Promise<RegistrationListRow[]> {
  return sql<RegistrationListRow>(
    `select r.paddle_id,
            p.status as paddle_status,
            p.batch_id,
            b.label as batch_label,
            r.customer_name,
            r.customer_email,
            r.customer_phone,
            r.purchase_date,
            r.created_at as registered_at,
            r.warranty_starts_at,
            r.warranty_ends_at,
            r.flags
     from registrations r
     join paddles p on p.id = r.paddle_id
     left join paddle_batches b on b.id = p.batch_id
     order by r.created_at desc
     limit $1`,
    [limit],
  );
}

export async function getClaimById(id: number): Promise<Claim | null> {
  return sqlOne<Claim>("select * from claims where id = $1", [id]);
}

export async function getReplacementForOriginal(
  originalPaddleId: string,
): Promise<Paddle | null> {
  return sqlOne<Paddle>(
    `select * from paddles where replaces_paddle_id = $1 order by created_at asc limit 1`,
    [originalPaddleId.toUpperCase()],
  );
}

/**
 * Link an unregistered factory NFC ID as the warranty replacement for an
 * approved claim’s original paddle. The replacement inherits original coverage.
 */
export async function linkReplacementPaddle(opts: {
  claimId: number;
  replacementPaddleId: string;
  staffEmail: string;
}): Promise<{ ok: true; replacementId: string } | { ok: false; error: string }> {
  const claim = await getClaimById(opts.claimId);
  if (!claim) return { ok: false, error: "Claim not found." };
  if (claim.status !== "approved") {
    return {
      ok: false,
      error: "Approve the claim before linking a replacement paddle.",
    };
  }

  const originalId = claim.paddle_id.toUpperCase();
  const original = await getPaddle(originalId);
  if (!original) return { ok: false, error: "Original paddle not found." };
  if (original.replaces_paddle_id) {
    return {
      ok: false,
      error: "This paddle is already a replacement. Link against the original.",
    };
  }
  if (original.status === "revoked") {
    return {
      ok: false,
      error: "Cannot link a replacement to a revoked paddle.",
    };
  }

  const existing = await getReplacementForOriginal(originalId);
  if (existing) {
    return {
      ok: false,
      error: `A replacement is already linked (${existing.id}).`,
    };
  }

  const replacementId = opts.replacementPaddleId.trim().toUpperCase();
  if (!replacementId) {
    return { ok: false, error: "Enter a replacement paddle ID." };
  }
  if (replacementId === originalId) {
    return {
      ok: false,
      error: "Replacement ID must be different from the original paddle.",
    };
  }

  const replacement = await getPaddle(replacementId);
  if (!replacement) {
    return {
      ok: false,
      error: "That paddle ID is not in the factory registry.",
    };
  }
  if (replacement.replaces_paddle_id) {
    return {
      ok: false,
      error: `That paddle is already a replacement for ${replacement.replaces_paddle_id}.`,
    };
  }
  if (replacement.status === "revoked") {
    return { ok: false, error: "That paddle has been revoked." };
  }
  if (replacement.status !== "unregistered") {
    return {
      ok: false,
      error:
        "Replacement must be an unregistered factory ID (not already registered).",
    };
  }

  const replacementReg = await getRegistration(replacementId);
  if (replacementReg) {
    return {
      ok: false,
      error: "Replacement paddle already has a registration on file.",
    };
  }

  await sql(
    `update paddles
     set replaces_paddle_id = $1, status = 'registered'
     where id = $2`,
    [originalId, replacementId],
  );
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail, staff_email)
     values ($1, $2, $3, $4)`,
    [
      originalId,
      "replacement_linked",
      `Replacement ${replacementId} linked for claim #${opts.claimId}`,
      opts.staffEmail,
    ],
  );
  await sql(
    `insert into paddle_events (paddle_id, event_type, detail, staff_email)
     values ($1, $2, $3, $4)`,
    [
      replacementId,
      "replacement_linked",
      `Linked as replacement for ${originalId} (claim #${opts.claimId})`,
      opts.staffEmail,
    ],
  );
  await sql(
    `update claims
     set staff_notes = case
           when staff_notes is null or btrim(staff_notes) = '' then $1
           else staff_notes || ' · ' || $1
         end,
         updated_at = now()
     where id = $2`,
    [`Replacement linked: ${replacementId}`, opts.claimId],
  );

  return { ok: true, replacementId };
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

export async function getRegistrationAttemptReceipt(attemptId: number) {
  return sqlOne<{
    receipt_filename: string | null;
    receipt_mime: string | null;
    receipt_data: Buffer | Uint8Array | null;
  }>(
    `select receipt_filename, receipt_mime, receipt_data
     from registration_attempts
     where id = $1`,
    [attemptId],
  );
}
