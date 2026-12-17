import {
  addMonths,
  differenceInCalendarDays,
  format,
  isValid,
  parse,
  parseISO,
} from "date-fns";

/**
 * Accept purchase dates as dd/mm/yyyy (preferred UI) or yyyy-MM-dd (API/ISO).
 * Returns canonical yyyy-MM-dd or null if invalid / future.
 */
export function parsePurchaseDateInput(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  let date: Date | null = null;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(value)) {
    date = parse(value, "dd/MM/yyyy", new Date());
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date = parseISO(value);
  }

  if (!date || !isValid(date)) return null;

  const iso = format(date, "yyyy-MM-dd");
  // Reject values that don't round-trip (e.g. 31/02/2026).
  if (
    /^\d{2}\/\d{2}\/\d{4}$/.test(value) &&
    format(date, "dd/MM/yyyy") !== value
  ) {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) && iso !== value) {
    return null;
  }
  return iso;
}

export function warrantyWindow(purchaseDate: string | Date): {
  starts: string;
  ends: string;
} {
  const start =
    typeof purchaseDate === "string"
      ? parseISO(purchaseDate.slice(0, 10))
      : purchaseDate;
  const ends = addMonths(start, 6);
  return {
    starts: format(start, "yyyy-MM-dd"),
    ends: format(ends, "yyyy-MM-dd"),
  };
}

export function computeRegistrationFlags(input: {
  purchaseDate: string;
  alreadyRegistered: boolean;
  retailerAuthorized: boolean;
  priorAttempts: number;
}): string[] {
  const flags: string[] = [];
  const today = new Date();
  const purchase = parseISO(input.purchaseDate.slice(0, 10));

  if (input.alreadyRegistered) {
    flags.push("duplicate_registration_attempt");
  }
  if (!input.retailerAuthorized) {
    flags.push("unauthorized_retailer");
  }
  if (purchase > today) {
    flags.push("future_purchase_date");
  }
  const daysAgo = differenceInCalendarDays(today, purchase);
  if (daysAgo > 365) {
    flags.push("purchase_over_one_year_ago");
  }
  if (daysAgo < 0) {
    flags.push("suspicious_date");
  }
  if (input.priorAttempts >= 2) {
    flags.push("repeated_failed_attempts");
  }
  return flags;
}

export function formatDisplayDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d =
    typeof value === "string" ? parseISO(String(value).slice(0, 10)) : value;
  return format(d, "d MMM yyyy");
}

/** Staff timestamps: date + hour:minute (no seconds), Malaysia time. */
export function formatDisplayDateTime(
  value: string | Date | null | undefined,
): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-MY", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function isWarrantyActive(
  endsAt: string | Date | null | undefined,
  status: string,
): boolean {
  if (!endsAt || status === "revoked") return false;
  const end =
    typeof endsAt === "string" ? parseISO(String(endsAt).slice(0, 10)) : endsAt;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return end >= today;
}
