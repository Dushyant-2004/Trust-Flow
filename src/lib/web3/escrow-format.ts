import { formatUnits, zeroHash, type Hex } from "viem";

export const REFUND_PROPOSAL_TIMEOUT_SECONDS = 7 * 24 * 60 * 60;

const escrowStatuses = ["Created", "Active", "Completed", "Cancelled"] as const;
const milestoneStatuses = [
  "Pending",
  "Submitted",
  "Refund proposed",
  "Paid",
  "Refunded",
] as const;

/** Seconds since the epoch, from chain data (`block.timestamp`) when available. */
export type ChainTime = bigint | number | undefined;

function toSeconds(value: bigint | number) {
  return typeof value === "bigint" ? value : BigInt(Math.trunc(value));
}

export function getEscrowStatus(status: number) {
  return escrowStatuses[status] ?? "Unknown";
}

export function getMilestoneStatus(status: number) {
  return milestoneStatuses[status] ?? "Unknown";
}

export function formatTokenAmount(amount: bigint, decimals: number) {
  const [whole, fraction] = formatUnits(amount, decimals).split(".");
  const trimmedFraction = fraction?.replace(/0+$/, "");
  return trimmedFraction ? `${whole}.${trimmedFraction}` : whole;
}

export function shortenHash(hash: Hex) {
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`;
}

export function formatDeadline(timestamp: bigint) {
  const date = new Date(Number(timestamp) * 1000);
  if (!Number.isFinite(date.getTime())) return `Timestamp ${timestamp.toString()}`;
  return `${date.toISOString().replace("T", " ").slice(0, 16)} UTC`;
}

/**
 * Mirrors `fundEscrow`: `block.timestamp > firstDeadline` reverts with
 * `DeadlinePassed`, so funding is still allowed at the exact deadline.
 */
export function isFundingClosed(
  firstDeadline: bigint | number | undefined,
  chainNow: ChainTime,
) {
  if (firstDeadline === undefined || chainNow === undefined) return false;
  return toSeconds(chainNow) > toSeconds(firstDeadline);
}

/**
 * Mirrors `reclaimMilestone`: the client may reclaim a pending milestone only
 * once `block.timestamp > deadline` (strictly after, not at, the deadline).
 */
export function isMilestoneReclaimable(
  deadline: bigint | number | undefined,
  chainNow: ChainTime,
) {
  if (deadline === undefined || chainNow === undefined) return false;
  return toSeconds(chainNow) > toSeconds(deadline);
}

/**
 * Mirrors `expireRefundProposal`, which reverts while
 * `block.timestamp < refundProposedAt + REFUND_PROPOSAL_TIMEOUT`. Chain time is
 * required; without it the proposal is treated as not expired so the UI never
 * offers an expiry the contract would reject.
 */
export function isRefundProposalExpired(proposedAt: bigint, chainNow: ChainTime) {
  if (chainNow === undefined) return false;
  return (
    toSeconds(chainNow) >=
    proposedAt + BigInt(REFUND_PROPOSAL_TIMEOUT_SECONDS)
  );
}

/**
 * `MilestoneRefunded` is emitted by both `confirmRefund` (mutual refund with a
 * non-zero reason) and `reclaimMilestone` (deadline reclaim, zero reason).
 */
export function classifyRefundEvent(
  reasonRef: Hex | undefined,
): "refunded" | "reclaimed" | "unknown" {
  if (!reasonRef) return "unknown";

  return reasonRef.toLowerCase() !== zeroHash
    ? "refunded"
    : "reclaimed";
}