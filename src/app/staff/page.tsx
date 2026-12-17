import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { StaffSearch } from "@/components/StaffSearch";
import { getStaffSession } from "@/lib/auth";
import { batchStats, listFlaggedPaddles, listClaims } from "@/lib/paddles";
import { formatDisplayDateTime } from "@/lib/warranty";

export const dynamic = "force-dynamic";

export default async function StaffDashboardPage() {
  const session = await getStaffSession();
  if (!session) redirect("/staff/login");

  const [stats, flagged, openClaims] = await Promise.all([
    batchStats(),
    listFlaggedPaddles(),
    listClaims("open"),
  ]);

  return (
    <>
      <main className="mx-auto w-full max-w-5xl px-5 py-10 md:px-10">
        <h1 className="font-display text-5xl">Staff dashboard</h1>
        <p className="mt-2 text-muted">Welcome, {session.name}.</p>

        <div className="surface mt-8 rounded-3xl p-6">
          <h2 className="font-display text-2xl">Paddle lookup</h2>
          <div className="mt-4">
            <StaffSearch />
          </div>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="surface rounded-3xl p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Batch IDs
            </p>
            <p className="font-display mt-2 text-4xl">
              {stats?.paddle_count?.toLocaleString() ?? "—"}
            </p>
          </div>
          <div className="surface rounded-3xl p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Registered
            </p>
            <p className="font-display mt-2 text-4xl">
              {stats?.warranty_registered?.toLocaleString() ?? "—"}
            </p>
            <p className="mt-1 text-sm text-muted">
              {stats?.registered_customers != null
                ? `${stats.registered_customers.toLocaleString()} ${
                    stats.registered_customers === 1 ? "person" : "people"
                  }`
                : "Warranty holders"}
            </p>
          </div>
          <div className="surface rounded-3xl p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Flagged
            </p>
            <p className="font-display mt-2 text-4xl">{flagged.length}</p>
          </div>
          <div className="surface rounded-3xl p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Open claims
            </p>
            <p className="font-display mt-2 text-4xl">{openClaims.length}</p>
          </div>
        </div>

        <p className="mt-4 text-sm text-muted">
          Recent registrations (including QA):{" "}
          <Link href="/staff/registrations" className="font-semibold underline">
            View registrations →
          </Link>
        </p>

        <section className="mt-10">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-3xl">Flagged paddles</h2>
            <Link href="/staff/claims" className="text-sm font-semibold underline">
              Claims queue →
            </Link>
          </div>
          <div className="mt-4 overflow-x-auto rounded-3xl border border-line bg-white/50">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3">Paddle</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Submitted</th>
                </tr>
              </thead>
              <tbody>
                {flagged.length === 0 ? (
                  <tr>
                    <td className="px-4 py-6 text-muted" colSpan={4}>
                      No flagged paddles.
                    </td>
                  </tr>
                ) : (
                  flagged.map((row) => (
                    <tr key={row.id} className="border-t border-line">
                      <td className="px-4 py-3">
                        <Link
                          className="font-semibold underline-offset-2 hover:underline"
                          href={`/staff/paddles/${row.id}`}
                        >
                          {row.id}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        {row.customer_name || row.customer_email ? (
                          <>
                            {row.customer_name ? (
                              <span className="font-semibold">
                                {row.customer_name}
                              </span>
                            ) : null}
                            {row.customer_name && row.customer_email
                              ? " · "
                              : null}
                            {row.customer_email ?? ""}
                            {row.customer_phone ? (
                              <div className="text-xs text-muted">
                                {row.customer_phone}
                              </div>
                            ) : null}
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {(row.flags ?? []).join(", ") ||
                          row.attempt_reason?.replace(/_/g, " ") ||
                          "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatDisplayDateTime(row.submitted_at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
