import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { getStaffSession } from "@/lib/auth";
import { listRegistrations } from "@/lib/paddles";
import { QA_BATCH_ID } from "@/lib/types";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/warranty";

export const dynamic = "force-dynamic";

function batchLabel(batchId: string, label: string | null): string {
  if (batchId === QA_BATCH_ID) return "QA";
  if (label) return label;
  return batchId;
}

export default async function StaffRegistrationsPage() {
  const session = await getStaffSession();
  if (!session) redirect("/staff/login");

  const rows = await listRegistrations(150);

  return (
    <>
      <main className="mx-auto w-full max-w-5xl px-5 py-10 md:px-10">
        <h1 className="font-display text-5xl">Registrations</h1>
        <p className="mt-2 text-muted">
          Recent warranty registrations across factory and QA paddles (purchase
          date + when they registered). The dashboard REGISTERED card still
          counts the factory batch only.
        </p>

        <div className="mt-8 overflow-x-auto rounded-3xl border border-line bg-white/50">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Paddle</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Purchase</th>
                <th className="px-4 py-3">Registered</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Batch</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-muted" colSpan={6}>
                    No registrations yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.paddle_id} className="border-t border-line">
                    <td className="px-4 py-3">
                      <Link
                        className="font-semibold underline-offset-2 hover:underline"
                        href={`/staff/paddles/${row.paddle_id}`}
                      >
                        {row.paddle_id}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div>{row.customer_name}</div>
                      <div className="text-xs text-muted">
                        {row.customer_email}
                      </div>
                      {row.customer_phone ? (
                        <div className="text-xs text-muted">
                          {row.customer_phone}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {formatDisplayDate(row.purchase_date)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDisplayDateTime(row.registered_at)}
                    </td>
                    <td className="px-4 py-3">
                      {row.paddle_status}
                      {row.flags && row.flags.length > 0 ? (
                        <div className="text-xs text-muted">
                          {row.flags.join(", ")}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {batchLabel(row.batch_id, row.batch_label)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
