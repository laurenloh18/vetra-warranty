import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { StaffClaimActions } from "@/components/StaffActions";
import { getStaffSession } from "@/lib/auth";
import { listClaims } from "@/lib/paddles";
import { formatDisplayDate } from "@/lib/warranty";

export const dynamic = "force-dynamic";

export default async function StaffClaimsPage() {
  const session = await getStaffSession();
  if (!session) redirect("/staff/login");

  const claims = await listClaims();

  return (
    <>
      <main className="mx-auto max-w-5xl px-5 py-10 md:px-10">
        <h1 className="font-display text-5xl">Claims queue</h1>
        <p className="mt-2 text-muted">
          Customer warranty claims for registered paddles.
        </p>

        <div className="mt-8 space-y-4">
          {claims.length === 0 ? (
            <div className="surface rounded-3xl p-6 text-muted">
              No claims yet.
            </div>
          ) : (
            claims.map((claim) => (
              <article key={claim.id} className="surface rounded-3xl p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Claim #{claim.id} · {claim.status}
                    </p>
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
                  <StaffClaimActions claimId={claim.id} />
                </div>
                <p className="mt-4 whitespace-pre-wrap text-sm">
                  {claim.description}
                </p>
                {claim.staff_notes ? (
                  <p className="mt-2 text-sm text-muted">
                    Staff notes: {claim.staff_notes}
                  </p>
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
