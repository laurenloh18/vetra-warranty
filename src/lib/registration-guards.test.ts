import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertSeedMayDeleteRegistration,
  isFixtureCustomerEmail,
  isQaPaddleId,
  isRetiredFromFactoryCsvId,
} from "./registration-guards";
import {
  FIRST_BATCH_ID,
  QA_BATCH_ID,
  QA_PADDLE,
} from "./types";

describe("registration-guards", () => {
  it("treats @vetra.test as fixture email only", () => {
    assert.equal(isFixtureCustomerEmail("qa.tester@vetra.test"), true);
    assert.equal(isFixtureCustomerEmail("owner@gmail.com"), false);
    assert.equal(isFixtureCustomerEmail(null), false);
  });

  it("recognises retired demo IDs and QA IDs", () => {
    assert.equal(isRetiredFromFactoryCsvId("NB-12SAMPLEMYA"), true);
    assert.equal(isRetiredFromFactoryCsvId("NB-1MZT5VS673"), false);
    assert.equal(isQaPaddleId(QA_PADDLE.unregistered), true);
    assert.equal(isQaPaddleId("NB-1MZT5VS673"), false);
  });

  it("never allows seed delete of a real factory customer registration", () => {
    const gate = assertSeedMayDeleteRegistration({
      reason: "retired_fixture",
      paddleId: "NB-12SAMPLEMYA",
      batchId: FIRST_BATCH_ID,
      customerEmail: "customer@gmail.com",
      qaResetInteractive: true,
    });
    assert.equal(gate.ok, false);
  });

  it("never allows QA reset to delete a factory-batch paddle", () => {
    const gate = assertSeedMayDeleteRegistration({
      reason: "qa_reset",
      paddleId: QA_PADDLE.unregistered,
      batchId: FIRST_BATCH_ID,
      customerEmail: "qa.tester@vetra.test",
      qaResetInteractive: true,
    });
    assert.equal(gate.ok, false);
  });

  it("never allows QA reset without the env flag", () => {
    const gate = assertSeedMayDeleteRegistration({
      reason: "qa_reset",
      paddleId: QA_PADDLE.unregistered,
      batchId: QA_BATCH_ID,
      customerEmail: "qa.tester@vetra.test",
      qaResetInteractive: false,
    });
    assert.equal(gate.ok, false);
  });

  it("allows QA reset only for QA batch fixture paddles", () => {
    const gate = assertSeedMayDeleteRegistration({
      reason: "qa_reset",
      paddleId: QA_PADDLE.unregistered,
      batchId: QA_BATCH_ID,
      customerEmail: "qa.tester@vetra.test",
      qaResetInteractive: true,
    });
    assert.equal(gate.ok, true);
  });

  it("allows retired fixture cleanup only for @vetra.test or no registration", () => {
    assert.equal(
      assertSeedMayDeleteRegistration({
        reason: "retired_fixture",
        paddleId: "NB-22EXPIRED01",
        batchId: FIRST_BATCH_ID,
        customerEmail: "expired.demo@vetra.test",
        qaResetInteractive: false,
      }).ok,
      true,
    );
    assert.equal(
      assertSeedMayDeleteRegistration({
        reason: "retired_fixture",
        paddleId: "NB-22EXPIRED01",
        batchId: FIRST_BATCH_ID,
        customerEmail: null,
        qaResetInteractive: false,
      }).ok,
      true,
    );
  });

  it("refuses seed delete of a random factory paddle id", () => {
    const gate = assertSeedMayDeleteRegistration({
      reason: "retired_fixture",
      paddleId: "NB-1MZT5VS673",
      batchId: FIRST_BATCH_ID,
      customerEmail: null,
      qaResetInteractive: true,
    });
    assert.equal(gate.ok, false);
  });
});
