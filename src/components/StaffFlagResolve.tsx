"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export type StaffRetailerOption = {
  id: number;
  name: string;
  city: string | null;
  authorized: boolean;
};

/** Plain-English why this paddle is flagged (attempt reason + soft flags). */
export function describeFlagReason(opts: {
  attemptReason?: string | null;
  attemptedRetailerName?: string | null;
  registrationFlags?: string[] | null;
}): string {
  const parts: string[] = [];
  const reason = (opts.attemptReason || "").trim();
  const store = (opts.attemptedRetailerName || "").trim();

  if (reason === "unauthorized_retailer") {
    parts.push(
      store
        ? `Blocked: customer chose an unauthorized retailer (${store}).`
        : "Blocked: customer chose an unauthorized retailer.",
    );
  } else if (reason === "duplicate_registration_attempt") {
    parts.push(
      store
        ? `Blocked: someone tried to register a paddle that is already registered (via ${store}).`
        : "Blocked: someone tried to register a paddle that is already registered.",
    );
  } else if (reason === "missing_ownership_verification") {
    parts.push(
      "Blocked: registration did not match the verified owner account for this paddle.",
    );
  } else if (reason) {
    parts.push(`Flagged from attempt: ${reason.replace(/_/g, " ")}.`);
  }

  const flags = (opts.registrationFlags || []).filter(Boolean);
  for (const flag of flags) {
    if (flag === "unauthorized_retailer" && reason === "unauthorized_retailer") {
      continue;
    }
    if (flag === "future_purchase_date") {
      parts.push("Soft flag: purchase date is in the future.");
    } else if (flag === "purchase_over_one_year_ago") {
      parts.push("Soft flag: purchase date is more than one year ago.");
    } else if (flag === "suspicious_date") {
      parts.push("Soft flag: purchase date looks invalid.");
    } else if (flag === "repeated_failed_attempts") {
      parts.push("Soft flag: repeated failed registration attempts.");
    } else if (flag === "duplicate_registration_attempt") {
      parts.push("Soft flag: duplicate registration attempt.");
    } else {
      parts.push(`Soft flag: ${flag.replace(/_/g, " ")}.`);
    }
  }

  if (parts.length === 0) {
    return "Flagged for staff review.";
  }
  return parts.join(" ");
}

export function StaffFlagResolve({
  paddleId,
  initial,
  retailers,
}: {
  paddleId: string;
  initial: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    purchaseDate: string;
    retailerId: number | null;
    country: string;
    hasRegistration: boolean;
    /** Retailer the customer picked on the blocked attempt (may be unauthorized). */
    attemptedRetailerName?: string | null;
    attemptReason?: string | null;
    registrationFlags?: string[] | null;
  };
  retailers: StaffRetailerOption[];
}) {
  const router = useRouter();
  const authorized = retailers.filter((r) => r.authorized);
  const [customerName, setCustomerName] = useState(initial.customerName);
  const [customerEmail, setCustomerEmail] = useState(initial.customerEmail);
  const [customerPhone, setCustomerPhone] = useState(initial.customerPhone);
  const [purchaseDate, setPurchaseDate] = useState(initial.purchaseDate);
  const [retailerId, setRetailerId] = useState(
    String(
      initial.retailerId &&
        authorized.some((r) => r.id === initial.retailerId)
        ? initial.retailerId
        : authorized[0]?.id || "",
    ),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const flagReason = describeFlagReason({
    attemptReason: initial.attemptReason,
    attemptedRetailerName: initial.attemptedRetailerName,
    registrationFlags: initial.registrationFlags,
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await fetch(`/api/staff/paddle/${paddleId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "resolve_flag",
        customerName,
        customerEmail,
        customerPhone,
        purchaseDate,
        retailerId: Number(retailerId),
        country: initial.country || "MY",
      }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setBusy(false);
    if (!res.ok || !data.ok) {
      setError(data.error || "Could not approve registration.");
      return;
    }
    setMessage(
      initial.hasRegistration
        ? "Flag cleared — paddle is registered."
        : "Approved — paddle is now registered.",
    );
    router.refresh();
  }

  return (
    <form className="mt-6 space-y-4 border-t border-line pt-6" onSubmit={onSubmit}>
      <h3 className="font-display text-xl">Edit &amp; approve</h3>
      <p className="text-sm text-muted">
        Update customer details if needed, pick an authorized retailer, then
        approve. Unauthorized stores stay out of the picker on purpose.
      </p>
      <div
        className="rounded-2xl border border-danger/25 bg-danger/5 px-4 py-3 text-sm"
        role="status"
      >
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
          Why flagged
        </p>
        <p className="mt-1 font-semibold text-ink">{flagReason}</p>
        {initial.attemptedRetailerName &&
        initial.attemptReason !== "unauthorized_retailer" ? (
          <p className="mt-1 text-muted">
            Attempted retailer: {initial.attemptedRetailerName}
          </p>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="staff-cust-name">Customer name</label>
          <input
            id="staff-cust-name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="staff-cust-email">Email</label>
          <input
            id="staff-cust-email"
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="staff-cust-phone">Phone</label>
          <input
            id="staff-cust-phone"
            type="tel"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="staff-purchase">Purchase date</label>
          <input
            id="staff-purchase"
            type="date"
            value={purchaseDate}
            onChange={(e) => setPurchaseDate(e.target.value)}
            required
          />
        </div>
        <div className="field sm:col-span-2">
          <label htmlFor="staff-retailer">Authorized retailer</label>
          <select
            id="staff-retailer"
            value={retailerId}
            onChange={(e) => setRetailerId(e.target.value)}
            required
          >
            {authorized.length === 0 ? (
              <option value="">No authorized retailers</option>
            ) : (
              authorized.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.city ? ` — ${r.city}` : ""}
                </option>
              ))
            )}
          </select>
        </div>
      </div>
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-muted">{message}</p> : null}
      <button className="btn" type="submit" disabled={busy || !retailerId}>
        {busy
          ? "Saving…"
          : initial.hasRegistration
            ? "Save & clear flag"
            : "Approve & register"}
      </button>
    </form>
  );
}
