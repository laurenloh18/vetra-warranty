import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthenticityMark } from "@/components/AuthenticityMark";
import { ClaimForm } from "@/components/ClaimForm";
import { CustomerShell } from "@/components/CustomerShell";
import { ManageWarrantySignIn } from "@/components/ManageWarrantySignIn";
import { PendingActivatePanel } from "@/components/PendingActivatePanel";
import { UnregisteredRegisterFlow } from "@/components/UnregisteredRegisterFlow";
import { getVerifiedCustomerSession } from "@/lib/customer-auth";
import {
  activatePendingForCustomer,
  getClaimForPaddle,
  getPaddle,
  getRegistration,
} from "@/lib/paddles";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/contact";
import { paddleProductLabel } from "@/lib/product";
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

  const customer = await getVerifiedCustomerSession();
  const isReplacement = Boolean(paddle.replaces_paddle_id);
  const originalPaddle = isReplacement
    ? await getPaddle(paddle.replaces_paddle_id!)
    : null;
  const originalRegistration = isReplacement
    ? await getRegistration(paddle.replaces_paddle_id!)
    : null;

  if (customer && !isReplacement) {
    await activatePendingForCustomer({
      paddleId: paddle.id,
      customerUserId: customer.id,
      customerEmail: customer.email,
    });
  }

  const registration = isReplacement
    ? originalRegistration
    : await getRegistration(paddle.id);
  const hasRegistration = Boolean(registration);
  const justRegistered = sp.registered === "1";
  const emailVerified = Boolean(registration?.email_verified_at);
  const awaitingVerify =
    !isReplacement &&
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
    !isReplacement &&
    Boolean(liveRegistration) &&
    (livePaddle.status === "pending" ||
      !liveRegistration?.email_verified_at ||
      (liveRegistration?.flags || []).includes("pending_verification"));
  const activated =
    isReplacement
      ? Boolean(originalRegistration?.email_verified_at)
      : Boolean(liveRegistration) &&
        Boolean(liveRegistration?.email_verified_at) &&
        !stillAwaiting;
  const coverageRegistration = isReplacement
    ? originalRegistration
    : liveRegistration;
  const coverageStatus = isReplacement
    ? originalPaddle?.status ?? "registered"
    : livePaddle.status;
  const active =
    activated &&
    coverageRegistration &&
    isWarrantyActive(coverageRegistration.warranty_ends_at, coverageStatus);

  const revoked = livePaddle.status === "revoked";
  const unregistered =
    !isReplacement && !revoked && !stillAwaiting && !activated;
  const ended = activated && !active && !isReplacement;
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
    : isReplacement
      ? "This is a genuine Vetra replacement paddle. Coverage continues under your original warranty."
      : activated
        ? "This is a genuine Vetra Pickleball Paddle."
        : "This is a genuine Vetra Pickleball Paddle. Register your warranty now.";

  // Prefer explicit Registered after a successful submit; Active/Ended when settled.
  const statusLabel = revoked
    ? "Revoked"
    : isReplacement
      ? "Replacement"
      : stillAwaiting
        ? "Pending account link"
        : activated
          ? justRegistered && active
            ? "Registered"
            : active
              ? "Warranty active"
              : "Warranty ended"
          : "Unregistered";

  const statusClass = revoked
    ? "scan-chip scan-chip--danger"
    : stillAwaiting
      ? "scan-chip scan-chip--warn"
      : isReplacement
        ? "scan-chip scan-chip--ok"
        : activated && active
          ? "scan-chip scan-chip--ok"
          : activated
            ? "scan-chip scan-chip--warn"
            : "scan-chip";

  const existingClaim = !isReplacement
    ? await getClaimForPaddle(livePaddle.id)
    : null;
  const hasClaim = Boolean(existingClaim);
  const ownsRegistration =
    Boolean(customer) &&
    Boolean(coverageRegistration) &&
    coverageRegistration!.customer_email.trim().toLowerCase() ===
      customer!.email.trim().toLowerCase();
  // Claim form / details only for the verified owner — not the public NFC view.
  const showClaimForm =
    activated && active && !isReplacement && !hasClaim && ownsRegistration;
  const showClaimSubmitted =
    activated && !isReplacement && hasClaim && ownsRegistration;
  // Logged-out or non-owner on an already-registered paddle: offer sign-in
  // so the real owner can manage from another device (WN-21).
  const showManageSignIn =
    activated && !revoked && !isReplacement && !ownsRegistration;

  const ctaHref = revoked
    ? undefined
    : stillAwaiting
      ? "#activate"
      : showClaimForm
        ? "#claim"
        : showClaimSubmitted
          ? "#claim"
          : showManageSignIn
            ? "#manage"
            : undefined;

  const ctaLabel = revoked
    ? undefined
    : stillAwaiting
      ? "Sign in to activate"
      : showClaimForm
        ? "Submit a claim"
        : showClaimSubmitted
          ? "View claim status"
          : showManageSignIn
            ? "Sign in to manage this warranty"
            : undefined;

  const customerInfo = customer
    ? { id: customer.id, email: customer.email, name: customer.name }
    : null;

  const heroCompact = ended || isReplacement || Boolean(ctaHref);
  const productLine = paddleProductLabel(livePaddle);

  return (
    <CustomerShell>
      <main className="scan-stage">
        <div
          className={`scan-hero${unregistered ? " scan-hero--register" : ""}${
            heroCompact && !unregistered ? " scan-hero--compact" : ""
          }`}
        >
          <AuthenticityMark variant={markVariant} />
          <h1 className="anim-rise-delay font-display scan-headline">
            {headline}
          </h1>
          <p className="anim-rise-late scan-genuine">{genuineLine}</p>
          <div className={`anim-rise-late ${statusClass}`}>
            <span className="scan-chip__dot" aria-hidden />
            {statusLabel}
          </div>
          {productLine && !revoked ? (
            <p className="anim-rise-late scan-product">{productLine}</p>
          ) : null}
          {justRegistered && activated ? (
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

          {/* Ended / replacement: paddle ID sits directly under the status chip. */}
          {!unregistered &&
          !revoked &&
          !stillAwaiting &&
          !ctaHref &&
          (ended || isReplacement) ? (
            <p className="scan-serial scan-serial--under-status anim-rise-late">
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
                Sign in with the verified Vetra account email used at
                registration to activate warranty.
              </p>
            </div>
            <PendingActivatePanel initialCustomer={customerInfo} />
          </section>
        ) : null}

        {!revoked && activated && coverageRegistration ? (
          <div
            className={`scan-follow${ended || isReplacement ? " scan-follow--tight" : ""}`}
          >
            <section className="scan-panel anim-rise-late">
              <h2 className="font-display scan-panel__title">Coverage</h2>
              <dl className="scan-meta">
                {productLine ? (
                  <div className="scan-meta__wide">
                    <dt>Product</dt>
                    <dd>{productLine}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Authenticity</dt>
                  <dd>
                    {isReplacement
                      ? "Genuine · Replacement"
                      : "Genuine · Registered"}
                  </dd>
                </div>
                <div>
                  <dt>Warranty</dt>
                  <dd>
                    {isReplacement
                      ? active
                        ? "Active under original"
                        : "Ended under original"
                      : active
                        ? "Active"
                        : "Ended"}
                  </dd>
                </div>
                {isReplacement ? (
                  <div className="scan-meta__wide">
                    <dt>Original paddle</dt>
                    <dd>{paddle.replaces_paddle_id}</dd>
                  </div>
                ) : null}
                {ownsRegistration ? (
                  <div className="scan-meta__wide">
                    <dt>Coverage window</dt>
                    <dd>
                      {formatDisplayDate(
                        coverageRegistration.warranty_starts_at,
                      )}{" "}
                      →{" "}
                      {formatDisplayDate(
                        coverageRegistration.warranty_ends_at,
                      )}
                    </dd>
                  </div>
                ) : null}
              </dl>
              {!isReplacement && livePaddle.status === "flagged" ? (
                <p className="mt-4 text-sm text-white/55">
                  Vetra may contact you if anything else is needed for this
                  registration.
                </p>
              ) : null}
            </section>

            {showManageSignIn ? (
              <section id="manage" className="scan-panel anim-rise-late">
                <h2 className="font-display scan-panel__title">
                  Manage this warranty
                </h2>
                <p className="scan-panel__lede">
                  Sign in with the Vetra account used at registration to see
                  coverage details and submit a claim. This paddle is already
                  registered — signing in as someone else will not open a new
                  registration.
                </p>
                <ManageWarrantySignIn initialCustomer={customerInfo} />
              </section>
            ) : null}

            {showClaimForm ? (
              <section id="claim" className="scan-panel anim-rise-late">
                <h2 className="font-display scan-panel__title">Submit a claim</h2>
                <p className="scan-panel__lede">
                  Sign in with the Vetra account that owns this paddle, then
                  describe the issue. You can submit one claim for this paddle.
                </p>
                <ClaimForm
                  paddleId={livePaddle.id}
                  initialCustomer={customerInfo}
                />
              </section>
            ) : null}

            {showClaimSubmitted && existingClaim ? (
              <section id="claim" className="scan-panel anim-rise-late">
                <h2 className="font-display scan-panel__title">Claim status</h2>
                <div className="scan-banner" role="status">
                  Your claim has already been submitted. We&apos;ll be in
                  contact soon.
                </div>
                <dl className="scan-meta mt-5">
                  <div>
                    <dt>Status</dt>
                    <dd className="capitalize">
                      {existingClaim.status.replace(/_/g, " ")}
                    </dd>
                  </div>
                  <div>
                    <dt>Submitted</dt>
                    <dd>{formatDisplayDate(existingClaim.created_at)}</dd>
                  </div>
                </dl>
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
