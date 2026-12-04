import { NextResponse } from "next/server";
import {
  isEscrowParticipant,
  isFreshRefundIssuedAt,
  isRefundReasonRef,
  MAX_MILESTONE_INDEX,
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
  findRefundReason,
  isRefundBackendConfigured,
  readEscrowParticipants,
  refundContractAddress,
} from "@/lib/server/refund-reasons";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 4 * 1024;
const ID_PATTERN = /^\d{1,20}$/;
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

type Context = { params: Promise<{ escrowId: string; milestoneId: string }> };

/**
 * Reveals one explanation to a signed-in escrow participant. The reason is
 * never public: the caller must sign a message proving wallet ownership and the
 * wallet must be the escrow's client or freelancer.
 */
export async function POST(request: Request, { params }: Context) {
  const { escrowId: rawEscrowId, milestoneId: rawMilestoneId } = await params;
  if (!ID_PATTERN.test(rawEscrowId) || !ID_PATTERN.test(rawMilestoneId)) {
    return NextResponse.json(
      { error: "The escrow or milestone ID is invalid." },
      { status: 400, headers: NO_STORE },
    );
  }

  const escrowId = BigInt(rawEscrowId);
  const milestoneId = Number(rawMilestoneId);
  if (escrowId < BigInt(1) || milestoneId > MAX_MILESTONE_INDEX) {
    return NextResponse.json(
      { error: "The escrow or milestone ID is out of range." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (!hasJsonContentType(request)) {
    return NextResponse.json(
      { error: "Send this request as application/json." },
      { status: 415, headers: NO_STORE },
    );
  }

  if (await isRateLimited("refunds:reveal", clientIp(request), 30, 60)) {
    return NextResponse.json(
      { error: "Too many requests. Wait a minute and try again." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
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
            ? "The request body is too large."
            : "The request body could not be read.",
      },
      { status: body.reason === "too_large" ? 413 : 400, headers: NO_STORE },
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    return NextResponse.json(
      { error: "The request body is not valid JSON." },
      { status: 400, headers: NO_STORE },
    );
  }

  const input = parsed as Partial<{
    reasonRef: unknown;
    reader: unknown;
    issuedAt: unknown;
    signature: unknown;
  }>;

  if (!isRefundReasonRef(input.reasonRef)) {
    return NextResponse.json(
      { error: "The refund reference is invalid." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (typeof input.reader !== "string" || !ADDRESS_PATTERN.test(input.reader)) {
    return NextResponse.json(
      { error: "A valid wallet address is required." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (typeof input.signature !== "string") {
    return NextResponse.json(
      { error: "The wallet signature is required." },
      { status: 400, headers: NO_STORE },
    );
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

  const access: RefundReasonAccess = {
    contract: refundContractAddress,
    action: "reveal",
    escrowId: escrowId.toString(),
    milestoneId,
    reasonRef: input.reasonRef,
    address: input.reader,
    issuedAt: input.issuedAt as string,
  };

  if (!(await verifyRefundReasonSignature(access, input.signature))) {
    return NextResponse.json(
      { error: "That signature does not match this wallet." },
      { status: 401, headers: NO_STORE },
    );
  }

  // Wallet is authenticated now, so it is safe to charge the per-wallet bucket.
  if (
    await isRateLimited(
      "refunds:reveal:wallet",
      input.reader.toLowerCase(),
      30,
      60,
    )
  ) {
    return NextResponse.json(
      { error: "Too many requests. Wait a minute and try again." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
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
  if (!isEscrowParticipant(participants, input.reader)) {
    return NextResponse.json(
      { error: "Only this escrow's client or freelancer can read its refund reason." },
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
    const document = await findRefundReason(
      escrowId,
      milestoneId,
      input.reasonRef,
    );
    if (!document) {
      return NextResponse.json(
        {
          error:
            "No explanation was published for this refund proposal. The proposer may not have finished publishing it.",
        },
        { status: 404, headers: NO_STORE },
      );
    }
    if (!reasonMatchesRef(document.reason, input.reasonRef)) {
      return NextResponse.json(
        {
          error:
            "The stored explanation does not match the on-chain refund reference. Do not confirm this refund.",
        },
        { status: 422, headers: NO_STORE },
      );
    }

    return NextResponse.json(
      {
        reason: document.reason,
        proposer: document.proposer,
        createdAt: document.createdAt.toISOString(),
        verified: true,
      },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "The refund explanation could not be read. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
