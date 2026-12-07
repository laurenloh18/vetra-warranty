import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { getStaffSession } from "@/lib/auth";
import { batchStats } from "@/lib/paddles";
import { FIRST_BATCH_ID, PUBLIC_WARRANTY_BASE } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function StaffFactoryPage() {
  const session = await getStaffSession();
  if (!session) redirect("/staff/login");

  const stats = await batchStats();

  return (
    <>
      <main className="mx-auto max-w-3xl px-5 py-10 md:px-10">
        <h1 className="font-display text-5xl">Factory export</h1>
        <p className="mt-2 text-muted">
          Download paddle IDs and full NFC URLs for chip programming.
        </p>

        <div className="surface mt-8 rounded-3xl p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Batch
          </p>
          <h2 className="font-display mt-1 text-3xl">
            {stats?.label ?? FIRST_BATCH_ID}
          </h2>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 text-sm">
            <div>
              <dt className="text-muted">Batch ID</dt>
              <dd className="font-semibold">{stats?.batch_id ?? FIRST_BATCH_ID}</dd>
            </div>
            <div>
              <dt className="text-muted">IDs generated</dt>
              <dd className="font-semibold">
                {stats?.paddle_count?.toLocaleString() ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted">URL pattern</dt>
              <dd className="font-semibold break-all">
                {PUBLIC_WARRANTY_BASE}/{"{PADDLE_ID}"}
              </dd>
            </div>
          </dl>

          <a
            className="btn btn-solar mt-8 inline-flex"
            href={`/api/staff/factory-csv?batch=${encodeURIComponent(FIRST_BATCH_ID)}`}
          >
            Download CSV ({stats?.paddle_count?.toLocaleString() ?? 2000} rows)
          </a>

          <div className="mt-8 rounded-2xl bg-ink/5 p-4 text-sm text-muted">
            <p className="font-semibold text-ink">CSV columns</p>
            <p className="mt-1 font-mono text-xs">
              paddle_id,product,colour,core,nfc_url
            </p>
            <p className="mt-3">
              Project Nebula batch: 1000 Grey (MPP, <code>NB-1…</code>) + 1000
              Blue (EPP, <code>NB-2…</code>).
            </p>
            <p className="mt-2">
              Example:{" "}
              <code className="text-ink break-all">
                NB-12SAMPLEMYA,Project Nebula,Grey,MPP Nova Core,
                {PUBLIC_WARRANTY_BASE}/NB-12SAMPLEMYA
              </code>
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
