"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { COUNTRIES, type CountryCode } from "@/lib/types";

type RetailerOption = {
  id: number;
  name: string;
  city: string | null;
  authorized: boolean;
};

export function RegisterForm({ paddleId }: { paddleId: string }) {
  const router = useRouter();
  const [country, setCountry] = useState<CountryCode>("MY");
  const [retailers, setRetailers] = useState<RetailerOption[]>([]);
  const [retailerId, setRetailerId] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingRetailers, setLoadingRetailers] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingRetailers(true);
    setRetailerId("");
    fetch(`/api/retailers?country=${country}`)
      .then((r) => r.json())
      .then((data: { retailers: RetailerOption[] }) => {
        if (!cancelled) setRetailers(data.retailers ?? []);
      })
      .catch(() => {
        if (!cancelled) setRetailers([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRetailers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [country]);

  const authorizedCount = useMemo(
    () => retailers.filter((r) => r.authorized).length,
    [retailers],
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!receipt) {
      setError("Please upload a purchase receipt.");
      return;
    }
    if (!retailerId) {
      setError("Please select an authorized retailer.");
      return;
    }
    setLoading(true);
    try {
      const body = new FormData();
      body.set("country", country);
      body.set("retailerId", retailerId);
      body.set("purchaseDate", purchaseDate);
      body.set("customerName", customerName);
      body.set("customerEmail", customerEmail);
      body.set("customerPhone", customerPhone);
      body.set("receipt", receipt);
      const res = await fetch(`/api/warranty/${paddleId}/register`, {
        method: "POST",
        body,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        flags?: string[];
        verifyCode?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Registration failed.");
        setLoading(false);
        return;
      }
      if (data.verifyCode && typeof window !== "undefined") {
        sessionStorage.setItem(
          `vetra-verify:${paddleId}`,
          JSON.stringify({ email: customerEmail, code: data.verifyCode }),
        );
      }
      router.push(`/warranty/${paddleId}?registered=1`);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="anim-rise-late mt-8 space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="field">
          <label htmlFor="country">Purchase country</label>
          <select
            id="country"
            value={country}
            onChange={(e) => setCountry(e.target.value as CountryCode)}
            required
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="retailer">Authorized retailer</label>
          <select
            id="retailer"
            value={retailerId}
            onChange={(e) => setRetailerId(e.target.value)}
            required
            disabled={loadingRetailers}
          >
            <option value="">
              {loadingRetailers
                ? "Loading…"
                : authorizedCount === 0
                  ? "No authorized retailers listed yet"
                  : "Select retailer"}
            </option>
            {retailers.map((r) => (
              <option key={r.id} value={r.id} disabled={!r.authorized}>
                {r.name}
                {r.city ? ` — ${r.city}` : ""}
                {!r.authorized ? " (not authorized)" : ""}
              </option>
            ))}
          </select>
          {authorizedCount === 0 ? (
            <p className="text-sm text-warn">
              No authorized retailers for this country yet. Choose another
              country or contact Vetra.
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="purchaseDate">Purchase date</label>
          <input
            id="purchaseDate"
            type="date"
            value={purchaseDate}
            onChange={(e) => setPurchaseDate(e.target.value)}
            required
            max={new Date().toISOString().slice(0, 10)}
          />
        </div>
        <div className="field">
          <label htmlFor="receipt">Receipt upload</label>
          <input
            id="receipt"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="name">Your name</label>
          <input
            id="name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            required
            autoComplete="name"
          />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </div>
        <div className="field md:col-span-2">
          <label htmlFor="phone">Phone (optional)</label>
          <input
            id="phone"
            type="tel"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
            autoComplete="tel"
          />
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <button className="btn btn-solar" type="submit" disabled={loading}>
        {loading ? "Activating…" : "Activate 6-month warranty"}
      </button>
      <p className="text-sm text-muted">
        Warranty starts on your purchase date and runs for 6 months. Unauthorized
        retailers are blocked; unusual cases are flagged for Vetra staff.
      </p>
    </form>
  );
}
