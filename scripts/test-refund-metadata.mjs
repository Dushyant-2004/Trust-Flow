import test from "node:test";
import assert from "node:assert/strict";
import { getAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  buildRefundReasonMessage,
  isEscrowParticipant,
  isFreshRefundIssuedAt,
  isRefundReasonRef,
  normalizeRefundReason,
  reasonMatchesRef,
  refundReasonRef,
  verifyRefundReasonSignature,
} from "../src/lib/refund-metadata.ts";
import { getContractReadErrorMessage } from "../src/lib/web3/transaction-errors.ts";

const proposer = privateKeyToAccount(`0x${"11".repeat(32)}`);
const other = privateKeyToAccount(`0x${"22".repeat(32)}`);

test("normalizes line endings and trims once", () => {
  assert.equal(normalizeRefundReason("  a\r\nb\r\n\r\nc  "), "a\nb\n\nc");
  assert.equal(
    normalizeRefundReason("a\r\nb\r\n\r\nc"),
    normalizeRefundReason("a\nb\n\nc"),
  );
});

test("hash matches only the same normalized text", () => {
  const ref = refundReasonRef("Scope changed\r\nby client");
  assert.equal(ref, refundReasonRef("Scope changed\nby client"));
  assert.equal(reasonMatchesRef("Scope changed\nby client", ref), true);
  assert.equal(reasonMatchesRef("Scope changed\nby client ", ref), true);
  assert.equal(reasonMatchesRef("Scope changed", ref), false);
  assert.equal(isRefundReasonRef(ref), true);
  assert.equal(isRefundReasonRef("0x1234"), false);
});

test("rejects stale or malformed signature timestamps", () => {
  assert.equal(isFreshRefundIssuedAt(new Date().toISOString()), true);
  assert.equal(
    isFreshRefundIssuedAt(new Date(Date.now() - 11 * 60_000).toISOString()),
    false,
  );
  assert.equal(isFreshRefundIssuedAt("not a date"), false);
  assert.equal(isFreshRefundIssuedAt(undefined), false);
});

test("only escrow participants pass the membership check", () => {
  const escrow = {
    client: getAddress("0xabcdefabcdefabcdefabcdefabcdefabcdefabcd"),
    freelancer: "0x2222222222222222222222222222222222222222",
  };
  assert.equal(isEscrowParticipant(escrow, escrow.client.toLowerCase()), true);
  assert.equal(
    isEscrowParticipant(escrow, "0x3333333333333333333333333333333333333333"),
    false,
  );
  assert.equal(isEscrowParticipant(escrow, "not-an-address"), false);
});

test("signature binds the contract, action, wallet, reason ref and timestamp", async () => {
  const access = {
    contract: getAddress("0xabcdefabcdefabcdefabcdefabcdefabcdefabcd"),
    action: "store",
    escrowId: "42",
    milestoneId: 1,
    reasonRef: refundReasonRef("Client requested a rollback"),
    address: proposer.address,
    issuedAt: new Date().toISOString(),
  };
  const signature = await proposer.signMessage({
    message: buildRefundReasonMessage(access),
  });

  assert.equal(await verifyRefundReasonSignature(access, signature), true);
  assert.equal(
    await verifyRefundReasonSignature(
      { ...access, address: other.address },
      signature,
    ),
    false,
  );
  assert.equal(
    await verifyRefundReasonSignature(
      { ...access, reasonRef: refundReasonRef("Different reason") },
      signature,
    ),
    false,
  );
  assert.equal(
    await verifyRefundReasonSignature(
      { ...access, action: "reveal" },
      signature,
    ),
    false,
  );
  assert.equal(
    await verifyRefundReasonSignature(
      {
        ...access,
        contract: getAddress("0x1111111111111111111111111111111111111111"),
      },
      signature,
    ),
    false,
  );
});

test("maps an ABI decode failure to a redeploy message", () => {
  assert.match(
    getContractReadErrorMessage(
      new Error("Position `255` is out of bounds (`0 < position < 224`)."),
    ) ?? "",
    /older TRUSTFLOW interface/,
  );
  assert.equal(
    getContractReadErrorMessage(new Error("network timeout")),
    undefined,
  );
});
