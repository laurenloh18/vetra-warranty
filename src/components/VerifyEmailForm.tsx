"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function VerifyEmailForm({ paddleId }: { paddleId: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function requestCode() {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError("Enter the registration email first.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch(`/api/warranty/${paddleId}/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, action: "request" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || data.ok === false) {
        setError(data.error || "Could not request a code.");
        setSending(false);
        return;
      }
      setInfo(
        data.message ||
          "If that email matches, a verification code was emailed. Check your inbox.",
      );
      setSending(false);
    } catch {
      setError("Network error. Please try again.");
      setSending(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/warranty/${paddleId}/verify-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, action: "confirm" }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Verification failed.");
        setLoading(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="field">
          <label htmlFor="verify-email">Registration email</label>
          <input
            id="verify-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </div>
        <div className="field">
          <label htmlFor="verify-code">Code from email</label>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <input
              id="verify-code"
              className="flex-1"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              inputMode="numeric"
              autoComplete="one-time-code"
            />
            <button
              type="button"
              className="btn"
              disabled={sending}
              onClick={requestCode}
            >
              {sending ? "Sending…" : "Email me a code"}
            </button>
          </div>
        </div>
      </div>
      {info ? (
        <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/80">
          {info}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}
      <button className="btn btn-solar" type="submit" disabled={loading}>
        {loading ? "Verifying…" : "Verify email"}
      </button>
    </form>
  );
}
