import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthenticityMark } from "@/components/AuthenticityMark";
import { ClaimForm } from "@/components/ClaimForm";
import { CustomerShell } from "@/components/CustomerShell";
import { RegisterForm } from "@/components/RegisterForm";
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

  const revoked = paddle.status === "revoked";
  const markVariant = revoked
    ? "danger"
    : awaitingVerify
      ? "pending"
      : "success";

  const headline = revoked
    ? "Paddle revoked"
    : "Verified authentic";

  const genuineLine = revoked
    ? "This paddle ID has been revoked by Vetra and cannot be registered."
    : awaitingVerify
      ? "Genuine Vetra paddle — finish email verification to activate warranty."
      : activated
        ? "This is a genuine Vetra paddle with warranty on file."
        : "This is a genuine Vetra paddle. Register to start your warranty.";

  const statusLabel = revoked
    ? "Revoked"
    : awaitingVerify
      ? "Pending verification"
      : activated
        ? active
          ? "Warranty active"
          : "Warranty ended"
        : "Unregistered";

  const statusClass = revoked
    ? "scan-chip scan-chip--danger"
    : awaitingVerify
      ? "scan-chip scan-chip--warn"
      : activated && active
        ? "scan-chip scan-chip--ok"
        : activated
          ? "scan-chip scan-chip--warn"
          : "scan-chip";

  const ctaHref = revoked
    ? undefined
    : awaitingVerify
      ? "#verify"
      : activated
        ? "#claim"
        : "#register";

  const ctaLabel = revoked
    ? undefined
    : awaitingVerify
      ? "Verify email"
      : activated
        ? "Submit a claim"
        : "Register warranty";

  return (
    <CustomerShell>
      <main className="scan-stage">
        <div className="scan-hero">
          <AuthenticityMark variant={markVariant} />
          <h1 className="anim-rise-delay font-display scan-headline">
            {headline}
          </h1>
          <p className="anim-rise-late scan-genuine">{genuineLine}</p>
          <div className={`anim-rise-late ${statusClass}`}>
            <span className="scan-chip__dot" aria-hidden />
            {statusLabel}
          </div>
          {justRegistered ? (
            <p className="anim-rise-late scan-banner">
              Registration received. Enter the email code to activate coverage.
            </p>
          ) : null}
          {ctaHref && ctaLabel ? (
            <a href={ctaHref} className="anim-rise-late btn btn-solar scan-cta">
              {ctaLabel}
            </a>
          ) : (
            <p className="anim-rise-late scan-support">
              Contact{" "}
              <a href="mailto:support@vetrapickleball.com">
                support@vetrapickleball.com
              </a>{" "}
              if you need help.
            </p>
          )}
          <p className="scan-serial">
            Paddle ID <span>{paddle.id}</span>
          </p>
        </div>

        {!revoked && awaitingVerify ? (
          <section id="verify" className="scan-panel anim-rise-late">
            <h2 className="font-display scan-panel__title">Verify email</h2>
            <p className="scan-panel__lede">
              Use the registration email and the one-time code. Coverage stays
              inactive until this step succeeds.
            </p>
            <VerifyEmailForm paddleId={paddle.id} />
          </section>
        ) : null}

        {!revoked && activated && registration ? (
          <div className="scan-follow">
            <section className="scan-panel anim-rise-late">
              <h2 className="font-display scan-panel__title">Coverage</h2>
              <dl className="scan-meta">
                <div>
                  <dt>Authenticity</dt>
                  <dd>Genuine · Registered</dd>
                </div>
                <div>
                  <dt>Warranty</dt>
                  <dd>{active ? "Active" : "Ended"}</dd>
                </div>
                <div className="scan-meta__wide">
                  <dt>Coverage window</dt>
                  <dd>
                    {formatDisplayDate(registration.warranty_starts_at)} →{" "}
                    {formatDisplayDate(registration.warranty_ends_at)}
                  </dd>
                </div>
              </dl>
              {paddle.status === "flagged" ? (
                <p className="mt-4 text-sm text-warn">
                  Flagged for Vetra staff review.
                </p>
              ) : null}
              <p className="mt-4 text-sm text-white/45">
                Owner identity and purchase details stay private to Vetra staff.
              </p>
            </section>

            <section id="claim" className="scan-panel anim-rise-late">
              <h2 className="font-display scan-panel__title">Submit a claim</h2>
              <p className="scan-panel__lede">
                Prove ownership with the registration email and a one-time code,
                then describe the issue.
              </p>
              <ClaimForm paddleId={paddle.id} />
            </section>
          </div>
        ) : null}

        {!revoked && !awaitingVerify && !activated ? (
          <section id="register" className="scan-panel anim-rise-late">
            <h2 className="font-display scan-panel__title">
              Register warranty
            </h2>
            <p className="scan-panel__lede">
              Choose where you bought your paddle, pick an authorized retailer,
              and upload your receipt. Warranty activates after email
              verification.
            </p>
            <RegisterForm paddleId={paddle.id} />
          </section>
        ) : null}

        <p className="scan-lookup">
          Wrong paddle?{" "}
          <Link href="/warranty" className="underline underline-offset-4">
            Look up another ID
          </Link>
        </p>
      </main>
    </CustomerShell>
  );
}
