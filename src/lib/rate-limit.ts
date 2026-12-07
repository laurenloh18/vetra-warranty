type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/**
 * Simple in-memory fixed window. Fine for single-instance publish;
 * resets on cold start.
 */
export function checkRateLimit(opts: {
  key: string;
  limit: number;
  windowMs: number;
}): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const existing = buckets.get(opts.key);
  if (!existing || now >= existing.resetAt) {
    buckets.set(opts.key, { count: 1, resetAt: now + opts.windowMs });
    return { ok: true };
  }
  if (existing.count >= opts.limit) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { ok: true };
}

export function normalizePaddleKey(id: string): string {
  return id.trim().toUpperCase();
}

function looksLikeIp(value: string): boolean {
  // Basic IPv4 / IPv6 shape check — reject header injection junk.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) return true;
  if (/^[0-9a-fA-F:]+$/.test(value) && value.includes(":")) return true;
  return false;
}

/**
 * Platform-trusted client IP for rate limiting.
 *
 * Trust only Cursor's injected `x-cursor-client-ip` (set by the host, not the
 * browser). Do not trust CF-Connecting-IP / X-Forwarded-For here — on a public
 * origin without a locked edge those are attacker-controlled and enable bucket
 * rotation. When unavailable, callers must use email/paddle keys plus a global
 * soft cap (never a shared "unknown" IP bucket).
 */
export function clientIp(req: { headers: Headers }): string | null {
  const cursor = req.headers.get("x-cursor-client-ip")?.trim();
  if (cursor && looksLikeIp(cursor) && cursor.length <= 64) {
    return `cursor:${cursor}`;
  }
  return null;
}

/** Soft global cap for expensive side effects (email sends, bcrypt storms). */
export function checkGlobalSoftCap(opts: {
  action: string;
  limit: number;
  windowMs?: number;
}): { ok: true } | { ok: false; retryAfterSec: number } {
  return checkRateLimit({
    key: `global:${opts.action}`,
    limit: opts.limit,
    windowMs: opts.windowMs ?? 60 * 60 * 1000,
  });
}
