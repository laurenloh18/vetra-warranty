/**
 * Shared cookie options for staff + customer sessions when the app is
 * reverse-proxied on the brand domain (Cloudflare Worker → apps.grok.bot).
 *
 * The Worker must call the origin with Host: vetra-warranty.apps.grok.bot and
 * set X-Forwarded-Host to the browser host. Set-Cookie without Domain uses
 * the browser-visible host (brand). Optionally set SESSION_COOKIE_DOMAIN
 * (e.g. .vetrapickleball.com) so apex + www share the session.
 */

function cookieDomain(): string | undefined {
  return process.env.SESSION_COOKIE_DOMAIN?.trim() || undefined;
}

export function sessionCookieOptions(maxAgeSec: number): {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  maxAge: number;
  domain?: string;
} {
  const domain = cookieDomain();
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSec,
    ...(domain ? { domain } : {}),
  };
}

/** Match name/Domain/path when clearing so logout works with SESSION_COOKIE_DOMAIN. */
export function sessionCookieClearOptions(name: string): {
  name: string;
  path: "/";
  domain?: string;
} {
  const domain = cookieDomain();
  return {
    name,
    path: "/",
    ...(domain ? { domain } : {}),
  };
}
