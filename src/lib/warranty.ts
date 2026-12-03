import { addMonths, differenceInCalendarDays, format, parseISO } from "date-fns";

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
