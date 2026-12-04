import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import {
  StaffClaimActions,
  StaffReplacementLink,
} from "@/components/StaffActions";
import { getStaffSession } from "@/lib/auth";
import { listClaims } from "@/lib/paddles";
import type { ClaimStatus } from "@/lib/types";
import { formatDisplayDate } from "@/lib/warranty";

export const dynamic = "force-dynamic";

const FILTERS: { id: "all" | ClaimStatus; label: string }[] = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "in_review", label: "In review" },
  { id: "approved", label: "Approved" },
  { id: "denied", label: "Denied" },
  { id: "closed", label: "Closed" },
];

function claimStatusClass(status: string): string {
  switch (status) {
    case "open":
      return "claim-badge claim-badge--open";
    case "in_review":
      return "claim-badge claim-badge--review";
    case "approved":
      return "claim-badge claim-badge--approved";
    case "denied":
      return "claim-badge claim-badge--denied";
    case "closed":
      return "claim-badge claim-badge--closed";
    default:
      return "claim-badge";
  }
}

function claimStatusLabel(status: string): string {
  return status.replace(/_/g, " ");
}

type Props = {
  searchParams: Promise<{ status?: string }>;
};

export default async function StaffClaimsPage({ searchParams }: Props) {
  const session = await getStaffSession();
  if (!session) redirect("/staff/login");

  const sp = await searchParams;
  const raw = (sp.status || "all").toLowerCase();
  const filter =
    FILTERS.find((f) => f.id === raw)?.id ??
    ("all" as const);

  const claims =
    filter === "all" ? await listClaims() : await listClaims(filter);

  return (
    <>
      <main className="mx-auto max-w-5xl px-5 py-10 md:px-10">
        <h1 className="font-display text-5xl">Claims queue</h1>
        <p className="mt-2 text-muted">
          Customer warranty claims for registered paddles. After Approve, link a
          replacement paddle ID so the new NFC inherits original coverage.
        </p>

        <div className="claim-filters mt-6" role="tablist" aria-label="Claim status">
          {FILTERS.map((f) => {
            const href =
              f.id === "all" ? "/staff/claims" : `/staff/claims?status=${f.id}`;
            const active = filter === f.id;
            return (
              <Link
                key={f.id}
                href={href}
                role="tab"
                aria-selected={active}
                className={`claim-filter${active ? " claim-filter--active" : ""}`}
              >
                {f.label}
              </Link>
            );
          })}
        </div>

        <div className="mt-8 space-y-4">
          {claims.length === 0 ? (
            <div className="surface rounded-3xl p-6 text-muted">
              No claims in this category.
            </div>
          ) : (
            claims.map((claim) => (
              <article key={claim.id} className="surface rounded-3xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                        Claim #{claim.id}
                      </p>
                      <span className={claimStatusClass(claim.status)}>
                        {claimStatusLabel(claim.status)}
                      </span>
                    </div>
                    <h2 className="mt-1 text-lg font-semibold">
                      <Link
                        className="underline-offset-2 hover:underline"
                        href={`/staff/paddles/${claim.paddle_id}`}
                      >
                        {claim.paddle_id}
                      </Link>
                    </h2>
                    <p className="text-sm text-muted">
                      {claim.customer_name} · {claim.customer_email} ·{" "}
                      {formatDisplayDate(claim.created_at)}
                    </p>
                  </div>
                  <StaffClaimActions
                    claimId={claim.id}
                    currentStatus={claim.status}
                  />
                </div>
                <p className="mt-4 whitespace-pre-wrap text-sm">
                  {claim.description}
                </p>
                {claim.staff_notes ? (
                  <p className="mt-2 text-sm text-muted">
                    Staff notes: {claim.staff_notes}
                  </p>
                ) : null}
                {claim.status === "approved" ? (
                  <div className="mt-4 border-t border-line pt-4">
                    <StaffReplacementLink
                      claimId={claim.id}
                      originalPaddleId={claim.paddle_id}
                      replacementPaddleId={claim.replacement_paddle_id}
                    />
                  </div>
                ) : null}
              </article>
            ))
          )}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
