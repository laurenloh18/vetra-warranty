"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export type StaffRetailerOption = {
  id: number;
  name: string;
  city: string | null;
  authorized: boolean;
};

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
        approve. This clears the flag and registers the paddle. Unauthorized
        stores are not listed here — that is why the paddle was flagged.
      </p>
      {initial.attemptedRetailerName ? (
        <div className="rounded-2xl border border-line bg-white/40 px-4 py-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Customer attempted retailer
          </p>
          <p className="mt-1 font-semibold">{initial.attemptedRetailerName}</p>
          <p className="mt-1 text-muted">
            Read-only. Choose an authorized retailer below to approve.
          </p>
        </div>
      ) : null}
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
