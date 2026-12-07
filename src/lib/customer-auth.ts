import { cookies } from "next/headers";
import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { hashPassword, verifyPasswordOrDummy } from "./auth-hash";
import { validateCustomerPassword } from "./customer-password";
import { isEmailConfigured, sendPlainEmail } from "./mail";
import { checkRateLimit, clientIp } from "./rate-limit";
import { sql, sqlOne } from "./db";

export {
  CUSTOMER_PASSWORD_CRITERIA,
  formatCustomerPasswordError,
  validateCustomerPassword,
} from "./customer-password";

/** v2 bumps invalidate older Try Live / preview sessions without wiping data. */
const COOKIE = "vetra_customer_session_v2";
const SESSION_DAYS = 30;
const CODE_TTL_MS = 15 * 60 * 1000;

type GlobalAuth = {
  __vetraEphemeralCustomerSecret?: string;
};

export type CustomerSession = {
  id: number;
  email: string;
  name: string;
  exp: number;
};

export type CustomerPublic = {
  id: number;
  email: string;
  name: string;
  emailVerified: boolean;
};

type LockState = { fails: number; lockedUntil: number };
const loginLocks = new Map<string, LockState>();

function isHostedRuntime(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    Boolean(process.env.DATABASE_URL?.trim())
  );
}

function sessionSecret(): string {
  const fromEnv =
    process.env.CUSTOMER_SESSION_SECRET?.trim() ||
    process.env.STAFF_SESSION_SECRET?.trim();
  if (fromEnv) return `customer:${fromEnv}`;
  if (isHostedRuntime()) {
    throw new Error(
      "CUSTOMER_SESSION_SECRET or STAFF_SESSION_SECRET must be set in hosted/production",
    );
  }
  const g = globalThis as unknown as GlobalAuth;
  if (!g.__vetraEphemeralCustomerSecret) {
    g.__vetraEphemeralCustomerSecret = randomBytes(32).toString("hex");
  }
  return g.__vetraEphemeralCustomerSecret;
}

function sign(payload: CustomerSession): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", sessionSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

function verify(token: string): CustomerSession | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  let expected: string;
  try {
    expected = createHmac("sha256", sessionSecret())
      .update(body)
      .digest("base64url");
  } catch {
    return null;
  }
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as CustomerSession;
    if (!payload.exp || !payload.id || !payload.email) return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

async function setSessionCookie(session: CustomerSession): Promise<void> {
  const token = sign(session);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
  jar.delete("vetra_customer_session");
}

function toPublic(row: {
  id: number;
  email: string;
  name: string;
  email_verified_at: string | Date | null;
}): CustomerPublic {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    emailVerified: Boolean(row.email_verified_at),
  };
}

/**
 * Send a one-time email verification code.
 * Plaintext is emailed only — never returned to the caller or HTTP body.
 * Local/dev without Resend auto-verifies so Try Live still works.
 */
export async function issueCustomerEmailCode(opts: {
  customerUserId: number;
  email: string;
  req?: { headers: Headers };
}): Promise<
  | { ok: true; autoVerified?: boolean }
  | { ok: false; error: string; emailDown?: boolean }
