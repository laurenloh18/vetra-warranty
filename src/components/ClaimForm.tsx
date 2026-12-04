"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CustomerAuthPanel,
  type CustomerInfo,
} from "@/components/CustomerAuthPanel";
import { CustomerLogoutButton } from "@/components/CustomerLogoutButton";

export function ClaimForm({
  paddleId,
  initialCustomer = null,
}: {
  paddleId: string;
  initialCustomer?: CustomerInfo | null;
}) {
  const router = useRouter();
  const [customer, setCustomer] = useState<CustomerInfo | null>(
    initialCustomer,
  );
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setCustomer(initialCustomer);
  }, [initialCustomer]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const body = new FormData();
      body.set("description", description);
      if (photo) body.set("photo", photo);
      const res = await fetch(`/api/warranty/${paddleId}/claims`, {
        method: "POST",
        body,
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not submit claim.");
        setLoading(false);
        return;
      }
      setDone(true);
      setLoading(false);
      // Hard reload so the page swaps to the one-claim “already submitted” state.
      window.location.assign(`/warranty/${paddleId}#claim`);
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="scan-banner" role="status">
        Your claim has already been submitted. We&apos;ll be in contact soon.
      </div>
    );
  }

  if (!customer) {
    return (
      <CustomerAuthPanel
        initialMode="signin"
        onAuthed={(c) => {
          setCustomer(c);
          router.refresh();
        }}
      />
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/75">
        <p>
          Signed in as{" "}
          <span className="font-semibold text-white">{customer.name}</span> ·{" "}
          {customer.email}
        </p>
        <CustomerLogoutButton />
      </div>
      <div className="field">
        <label htmlFor="claim-desc">What happened?</label>
        <textarea
          id="claim-desc"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="claim-photo">Photo (optional, max 2MB)</label>
        <input
          id="claim-photo"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
        />
      </div>
      {error ? (
        <div className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}
      <button className="btn btn-solar" type="submit" disabled={loading}>
        {loading ? "Submitting…" : "Submit claim"}
      </button>
    </form>
  );
}
