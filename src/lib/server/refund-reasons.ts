import { getDb } from "@/lib/server/mongo";
import { escrowContractAddress } from "@/lib/server/escrow-chain";

/** The configured deployment the server reads participants from. */
export const refundContractAddress = escrowContractAddress;

export { readEscrowParticipants } from "@/lib/server/escrow-chain";

/** Refund explanations depend on both Mongo and a readable escrow contract. */
export function isRefundBackendConfigured() {
  return Boolean(escrowContractAddress);
}

/**
 * `_id` is deployment-scoped: escrow IDs restart at 1 on every redeploy, so the
 * contract address must be part of the key to avoid mixing deployments.
 *
 * Retention: no TTL. Documents are small, writes need a participant signature,
 * and an explanation may outlive a refund dispute. A publish that never lands
 * on-chain leaves an inert orphan; add a cleanup job only if volume warrants it.
 */
export type RefundReasonDocument = {
  _id: string;
  contract: string;
  escrowId: string;
  milestoneId: number;
  reasonRef: string;
  proposer: string;
  reason: string;
  createdAt: Date;
};

function collection() {
  return getDb().then((db) =>
    db.collection<RefundReasonDocument>("refund_reasons"),
  );
}

function refundReasonId(
  escrowId: bigint,
  milestoneId: number,
  reasonRef: string,
) {
  if (!escrowContractAddress) throw new Error("Escrow contract address is not configured.");
  return [
    escrowContractAddress.toLowerCase(),
    escrowId.toString(),
    milestoneId,
    reasonRef.toLowerCase(),
  ].join(":");
}

export async function saveRefundReason(input: {
  escrowId: bigint;
  milestoneId: number;
  reasonRef: string;
  proposer: string;
  reason: string;
}) {
  const now = new Date();
  const _id = refundReasonId(input.escrowId, input.milestoneId, input.reasonRef);
  try {
    const result = await (
      await collection()
    ).updateOne(
      { _id },
      {
        // Explanations are immutable: the first accepted write wins. Rewriting
        // would only change the recorded proposer, never the hashed text.
        $setOnInsert: {
          contract: escrowContractAddress!.toLowerCase(),
          escrowId: input.escrowId.toString(),
          milestoneId: input.milestoneId,
          reasonRef: input.reasonRef.toLowerCase(),
          proposer: input.proposer.toLowerCase(),
          reason: input.reason,
          createdAt: now,
        },
      },
      { upsert: true },
    );
    return result.upsertedCount > 0;
  } catch (error) {
    // Two identical submissions can race the upsert. The winner already stored
    // the only possible text for this key, so the loser is still a success.
    if ((error as { code?: number }).code === 11000) return false;
    throw error;
  }
}

export async function findRefundReason(
  escrowId: bigint,
  milestoneId: number,
  reasonRef: string,
) {
  return (await collection()).findOne({
    _id: refundReasonId(escrowId, milestoneId, reasonRef),
  });
}
