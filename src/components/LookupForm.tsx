"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LookupForm() {
  const router = useRouter();
  const [id, setId] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = id.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/warranty/${cleaned}`);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
      <input
        className="flex-1 rounded-[0.85rem] border border-line bg-white/80 px-4 py-3 outline-none focus:border-solar/60"
        placeholder="Paddle ID (e.g. VP-…)"
        value={id}
        onChange={(e) => setId(e.target.value)}
        aria-label="Paddle ID"
      />
      <button className="btn btn-solar" type="submit">
        Check authenticity
      </button>
    </form>
  );
}
