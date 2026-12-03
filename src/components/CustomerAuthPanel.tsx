"use client";

import { useState } from "react";
import { CUSTOMER_PASSWORD_RULES } from "@/lib/customer-password";

export type CustomerInfo = {
  id: number;
  email: string;
  name: string;
};

export function CustomerAuthPanel({
  onAuthed,
  initialMode = "signup",
}: {
  onAuthed: (customer: CustomerInfo) => void;
  initialMode?: "signup" | "signin";
}) {
  const [mode, setMode] = useState<"signup" | "signin">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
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
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        customer?: CustomerInfo;
      };
      if (!res.ok || !data.ok || !data.customer) {
        setError(data.error || "Authentication failed.");
        setLoading(false);
        return;
      }
      onAuthed(data.customer);
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="scan-panel anim-rise-late">
      <h2 className="font-display scan-panel__title">
        {mode === "signup" ? "Create Vetra account" : "Sign in"}
      </h2>
      <p className="scan-panel__lede">
        Warranty registration uses your Vetra customer account.
      </p>
      <div className="mb-5 flex gap-2">
        <button
          type="button"
          className={`region-btn flex-1${mode === "signup" ? " region-btn--active" : ""}`}
          onClick={() => {
            setMode("signup");
            setError(null);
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
          }}
        >
          Sign in
        </button>
      </div>
      <form onSubmit={onSubmit} className="space-y-5">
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
            <p className="mt-2 text-sm text-white/55">{CUSTOMER_PASSWORD_RULES}</p>
          ) : null}
        </div>
        {error ? (
          <div className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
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
