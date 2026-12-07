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

/**
 * Client IP for rate limiting.
 *
 * Do not trust CF-Connecting-IP, X-Cursor-Client-IP, X-Forwarded-For, or
 * similar headers here — on a public app they are attacker-controlled and
 * enable bucket rotation. Prefer subject keys (email, paddle id). Returns
 * null when no trustworthy IP is available so callers skip shared IP buckets.
 */
export function clientIp(_req: { headers: Headers }): string | null {
  return null;
}
