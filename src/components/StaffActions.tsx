"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function StaffPaddleActions({
  paddleId,
  status,
}: {
  paddleId: string;
  status: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run(action: "revoke" | "clear_flag") {
    let reason: string | undefined;
    if (action === "revoke") {
      // prompt() returns null when Cancel is clicked — abort with no revoke.
      const entered = window.prompt("Reason for revoke?");
      if (entered === null) return;
      reason = entered.trim() || "Revoked by staff";
    }
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/staff/paddle/${paddleId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reason }),
    });
    setBusy(false);
    if (!res.ok) {
      setMessage("Action failed");
      return;
    }
    setMessage(action === "revoke" ? "Paddle revoked." : "Flag cleared.");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-3">
      {status === "flagged" ? (
        <button
          className="btn"
          type="button"
          disabled={busy}
          onClick={() => run("clear_flag")}
        >
          Clear flag
        </button>
      ) : null}
      {status !== "revoked" ? (
        <button
          className="btn btn-ghost"
          type="button"
          disabled={busy}
          onClick={() => run("revoke")}
        >
          Revoke paddle
        </button>
      ) : null}
      {message ? <p className="w-full text-sm text-muted">{message}</p> : null}
    </div>
  );
}

const CLAIM_STATUS_ACTIONS = [
  { id: "in_review", label: "In review", className: "claim-action claim-action--review" },
  { id: "approved", label: "Approved", className: "claim-action claim-action--approved" },
  { id: "denied", label: "Denied", className: "claim-action claim-action--denied" },
  { id: "closed", label: "Closed", className: "claim-action claim-action--closed" },
] as const;

export function StaffClaimActions({
  claimId,
  currentStatus,
}: {
  claimId: number;
  currentStatus?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function setStatus(status: string) {
    setBusy(true);
    await fetch(`/api/staff/claims/${claimId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-2">
      {CLAIM_STATUS_ACTIONS.map((s) => (
        <button
          key={s.id}
          type="button"
          className={`${s.className}${currentStatus === s.id ? " claim-action--current" : ""}`}
          disabled={busy || currentStatus === s.id}
          onClick={() => setStatus(s.id)}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}

export function StaffReplacementLink({
  claimId,
  originalPaddleId,
  replacementPaddleId,
}: {
  claimId: number;
  originalPaddleId: string;
  replacementPaddleId?: string | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (replacementPaddleId) {
    return (
      <div className="staff-replacement">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
          Replacement paddle
        </p>
        <p className="mt-1 text-sm">
          Linked{" "}
          <a
            className="font-semibold underline underline-offset-2"
            href={`/staff/paddles/${replacementPaddleId}`}
          >
            {replacementPaddleId}
          </a>{" "}
          → covers under{" "}
          <span className="font-semibold">{originalPaddleId}</span>
        </p>
      </div>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/staff/claims/${claimId}/replacement`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ replacementPaddleId: value }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setBusy(false);
    if (!res.ok || !data.ok) {
      setMessage(data.error || "Could not link replacement.");
      return;
    }
    setValue("");
    setMessage("Replacement linked.");
    router.refresh();
  }

  return (
    <form className="staff-replacement" onSubmit={onSubmit}>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">
        Link replacement paddle
      </p>
      <p className="mt-1 text-sm text-muted">
        Enter an unregistered factory NFC ID. It will show as Replacement under
        the original coverage.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          className="staff-replacement__input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="NB-…"
          autoComplete="off"
          spellCheck={false}
          disabled={busy}
          required
        />
        <button className="btn" type="submit" disabled={busy || !value.trim()}>
          {busy ? "Linking…" : "Link replacement"}
        </button>
      </div>
      {message ? <p className="mt-2 text-sm text-muted">{message}</p> : null}
    </form>
  );
}

export function StaffLogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="text-sm font-semibold opacity-70 hover:opacity-100"
      onClick={async () => {
        await fetch("/api/staff/logout", { method: "POST" });
        router.push("/staff/login");
        router.refresh();
      }}
    >
      Sign out
    </button>
  );
}
