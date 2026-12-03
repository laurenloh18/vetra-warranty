"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CustomerAuthPanel,
  type CustomerInfo,
} from "@/components/CustomerAuthPanel";

export function PendingActivatePanel({
  initialCustomer = null,
}: {
  initialCustomer?: CustomerInfo | null;
}) {
  const router = useRouter();

  useEffect(() => {
    if (initialCustomer) {
      router.refresh();
    }
  }, [initialCustomer, router]);

  if (initialCustomer) {
    return (
      <div className="scan-banner" role="status">
        Signed in as {initialCustomer.email}. If this matches the registration
        email, warranty will activate on refresh. Otherwise sign in with the
        owner account.
      </div>
    );
  }

  return (
    <CustomerAuthPanel
      initialMode="signin"
      onAuthed={() => {
        router.refresh();
      }}
    />
  );
}
