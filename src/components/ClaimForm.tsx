"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ClaimForm({
  paddleId,
  defaultName,
  defaultEmail,
}: {
  paddleId: string;
  defaultName?: string;
  defaultEmail?: string;
}) {
  const router = useRouter();
  const [customerName, setCustomerName] = useState(defaultName ?? "");
  const [customerEmail, setCustomerEmail] = useState(defaultEmail ?? "");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const body = new FormData();
      body.set("customerName", customerName);
      body.set("customerEmail", customerEmail);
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
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-success/25 bg-success/5 px-5 py-4 text-success">
        Claim submitted. Vetra staff will review it shortly.
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="field">
          <label htmlFor="claim-name">Name</label>
          <input
            id="claim-name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="claim-email">Email</label>
          <input
            id="claim-email"
            type="email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
            required
          />
        </div>
        <div className="field md:col-span-2">
          <label htmlFor="claim-desc">What happened?</label>
          <textarea
            id="claim-desc"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>
        <div className="field md:col-span-2">
          <label htmlFor="claim-photo">Photo (optional)</label>
          <input
            id="claim-photo"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
          />
        </div>
      </div>
      {error ? (
        <div className="rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}
      <button className="btn" type="submit" disabled={loading}>
        {loading ? "Submitting…" : "Submit claim"}
      </button>
    </form>
  );
}
