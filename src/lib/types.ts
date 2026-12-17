/** Purchase-channel region codes shown in the customer picker. */
export type CountryCode = "MY" | "JP" | "PH" | "CN" | "US";

/** Legacy ISO codes folded into Greater China (`CN`). */
export const GREATER_CHINA_ALIASES = ["CN", "HK", "MO"] as const;

export type PaddleStatus =
  | "unregistered"
  | "pending"
  | "registered"
  | "flagged"
  | "revoked";

export type ClaimStatus =
  | "open"
  | "in_review"
  | "approved"
  | "denied"
  | "closed";

export type Retailer = {
  id: number;
  name: string;
  country: string;
  city: string | null;
  authorized: boolean;
  notes: string | null;
};

export type Paddle = {
  id: string;
  batch_id: string;
  status: PaddleStatus;
  /** When set, this paddle is a warranty replacement for the original ID. */
  replaces_paddle_id: string | null;
  /** Factory catalogue — Project Nebula for the Dec 2026 batch. */
  product: string | null;
  colour: string | null;
  core: string | null;
  created_at: string | Date;
};

export type Registration = {
  id: number;
  paddle_id: string;
  country: string;
  retailer_id: number;
  purchase_date: string | Date;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  customer_user_id: number | null;
  receipt_filename: string | null;
  receipt_mime: string | null;
  warranty_starts_at: string | Date;
  warranty_ends_at: string | Date;
  auto_activated_at: string | Date;
  flags: string[];
  email_verified_at: string | Date | null;
  created_at: string | Date;
  retailer_name?: string;
  retailer_city?: string | null;
};

export type Claim = {
  id: number;
  paddle_id: string;
  customer_name: string;
  customer_email: string;
  description: string;
  photo_filename: string | null;
  photo_mime: string | null;
  status: ClaimStatus;
  staff_notes: string | null;
  created_at: string | Date;
  updated_at: string | Date;
};

export const COUNTRIES: { code: CountryCode; name: string }[] = [
  { code: "MY", name: "Malaysia" },
  { code: "JP", name: "Japan" },
  { code: "PH", name: "Philippines" },
  { code: "CN", name: "China / Hong Kong / Macau" },
  { code: "US", name: "United States" },
];

const COUNTRY_CODES = new Set<string>(COUNTRIES.map((c) => c.code));

/** Map picker/API input (incl. legacy HK/MO) onto the canonical region code. */
export function normalizeCountryCode(raw: string): CountryCode | null {
  const code = raw.trim().toUpperCase();
  if (!code) return null;
  if (
    (GREATER_CHINA_ALIASES as readonly string[]).includes(code)
  ) {
    return "CN";
  }
  if (COUNTRY_CODES.has(code)) return code as CountryCode;
  return null;
}

export function countryDisplayName(code: string): string {
  const normalized = normalizeCountryCode(code) ?? code;
  return COUNTRIES.find((c) => c.code === normalized)?.name ?? code;
}

export const PUBLIC_WARRANTY_BASE =
  process.env.PUBLIC_WARRANTY_BASE?.trim() ||
  "https://www.vetrapickleball.com/warranty";

export const FIRST_BATCH_SIZE = 2000;
export const FIRST_BATCH_ID = "batch-2026-01";

/**
 * Separate batch for manual QA paddles — not factory inventory and not counted
 * on the staff dashboard REGISTERED card (that card uses the first batch only).
 */
export const QA_BATCH_ID = "batch-qa-manual";
export const QA_BATCH_LABEL = "Manual QA paddles (not factory inventory)";

/**
 * Never delete or rewrite factory-batch paddle IDs without Lauren’s explicit OK.
 * Production NFC list: Project store `docs/factory-nebula-2000-nfc-urls.csv`.
 *
 * Former stable preview / sample IDs are retired from the supplier CSV and must
 * not be re-inserted into `batch-2026-01`. QA uses `batch-qa-manual` instead.
 */
export const DEMO_PADDLE_IDS = [] as const;

