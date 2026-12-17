# Vetra Pickleball — Warranty NFC v1

Greenfield warranty + authenticity app for NFC-enabled Vetra paddles.

Public NFC URL pattern (same-domain design):

```text
https://www.vetrapickleball.com/warranty/{PADDLE_ID}
```

Until Shopify reverse-proxies `/warranty`, this app can be published with Cursor `publish-app` and Shopify can redirect or proxy to it.

## Stack

- Next.js App Router + TypeScript + Tailwind
- Postgres when `DATABASE_URL` is set (Cursor publish-app database)
- PGlite in-memory Postgres for local demo when `DATABASE_URL` is unset
- Receipts / claim photos stored as `bytea` in the database (works in published apps)

## Run locally

```bash
cd warranty-nfc
npm install
# Important: unset DATABASE_URL if your shell has another project's URL
env -u DATABASE_URL npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

On first boot the app:

1. Applies `migrations/*.sql` (PGlite locally)
2. Seeds Malaysia retailers (+ Vetra Official Online) from `data/seed/retailers.json`
3. Optionally creates a staff user **only** when bootstrap env vars are set (no password is baked into the app)
4. Generates the first factory batch of **2,000** unique paddle IDs

## Staff bootstrap (local or first publish)

No demo password ships in the repository. Create the first staff user with env vars:

```bash
export STAFF_BOOTSTRAP_EMAIL="you@example.com"
export STAFF_BOOTSTRAP_NAME="Your Name"
export STAFF_BOOTSTRAP_PASSWORD="choose-a-strong-password"
# Or set STAFF_BOOTSTRAP_PASSWORD_HASH to a bcrypt hash instead of plaintext password
env -u DATABASE_URL npm run dev
```

In production, set the same bootstrap vars (or insert staff in the database) plus a strong `STAFF_SESSION_SECRET`. Production refuses to start staff sessions if `STAFF_SESSION_SECRET` is missing.

## Demo + QA paddle IDs

Project Nebula factory batch: **1000 Grey (MPP, `NB-1…`) + 1000 Blue (EPP, `NB-2…`)**.

Stable preview IDs always seeded into the factory batch (even if the random batch already exists):

- `NB-12SAMPLEMYA` — Grey / MPP Nova Core (preferred unregistered preview)
- `NB-22SAMPLEMYA` — Blue / EPP Nova Core (unregistered preview)
- `NB-12SAMPLEMYB` / `NB-22SAMPLEMYB` / `NB-22MEXBBF2F`
- Legacy `VP-22SAMPLEMYA` / `VP-22SAMPLEMYB` / `VP-22MEXBBF2F` still resolve

`NB-22EXPIRED01`, `NB-22ORIGCOV01`, and `NB-22REPLACE01` are **real production factory IDs** (in Lauren’s supplier CSV). They stay in `batch-2026-01` as normal unregistered Blue / EPP paddles — seed must never delete them. Expired / replacement **QA scenarios** use separate `…QA…` IDs instead.

Manual QA paddles live in batch `batch-qa-manual` (not factory inventory / not counted on the staff REGISTERED card). IDs use a readable `…QA…` body, e.g. `NB-1QAUNREGGY`. See the project checklist `docs/dummy-paddle-qa-checklist.md` for scenarios and expected results.

Example: `http://127.0.0.1:3000/warranty/NB-1QAUNREGGY`

Other factory IDs are random per environment and will 404 if copied from an old DB.

## Customer flows

- `/warranty` — manual paddle ID lookup
- `/warranty/{id}` — NFC landing: **Genuine** + unregistered **or** already registered
- Register: **Register warranty** → Choose your region. Non-MY regions open placeholder country sites. **MY** requires a Vetra **customer account** (email + password signup/sign-in), then retailer + purchase date (`dd/mm/yyyy`) + receipt. Warranty **activates on submit** for the signed-in account (soft flags may still flag for staff).
- Unauthorized retailers are **blocked**; duplicate / suspicious dates are **flagged** for staff
- Registered paddles can submit a warranty claim while signed in as the owning account (no email OTP)

## Staff flows

- `/staff/login` → dashboard lookup, flagged list
- `/staff/paddles/{id}` — registration detail, receipt view, clear flag, revoke
- `/staff/claims` — claims queue (open / in review / approved / denied / closed)
- `/staff/factory` — download factory CSV

## Factory CSV

Staff → **Factory export** → Download CSV.

Columns:

```text
paddle_id,nfc_url
```

Example:

```text
NB-23456789AB,https://www.vetrapickleball.com/warranty/NB-23456789AB
```

Override the public URL base with env `PUBLIC_WARRANTY_BASE` if needed during staging.

IDs use format `NB-` + 10 unambiguous characters (legacy `VP-` IDs still resolve). First batch id: `batch-2026-01`.

## Shopify: map `/warranty` to this app

Shopify cannot currently be configured from this workspace. Lauren should pick one of:

### Option A — Reverse proxy (preferred, same domain)

Keep customer-facing URLs on `www.vetrapickleball.com/warranty/*`.

1. Publish this app (Cursor publish-app) and note the live host.
2. In Shopify / CDN / hosting layer that fronts `vetrapickleball.com`, add a reverse proxy:
   - Path: `/warranty` and `/warranty/*` (also `/api/*` used by the warranty UI, **or** proxy the whole app host under a path)
   - Target: the published app origin
3. Ensure `Host` / forwarded headers allow the app to generate correct absolute URLs if needed.
4. Factory CSV already emits `https://www.vetrapickleball.com/warranty/{id}` — program NFC chips with those URLs.

If the proxy only covers `/warranty` and not `/api`, configure the Next app behind a path prefix or serve API under `/warranty/api` in a follow-up. Simplest path for v1: proxy the published hostname for warranty traffic and use Shopify **URL redirects** from `/warranty/:id` → published URL while refining proxy rules.

### Option B — Shopify URL redirects (fast interim)

In Shopify Admin → **Online Store → Navigation / URL redirects** (or Apps that manage redirects):

| From | To |
|------|----|
| `/warranty` | `https://{published-app-host}/warranty` |
| `/warranty/:id` (pattern if supported) | `https://{published-app-host}/warranty/:id` |

If Shopify only supports exact redirects, use an app/proxy or CDN rule for the wildcard. Temporary workaround: NFC chips can be programmed with the published app host until the proxy is live, then re-export CSV with the www URLs once Option A works.

### Option C — Shopify Oxygen / Cloudflare / nginx in front

If Vetra already uses Cloudflare or a reverse proxy in front of Shopify:

```nginx
location /warranty/ {
  proxy_pass https://{published-app-host}/warranty/;
  proxy_set_header Host {published-app-host};
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

Also forward `/api/retailers`, `/api/warranty/`, and `/api/staff/` (staff can stay on the published host only if preferred).

## Database / publish

- `cursor-app.json` declares `{ "database": "postgres" }`
- Production migrations run via `npm run build` → `node scripts/migrate.mjs`
- Local: PGlite, no setup

## Env vars

| Name | Purpose |
|------|---------|
| `DATABASE_URL` | Postgres (set by publish-app). Leave unset locally. |
| `DATABASE_URL_UNPOOLED` | Optional direct URL for migrations |
| `STAFF_SESSION_SECRET` | Cookie signing secret (**required** whenever hosted / `DATABASE_URL` set) |
| `STAFF_BOOTSTRAP_EMAIL` | First staff email when `staff_users` is empty |
| `STAFF_BOOTSTRAP_NAME` | First staff display name (optional) |
| `STAFF_BOOTSTRAP_PASSWORD` | First staff password (hashed on insert; prefer secrets store) |
| `STAFF_BOOTSTRAP_PASSWORD_HASH` | Alternate: bcrypt hash instead of plaintext password |
| `RESEND_API_KEY` | **Required for hosted** — Resend API key; verification/claim codes are emailed only (never returned in HTTP/JSON) |
| `EMAIL_FROM` | **Required for hosted** — verified Resend From address (e.g. `Vetra Warranty <warranty@yourdomain.com>`) |
| `PUBLIC_WARRANTY_BASE` | Defaults to `https://www.vetrapickleball.com/warranty` |

### Email setup (Lauren) — Resend

Registration and claims **fail closed** until email works. Codes are never shown in the app UI.

1. Create a free account at [resend.com](https://resend.com) and add/verify your sending domain (or use Resend’s test sender while testing).
2. Create an API key in Resend → **API Keys**.
3. In Cursor → this app’s **Secrets** (or the secure form the agent opens), set:
   - `RESEND_API_KEY` = your Resend API key  
   - `EMAIL_FROM` = a verified From address (example: `Vetra Warranty <warranty@vetrapickleball.com>`)
4. Republish / redeploy so the published app picks up the secrets.
5. Test: register a paddle → confirmation email arrives → enter the code on the NFC page.

Without `RESEND_API_KEY`, the app returns **503** on register / “email me a code” with a clear setup message for staff.

Registration stores a `pending` paddle until the owner confirms the emailed verification code — warranty is **not** active before that. Claims require verified registration plus a one-time claim code emailed to the registration address. Public NFC pages never show owner name, email, retailer, or purchase-channel details.

## Scripts

```bash
npm run dev      # local demo (PGlite)
npm run build    # next build + migrate
npm run start    # production server
```
