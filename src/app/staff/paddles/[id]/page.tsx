import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { StaffPaddleActions } from "@/components/StaffActions";
import { StaffFlagResolve } from "@/components/StaffFlagResolve";
import { StaffSearch } from "@/components/StaffSearch";
import { getStaffSession } from "@/lib/auth";
import {
  getPaddle,
  getPaddleEvents,
  getRegistration,
  getReplacementForOriginal,
  listRegistrationAttempts,
  listRetailersByCountry,
  searchPaddles,
} from "@/lib/paddles";
import { paddleProductLabel } from "@/lib/product";
import { countryDisplayName } from "@/lib/types";
import {
  formatDisplayDate,
  formatDisplayDateTime,
  isWarrantyActive,
} from "@/lib/warranty";

function toDateInputValue(value: string | Date | null | undefined): string {
  if (!value) return "";
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export default async function StaffPaddlePage({ params }: Props) {
  const session = await getStaffSession();
  if (!session) redirect("/staff/login");

  const { id } = await params;
  const paddle = await getPaddle(id);

  if (!paddle) {
    const matches = await searchPaddles(id);
    return (
      <>
        <main className="mx-auto max-w-5xl px-5 py-10 md:px-10">
          <h1 className="font-display text-4xl">Search results</h1>
          <div className="surface mt-6 rounded-3xl p-5">
            <StaffSearch initial={id} />
          </div>
          <ul className="mt-6 space-y-2">
            {matches.length === 0 ? (
              <li className="text-muted">No paddles matched “{id}”.</li>
            ) : (
              matches.map((m) => (
                <li key={m.id}>
                  <Link
                    className="font-semibold underline"
                    href={`/staff/paddles/${m.id}`}
                  >
                    {m.id}
                  </Link>
                  <span className="text-muted">
                    {" "}
                    · {m.status}
                    {m.customer_email ? ` · ${m.customer_email}` : ""}
                  </span>
                </li>
              ))
            )}
          </ul>
        </main>
        <SiteFooter />
      </>
    );
  }

  const [registration, events, linkedReplacement, attempts] = await Promise.all([
    getRegistration(paddle.id),
    getPaddleEvents(paddle.id),
    getReplacementForOriginal(paddle.id),
    listRegistrationAttempts(paddle.id),
  ]);
  const latestAttempt = attempts[0] ?? null;
  const resolveCountry =
    registration?.country || latestAttempt?.country || "MY";
  const retailers = await listRetailersByCountry(resolveCountry);
  const active =
    registration &&
    isWarrantyActive(registration.warranty_ends_at, paddle.status);
  const productLine = paddleProductLabel(paddle);

  return (
    <>
      <main className="mx-auto max-w-5xl px-5 py-10 md:px-10">
        <Link href="/staff" className="text-sm font-semibold text-muted">
          ← Dashboard
        </Link>
        <h1 className="font-display mt-3 text-5xl">{paddle.id}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="badge badge-neutral">{paddle.status}</span>
          {paddle.colour ? (
            <span className="badge badge-neutral">{paddle.colour}</span>
          ) : null}
          {paddle.replaces_paddle_id ? (
            <span className="badge badge-neutral">Replacement</span>
          ) : null}
          {registration ? (
            <span className={`badge ${active ? "badge-ok" : "badge-warn"}`}>
              {active ? "Warranty active" : "Warranty ended"}
            </span>
          ) : null}
        </div>
        {productLine ? (
          <p className="mt-3 text-sm font-semibold">{productLine}</p>
        ) : null}
        {paddle.replaces_paddle_id ? (
          <p className="mt-3 text-sm text-muted">
            Replacement for{" "}
            <Link
              className="font-semibold underline"
              href={`/staff/paddles/${paddle.replaces_paddle_id}`}
            >
              {paddle.replaces_paddle_id}
            </Link>
          </p>
        ) : null}
        {linkedReplacement ? (
          <p className="mt-3 text-sm text-muted">
            Replacement paddle{" "}
            <Link
              className="font-semibold underline"
              href={`/staff/paddles/${linkedReplacement.id}`}
            >
              {linkedReplacement.id}
            </Link>
          </p>
        ) : null}

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section className="surface rounded-3xl p-6">
            <h2 className="font-display text-2xl">Product</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-muted">Product</dt>
                <dd className="font-semibold">
                  {paddle.product || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-muted">Colour</dt>
                <dd className="font-semibold">{paddle.colour || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted">Core</dt>
                <dd className="font-semibold">{paddle.core || "—"}</dd>
              </div>
              <div>
                <dt className="text-muted">Batch</dt>
                <dd className="font-semibold">{paddle.batch_id}</dd>
              </div>
            </dl>
          </section>

          <section className="surface rounded-3xl p-6">
            <h2 className="font-display text-2xl">Registration</h2>
            {registration ? (
              <dl className="mt-4 space-y-3 text-sm">
                <div>
                  <dt className="text-muted">Customer</dt>
                  <dd className="font-semibold">
                    {registration.customer_name} · {registration.customer_email}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Phone</dt>
                  <dd className="font-semibold">
                    {registration.customer_phone || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Purchase channel</dt>
                  <dd className="font-semibold">
                    {countryDisplayName(registration.country)} ·{" "}
                    {registration.retailer_name}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Purchase date</dt>
                  <dd className="font-semibold">
                    {formatDisplayDate(registration.purchase_date)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Warranty window</dt>
                  <dd className="font-semibold">
                    {formatDisplayDate(registration.warranty_starts_at)} →{" "}
                    {formatDisplayDate(registration.warranty_ends_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Flags</dt>
                  <dd className="font-semibold">
                    {(registration.flags ?? []).join(", ") || "None"}
                  </dd>
                </div>
                {registration.receipt_filename ? (
                  <div>
                    <dt className="text-muted">Receipt</dt>
                    <dd>
                      <a
                        className="font-semibold underline"
                        href={`/api/staff/receipt/${paddle.id}`}
                        download
                        rel="noreferrer"
                      >
                        Download {registration.receipt_filename}
                      </a>
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="mt-4 text-muted">
                Not registered yet.
                {attempts.length > 0
                  ? " See registration attempts below for who tried."
                  : ""}
              </p>
            )}
            <div className="mt-6">
              <StaffPaddleActions paddleId={paddle.id} status={paddle.status} />
            </div>
            {paddle.status === "flagged" ? (
              <StaffFlagResolve
                paddleId={paddle.id}
                retailers={retailers.map((r) => ({
                  id: r.id,
                  name: r.name,
                  city: r.city,
                  authorized: r.authorized,
                }))}
                initial={{
                  customerName:
                    registration?.customer_name ||
                    latestAttempt?.customer_name ||
                    "",
                  customerEmail:
                    registration?.customer_email ||
                    latestAttempt?.customer_email ||
                    "",
                  customerPhone:
                    registration?.customer_phone ||
                    latestAttempt?.customer_phone ||
                    "",
                  purchaseDate: toDateInputValue(
                    registration?.purchase_date ||
                      latestAttempt?.purchase_date,
                  ),
                  retailerId: registration?.retailer_id ?? null,
                  country: resolveCountry,
                  hasRegistration: Boolean(registration),
                  attemptedRetailerName: latestAttempt?.retailer_name ?? null,
                  attemptReason: latestAttempt?.reason ?? null,
                  registrationFlags: registration?.flags ?? null,
                }}
              />
            ) : null}
          </section>

          {attempts.length > 0 ? (
            <section className="surface rounded-3xl p-6 lg:col-span-2">
              <h2 className="font-display text-2xl">Registration attempts</h2>
              <p className="mt-2 text-sm text-muted">
                Blocked or flagged tries (unauthorized retailer, duplicate, etc.).
              </p>
              <ul className="mt-4 space-y-4 text-sm">
                {attempts.map((a) => (
                  <li
                    key={a.id}
                    className="rounded-2xl border border-line bg-white/40 px-4 py-3"
                  >
                    <p className="font-semibold capitalize">
                      {a.reason.replace(/_/g, " ")}
                    </p>
                    <p className="mt-1">
                      {a.customer_name || "—"}
                      {a.customer_email ? ` · ${a.customer_email}` : ""}
                      {a.customer_phone ? ` · ${a.customer_phone}` : ""}
                    </p>
                    <p className="text-muted">
                      {a.retailer_name || "—"}
                      {a.purchase_date
                        ? ` · purchase ${formatDisplayDate(a.purchase_date)}`
                        : ""}
                    </p>
                    <p className="mt-1 text-muted">
                      Submitted {formatDisplayDateTime(a.created_at)}
                    </p>
                    {a.receipt_filename ? (
                      <p className="mt-2">
                        <a
                          className="font-semibold underline"
                          href={`/api/staff/attempt-receipt/${a.id}`}
                          download
                          rel="noreferrer"
                        >
                          Download receipt ({a.receipt_filename})
                        </a>
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="surface rounded-3xl p-6">
            <h2 className="font-display text-2xl">Event log</h2>
            <ul className="mt-4 space-y-3 text-sm">
              {events.length === 0 ? (
                <li className="text-muted">No events yet.</li>
              ) : (
                events.map((ev) => (
                  <li key={String(ev.id)} className="border-b border-line pb-3">
                    <p className="font-semibold">{String(ev.event_type)}</p>
                    <p className="text-muted">
                      {String(ev.detail ?? "")}
                      {ev.staff_email ? ` · ${String(ev.staff_email)}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Logged {formatDisplayDateTime(ev.created_at as string | Date)}
                    </p>
                  </li>
                ))
              )}
            </ul>
            <p className="mt-6 text-sm">
              Public page:{" "}
              <Link
                className="underline"
                href={`/warranty/${paddle.id}`}
                target="_blank"
              >
                /warranty/{paddle.id}
              </Link>
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
