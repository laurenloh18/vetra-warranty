"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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
    const reason =
      action === "revoke"
        ? window.prompt("Reason for revoke?") || "Revoked by staff"
        : undefined;
    if (action === "revoke" && reason === null) return;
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

export function StaffClaimActions({ claimId }: { claimId: number }) {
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
      {["in_review", "approved", "denied", "closed"].map((s) => (
        <button
          key={s}
          type="button"
          className="btn btn-ghost !px-3 !py-2 text-xs"
          disabled={busy}
          onClick={() => setStatus(s)}
        >
          {s.replace("_", " ")}
        </button>
      ))}
    </div>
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
