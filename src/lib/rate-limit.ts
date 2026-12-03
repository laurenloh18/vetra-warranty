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
 * Client IP for rate limits. Prefer platform-set headers only.
 * Never use X-Forwarded-For — clients can spoof it.
 */
export function clientIp(req: { headers: Headers }): string {
  const trusted =
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("true-client-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("fly-client-ip")?.trim() ||
    req.headers.get("x-client-ip")?.trim() ||
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (trusted) return `plat:${trusted}`;
  return "unknown";
}
