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
 * Trusted client IP only. Ignore spoofable forwarding headers
 * (X-Forwarded-For, X-Real-IP, X-Client-IP, Vercel-Forwarded-For, etc.).
 * Cloudflare sets CF-Connecting-IP at the edge (clients cannot forge it when
 * traffic terminates on CF). Cursor may set x-cursor-client-ip similarly.
 * Otherwise bucket as "unknown" (shared, still rate-limited).
 */
export function clientIp(req: { headers: Headers }): string {
  const trusted =
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("x-cursor-client-ip")?.trim();
  if (trusted) return `plat:${trusted}`;
  return "unknown";
}
