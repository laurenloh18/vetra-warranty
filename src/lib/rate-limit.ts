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
 * Prefer platform client-IP headers. Do not trust leftmost X-Forwarded-For
 * alone (clients can spoof it); use rightmost hop only as a weak fallback.
 */
export function clientIp(req: { headers: Headers }): string {
  const trusted =
    req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("true-client-ip")?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("fly-client-ip")?.trim() ||
    req.headers.get("x-client-ip")?.trim();
  if (trusted) return `plat:${trusted}`;

  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      // Rightmost = added by nearest trusted proxy when present
      return `xff-last:${parts[parts.length - 1]}`;
    }
  }
  return "unknown";
}
