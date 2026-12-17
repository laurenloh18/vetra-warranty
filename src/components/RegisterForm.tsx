"use client";

import { useEffect, useMemo, useState } from "react";
import type { CustomerInfo } from "@/components/CustomerAuthPanel";
import { CustomerLogoutButton } from "@/components/CustomerLogoutButton";
import { parsePurchaseDateInput } from "@/lib/warranty";

type RetailerOption = {
  id: number;
  name: string;
  city: string | null;
  authorized: boolean;
};

/** Malaysia-only registration — other regions redirect via RegionChooser. */
const REGISTER_COUNTRY = "MY" as const;

function formatPurchaseDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function RegisterForm({
  paddleId,
  customer,
}: {
  paddleId: string;
  customer: CustomerInfo;
}) {
  const [retailers, setRetailers] = useState<RetailerOption[]>([]);
  const [retailerId, setRetailerId] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingRetailers, setLoadingRetailers] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingRetailers(true);
    setRetailerId("");
    fetch(`/api/retailers?country=${REGISTER_COUNTRY}`)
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
  }, []);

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
      setError("Please select a retailer.");
      return;
    }
    const purchaseDateIso = parsePurchaseDateInput(purchaseDate);
    if (!purchaseDateIso) {
      setError("Enter purchase date as dd/mm/yyyy.");
      return;
    }
    if (!acceptedPolicies) {
      setError(
        "Please confirm you agree to the Terms and Conditions and have read the Warranty Policy.",
      );
      return;
    }
    setLoading(true);
    try {
      const body = new FormData();
      body.set("country", REGISTER_COUNTRY);
      body.set("retailerId", retailerId);
      body.set("purchaseDate", purchaseDateIso);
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
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Registration failed.");
        setLoading(false);
        return;
      }
      // Hard navigate so the success page re-reads paddle/registration
      // (soft App Router transitions can keep a stale Unregistered chip).
      window.location.assign(`/warranty/${paddleId}?registered=1`);
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="anim-rise-late mt-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/75">
        <p>
          Registering as{" "}
          <span className="font-semibold text-white">{customer.name}</span> ·{" "}
          {customer.email}
        </p>
        <CustomerLogoutButton />
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="field">
          <label htmlFor="retailer">Retailer</label>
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
              <option key={r.id} value={r.id}>
                {r.name}
                {r.city ? ` — ${r.city}` : ""}
                {!r.authorized ? " (not authorized)" : ""}
              </option>
            ))}
          </select>
          {authorizedCount === 0 ? (
            <p className="text-sm text-warn">
              No authorized retailers for Malaysia yet. Contact Vetra.
            </p>
          ) : (
            <p className="text-sm text-muted">
              Unauthorized retailers are blocked on submit and flagged for
              staff.
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="purchaseDate">Purchase date</label>
          <input
            id="purchaseDate"
            type="text"
            inputMode="numeric"
            placeholder="dd/mm/yyyy"
            autoComplete="off"
            value={purchaseDate}
            onChange={(e) =>
              setPurchaseDate(formatPurchaseDateInput(e.target.value))
            }
            required
            pattern="\d{2}/\d{2}/\d{4}"
            maxLength={10}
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

      <label className="flex items-start gap-3 text-sm text-white/75">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 shrink-0 accent-[var(--solar)]"
          checked={acceptedPolicies}
          onChange={(e) => setAcceptedPolicies(e.target.checked)}
          required
        />
        <span>
          I agree to the{" "}
          <a
            href="#"
            className="policy-link"
            onClick={(e) => e.preventDefault()}
          >
            Terms and Conditions
          </a>{" "}
          and confirm I have read the{" "}
          <a
            href="#"
            className="policy-link"
            onClick={(e) => e.preventDefault()}
          >
            Warranty Policy
          </a>
          .
        </span>
      </label>

      {error ? (
        <div className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      <button
        className="btn btn-solar"
        type="submit"
        disabled={loading || !acceptedPolicies}
      >
        {loading ? "Activating…" : "Activate 6-month warranty"}
      </button>
      <p className="text-sm text-muted">
        Warranty starts on your purchase date and runs for 6 months.
      </p>
    </form>
  );
}
