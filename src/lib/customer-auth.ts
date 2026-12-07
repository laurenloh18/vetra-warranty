import { cookies } from "next/headers";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { hashPassword, verifyPasswordOrDummy } from "./auth-hash";
import { validateCustomerPassword } from "./customer-password";
import { checkRateLimit, clientIp } from "./rate-limit";
import { sql, sqlOne } from "./db";
import {
  sessionCookieClearOptions,
  sessionCookieOptions,
} from "./session-cookie";

export {
  CUSTOMER_PASSWORD_CRITERIA,
  formatCustomerPasswordError,
  validateCustomerPassword,
} from "./customer-password";

/** v2 bumps invalidate older Try Live / preview sessions without wiping data. */
const COOKIE = "vetra_customer_session_v2";
const SESSION_DAYS = 30;

type GlobalAuth = {
  __vetraEphemeralCustomerSecret?: string;
};

type CustomerSession = {
  id: number;
  email: string;
  name: string;
  exp: number;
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

async function setSessionCookie(session: CustomerSession): Promise<void> {
  const token = sign(session);
  const jar = await cookies();
  jar.set(COOKIE, token, sessionCookieOptions(SESSION_DAYS * 24 * 60 * 60));
}

export async function signupCustomer(input: {
  email: string;
  password: string;
  name: string;
  req?: { headers: Headers };
}): Promise<
  | { ok: true; customer: { id: number; email: string; name: string } }
  | { ok: false; error: string }
> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!email || !email.includes("@") || !name) {
    return { ok: false, error: "Name and a valid email are required." };
  }
  const pw = validateCustomerPassword(input.password);
  if (!pw.ok) return pw;

  const ip = input.req ? clientIp(input.req) : "unknown";
  const ipLimit = checkRateLimit({
    key: `customer-signup:ip:${ip}`,
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!ipLimit.ok) {
    return { ok: false, error: "Too many sign-up attempts. Try again later." };
  }
  const emailLimit = checkRateLimit({
    key: `customer-signup:email:${email}`,
    limit: 6,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.ok) {
    // Avoid confirming whether the email exists.
    return { ok: false, error: "Could not create account." };
  }

  const existing = await sqlOne<{ id: number }>(
    "select id from customer_users where email = $1",
    [email],
  );
  if (existing) {
    return {
      ok: false,
      // Generic response to avoid email enumeration.
      error: "Could not create account.",
    };
  }

  const passwordHash = await hashPassword(input.password);
  const rows = await sql<{ id: number; email: string; name: string }>(
    `insert into customer_users (email, password_hash, name)
     values ($1, $2, $3)
     returning id, email, name`,
    [email, passwordHash, name],
  );
  const customer = rows[0];
  if (!customer) {
    return { ok: false, error: "Could not create account." };
  }

  await setSessionCookie({
    id: customer.id,
    email: customer.email,
    name: customer.name,
    exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  });

  return { ok: true, customer };
}

export async function loginCustomer(
  email: string,
  password: string,
  req?: { headers: Headers },
): Promise<
  | { ok: true; customer: { id: number; email: string; name: string } }
  | { ok: false; error: string }
> {
  const normalized = email.toLowerCase().trim();
  const ip = req ? clientIp(req) : "unknown";

  const ipLimit = checkRateLimit({
    key: `customer-login:ip:${ip}`,
    limit: 30,
    windowMs: 60 * 60 * 1000,
  });
  if (!ipLimit.ok) {
    return { ok: false, error: "Too many login attempts. Try again later." };
  }
  const emailLimit = checkRateLimit({
    key: `customer-login:email:${normalized}`,
    limit: 15,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.ok) {
    return { ok: false, error: "Too many login attempts. Try again later." };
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
  }>("select id, email, name, password_hash from customer_users where email = $1", [
    normalized,
  ]);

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
  await setSessionCookie({
    id: user.id,
    email: user.email,
    name: user.name,
    exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
  return {
    ok: true,
    customer: { id: user.id, email: user.email, name: user.name },
  };
}

export async function logoutCustomer(): Promise<void> {
  const jar = await cookies();
  jar.delete(sessionCookieClearOptions(COOKIE));
  // Clear pre-v2 preview cookies so Try Live sessions drop cleanly.
  jar.delete(sessionCookieClearOptions("vetra_customer_session"));
}

export async function getCustomerSession(): Promise<CustomerSession | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  return verify(token);
}
