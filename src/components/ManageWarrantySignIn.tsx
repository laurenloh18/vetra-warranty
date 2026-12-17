"use client";

import { useRouter } from "next/navigation";
import {
  CustomerAuthPanel,
  type CustomerInfo,
} from "@/components/CustomerAuthPanel";
import { CustomerLogoutButton } from "@/components/CustomerLogoutButton";

/**
 * Sign-in on an already-registered paddle so the owner can manage coverage /
 * claims from another device. Non-owners who sign in stay on the public
 * registered view (no re-register).
 */
export function ManageWarrantySignIn({
  initialCustomer = null,
}: {
  initialCustomer?: CustomerInfo | null;
}) {
  const router = useRouter();

  if (initialCustomer) {
    return (
      <div
        className="scan-banner flex flex-wrap items-center justify-between gap-3"
        role="status"
      >
        <p>
          Signed in as {initialCustomer.email}. This account is not the owner of
          this warranty. Sign out, then sign in with the owner email to manage
          coverage and claims.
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
