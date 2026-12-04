import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyRefundEvent,
  isFundingClosed,
  isMilestoneReclaimable,
  isRefundProposalExpired,
  REFUND_PROPOSAL_TIMEOUT_SECONDS,
} from "../src/lib/web3/escrow-format.ts";
import {
  KNOWN_DEPLOYMENT_BLOCKS,
  resolveDeployBlock,
} from "../src/lib/web3/deploy-block.ts";

const zeroHash = `0x${"0".repeat(64)}`;
const reasonRef = `0x${"ab".repeat(32)}`;
const CURRENT = "0x7f7999fB3219dF6b97B9ee2E79F618a6F95B532A";
const LEGACY = "0x7297d2e0dd3456c1a4de5c92c72867d1cdb93595";

test("funding is allowed at the exact first deadline", () => {
  const deadline = 1_700_000_000n;
  assert.equal(isFundingClosed(deadline, deadline), false);
  assert.equal(isFundingClosed(deadline, deadline - 1n), false);
  assert.equal(isFundingClosed(deadline, deadline + 1n), true);
  assert.equal(isFundingClosed(undefined, deadline), false);
  assert.equal(isFundingClosed(deadline, undefined), false);
});

test("reclaim requires chain time strictly after the deadline", () => {
  const deadline = 1_700_000_000n;
  assert.equal(isMilestoneReclaimable(deadline, deadline), false);
  assert.equal(isMilestoneReclaimable(deadline, deadline + 1n), true);
  assert.equal(isMilestoneReclaimable(deadline, deadline - 1n), false);
  // No chain time yet: fail closed, never offer an early reclaim.
  assert.equal(isMilestoneReclaimable(deadline, undefined), false);
});

test("refund proposal expiry uses chain time, not the device clock", () => {
  const proposedAt = 1_700_000_000n;
  const timeout = BigInt(REFUND_PROPOSAL_TIMEOUT_SECONDS);
  assert.equal(isRefundProposalExpired(proposedAt, proposedAt + timeout - 1n), false);
  assert.equal(isRefundProposalExpired(proposedAt, proposedAt + timeout), true);
  assert.equal(isRefundProposalExpired(proposedAt, proposedAt + timeout + 60n), true);
  // Unknown chain time: treat as not expired so the UI cannot offer an early expiry.
  assert.equal(isRefundProposalExpired(proposedAt, undefined), false);
});

test("refunded events are classified from the on-chain reasonRef", () => {
  assert.equal(classifyRefundEvent(reasonRef), "refunded");
  assert.equal(classifyRefundEvent(zeroHash), "reclaimed");
  assert.equal(classifyRefundEvent(undefined), "unknown");
});

test("known deployments resolve their own block", () => {
  assert.equal(resolveDeployBlock(CURRENT, undefined).block, 334888779n);
  assert.equal(resolveDeployBlock(CURRENT, "334888779").block, 334888779n);
  // The legacy address must never inherit the current deployment block.
  assert.equal(resolveDeployBlock(LEGACY, undefined).block, 334440224n);
  assert.equal(resolveDeployBlock(LEGACY.toLowerCase(), undefined).block, 334440224n);
});

test("a block that contradicts a known deployment is an error", () => {
  assert.ok(resolveDeployBlock(LEGACY, "334888779").error);
  assert.ok(resolveDeployBlock(CURRENT, "334440224").error);
  assert.ok(resolveDeployBlock(CURRENT, "not-a-block").error);
});

test("an unknown deployment needs an explicit block", () => {
  const unknown = "0x1111111111111111111111111111111111111111";
  assert.ok(resolveDeployBlock(unknown, undefined).error);
  assert.equal(resolveDeployBlock(unknown, "123").block, 123n);
  assert.equal(resolveDeployBlock(undefined, undefined).block, undefined);
});

test("known deployment map is keyed by lowercase addresses", () => {
  for (const key of Object.keys(KNOWN_DEPLOYMENT_BLOCKS)) {
    assert.equal(key, key.toLowerCase());
  }
});