> {
  const email = opts.email.trim().toLowerCase();
  const emailLimit = checkRateLimit({
    key: `customer-verify-send:email:${email}`,
    limit: 8,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.ok) {
    return { ok: false, error: "Too many verification emails. Try again later." };
  }
  const ip = opts.req ? clientIp(opts.req) : null;
  if (ip) {
    const limit = checkRateLimit({
      key: `customer-verify-send:ip:${ip}`,
      limit: 12,
      windowMs: 60 * 60 * 1000,
    });
    if (!limit.ok) {
      return {
        ok: false,
        error: "Too many verification emails. Try again later.",
      };
    }
  }

  // Local demo without Resend: mark verified immediately (never in hosted).
  if (!isEmailConfigured() && !isHostedRuntime()) {
    await sql(
      `update customer_users
       set email_verified_at = coalesce(email_verified_at, now())
       where id = $1`,
      [opts.customerUserId],
    );
    return { ok: true, autoVerified: true };
  }

  if (!isEmailConfigured()) {
    return {
      ok: false,
      emailDown: true,
      error:
        "Email delivery is not configured. Verification codes cannot be sent.",
    };
  }

  const code = String(randomInt(100000, 1000000));
  const mailed = await sendPlainEmail({
    to: email,
    subject: "Verify your Vetra account email",
    text: `Your Vetra email verification code is ${code}. It expires in 15 minutes.`,
  });
  if (!mailed.sent) {
    return {
      ok: false,
      emailDown: true,
      error:
        "Could not send the verification email. Try again later or contact Vetra staff.",
    };
  }

  const expires = new Date(Date.now() + CODE_TTL_MS);
  await sql(
    `insert into customer_email_codes (customer_user_id, code_hash, expires_at)
     values ($1, $2, $3)`,
    [opts.customerUserId, hashCode(code), expires.toISOString()],
  );
  return { ok: true };
}

export async function verifyCustomerEmailCode(opts: {
  email: string;
  code: string;
  req?: { headers: Headers };
}): Promise<
  | { ok: true; customer: CustomerPublic }
  | { ok: false; error: string }
> {
  const email = opts.email.trim().toLowerCase();
  // Always rate-limit by email (subject), never a shared IP/"unknown" bucket.
  const emailLimit = checkRateLimit({
    key: `customer-verify-check:email:${email || "empty"}`,
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.ok) {
    return { ok: false, error: "Too many verification attempts. Try again later." };
  }
  const ip = opts.req ? clientIp(opts.req) : null;
  if (ip) {
    const ipLimit = checkRateLimit({
      key: `customer-verify-check:ip:${ip}`,
      limit: 40,
      windowMs: 60 * 60 * 1000,
    });
    if (!ipLimit.ok) {
      return {
        ok: false,
        error: "Too many verification attempts. Try again later.",
      };
    }
  }

  const user = await sqlOne<{
    id: number;
    email: string;
    name: string;
    email_verified_at: string | Date | null;
  }>(
    `select id, email, name, email_verified_at
     from customer_users where email = $1`,
    [email],
  );
  if (!user) {
    return { ok: false, error: "Invalid verification code." };
  }

  const codeHash = hashCode(opts.code.trim());
  const row = await sqlOne<{ id: number }>(
    `select id from customer_email_codes
     where customer_user_id = $1
       and code_hash = $2
       and consumed_at is null
       and expires_at > now()
     order by created_at desc
     limit 1`,
    [user.id, codeHash],
  );
  // Always require a valid code — never mint a session from email alone,
  // even when the account is already marked verified.
  if (!row) {
    return { ok: false, error: "Invalid or expired verification code." };
  }

  await sql(`update customer_email_codes set consumed_at = now() where id = $1`, [
    row.id,
  ]);
  if (!user.email_verified_at) {
    await sql(
      `update customer_users set email_verified_at = now() where id = $1`,
      [user.id],
    );
  }

  await setSessionCookie({
    id: user.id,
    email: user.email,
    name: user.name,
    exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  });

  return {
    ok: true,
    customer: {
      id: user.id,
      email: user.email,
      name: user.name,
      emailVerified: true,
    },
  };
}

export async function signupCustomer(input: {
  email: string;
  password: string;
  name: string;
  req?: { headers: Headers };
}): Promise<
  | {
      ok: true;
      needsVerification: true;
      email: string;
      customer?: CustomerPublic;
    }
  | { ok: true; needsVerification: false; customer: CustomerPublic }
  | { ok: false; error: string }
> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!email || !email.includes("@") || !name) {
    return { ok: false, error: "Name and a valid email are required." };
  }
  const pw = validateCustomerPassword(input.password);
  if (!pw.ok) return pw;

  const emailLimit = checkRateLimit({
    key: `customer-signup:email:${email}`,
    limit: 6,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.ok) {
    return { ok: false, error: "Could not create account." };
  }
  const ip = input.req ? clientIp(input.req) : null;
  if (ip) {
    const ipLimit = checkRateLimit({
      key: `customer-signup:ip:${ip}`,
      limit: 10,
      windowMs: 60 * 60 * 1000,
    });
    if (!ipLimit.ok) {
      return { ok: false, error: "Too many sign-up attempts. Try again later." };
    }
  }

  const existing = await sqlOne<{ id: number }>(
    "select id from customer_users where email = $1",
    [email],
  );
  if (existing) {
    return {
      ok: false,
      error: "Could not create account.",
    };
  }

  const passwordHash = await hashPassword(input.password);
  const rows = await sql<{
    id: number;
    email: string;
    name: string;
    email_verified_at: string | Date | null;
  }>(
    `insert into customer_users (email, password_hash, name)
     values ($1, $2, $3)
     returning id, email, name, email_verified_at`,
    [email, passwordHash, name],
  );
  const customer = rows[0];
  if (!customer) {
    return { ok: false, error: "Could not create account." };
  }

  const issued = await issueCustomerEmailCode({
    customerUserId: customer.id,
    email: customer.email,
    req: input.req,
  });
  if (!issued.ok) {
    await sql(`delete from customer_users where id = $1`, [customer.id]);
    return { ok: false, error: issued.error };
  }

  if (issued.autoVerified) {
    await setSessionCookie({
      id: customer.id,
      email: customer.email,
      name: customer.name,
      exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
    });
    return {
      ok: true,
      needsVerification: false,
      customer: {
        id: customer.id,
        email: customer.email,
        name: customer.name,
        emailVerified: true,
      },
    };
  }

  // Do not set a session until the email code is confirmed.
  return {
    ok: true,
    needsVerification: true,
    email: customer.email,
  };
}

export async function loginCustomer(
  email: string,
  password: string,
  req?: { headers: Headers },
): Promise<
  | { ok: true; needsVerification: false; customer: CustomerPublic }
  | { ok: true; needsVerification: true; email: string }
  | { ok: false; error: string }
> {
  const normalized = email.toLowerCase().trim();
  const emailLimit = checkRateLimit({
    key: `customer-login:email:${normalized}`,
    limit: 15,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.ok) {
    return { ok: false, error: "Too many login attempts. Try again later." };
  }
  const ip = req ? clientIp(req) : null;
  if (ip) {
    const ipLimit = checkRateLimit({
      key: `customer-login:ip:${ip}`,
      limit: 30,
      windowMs: 60 * 60 * 1000,
    });
    if (!ipLimit.ok) {
      return { ok: false, error: "Too many login attempts. Try again later." };
    }
  }

  const lock = loginLocks.get(normalized);
  if (lock && Date.now() < lock.lockedUntil) {
    return {
      ok: false,
      error: "Account temporarily locked. Try again in a few minutes.",
    };
  }

  const user = await sqlOne<{
    id: number;
    email: string;
    name: string;
    password_hash: string;
    email_verified_at: string | Date | null;
  }>(
    `select id, email, name, password_hash, email_verified_at
     from customer_users where email = $1`,
    [normalized],
  );

  const valid = await verifyPasswordOrDummy(password, user?.password_hash);
  if (!user || !valid) {
    const prev = loginLocks.get(normalized) ?? { fails: 0, lockedUntil: 0 };
    const fails = prev.fails + 1;
    loginLocks.set(normalized, {
      fails,
      lockedUntil: fails >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
    });
    return { ok: false, error: "Invalid email or password" };
  }

  loginLocks.delete(normalized);

  if (!user.email_verified_at) {
    const issued = await issueCustomerEmailCode({
      customerUserId: user.id,
      email: user.email,
      req,
    });
    if (!issued.ok) {
      return { ok: false, error: issued.error };
    }
    if (issued.autoVerified) {
      await setSessionCookie({
        id: user.id,
        email: user.email,
        name: user.name,
        exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
      });
      return {
        ok: true,
        needsVerification: false,
        customer: {
          id: user.id,
          email: user.email,
          name: user.name,
          emailVerified: true,
        },
      };
    }
    return { ok: true, needsVerification: true, email: user.email };
  }

  await setSessionCookie({
    id: user.id,
    email: user.email,
    name: user.name,
    exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
  return {
    ok: true,
    needsVerification: false,
    customer: toPublic(user),
  };
}

export async function logoutCustomer(): Promise<void> {
  await clearSessionCookie();
}

export async function getCustomerSession(): Promise<CustomerSession | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  return verify(token);
}

/**
 * Session that is allowed to register paddles or file claims.
 * Re-checks email_verified_at in the database (cookie alone is not enough).
 */
export async function getVerifiedCustomerSession(): Promise<CustomerSession | null> {
  const session = await getCustomerSession();
  if (!session) return null;
  const user = await sqlOne<{
    id: number;
    email: string;
    name: string;
    email_verified_at: string | Date | null;
  }>(
    `select id, email, name, email_verified_at from customer_users where id = $1`,
    [session.id],
  );
  if (!user?.email_verified_at) {
    await clearSessionCookie();
    return null;
  }
  if (user.email.trim().toLowerCase() !== session.email.trim().toLowerCase()) {
    await clearSessionCookie();
    return null;
  }
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    exp: session.exp,
  };
}

export async function getCustomerPublicFromSession(): Promise<CustomerPublic | null> {
  const session = await getCustomerSession();
  if (!session) return null;
  const user = await sqlOne<{
    id: number;
    email: string;
    name: string;
    email_verified_at: string | Date | null;
  }>(
    `select id, email, name, email_verified_at from customer_users where id = $1`,
    [session.id],
  );
  if (!user) {
    await clearSessionCookie();
    return null;
  }
  return toPublic(user);
}
