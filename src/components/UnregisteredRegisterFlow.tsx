"use client";

import { useEffect, useRef, useState } from "react";
import {
  CustomerAuthPanel,
  type CustomerInfo,
} from "@/components/CustomerAuthPanel";
import { RegionChooser } from "@/components/RegionChooser";
import { RegisterForm } from "@/components/RegisterForm";

export function UnregisteredRegisterFlow({
  paddleId,
  initialCustomer = null,
}: {
  paddleId: string;
  initialCustomer?: CustomerInfo | null;
}) {
  const [showRegions, setShowRegions] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [customer, setCustomer] = useState<CustomerInfo | null>(
    initialCustomer,
  );
  const regionRef = useRef<HTMLDivElement>(null);
  const authRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setCustomer(initialCustomer);
  }, [initialCustomer]);

  useEffect(() => {
    if (showRegions) {
      regionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [showRegions]);

  useEffect(() => {
    if (showAuth && !customer) {
      authRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [showAuth, customer]);

  useEffect(() => {
    if (customer && showAuth) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [customer, showAuth]);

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
              setShowAuth(true);
            }}
          />
        </div>
      ) : null}

      {showAuth && !customer ? (
        <div ref={authRef}>
          <CustomerAuthPanel
            onAuthed={(c) => {
              setCustomer(c);
            }}
          />
        </div>
      ) : null}

      {showAuth && customer ? (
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
            receipt. Warranty activates when you submit while signed in.
          </p>
          <RegisterForm paddleId={paddleId} customer={customer} />
        </section>
      ) : null}
    </>
  );
}
