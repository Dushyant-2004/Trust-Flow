import { formatUnits, type Hex } from "viem";

export const REFUND_PROPOSAL_TIMEOUT_SECONDS = 7 * 24 * 60 * 60;

const escrowStatuses = ["Created", "Active", "Completed", "Cancelled"] as const;
const milestoneStatuses = [
  "Pending",
  "Submitted",
  "Refund proposed",
  "Paid",
  "Refunded",
] as const;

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

export function isRefundProposalExpired(proposedAt: bigint) {
  const now = Math.floor(Date.now() / 1000);
  return now >= Number(proposedAt) + REFUND_PROPOSAL_TIMEOUT_SECONDS;
}
