import { formatUnits, parseUnits } from "viem";

/**
 * Pure verification for linking an on-chain escrow to an agreed chat deal.
 *
 * The server reads the deal from Mongo and the escrow from Arbitrum Sepolia,
 * then these functions decide whether the link is allowed. No I/O lives here,
 * so every rule is testable without a database or an RPC endpoint.
 */

const ESCROW_ID = /^\d{1,20}$/;
const TX_HASH = /^0x[0-9a-fA-F]{64}$/;

const RETRY = "Create the escrow from the agreed terms and try again.";

export type EscrowLinkFailure = { ok: false; status: number; error: string };

/** `alreadyLinked` means this exact link is already stored, so it is a retry. */
export type EscrowLinkDecision = { ok: true; alreadyLinked: boolean };

/** The agreed proposal fields that matter on-chain. */
export type DealTermsForLink = {
  budget: string;
  milestones: { amount: string; deadline: string }[];
};

export type OnChainEscrowTerms = {
  client: string;
  freelancer: string;
  totalAmount: bigint;
  milestones: { amount: bigint; deadline: bigint }[];
};

/** What the creation receipt proves about the transaction. */
export type EscrowCreationEvidence = {
  /** Contract the transaction was sent to, or null when unknown. */
  to: string | null;
  status: "success" | "reverted";
  /** Matching `EscrowCreated` log, or null when the transaction has none. */
  created: {
    escrowId: bigint;
    client: string;
    freelancer: string;
  } | null;
};

function invalid(status: number, error: string): EscrowLinkFailure {
  return { ok: false, status, error };
}

function toUnits(amount: string, decimals: number): bigint | null {
  try {
    return parseUnits(amount, decimals);
  } catch {
    return null;
  }
}

/** Deal deadlines are ISO instants; the chain stores whole seconds. */
function toSeconds(iso: string): bigint | null {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? BigInt(Math.floor(time / 1000)) : null;
}

function formatAmount(value: bigint, decimals: number) {
  return `${formatUnits(value, decimals)} USDC`;
}

function formatChainDay(seconds: bigint) {
  return new Date(Number(seconds) * 1000).toISOString().slice(0, 10);
}

function formatDealDay(iso: string) {
  return iso.slice(0, 10);
}

/**
 * Request-level checks: formats, who may link, retries and the agreement gate.
 * Runs before any chain read so a malformed or unauthorized request costs
 * nothing but one database read.
 */
export function verifyEscrowLinkRequest(input: {
  email: string;
  clientEmail: string;
  escrowId: string;
  txHash: string;
  dealAgreed: boolean;
  existing: { escrowId: string; txHash: string } | null;
}): EscrowLinkDecision | EscrowLinkFailure {
  if (!ESCROW_ID.test(input.escrowId) || BigInt(input.escrowId) < BigInt(1)) {
    return invalid(400, "That escrow id is not valid.");
  }
  if (!TX_HASH.test(input.txHash)) {
    return invalid(400, "That transaction hash is not valid.");
  }
  if (input.email !== input.clientEmail) {
    return invalid(403, "Only the client can link an escrow.");
  }

  if (input.existing) {
    const same =
      input.existing.escrowId === input.escrowId &&
      input.existing.txHash.toLowerCase() === input.txHash.toLowerCase();
    return same
      ? { ok: true, alreadyLinked: true }
      : invalid(409, "This conversation is already linked to another escrow.");
  }

  if (!input.dealAgreed) {
    return invalid(409, "Both parties must confirm the deal before an escrow is linked.");
  }

  return { ok: true, alreadyLinked: false };
}

/**
 * Compares the escrow stored on the contract with the agreed proposal. Every
 * value comes from Mongo or the chain; nothing is taken from the request.
 */
export function compareEscrowTerms(input: {
  deal: DealTermsForLink;
  escrow: OnChainEscrowTerms | undefined;
  decimals: number | undefined;
  clientWallet: string;
  freelancerWallet: string;
}): { ok: true } | EscrowLinkFailure {
  if (!input.escrow) {
    return invalid(
      409,
      "That escrow could not be read on Arbitrum Sepolia. Check the escrow ID and contract address.",
    );
  }
  if (input.decimals === undefined) {
    return invalid(
      503,
      "The escrow payment token could not be read. Try again shortly.",
    );
  }

  const { deal, escrow, decimals } = input;

  if (escrow.client.toLowerCase() !== input.clientWallet.toLowerCase()) {
    return invalid(403, "The escrow client does not match this conversation.");
  }
  if (escrow.freelancer.toLowerCase() !== input.freelancerWallet.toLowerCase()) {
    return invalid(403, "The escrow freelancer does not match this conversation.");
  }
  if (escrow.milestones.length !== deal.milestones.length) {
    return invalid(
      409,
      `The escrow has ${escrow.milestones.length} milestone${escrow.milestones.length === 1 ? "" : "s"} but the agreement has ${deal.milestones.length}. ${RETRY}`,
    );
  }

  const expectedTotal = toUnits(deal.budget, decimals);
  if (expectedTotal === null || expectedTotal !== escrow.totalAmount) {
    return invalid(
      409,
      `The escrow total is ${formatAmount(escrow.totalAmount, decimals)} but the agreed budget is ${deal.budget} USDC. ${RETRY}`,
    );
  }

  for (let index = 0; index < deal.milestones.length; index += 1) {
    const expectedAmount = toUnits(deal.milestones[index].amount, decimals);
    const actual = escrow.milestones[index];
    if (expectedAmount === null || expectedAmount !== actual.amount) {
      return invalid(
        409,
        `Milestone ${index + 1} is ${formatAmount(actual.amount, decimals)} on-chain but ${deal.milestones[index].amount} USDC in the agreement. ${RETRY}`,
      );
    }

    const expectedDeadline = toSeconds(deal.milestones[index].deadline);
    if (expectedDeadline === null || expectedDeadline !== actual.deadline) {
      return invalid(
        409,
        `Milestone ${index + 1} is due ${formatChainDay(actual.deadline)} on-chain but ${formatDealDay(deal.milestones[index].deadline)} in the agreement. ${RETRY}`,
      );
    }
  }

  return { ok: true };
}

/**
 * Confirms the submitted transaction actually created this escrow on the
 * configured contract. A hash invented by the browser cannot pass.
 */
export function verifyEscrowCreation(input: {
  escrowAddress: string;
  escrowId: string;
  evidence: EscrowCreationEvidence | null;
}): { ok: true } | EscrowLinkFailure {
  const { evidence } = input;

  if (!evidence) {
    return invalid(
      409,
      "That transaction is not confirmed on Arbitrum Sepolia yet. Wait for the receipt and try again.",
    );
  }
  if (evidence.status !== "success") {
    return invalid(409, "That escrow creation transaction failed on-chain.");
  }
  if (
    !evidence.to ||
    evidence.to.toLowerCase() !== input.escrowAddress.toLowerCase()
  ) {
    return invalid(409, "That transaction was not sent to the escrow contract.");
  }
  if (
    !evidence.created ||
    evidence.created.escrowId !== BigInt(input.escrowId)
  ) {
    return invalid(
      409,
      `That transaction did not create escrow #${input.escrowId}.`,
    );
  }

  return { ok: true };
}
