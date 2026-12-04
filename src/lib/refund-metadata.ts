import {
  getAddress,
  isAddress,
  keccak256,
  toBytes,
  verifyMessage,
  type Hex,
} from "viem";

/** Refund explanations are free text, but capped before they reach Mongo. */
export const MAX_REFUND_REASON_LENGTH = 2_000;

/** The contract allows 20 milestones, so the highest index is 19. */
export const MAX_MILESTONE_INDEX = 19;

/** Signatures older or newer than this are rejected to limit replay. */
export const REFUND_REASON_CLOCK_SKEW_MS = 10 * 60_000;

export type RefundReasonAction = "store" | "reveal";

export type RefundReasonAccess = {
  contract: string;
  action: RefundReasonAction;
  escrowId: string;
  milestoneId: number;
  reasonRef: Hex;
  address: string;
  issuedAt: string;
};

/**
 * The single canonical form of a refund explanation. Storage, hashing, and
 * display all go through this, so a copied reason always reproduces the hash.
 */
export function normalizeRefundReason(value: string) {
  return value.replace(/\r\n?/g, "\n").trim();
}

export function refundReasonRef(reason: string): Hex {
  return keccak256(toBytes(normalizeRefundReason(reason)));
}

export function isRefundReasonRef(value: unknown): value is Hex {
  return typeof value === "string" && /^0x[0-9a-fA-F]{64}$/.test(value);
}

export function reasonMatchesRef(reason: string, reasonRef: Hex) {
  return refundReasonRef(reason) === reasonRef.toLowerCase();
}

/** Shared canonical message; the server never trusts a client-supplied string. */
export function buildRefundReasonMessage(access: RefundReasonAccess) {
  return [
    "TRUSTFLOW refund reason access",
    "",
    `Action: ${access.action}`,
    `Contract: ${getAddress(access.contract)}`,
    `Escrow: ${access.escrowId}`,
    `Milestone: ${access.milestoneId}`,
    `Reason ref: ${access.reasonRef.toLowerCase()}`,
    `Wallet: ${getAddress(access.address)}`,
    `Issued: ${access.issuedAt}`,
    "",
    "Signing costs no gas and cannot move funds. It only proves you own this wallet.",
  ].join("\n");
}

export function isFreshRefundIssuedAt(value: unknown, now = Date.now()) {
  if (typeof value !== "string" || !value) return false;
  const issued = Date.parse(value);
  return Number.isFinite(issued) && Math.abs(now - issued) <= REFUND_REASON_CLOCK_SKEW_MS;
}

export async function verifyRefundReasonSignature(
  access: RefundReasonAccess,
  signature: string,
) {
  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) return false;
  if (access.action !== "store" && access.action !== "reveal") return false;
  if (!isAddress(access.contract) || !isAddress(access.address)) return false;
  try {
    return await verifyMessage({
      address: getAddress(access.address),
      message: buildRefundReasonMessage(access),
      signature: signature as Hex,
    });
  } catch {
    return false;
  }
}

/** On-chain escrow membership; the API never trusts a claimed role. */
export function isEscrowParticipant(
  escrow: { client: string; freelancer: string },
  address: string,
) {
  if (!isAddress(address)) return false;
  const wallet = address.toLowerCase();
  return escrow.client.toLowerCase() === wallet || escrow.freelancer.toLowerCase() === wallet;
}
