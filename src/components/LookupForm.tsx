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
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="field">
        <label htmlFor="paddle-lookup">Paddle ID</label>
        <input
          id="paddle-lookup"
          placeholder="VP-…"
          value={id}
          onChange={(e) => setId(e.target.value)}
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
        />
      </div>
      <button className="btn btn-solar w-full" type="submit">
        Check authenticity
      </button>
    </form>
  );
}
