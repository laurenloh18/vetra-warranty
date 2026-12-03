export type CountryCode = "MY" | "JP" | "PH" | "CN" | "HK" | "MO" | "US";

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
  { code: "CN", name: "China" },
  { code: "HK", name: "Hong Kong" },
  { code: "MO", name: "Macau" },
  { code: "US", name: "United States" },
];

export const PUBLIC_WARRANTY_BASE =
  process.env.PUBLIC_WARRANTY_BASE?.trim() ||
  "https://www.vetrapickleball.com/warranty";

export const FIRST_BATCH_SIZE = 2000;
export const FIRST_BATCH_ID = "batch-2026-01";
