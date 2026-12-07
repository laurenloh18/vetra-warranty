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
import {
  checkGlobalSoftCap,
  checkRateLimit,
  clientIp,
} from "./rate-limit";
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

const GENERIC_VERIFY_MESSAGE =
  "If that email can be verified, a code was sent. Enter it to continue.";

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
/** Locks are keyed by email+trustedIp so one visitor cannot lock everyone out. */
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

function lockKey(email: string, ip: string | null): string {
  return `${email.trim().toLowerCase()}|${ip ?? "noip"}`;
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

function uniformNeedsVerification(email: string): {
  ok: true;
  needsVerification: true;
  email: string;
} {
  return { ok: true, needsVerification: true, email };
}

/** Bound outbound verification emails: email + optional IP + global soft cap. */
async function throttleVerificationSend(opts: {
  email: string;
  req?: { headers: Headers };
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = opts.email.trim().toLowerCase();
  const global = checkGlobalSoftCap({
    action: "customer-email-send",
    limit: 40,
  });
  if (!global.ok) {
    return { ok: false, error: "Too many verification emails. Try again later." };
  }
  const emailLimit = checkRateLimit({
    key: `customer-verify-send:email:${email}`,
    limit: 5,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.ok) {
    return { ok: false, error: "Too many verification emails. Try again later." };
  }
  const ip = opts.req ? clientIp(opts.req) : null;
  if (ip) {
    const ipLimit = checkRateLimit({
      key: `customer-verify-send:ip:${ip}`,
      limit: 8,
      windowMs: 60 * 60 * 1000,
    });
    if (!ipLimit.ok) {
      return {
        ok: false,
        error: "Too many verification emails. Try again later.",
      };
    }
  }
  return { ok: true };
}

async function sendVerificationCodeEmail(
  email: string,
): Promise<{ sent: boolean; code?: string; reason?: string }> {
  if (!isEmailConfigured() && !isHostedRuntime()) {
    return { sent: true, code: "local-auto" };
  }
  if (!isEmailConfigured()) {
    return { sent: false, reason: "email_not_configured" };
  }
  const code = String(randomInt(100000, 1000000));
  const mailed = await sendPlainEmail({
    to: email,
    subject: "Verify your Vetra account email",
    text: `Your Vetra email verification code is ${code}. It expires in 15 minutes.`,
  });
  if (!mailed.sent) return { sent: false, reason: mailed.reason };
  return { sent: true, code };
}

/**
 * Signup stores credentials in a pending table until the email code proves
 * ownership — never creates a customer_users row that squats someone else's
 * address behind an attacker's password.
 */
export async function signupCustomer(input: {
  email: string;
  password: string;
  name: string;
  req?: { headers: Headers };
}): Promise<
  | { ok: true; needsVerification: true; email: string }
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

  const signupEmailLimit = checkRateLimit({
    key: `customer-signup:email:${email}`,
    limit: 6,
    windowMs: 60 * 60 * 1000,
  });
  if (!signupEmailLimit.ok) {
    // Uniform success shape — do not reveal rate-limit vs existence.
    return uniformNeedsVerification(email);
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

  const existing = await sqlOne<{
    id: number;
    email_verified_at: string | Date | null;
  }>("select id, email_verified_at from customer_users where email = $1", [
    email,
  ]);

  // Verified account already exists — identical response, no email sent.
  if (existing?.email_verified_at) {
    return uniformNeedsVerification(email);
  }

  // Unverified legacy rows and brand-new emails both go through pending_signups.
  // Never write password_hash onto customer_users until the mailbox proves ownership.
  const throttle = await throttleVerificationSend({ email, req: input.req });
  if (!throttle.ok) return uniformNeedsVerification(email);

  const passwordHash = await hashPassword(input.password);

  // Local auto-verify: create/update the real user immediately.
  if (!isEmailConfigured() && !isHostedRuntime()) {
    const rows = await sql<{
      id: number;
      email: string;
      name: string;
      email_verified_at: string | Date | null;
    }>(
      `insert into customer_users (email, password_hash, name, email_verified_at)
       values ($1, $2, $3, now())
       on conflict (email) do update set
         password_hash = excluded.password_hash,
         name = excluded.name,
         email_verified_at = coalesce(customer_users.email_verified_at, now())
       returning id, email, name, email_verified_at`,
      [email, passwordHash, name],
    );
    const customer = rows[0];
    if (!customer) return { ok: false, error: "Could not create account." };
    await setSessionCookie({
      id: customer.id,
      email: customer.email,
      name: customer.name,
      exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
    });
    return {
      ok: true,
      needsVerification: false,
      customer: toPublic(customer),
    };
  }

  const mailed = await sendVerificationCodeEmail(email);
  if (!mailed.sent || !mailed.code || mailed.code === "local-auto") {
    // Fail closed on hosted without revealing why via enumeration-shaped errors.
    return uniformNeedsVerification(email);
  }

  const expires = new Date(Date.now() + CODE_TTL_MS);
  await sql(
    `insert into customer_pending_signups (email, password_hash, name, code_hash, expires_at)
     values ($1, $2, $3, $4, $5)
     on conflict (email) do update set
       password_hash = excluded.password_hash,
       name = excluded.name,
       code_hash = excluded.code_hash,
       expires_at = excluded.expires_at,
       created_at = now()`,
    [email, passwordHash, name, hashCode(mailed.code), expires.toISOString()],
  );

  return uniformNeedsVerification(email);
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

  const codeHash = hashCode(opts.code.trim());

  // Prefer pending signup (account not created until code proves ownership).
  const pending = await sqlOne<{
    id: number;
    email: string;
    name: string;
    password_hash: string;
  }>(
    `select id, email, name, password_hash from customer_pending_signups
     where email = $1
       and code_hash = $2
       and expires_at > now()
     limit 1`,
    [email, codeHash],
  );

  if (pending) {
    // Never overwrite credentials on an already-verified account.
    const rows = await sql<{
      id: number;
      email: string;
      name: string;
      email_verified_at: string | Date | null;
    }>(
      `insert into customer_users (email, password_hash, name, email_verified_at)
       values ($1, $2, $3, now())
       on conflict (email) do update set
         password_hash = case
           when customer_users.email_verified_at is null then excluded.password_hash
           else customer_users.password_hash
         end,
         name = case
           when customer_users.email_verified_at is null then excluded.name
           else customer_users.name
         end,
         email_verified_at = coalesce(customer_users.email_verified_at, now())
       returning id, email, name, email_verified_at`,
      [pending.email, pending.password_hash, pending.name],
    );
    const customer = rows[0];
    await sql(`delete from customer_pending_signups where id = $1`, [
      pending.id,
    ]);
    if (!customer) {
      return { ok: false, error: "Invalid or expired verification code." };
    }
    await setSessionCookie({
      id: customer.id,
      email: customer.email,
      name: customer.name,
      exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
    });
    return { ok: true, customer: toPublic(customer) };
  }

  // Legacy path: unverified customer_users + customer_email_codes.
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
    return { ok: false, error: "Invalid or expired verification code." };
  }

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

/** Resend requires the signup password so strangers cannot spam inboxes. */
export async function resendCustomerVerification(opts: {
  email: string;
  password: string;
  req?: { headers: Headers };
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const email = opts.email.trim().toLowerCase();
  const generic = {
    ok: true as const,
    message: GENERIC_VERIFY_MESSAGE,
  };

  const throttle = await throttleVerificationSend({ email, req: opts.req });
  if (!throttle.ok) return generic;

  const pending = await sqlOne<{
    id: number;
    password_hash: string;
    name: string;
  }>(
    `select id, password_hash, name from customer_pending_signups where email = $1`,
    [email],
  );
  if (pending) {
    const valid = await verifyPasswordOrDummy(
      opts.password,
      pending.password_hash,
    );
    if (!valid) return generic;

    const mailed = await sendVerificationCodeEmail(email);
    if (mailed.sent && mailed.code && mailed.code !== "local-auto") {
      await sql(
        `update customer_pending_signups
         set code_hash = $2, expires_at = $3, created_at = now()
         where id = $1`,
        [
          pending.id,
          hashCode(mailed.code),
          new Date(Date.now() + CODE_TTL_MS).toISOString(),
        ],
      );
    }
    return generic;
  }

  const user = await sqlOne<{
    id: number;
    email: string;
    password_hash: string;
    email_verified_at: string | Date | null;
  }>(
    `select id, email, password_hash, email_verified_at
     from customer_users where email = $1`,
    [email],
  );
  if (!user || user.email_verified_at) return generic;

  const valid = await verifyPasswordOrDummy(opts.password, user.password_hash);
  if (!valid) return generic;

  const mailed = await sendVerificationCodeEmail(email);
  if (mailed.sent && mailed.code && mailed.code !== "local-auto") {
    await sql(
      `insert into customer_email_codes (customer_user_id, code_hash, expires_at)
       values ($1, $2, $3)`,
      [
        user.id,
        hashCode(mailed.code),
        new Date(Date.now() + CODE_TTL_MS).toISOString(),
      ],
    );
  }
  return generic;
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
  const ip = req ? clientIp(req) : null;

  const emailLimit = checkRateLimit({
    key: `customer-login:email:${normalized}`,
    limit: 15,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.ok) {
    return { ok: false, error: "Too many login attempts. Try again later." };
  }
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

  const lk = lockKey(normalized, ip);
  const lock = loginLocks.get(lk);
  // Hard lock only with a trusted IP — never an email-wide lockout DoS.
  if (ip && lock && Date.now() < lock.lockedUntil) {
    return {
      ok: false,
      error: "Account temporarily locked. Try again in a few minutes.",
    };
  }

  // Pending signup: password ok → resend code, no session yet.
  const pending = await sqlOne<{
    id: number;
    email: string;
    password_hash: string;
  }>(
    `select id, email, password_hash from customer_pending_signups where email = $1`,
    [normalized],
  );
  if (pending) {
    const validPending = await verifyPasswordOrDummy(
      password,
      pending.password_hash,
    );
    if (!validPending) {
      if (ip) {
        const prev = loginLocks.get(lk) ?? { fails: 0, lockedUntil: 0 };
        const fails = prev.fails + 1;
        loginLocks.set(lk, {
          fails,
          lockedUntil: fails >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
        });
      }
      return { ok: false, error: "Invalid email or password" };
    }
    loginLocks.delete(lk);
    const throttle = await throttleVerificationSend({
      email: normalized,
      req,
    });
    if (throttle.ok) {
      const mailed = await sendVerificationCodeEmail(normalized);
      if (mailed.sent && mailed.code && mailed.code !== "local-auto") {
        await sql(
          `update customer_pending_signups
           set code_hash = $2, expires_at = $3, created_at = now()
           where id = $1`,
          [
            pending.id,
            hashCode(mailed.code),
            new Date(Date.now() + CODE_TTL_MS).toISOString(),
          ],
        );
      }
    }
    return { ok: true, needsVerification: true, email: normalized };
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
    // Only hard-lock when we have a trusted IP (email|ip), never email-wide.
    if (ip) {
      const prev = loginLocks.get(lk) ?? { fails: 0, lockedUntil: 0 };
      const fails = prev.fails + 1;
      loginLocks.set(lk, {
        fails,
        lockedUntil: fails >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
      });
    }
    return { ok: false, error: "Invalid email or password" };
  }

  loginLocks.delete(lk);

  if (!user.email_verified_at) {
    const throttle = await throttleVerificationSend({
      email: user.email,
      req,
    });
    if (!throttle.ok) {
      return { ok: true, needsVerification: true, email: user.email };
    }
    if (!isEmailConfigured() && !isHostedRuntime()) {
      await sql(
        `update customer_users set email_verified_at = now() where id = $1`,
        [user.id],
      );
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
    const mailed = await sendVerificationCodeEmail(user.email);
    if (mailed.sent && mailed.code && mailed.code !== "local-auto") {
      await sql(
        `insert into customer_email_codes (customer_user_id, code_hash, expires_at)
         values ($1, $2, $3)`,
        [
          user.id,
          hashCode(mailed.code),
          new Date(Date.now() + CODE_TTL_MS).toISOString(),
        ],
      );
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
