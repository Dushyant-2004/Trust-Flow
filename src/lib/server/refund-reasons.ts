import { createPublicClient, getAddress, http, isAddress } from "viem";
import { arbitrumSepolia } from "viem/chains";
import { getDb } from "@/lib/server/mongo";
import { trustflowEscrowAbi } from "@/lib/web3/trustflow-escrow-abi";

const DEFAULT_RPC = "https://sepolia-rollup.arbitrum.io/rpc";

const configuredAddress =
  process.env.NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS?.trim();
const escrowAddress =
  configuredAddress && isAddress(configuredAddress)
    ? getAddress(configuredAddress)
    : undefined;

const chainClient = createPublicClient({
  chain: arbitrumSepolia,
  transport: http(
    process.env.NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL?.trim() || DEFAULT_RPC,
  ),
});

/** The configured deployment the server reads participants from. */
export const refundContractAddress = escrowAddress;

/** Refund explanations depend on both Mongo and a readable escrow contract. */
export function isRefundBackendConfigured() {
  return Boolean(escrowAddress);
}

/**
 * Reads the participants straight from the chain. Returns `undefined` when the
 * escrow does not exist or the RPC is unreachable, so callers can answer 404/503
 * without leaking which one failed.
 */
export async function readEscrowParticipants(escrowId: bigint) {
  if (!escrowAddress) return undefined;
  try {
    const escrow = await chainClient.readContract({
      address: escrowAddress,
      abi: trustflowEscrowAbi,
      functionName: "getEscrow",
      args: [escrowId],
    });
    return {
      client: escrow.client,
      freelancer: escrow.freelancer,
      milestoneCount: escrow.milestoneCount,
    };
  } catch {
    return undefined;
  }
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
  if (!escrowAddress) throw new Error("Escrow contract address is not configured.");
  return [
    escrowAddress.toLowerCase(),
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
          contract: escrowAddress!.toLowerCase(),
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
