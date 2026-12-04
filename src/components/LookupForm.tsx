"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PADDLE_ID_PREFIX, composePaddleId } from "@/lib/ids";

export function LookupForm() {
  const router = useRouter();
  const [suffix, setSuffix] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const fullId = composePaddleId(suffix);
    if (!fullId || fullId === PADDLE_ID_PREFIX) return;
    router.push(`/warranty/${fullId}`);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <div className="field">
        <label htmlFor="paddle-lookup">Paddle ID</label>
        <div className="paddle-id-input">
          <span className="paddle-id-input__prefix" aria-hidden>
            {PADDLE_ID_PREFIX}
          </span>
          <input
            id="paddle-lookup"
            className="paddle-id-input__suffix"
            placeholder="22SAMPLEMYA"
            value={suffix}
            onChange={(e) => {
              const raw = e.target.value.toUpperCase();
              // If they paste a full ID, keep only the part after a known prefix.
              if (raw.startsWith("NB-") || raw.startsWith("VP-")) {
                setSuffix(raw.slice(3));
                return;
              }
              setSuffix(raw.replace(/[^0-9A-Z]/g, ""));
            }}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            autoComplete="off"
            aria-describedby="paddle-lookup-prefix"
          />
          <span id="paddle-lookup-prefix" className="sr-only">
            Prefix {PADDLE_ID_PREFIX} is fixed. Enter the characters after it.
          </span>
        </div>
      </div>
      <button className="btn btn-solar w-full" type="submit">
        Check authenticity
      </button>
    </form>
  );
}
