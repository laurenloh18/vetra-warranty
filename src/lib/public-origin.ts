/**
 * Brand / public site origin helpers for absolute URLs when the app is
 * served behind a reverse proxy on vetrapickleball.com.
 *
 * Cursor hosting rejects unknown Host headers, so the Cloudflare Worker
 * must fetch the origin with Host: vetra-warranty.apps.grok.bot and pass
 * the browser host as X-Forwarded-Host (see docs/cloudflare-warranty-proxy.md).
 */

const DEFAULT_SITE_ORIGIN = "https://www.vetrapickleball.com";

/** Trusted public site origin (no trailing slash). */
export function publicSiteOrigin(): string {
  const fromEnv = process.env.PUBLIC_SITE_ORIGIN?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  try {
    return new URL(
      process.env.PUBLIC_WARRANTY_BASE?.trim() ||
        `${DEFAULT_SITE_ORIGIN}/warranty`,
    ).origin;
  } catch {
    return DEFAULT_SITE_ORIGIN;
  }
}

/**
 * Prefer X-Forwarded-Host from a trusted edge proxy; otherwise PUBLIC_SITE_ORIGIN.
 * Only call with headers that came from Cloudflare (or local dev).
 */
export function requestPublicOrigin(headers: Headers): string {
  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const proto = (
    headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https"
  ).replace(/:$/, "");
  if (forwardedHost && isTrustedProxyHost(forwardedHost)) {
    return `${proto}://${forwardedHost}`;
  }
  return publicSiteOrigin();
}

const TRUSTED_HOST_SUFFIXES = [
  "vetrapickleball.com",
  "vetra-warranty.apps.grok.bot",
  "localhost",
  "127.0.0.1",
];

function isTrustedProxyHost(host: string): boolean {
  const hostname = host.toLowerCase().split(":")[0] ?? "";
  if (!hostname) return false;
  const extra =
    process.env.TRUSTED_PROXY_HOSTS?.split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean) ?? [];
  const allowed = [...TRUSTED_HOST_SUFFIXES, ...extra];
  return allowed.some(
    (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`),
  );
}
