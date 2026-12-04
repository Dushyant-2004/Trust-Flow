import { NextResponse } from "next/server";
import {
  isEscrowParticipant,
  isFreshRefundIssuedAt,
  isRefundReasonRef,
  MAX_MILESTONE_INDEX,
  MAX_REFUND_REASON_LENGTH,
  normalizeRefundReason,
  reasonMatchesRef,
  verifyRefundReasonSignature,
  type RefundReasonAccess,
} from "@/lib/refund-metadata";
import {
  clientIp,
  hasJsonContentType,
  isRateLimited,
  readTextLimited,
} from "@/lib/server/http";
import { isBackendConfigured } from "@/lib/server/mongo";
import {
  isRefundBackendConfigured,
  readEscrowParticipants,
  refundContractAddress,
  saveRefundReason,
} from "@/lib/server/refund-reasons";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 8 * 1024;
const ID_PATTERN = /^\d{1,20}$/;
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

type Context = { params: Promise<{ escrowId: string; milestoneId: string }> };

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400, headers: NO_STORE });
}

function tooManyRequests() {
  return NextResponse.json(
    { error: "Too many requests. Wait a minute and try again." },
    { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
  );
}

/**
 * Stores a refund explanation before the proposal transaction is sent, so a
 * landed proposal always has a readable reason. A rejected or reverted
 * transaction can leave an unreferenced document; it is inert because reads are
 * keyed by the exact on-chain `reasonRef` and require participant auth.
 */
export async function POST(request: Request, { params }: Context) {
  const { escrowId: rawEscrowId, milestoneId: rawMilestoneId } = await params;
  if (!ID_PATTERN.test(rawEscrowId) || !ID_PATTERN.test(rawMilestoneId)) {
    return badRequest("The escrow or milestone ID is invalid.");
  }

  const escrowId = BigInt(rawEscrowId);
  const milestoneId = Number(rawMilestoneId);
  if (escrowId < BigInt(1) || milestoneId > MAX_MILESTONE_INDEX) {
    return badRequest("The escrow or milestone ID is out of range.");
  }

  if (!hasJsonContentType(request)) {
    return NextResponse.json(
      { error: "Send this request as application/json." },
      { status: 415, headers: NO_STORE },
    );
  }

  if (await isRateLimited("refunds:store", clientIp(request), 10, 60)) {
    return tooManyRequests();
  }

  if (
    !isBackendConfigured() ||
    !isRefundBackendConfigured() ||
    !refundContractAddress
  ) {
    return NextResponse.json(
      { error: "Refund explanations are not configured on this deployment." },
      { status: 503, headers: NO_STORE },
    );
  }

  const body = await readTextLimited(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      {
        error:
          body.reason === "too_large"
            ? "This refund explanation is too large to store."
            : "The request body could not be read.",
      },
      { status: body.reason === "too_large" ? 413 : 400, headers: NO_STORE },
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    return badRequest("The request body is not valid JSON.");
  }

  const input = parsed as Partial<{
    reasonRef: unknown;
    reason: unknown;
    proposer: unknown;
    issuedAt: unknown;
    signature: unknown;
  }>;

  if (!isRefundReasonRef(input.reasonRef)) {
    return badRequest("The refund reference is invalid.");
  }
  if (typeof input.reason !== "string") {
    return badRequest("The refund explanation is required.");
  }
  if (
    typeof input.proposer !== "string" ||
    !ADDRESS_PATTERN.test(input.proposer)
  ) {
    return badRequest("A valid proposer wallet is required.");
  }
  if (typeof input.signature !== "string") {
    return badRequest("The wallet signature is required.");
  }
  if (!isFreshRefundIssuedAt(input.issuedAt)) {
    return NextResponse.json(
      {
        error:
          "The signature timestamp is stale. Check your device clock and try again.",
      },
      { status: 401, headers: NO_STORE },
    );
  }

  const reason = normalizeRefundReason(input.reason);
  if (!reason) {
    return badRequest("The refund explanation cannot be empty.");
  }
  if (reason.length > MAX_REFUND_REASON_LENGTH) {
    return badRequest(
      `Keep the refund explanation under ${MAX_REFUND_REASON_LENGTH} characters.`,
    );
  }
  if (!reasonMatchesRef(reason, input.reasonRef)) {
    return NextResponse.json(
      {
        error:
          "The refund explanation does not produce the supplied on-chain reference.",
      },
      { status: 422, headers: NO_STORE },
    );
  }

  const access: RefundReasonAccess = {
    contract: refundContractAddress,
    action: "store",
    escrowId: escrowId.toString(),
    milestoneId,
    reasonRef: input.reasonRef,
    address: input.proposer,
    issuedAt: input.issuedAt as string,
  };

  if (!(await verifyRefundReasonSignature(access, input.signature))) {
    return NextResponse.json(
      { error: "That signature does not match the proposer wallet." },
      { status: 401, headers: NO_STORE },
    );
  }

  // Wallet is authenticated now, so it is safe to charge the per-wallet bucket.
  if (
    await isRateLimited(
      "refunds:store:wallet",
      input.proposer.toLowerCase(),
      10,
      60,
    )
  ) {
    return tooManyRequests();
  }

  const participants = await readEscrowParticipants(escrowId);
  if (!participants) {
    return NextResponse.json(
      {
        error:
          "This escrow could not be read on Arbitrum Sepolia. Check the escrow ID and contract address.",
      },
      { status: 404, headers: NO_STORE },
    );
  }
  if (!isEscrowParticipant(participants, input.proposer)) {
    return NextResponse.json(
      { error: "Only this escrow's client or freelancer can store its refund reason." },
      { status: 403, headers: NO_STORE },
    );
  }
  if (BigInt(milestoneId) >= participants.milestoneCount) {
    return NextResponse.json(
      { error: "That milestone does not exist on this escrow." },
      { status: 404, headers: NO_STORE },
    );
  }

  try {
    const created = await saveRefundReason({
      escrowId,
      milestoneId,
      reasonRef: input.reasonRef,
      proposer: input.proposer,
      reason,
    });
    return NextResponse.json(
      { stored: true },
      { status: created ? 201 : 200, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "The refund explanation could not be stored. No refund proposal was sent.",
      },
      { status: 503, headers: NO_STORE },
    );
  }
}
