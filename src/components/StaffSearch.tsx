"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function StaffSearch({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);

  return (
    <form
      className="flex flex-col gap-3 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        if (!term) return;
        router.push(`/staff/paddles/${encodeURIComponent(term.toUpperCase())}`);
      }}
    >
      <input
        className="flex-1 rounded-[0.85rem] border border-line bg-white/80 px-4 py-3"
        placeholder="Paddle ID, email, or name"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <button className="btn btn-solar" type="submit">
        Look up
      </button>
    </form>
  );
}
