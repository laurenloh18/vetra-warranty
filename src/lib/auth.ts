import { cookies } from "next/headers";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { hashPassword, verifyPasswordOrDummy } from "./auth-hash";
import { checkRateLimit, clientIp } from "./rate-limit";
import { sqlOne } from "./db";

export { hashPassword };
export { verifyPassword } from "./auth-hash";

const COOKIE = "vetra_staff_session";
const SESSION_DAYS = 7;

type GlobalAuth = {
  __vetraEphemeralSessionSecret?: string;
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
  const fromEnv = process.env.STAFF_SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (isHostedRuntime()) {
    throw new Error("STAFF_SESSION_SECRET must be set in hosted/production");
  }
  // Local-only ephemeral key — regenerated each process, never committed
  const g = globalThis as unknown as GlobalAuth;
  if (!g.__vetraEphemeralSessionSecret) {
    g.__vetraEphemeralSessionSecret = randomBytes(32).toString("hex");
  }
  return g.__vetraEphemeralSessionSecret;
}

type SessionPayload = {
  email: string;
  name: string;
  exp: number;
};

function sign(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", sessionSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

function verify(token: string): SessionPayload | null {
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
    ) as SessionPayload;
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function lockKey(email: string): string {
  return email.trim().toLowerCase();
}

export async function loginStaff(
  email: string,
  password: string,
  req?: { headers: Headers },
): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const normalized = email.toLowerCase().trim();
  const ip = req ? clientIp(req) : "unknown";

  // When the platform cannot provide a client IP, skip the shared IP bucket so
  // one anonymous visitor cannot lock every staff login attempt.
  if (ip !== "unknown") {
    const ipLimit = checkRateLimit({
      key: `staff-login:ip:${ip}`,
      limit: 30,
      windowMs: 60 * 60 * 1000,
    });
    if (!ipLimit.ok) {
      return { ok: false, error: "Too many login attempts. Try again later." };
    }
  }
  const emailLimit = checkRateLimit({
    key: `staff-login:email:${normalized}`,
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!emailLimit.ok) {
    return { ok: false, error: "Too many login attempts. Try again later." };
  }

  const lock = loginLocks.get(lockKey(normalized));
  if (lock && Date.now() < lock.lockedUntil) {
    return {
      ok: false,
      error: "Account temporarily locked. Try again in a few minutes.",
    };
  }

  const user = await sqlOne<{
    email: string;
    name: string;
    password_hash: string;
  }>("select email, name, password_hash from staff_users where email = $1", [
    normalized,
  ]);

  const valid = await verifyPasswordOrDummy(password, user?.password_hash);
  if (!user || !valid) {
    const prev = loginLocks.get(lockKey(normalized)) ?? {
      fails: 0,
      lockedUntil: 0,
    };
    const fails = prev.fails + 1;
    loginLocks.set(lockKey(normalized), {
      fails,
      lockedUntil: fails >= 5 ? Date.now() + 15 * 60 * 1000 : 0,
    });
    return { ok: false, error: "Invalid email or password" };
  }

  loginLocks.delete(lockKey(normalized));

  const token = sign({
    email: user.email,
    name: user.name,
    exp: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return { ok: true, name: user.name };
}

export async function logoutStaff(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getStaffSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  return verify(token);
}

export async function requireStaff(): Promise<SessionPayload> {
  const session = await getStaffSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}
