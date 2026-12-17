import {
  FIRST_BATCH_ID,
  QA_BATCH_ID,
  QA_PADDLE_IDS,
  RETIRED_FROM_FACTORY_CSV_IDS,
} from "./types";

/** Fixture / QA emails — never real customers. */
export function isFixtureCustomerEmail(email: string | null | undefined): boolean {
  return (email ?? "").trim().toLowerCase().endsWith("@vetra.test");
}

export function isRetiredFromFactoryCsvId(paddleId: string): boolean {
  return (RETIRED_FROM_FACTORY_CSV_IDS as readonly string[]).includes(
    paddleId.toUpperCase(),
  );
}

export function isQaPaddleId(paddleId: string): boolean {
  return (QA_PADDLE_IDS as readonly string[]).includes(paddleId.toUpperCase());
}

/**
 * Seed may delete a registration row only when ALL of these hold:
 * - Explicit QA reset (`QA_RESET_INTERACTIVE=1`), and
 * - Paddle is a known QA fixture ID, and
 * - Paddle lives in `batch-qa-manual` (never factory `batch-2026-01`).
 *
 * Removing retired SAMPLE/EXPIRED CSV IDs is allowed only when there is
 * **no** registration, or the registration email is `@vetra.test`.
 * Real customer emails on any batch are never deleted by seed.
 */
export type SeedRegistrationDeleteReason = "qa_reset" | "retired_fixture";

export function assertSeedMayDeleteRegistration(opts: {
  reason: SeedRegistrationDeleteReason;
  paddleId: string;
  batchId: string | null | undefined;
  customerEmail: string | null | undefined;
  qaResetInteractive: boolean;
}): { ok: true } | { ok: false; why: string } {
  const id = opts.paddleId.toUpperCase();
  const batch = (opts.batchId ?? "").trim();

  // Absolute: factory production batch registrations are never seed-deleted.
  if (batch === FIRST_BATCH_ID) {
    if (
      opts.reason === "retired_fixture" &&
      isRetiredFromFactoryCsvId(id) &&
      (!opts.customerEmail || isFixtureCustomerEmail(opts.customerEmail))
    ) {
      // Retired demo IDs may still sit in the factory batch with fixture data only.
      return { ok: true };
    }
    return {
      ok: false,
      why: `seed refuses to delete registration for factory batch paddle ${id}`,
    };
  }

  if (opts.reason === "qa_reset") {
    if (!opts.qaResetInteractive) {
      return { ok: false, why: "QA_RESET_INTERACTIVE is not enabled" };
    }
    if (!isQaPaddleId(id)) {
      return { ok: false, why: `${id} is not a QA fixture paddle` };
    }
    if (batch !== QA_BATCH_ID) {
      return {
        ok: false,
        why: `${id} is not in ${QA_BATCH_ID} (batch=${batch || "none"})`,
      };
    }
    return { ok: true };
  }

  if (opts.reason === "retired_fixture") {
    if (!isRetiredFromFactoryCsvId(id)) {
      return { ok: false, why: `${id} is not a retired CSV demo id` };
    }
    if (opts.customerEmail && !isFixtureCustomerEmail(opts.customerEmail)) {
      return {
        ok: false,
        why: `refusing to delete non-fixture registration on ${id}`,
      };
    }
    return { ok: true };
  }

  return { ok: false, why: "unknown seed delete reason" };
}
