"use client";

import { useState } from "react";
import {
  CUSTOMER_PASSWORD_CRITERIA,
  CUSTOMER_PASSWORD_ERROR_INTRO,
} from "@/lib/customer-password";

export type CustomerInfo = {
  id: number;
  email: string;
  name: string;
  emailVerified?: boolean;
};

type AuthResponse = {
  ok?: boolean;
  error?: string;
  message?: string;
  needsVerification?: boolean;
  email?: string;
  customer?: CustomerInfo;
};

export function CustomerAuthPanel({
  onAuthed,
  initialMode = "signup",
}: {
  onAuthed: (customer: CustomerInfo) => void;
  initialMode?: "signup" | "signin";
}) {
  const [mode, setMode] = useState<"signup" | "signin">(initialMode);
  const [step, setStep] = useState<"credentials" | "verify">("credentials");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function onSubmitCredentials(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch(
        mode === "signup" ? "/api/customer/signup" : "/api/customer/login",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            mode === "signup"
              ? { name, email, password }
              : { email, password },
          ),
        },
      );
      const data = (await res.json()) as AuthResponse;
      if (!res.ok || !data.ok) {
        setError(data.error || "Authentication failed.");
        setLoading(false);
        return;
      }
      if (data.needsVerification) {
        const target = data.email || email.trim().toLowerCase();
        setPendingEmail(target);
        setStep("verify");
        setInfo(
          data.message ||
            "Enter the verification code sent to your email.",
        );
        setLoading(false);
        return;
      }
      if (!data.customer) {
        setError("Authentication failed.");
        setLoading(false);
        return;
      }
      onAuthed(data.customer);
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function onSubmitCode(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch("/api/customer/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingEmail, code }),
      });
      const data = (await res.json()) as AuthResponse;
      if (!res.ok || !data.ok || !data.customer) {
        setError(data.error || "Could not verify email.");
        setLoading(false);
        return;
      }
      onAuthed(data.customer);
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  async function onResend() {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await fetch("/api/customer/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingEmail, password }),
      });
      const data = (await res.json()) as AuthResponse & {
        autoVerified?: boolean;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not resend code.");
        setLoading(false);
        return;
      }
      setInfo(data.message || "If needed, a new code was sent.");
      setLoading(false);
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  const passwordError = Boolean(
    error && error.includes(CUSTOMER_PASSWORD_ERROR_INTRO),
  );

  if (step === "verify") {
    return (
      <div className="scan-panel anim-rise-late">
        <h2 className="font-display scan-panel__title">Verify your email</h2>
        <p className="scan-panel__lede">
          We sent a 6-digit code to <strong>{pendingEmail}</strong>. Enter it
          to finish signing in.
        </p>
        <form onSubmit={onSubmitCode} className="space-y-5">
          <div className="field">
            <label htmlFor="customer-verify-code">Verification code</label>
            <input
              id="customer-verify-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              minLength={6}
              maxLength={8}
            />
          </div>
          {info ? (
            <div className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-sm text-white/75">
              {info}
            </div>
          ) : null}
          {error ? (
            <div className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
              {error}
            </div>
          ) : null}
          <button className="btn btn-solar w-full" type="submit" disabled={loading}>
            {loading ? "Verifying…" : "Verify email"}
          </button>
          <button
            type="button"
            className="w-full text-sm font-semibold text-white/70 underline-offset-2 hover:text-white hover:underline"
            onClick={onResend}
            disabled={loading}
          >
            Resend code
          </button>
          <button
            type="button"
            className="w-full text-sm text-white/50 hover:text-white/80"
            onClick={() => {
              setStep("credentials");
              setCode("");
              setError(null);
              setInfo(null);
            }}
            disabled={loading}
          >
            Back
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="scan-panel anim-rise-late">
      <h2 className="font-display scan-panel__title">
        {mode === "signup" ? "Create your Vetra account" : "Sign in"}
      </h2>
      <p className="scan-panel__lede">
        Warranty registration uses your Vetra account. We verify your email
        after you set a password.
      </p>
      <div className="mb-5 flex gap-2">
        <button
          type="button"
          className={`region-btn flex-1${mode === "signup" ? " region-btn--active" : ""}`}
          onClick={() => {
            setMode("signup");
            setError(null);
            setInfo(null);
          }}
        >
          Sign up
        </button>
        <button
          type="button"
          className={`region-btn flex-1${mode === "signin" ? " region-btn--active" : ""}`}
          onClick={() => {
            setMode("signin");
            setError(null);
            setInfo(null);
          }}
        >
          Sign in
        </button>
      </div>
      <form onSubmit={onSubmitCredentials} className="space-y-5">
        {mode === "signup" ? (
          <div className="field">
            <label htmlFor="customer-name">Name</label>
            <input
              id="customer-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="name"
            />
          </div>
        ) : null}
        <div className="field">
          <label htmlFor="customer-email">Email</label>
          <input
            id="customer-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </div>
        <div className="field">
          <label htmlFor="customer-password">Password</label>
          <input
            id="customer-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete={
              mode === "signup" ? "new-password" : "current-password"
            }
          />
          {mode === "signup" ? (
            <div
              className={`mt-2 text-sm ${passwordError ? "text-danger" : "text-white/55"}`}
            >
              <p className="font-medium">Password must:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {CUSTOMER_PASSWORD_CRITERIA.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        {error && !passwordError ? (
          <div className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </div>
        ) : null}
        {passwordError ? (
          <div className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger whitespace-pre-line">
            {error}
          </div>
        ) : null}
        <button className="btn btn-solar w-full" type="submit" disabled={loading}>
          {loading
            ? mode === "signup"
              ? "Creating…"
              : "Signing in…"
            : mode === "signup"
              ? "Create account"
              : "Sign in"}
        </button>
      </form>
    </div>
  );
}
