"use client";

import { useEffect, useRef, useState } from "react";
import { RegionChooser } from "@/components/RegionChooser";
import { RegisterForm } from "@/components/RegisterForm";

export function UnregisteredRegisterFlow({ paddleId }: { paddleId: string }) {
  const [showRegions, setShowRegions] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const regionRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (showRegions) {
      regionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [showRegions]);

  useEffect(() => {
    if (showForm) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [showForm]);

  return (
    <>
      <div className="scan-cta-block anim-rise-late">
        <button
          type="button"
          className="btn btn-solar scan-cta"
          onClick={() => {
            setShowRegions(true);
          }}
        >
          Register warranty
        </button>
        <p className="scan-serial scan-serial--under-cta">
          Paddle ID <span>{paddleId}</span>
        </p>
      </div>

      {showRegions ? (
        <div ref={regionRef}>
          <RegionChooser
            onSelectMalaysia={() => {
              setShowForm(true);
            }}
          />
        </div>
      ) : null}

      {showForm ? (
        <section
          id="register"
          ref={formRef}
          className="scan-panel anim-rise-late"
        >
          <h2 className="font-display scan-panel__title">
            Register warranty (MY)
          </h2>
          <p className="scan-panel__lede">
            Malaysia registration: pick an authorized retailer and upload your
            receipt. Warranty activates after email verification.
          </p>
          <RegisterForm paddleId={paddleId} />
        </section>
      ) : null}
    </>
  );
}