/** @deprecated Sample demos removed from factory — use QA paddles. */
export const DEMO_GREY_PADDLE_ID = "NB-12SAMPLEMYA";

/** @deprecated Sample demos removed from factory — use QA paddles. */
export const DEMO_BLUE_PADDLE_ID = "NB-22SAMPLEMYA";

/** @deprecated Prefer QA paddles / factory CSV IDs. */
export const DEMO_PADDLE_ID = DEMO_GREY_PADDLE_ID;

/**
 * Removed from Lauren’s supplier CSV — do not re-create in the factory batch.
 * Seed deletes these if present.
 */
export const RETIRED_FROM_FACTORY_CSV_IDS = [
  "NB-22EXPIRED01",
  "NB-22ORIGCOV01",
  "NB-22REPLACE01",
  "NB-12SAMPLEMYA",
  "NB-22SAMPLEMYA",
  "NB-12SAMPLEMYB",
  "NB-22SAMPLEMYB",
  "NB-22MEXBBF2F",
  "VP-22SAMPLEMYA",
  "VP-22SAMPLEMYB",
  "VP-22MEXBBF2F",
] as const;

/**
 * Exact factory replacements for retired CSV rows (seed inserts into
 * `batch-2026-01` as unregistered only — before top-up).
 */
export const FACTORY_CSV_REPLACEMENT_IDS = [
  // Replaced EXPIRED01 / ORIGCOV01 / REPLACE01 (Blue / EPP)
  "NB-2CVZ7HAS3A",
  "NB-27XD7FS4DS",
  "NB-2CEU96FCYR",
  // Replaced SAMPLEMYA / SAMPLEMYB / MEXBBF2F
  "NB-1MZT5VS673",
  "NB-19AXNUPVN8",
  "NB-29PVUTZP4W",
  "NB-2869JY3TCE",
  "NB-2SYYW2KM4S",
] as const;

/**
 * Manual QA paddle IDs (readable `…QA…` bodies; outside random factory ranges).
 * Seeded into `QA_BATCH_ID` only.
 */
export const QA_PADDLE = {
  /** Unregistered — first-time register happy path. */
  unregistered: "NB-1QAUNREGGY",
  /** Already registered — second person / re-scan must not re-register. */
  alreadyRegistered: "NB-1QAREGDONE",
  /** Unregistered — pick unauthorized retailer to test block + staff flag. */
  unauthorizedTarget: "NB-2QAUNAUTHX",
  /** Registered, active, no claim yet — claim success path. */
  claimReady: "NB-1QACLAIMOK",
  /** Registered with an existing claim — second claim blocked. */
  claimDone: "NB-2QACLAIMDN",
  /** Original paddle with active coverage (replacement inherits this). */
  originalCovered: "NB-1QAORIGCOV",
  /** Staff-linked replacement — NFC must not open new registration. */
  replacement: "NB-2QAREPLACE",
  /** Registered with an expired warranty window. */
  expired: "NB-2QAEXPIRED",
  /** Unregistered spare for staff “link replacement” practice. */
  linkReady: "NB-2QALINKRDY",
} as const;

export const QA_PADDLE_IDS = Object.values(QA_PADDLE);

/** Known-invalid ID for 404 / not-found checks (never seeded). */
export const QA_UNKNOWN_PADDLE_ID = "NB-1ZZNOTREAL";

/** Seeded MY customer account for interactive QA (register + claim). */
export const QA_TESTER_EMAIL = "qa.tester@vetra.test";
export const QA_TESTER_NAME = "QA Tester";
/**
 * Password is never shipped in source. Set app secret `QA_TESTER_PASSWORD`
 * (Apps → App Secrets). Seed only creates/updates the login when that env is set.
 */

/** View-only registered owner (no interactive login needed). */
export const QA_OTHER_EMAIL = "qa.other@vetra.test";
export const QA_OTHER_NAME = "QA Other Owner";

/** Unauthorized retailer used for the blocked-registration QA path. */
export const QA_UNAUTHORIZED_RETAILER_NAME = "QA Unauthorized Store";
