import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { sql, sqlOne } from "./db";
import { isEmailConfigured, sendPlainEmail } from "./mail";

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

function emailsEqual(a: string, b: string): boolean {
  const left = Buffer.from(a.trim().toLowerCase());
  const right = Buffer.from(b.trim().toLowerCase());
  if (left.length !== right.length) {
    const pad = Buffer.alloc(Math.max(left.length, right.length));
    try {
      timingSafeEqual(left.length >= right.length ? left : pad, pad);
    } catch {
      /* ignore */
    }
    return false;
  }
  return timingSafeEqual(left, right);
}

export type IssueCodeResult =
  | { ok: true }
  | { ok: false; error: string; emailDown?: boolean };

/**
 * Issue a one-time ownership code.
 * Plaintext is emailed only — never part of the return value or HTTP body.
 * Hash is stored only after the email provider accepts the send.
 */
export async function issueOwnershipCode(opts: {
  paddleId: string;
  email: string;
  purpose: "claim" | "email_verify";
  registeredEmail: string;
}): Promise<IssueCodeResult> {
  const paddleId = opts.paddleId.toUpperCase();
  if (!emailsEqual(opts.email, opts.registeredEmail)) {
    return {
      ok: false,
      error:
        "If that email owns this paddle’s registration, a code was sent. Otherwise check the address and try again.",
    };
  }

  if (!isEmailConfigured()) {
    return {
      ok: false,
      emailDown: true,
      error:
        "Email delivery is not configured (RESEND_API_KEY / EMAIL_FROM). Verification codes cannot be sent.",
    };
  }

  const code = String(randomInt(100000, 1000000));
  const subject =
    opts.purpose === "claim"
      ? "Your Vetra warranty claim code"
      : "Verify your Vetra warranty email";
  const text =
    opts.purpose === "claim"
      ? `Your Vetra claim verification code is ${code}. It expires in 15 minutes.`
      : `Your Vetra email verification code is ${code}. It expires in 15 minutes.`;

  const mailed = await sendPlainEmail({
    to: opts.registeredEmail.trim().toLowerCase(),
    subject,
    text,
  });

  if (!mailed.sent) {
    return {
      ok: false,
      emailDown: true,
      error:
        "Could not send the verification email. Try again later or contact Vetra staff.",
    };
  }

  const codeHash = hashCode(code);
  const expires = new Date(Date.now() + 15 * 60 * 1000);
  await sql(
    `insert into ownership_codes (paddle_id, purpose, code_hash, email, expires_at)
     values ($1, $2, $3, $4, $5)`,
    [
      paddleId,
      opts.purpose,
      codeHash,
      opts.registeredEmail.trim().toLowerCase(),
      expires.toISOString(),
    ],
  );

  return { ok: true };
}

export async function consumeOwnershipCode(opts: {
  paddleId: string;
  email: string;
  purpose: "claim" | "email_verify";
  code: string;
}): Promise<boolean> {
  const paddleId = opts.paddleId.toUpperCase();
  const email = opts.email.trim().toLowerCase();
  const codeHash = hashCode(opts.code.trim());
  const row = await sqlOne<{ id: number }>(
    `select id from ownership_codes
     where paddle_id = $1
       and purpose = $2
       and email = $3
       and code_hash = $4
       and consumed_at is null
       and expires_at > now()
     order by created_at desc
     limit 1`,
    [paddleId, opts.purpose, email, codeHash],
  );
  if (!row) return false;
  await sql(`update ownership_codes set consumed_at = now() where id = $1`, [
    row.id,
  ]);
  return true;
}

export { emailsEqual };
