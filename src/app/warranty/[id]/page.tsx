import Link from "next/link";
import { notFound } from "next/navigation";
import { ClaimForm } from "@/components/ClaimForm";
import { RegisterForm } from "@/components/RegisterForm";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { VerifyEmailForm } from "@/components/VerifyEmailForm";
import { getPaddle, getRegistration } from "@/lib/paddles";
import {
  formatDisplayDate,
  isWarrantyActive,
} from "@/lib/warranty";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ registered?: string }>;
};

export default async function WarrantyPaddlePage({
  params,
  searchParams,
}: Props) {
  const { id } = await params;
  const sp = await searchParams;
  const paddle = await getPaddle(id);
  if (!paddle) notFound();

  const registration = await getRegistration(paddle.id);
  const hasRegistration = Boolean(registration);
  const justRegistered = sp.registered === "1";
  const emailVerified = Boolean(registration?.email_verified_at);
  const awaitingVerify =
    hasRegistration &&
    (paddle.status === "pending" ||
      !emailVerified ||
      (registration?.flags || []).includes("pending_verification"));
  const activated = hasRegistration && emailVerified && !awaitingVerify;
  const active =
    activated &&
    registration &&
    isWarrantyActive(registration.warranty_ends_at, paddle.status);

  // Public view: never pass owner PII into the tree rendered for anonymous users
  const publicHeadline = paddle.status === "revoked"
    ? "Revoked"
    : awaitingVerify
      ? "Registration pending verification"
      : activated
        ? "Authentic · Registered"
        : "Authentic · Unregistered";

  return (
    <>
      <div className="hero-band">
        <SiteHeader tone="dark" />
        <div className="mx-auto max-w-3xl px-5 pb-14 pt-8 md:px-10">
          <div className="anim-rise authenticity-ring inline-flex rounded-full bg-white/10 px-4 py-2 text-sm font-semibold uppercase tracking-[0.18em] text-solar">
            Genuine Vetra paddle
          </div>
          <h1 className="anim-rise-delay font-display mt-5 text-5xl md:text-7xl">
            {publicHeadline}
          </h1>
          <p className="anim-rise-late mt-4 max-w-xl text-white/70">
            Paddle ID{" "}
            <span className="font-semibold text-white">{paddle.id}</span>
            {paddle.status === "revoked"
              ? " — this paddle has been revoked by Vetra staff."
              : awaitingVerify
                ? " — verify the registration email to activate warranty."
                : activated
                  ? " — warranty status below."
                  : " — register with your receipt to start warranty activation."}
          </p>
        </div>
      </div>

      <main className="mx-auto w-full max-w-3xl px-5 py-10 md:px-10">
        {justRegistered ? (
          <div className="mb-6 rounded-2xl border border-success/25 bg-success/5 px-5 py-4 text-success">
            Registration received. Warranty is not active until you verify your
            email with the one-time code.
          </div>
        ) : null}

        {paddle.status === "revoked" ? (
          <div className="surface rounded-3xl p-6">
            <span className="badge badge-danger">Revoked</span>
            <p className="mt-4 text-muted">
              This paddle cannot be registered or claimed. Contact Vetra support
              if you need help.
            </p>
          </div>
        ) : awaitingVerify ? (
          <section className="surface rounded-3xl p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge badge-warn">Pending email verification</span>
            </div>
            <p className="mt-4 text-muted">
              Enter the email used at registration and the verification code.
              Coverage stays inactive until this step succeeds.
            </p>
            <div className="mt-6">
              <VerifyEmailForm paddleId={paddle.id} />
            </div>
          </section>
        ) : activated && registration ? (
          <div className="space-y-8">
            <section className="surface rounded-3xl p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`badge ${active ? "badge-ok" : "badge-warn"}`}
                >
                  {active ? "Warranty active" : "Warranty ended"}
                </span>
                {paddle.status === "flagged" ? (
                  <span className="badge badge-warn">Flagged for review</span>
                ) : null}
              </div>
              <dl className="mt-6 grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Authenticity
                  </dt>
                  <dd className="mt-1 font-semibold">Genuine · Registered</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Warranty
                  </dt>
                  <dd className="mt-1 font-semibold">
                    {active ? "Active" : "Ended"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Coverage window
                  </dt>
                  <dd className="mt-1 font-semibold">
                    {formatDisplayDate(registration.warranty_starts_at)} →{" "}
                    {formatDisplayDate(registration.warranty_ends_at)}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-sm text-muted">
                Owner identity and purchase details are private to Vetra staff.
              </p>
            </section>

            <section className="surface rounded-3xl p-6">
              <h2 className="font-display text-3xl">Submit a claim</h2>
              <p className="mt-2 text-muted">
                Prove ownership with the registration email and a one-time code,
                then describe the issue.
              </p>
              <div className="mt-6">
                <ClaimForm paddleId={paddle.id} />
              </div>
            </section>
          </div>
        ) : (
          <section className="surface rounded-3xl p-6 md:p-8">
            <h2 className="font-display text-3xl">Register warranty</h2>
            <p className="mt-2 text-muted">
              Choose where you bought your paddle, pick an authorized retailer,
              and upload your receipt. Warranty activates only after email
              verification.
            </p>
            <RegisterForm paddleId={paddle.id} />
          </section>
        )}

        <p className="mt-8 text-sm text-muted">
          Wrong paddle?{" "}
          <Link className="underline underline-offset-4" href="/warranty">
            Look up another ID
          </Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
