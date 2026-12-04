"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CustomerAuthPanel,
  type CustomerInfo,
} from "@/components/CustomerAuthPanel";
import { CustomerLogoutButton } from "@/components/CustomerLogoutButton";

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
      <div className="scan-banner flex flex-wrap items-center justify-between gap-3" role="status">
        <p>
          Signed in as {initialCustomer.email}. If this matches the registration
          email, warranty will activate on refresh. Otherwise sign in with the
          owner account.
        </p>
        <CustomerLogoutButton />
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
