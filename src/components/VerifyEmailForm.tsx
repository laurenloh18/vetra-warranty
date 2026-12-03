"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function VerifyEmailForm({
  paddleId,
  initialEmail = "",
  initialCode = "",
}: {
  paddleId: string;
  initialEmail?: string;
  initialCode?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState(initialCode);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(`vetra-verify:${paddleId}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { email?: string; code?: string };
      if (parsed.email) setEmail(parsed.email);
      if (parsed.code) setCode(parsed.code);
      sessionStorage.removeItem(`vetra-verify:${paddleId}`);
    } catch {
      /* ignore */
    }
  }, [paddleId]);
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
        code?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not request a code.");
        setSending(false);
        return;
      }
      if (data.code) {
        setCode(data.code);
        setInfo(
          "Verification code issued. Enter it below to confirm your email.",
        );
      } else {
        setInfo(data.message || "Check your email for a verification code.");
      }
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
          <label htmlFor="verify-code">Verification code</label>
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
              {sending ? "Sending…" : "Send code"}
            </button>
          </div>
        </div>
      </div>
      {info ? (
        <div className="rounded-2xl border border-ink/10 bg-ink/5 px-4 py-3 text-sm">
          {info}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}
      <button className="btn" type="submit" disabled={loading}>
        {loading ? "Verifying…" : "Verify email"}
      </button>
    </form>
  );
}
