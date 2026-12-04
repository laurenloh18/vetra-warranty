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
 * Stable demo / preview paddle IDs always present after seed.
 * Factory batch IDs are otherwise random per environment.
 * Primary customer-facing samples use NB-; legacy VP- IDs still resolve.
 */
export const DEMO_PADDLE_IDS = [
  "NB-22SAMPLEMYA",
  "NB-22SAMPLEMYB",
  "NB-22MEXBBF2F",
  "NB-22EXPIRED01",
  "NB-22ORIGCOV01",
  "NB-22REPLACE01",
  "VP-22SAMPLEMYA",
  "VP-22SAMPLEMYB",
  "VP-22MEXBBF2F",
] as const;

/** Preferred demo ID for Lauren / Try Live testing. */
export const DEMO_PADDLE_ID = "NB-22SAMPLEMYA";

/** Registered paddle with an expired warranty window (demo). */
export const DEMO_EXPIRED_PADDLE_ID = "NB-22EXPIRED01";

/** Original paddle whose coverage a replacement inherits (demo). */
export const DEMO_ORIGINAL_COVERED_PADDLE_ID = "NB-22ORIGCOV01";

/** Replacement paddle covered under the original warranty (demo). */
export const DEMO_REPLACEMENT_PADDLE_ID = "NB-22REPLACE01";
