import type { Address, Hex } from "viem";
import {
  buildRefundReasonMessage,
  reasonMatchesRef,
  type RefundReasonAction,
} from "@/lib/refund-metadata";
import { trustflowContractAddress } from "@/lib/web3/trustflow-contract-config";

type SignMessage = (args: { message: string }) => Promise<Hex>;

type RefundReasonInput = {
  escrowId: bigint;
  milestoneId: number;
  reasonRef: Hex;
  address: Address;
  signMessage: SignMessage;
};

type ApiResult = {
  response?: Response;
  payload?: unknown;
};

async function postJson(url: string, body: unknown): Promise<ApiResult> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }
    return { response, payload };
  } catch {
    return {};
  }
}

function apiError(payload: unknown, fallback: string) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string" &&
    payload.error
  ) {
    return payload.error;
  }
  return fallback;
}

async function signAccess(
  input: RefundReasonInput,
  action: RefundReasonAction,
) {
  if (!trustflowContractAddress) {
    throw new Error("The escrow contract address is not configured.");
  }
  const issuedAt = new Date().toISOString();
  const signature = await input.signMessage({
    message: buildRefundReasonMessage({
      contract: trustflowContractAddress,
      action,
      escrowId: input.escrowId.toString(),
      milestoneId: input.milestoneId,
      reasonRef: input.reasonRef,
      address: input.address,
      issuedAt,
    }),
  });
  return { issuedAt, signature };
}

/**
 * Publishes the normalized explanation. Call this *before* sending the
 * proposal, so a landed proposal never lacks a readable reason. If the
 * transaction is later rejected, the stored document is unreferenced and inert.
 */
export async function publishRefundReason(
  input: RefundReasonInput & { reason: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  let access: { issuedAt: string; signature: Hex };
  try {
    access = await signAccess(input, "store");
  } catch {
    return {
      ok: false,
      error:
        "The wallet signature was rejected, so no refund proposal was sent.",
    };
  }

  const { response, payload } = await postJson(
    `/api/refunds/${input.escrowId.toString()}/${input.milestoneId}`,
    {
      reasonRef: input.reasonRef,
      reason: input.reason,
      proposer: input.address,
      issuedAt: access.issuedAt,
      signature: access.signature,
    },
  );

  if (!response) {
    return {
      ok: false,
      error:
        "The refund explanation service is unreachable, so no refund proposal was sent. Try again.",
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      error: apiError(
        payload,
        "The refund explanation could not be stored, so no refund proposal was sent.",
      ),
    };
  }
  return { ok: true };
}

export type RevealedRefundReason = {
  reason: string;
  proposer: string;
  createdAt: string;
  verified: boolean;
};

export async function revealRefundReason(
  input: RefundReasonInput,
): Promise<{ ok: true; data: RevealedRefundReason } | { ok: false; error: string }> {
  let access: { issuedAt: string; signature: Hex };
  try {
    access = await signAccess(input, "reveal");
  } catch {
    return {
      ok: false,
      error: "The wallet signature was rejected, so the explanation stays hidden.",
    };
  }

  const { response, payload } = await postJson(
    `/api/refunds/${input.escrowId.toString()}/${input.milestoneId}/reveal`,
    {
      reasonRef: input.reasonRef,
      reader: input.address,
      issuedAt: access.issuedAt,
      signature: access.signature,
    },
  );

  if (!response) {
    return {
      ok: false,
      error:
        "The refund explanation service is unreachable. Try again before confirming.",
    };
  }
  if (!response.ok) {
    return {
      ok: false,
      error: apiError(payload, "The refund explanation could not be retrieved."),
    };
  }

  const body = payload as Partial<{
    reason: unknown;
    proposer: unknown;
    createdAt: unknown;
    verified: unknown;
  }>;

  if (typeof body.reason !== "string" || !body.reason.trim()) {
    return {
      ok: false,
      error: "The refund explanation response was empty or malformed.",
    };
  }

  return {
    ok: true,
    data: {
      reason: body.reason,
      proposer: typeof body.proposer === "string" ? body.proposer : "",
      createdAt: typeof body.createdAt === "string" ? body.createdAt : "",
      verified:
        body.verified === true && reasonMatchesRef(body.reason, input.reasonRef),
    },
  };
}
