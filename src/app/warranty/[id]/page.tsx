import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthenticityMark } from "@/components/AuthenticityMark";
import { ClaimForm } from "@/components/ClaimForm";
import { CustomerShell } from "@/components/CustomerShell";
import { PendingActivatePanel } from "@/components/PendingActivatePanel";
import { UnregisteredRegisterFlow } from "@/components/UnregisteredRegisterFlow";
import { getCustomerSession } from "@/lib/customer-auth";
import {
  activatePendingForCustomer,
  getPaddle,
  getRegistration,
} from "@/lib/paddles";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/contact";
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

  const customer = await getCustomerSession();
  if (customer) {
    await activatePendingForCustomer({
      paddleId: paddle.id,
      customerUserId: customer.id,
      customerEmail: customer.email,
    });
  }

  const registration = await getRegistration(paddle.id);
  const hasRegistration = Boolean(registration);
  const justRegistered = sp.registered === "1";
  const emailVerified = Boolean(registration?.email_verified_at);
  const awaitingVerify =
    hasRegistration &&
    (paddle.status === "pending" ||
      !emailVerified ||
      (registration?.flags || []).includes("pending_verification"));
  // Re-read paddle after possible activation
  const livePaddle = (await getPaddle(paddle.id)) ?? paddle;
  const liveRegistration = awaitingVerify
    ? await getRegistration(paddle.id)
    : registration;
  const stillAwaiting =
    Boolean(liveRegistration) &&
    (livePaddle.status === "pending" ||
      !liveRegistration?.email_verified_at ||
      (liveRegistration?.flags || []).includes("pending_verification"));
  const activated =
    Boolean(liveRegistration) &&
    Boolean(liveRegistration?.email_verified_at) &&
    !stillAwaiting;
  const active =
    activated &&
    liveRegistration &&
    isWarrantyActive(liveRegistration.warranty_ends_at, livePaddle.status);

  const revoked = livePaddle.status === "revoked";
  const unregistered = !revoked && !stillAwaiting && !activated;
  const markVariant = revoked
    ? "danger"
    : stillAwaiting
      ? "pending"
      : "success";

  const headline = revoked
    ? "Paddle revoked"
    : "Verified authentic";

  const genuineLine = revoked
    ? "This paddle ID has been revoked by Vetra and cannot be registered."
    : "This is a genuine Vetra Pickleball Paddle. Register your warranty now.";

  const statusLabel = revoked
    ? "Revoked"
    : stillAwaiting
      ? "Pending account link"
      : activated
        ? active
          ? "Warranty active"
          : "Warranty ended"
        : "Unregistered";

  const statusClass = revoked
    ? "scan-chip scan-chip--danger"
    : stillAwaiting
      ? "scan-chip scan-chip--warn"
      : activated && active
        ? "scan-chip scan-chip--ok"
        : activated
          ? "scan-chip scan-chip--warn"
          : "scan-chip";

  const ctaHref = revoked
    ? undefined
    : stillAwaiting
      ? "#activate"
      : activated && active
        ? "#claim"
        : undefined;

  const ctaLabel = revoked
    ? undefined
    : stillAwaiting
      ? "Sign in to activate"
      : activated && active
        ? "Submit a claim"
        : undefined;

  const customerInfo = customer
    ? { id: customer.id, email: customer.email, name: customer.name }
    : null;

  return (
    <CustomerShell>
      <main className="scan-stage">
        <div className={`scan-hero${unregistered ? " scan-hero--register" : ""}`}>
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
              You&apos;re all set! Your warranty is now registered.
            </p>
          ) : null}

          {!unregistered && ctaHref && ctaLabel ? (
            <>
              <a href={ctaHref} className="anim-rise-late btn btn-solar scan-cta">
                {ctaLabel}
              </a>
              <p className="scan-serial scan-serial--under-cta">
                Paddle ID <span>{livePaddle.id}</span>
              </p>
            </>
          ) : null}

          {/* Expired (or other activated-without-CTA) still shows paddle ID. */}
          {!unregistered && !revoked && !stillAwaiting && activated && !active ? (
            <p className="scan-serial anim-rise-late">
              Paddle ID <span>{livePaddle.id}</span>
            </p>
          ) : null}

          {revoked ? (
            <>
              <p className="anim-rise-late scan-support">
                Contact{" "}
                <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a> if you need help.
              </p>
              <p className="scan-serial">
                Paddle ID <span>{livePaddle.id}</span>
              </p>
            </>
          ) : null}
        </div>

        {unregistered ? (
          <UnregisteredRegisterFlow
            paddleId={livePaddle.id}
            initialCustomer={customerInfo}
          />
        ) : null}

        {!revoked && stillAwaiting ? (
          <section id="activate" className="space-y-4">
            <div className="scan-panel anim-rise-late">
              <h2 className="font-display scan-panel__title">
                Finish activation
              </h2>
              <p className="scan-panel__lede">
                Sign in with the Vetra account email used at registration to
                activate warranty. Email one-time codes are no longer used.
              </p>
            </div>
            <PendingActivatePanel initialCustomer={customerInfo} />
          </section>
        ) : null}

        {!revoked && activated && liveRegistration ? (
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
                    {formatDisplayDate(liveRegistration.warranty_starts_at)} →{" "}
                    {formatDisplayDate(liveRegistration.warranty_ends_at)}
                  </dd>
                </div>
              </dl>
              {livePaddle.status === "flagged" ? (
                <p className="mt-4 text-sm text-warn">
                  Flagged for Vetra staff review.
                </p>
              ) : null}
            </section>

            {active ? (
              <section id="claim" className="scan-panel anim-rise-late">
                <h2 className="font-display scan-panel__title">Submit a claim</h2>
                <p className="scan-panel__lede">
                  Sign in with the Vetra account that owns this paddle, then
                  describe the issue.
                </p>
                <ClaimForm
                  paddleId={livePaddle.id}
                  initialCustomer={customerInfo}
                />
              </section>
            ) : null}
          </div>
        ) : null}

        <p className="scan-lookup">
          Wrong paddle?{" "}
          <Link href="/warranty" className="scan-lookup__link">
            Look up another ID
          </Link>
        </p>
      </main>
    </CustomerShell>
  );
}
