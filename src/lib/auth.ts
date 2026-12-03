import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";
import { hashPassword, verifyPassword } from "./auth-hash";
import { sqlOne } from "./db";

export { hashPassword, verifyPassword };

const COOKIE = "vetra_staff_session";
const SESSION_DAYS = 7;

function sessionSecret(): string {
  const fromEnv = process.env.STAFF_SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "STAFF_SESSION_SECRET must be set in production",
    );
  }
  // Local/dev only — never used when NODE_ENV is production
  return "vetra-local-dev-session-secret";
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
  const expected = createHmac("sha256", sessionSecret())
    .update(body)
    .digest("base64url");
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

export async function loginStaff(
  email: string,
  password: string,
): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const user = await sqlOne<{
    email: string;
    name: string;
    password_hash: string;
  }>("select email, name, password_hash from staff_users where email = $1", [
    email.toLowerCase().trim(),
  ]);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return { ok: false, error: "Invalid email or password" };
  }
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
