"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function CustomerLogoutButton({
  className = "",
  label = "Log out",
  loadingLabel = "Logging out…",
}: {
  className?: string;
  label?: string;
  loadingLabel?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onLogout() {
    setLoading(true);
    try {
      await fetch("/api/customer/logout", { method: "POST" });
      router.refresh();
    } catch {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      className={`underline underline-offset-4 opacity-80 transition hover:opacity-100 ${className}`}
      onClick={onLogout}
      disabled={loading}
    >
      {loading ? loadingLabel : label}
    </button>
  );
}
