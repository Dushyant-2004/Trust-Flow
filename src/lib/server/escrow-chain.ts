import {
  createPublicClient,
  getAddress,
  http,
  isAddress,
  parseEventLogs,
  type Address,
  type Hash,
} from "viem";
import { arbitrumSepolia } from "viem/chains";
import type {
  EscrowCreationEvidence,
  OnChainEscrowTerms,
} from "@/lib/escrow-link";
import {
  paymentTokenAbi,
  trustflowEscrowAbi,
} from "@/lib/web3/trustflow-escrow-abi";

/**
 * Server-only reads from the configured escrow deployment. The browser never
 * supplies any of these values; they are the source of truth for linking an
 * escrow to a chat deal and for refund reasons.
 */

const DEFAULT_RPC = "https://sepolia-rollup.arbitrum.io/rpc";

const configuredAddress =
  process.env.NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS?.trim();

/** The configured deployment both the link check and refunds read from. */
export const escrowContractAddress: Address | undefined =
  configuredAddress && isAddress(configuredAddress)
    ? getAddress(configuredAddress)
    : undefined;

export const escrowChainClient = createPublicClient({
  chain: arbitrumSepolia,
  transport: http(
    process.env.NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL?.trim() || DEFAULT_RPC,
  ),
});

export function isEscrowChainConfigured() {
  return Boolean(escrowContractAddress);
}

/**
 * Reads the participants straight from the chain. Returns `undefined` when the
 * escrow does not exist or the RPC is unreachable, so callers can answer 404/409
 * without leaking which one failed.
 */
export async function readEscrowParticipants(escrowId: bigint) {
  if (!escrowContractAddress) return undefined;
  try {
    const escrow = await escrowChainClient.readContract({
      address: escrowContractAddress,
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

/** Escrow summary plus every milestone term, or `undefined` on any failure. */
export async function readEscrowTerms(
  escrowId: bigint,
): Promise<OnChainEscrowTerms | undefined> {
  if (!escrowContractAddress) return undefined;
  try {
    const escrow = await escrowChainClient.readContract({
      address: escrowContractAddress,
      abi: trustflowEscrowAbi,
      functionName: "getEscrow",
      args: [escrowId],
    });

    const count = Number(escrow.milestoneCount);
    if (!Number.isSafeInteger(count) || count < 1 || count > 20) {
      return undefined;
    }

    const milestones = await Promise.all(
      Array.from({ length: count }, (_, index) =>
        escrowChainClient.readContract({
          address: escrowContractAddress,
          abi: trustflowEscrowAbi,
          functionName: "getMilestone",
          args: [escrowId, BigInt(index)],
        }),
      ),
    );

    return {
      client: escrow.client,
      freelancer: escrow.freelancer,
      totalAmount: escrow.totalAmount,
      milestones: milestones.map((milestone) => ({
        amount: milestone.amount,
        deadline: milestone.deadline,
      })),
    };
  } catch {
    return undefined;
  }
}

/**
 * Token decimals for the escrow's immutable payment token.
 *
 * ponytail: cached for the process because the token is fixed per deployment
 * and `.env` changes need a restart anyway. Drop the cache if one process ever
 * serves multiple deployments.
 */
let paymentTokenDecimals: number | undefined;

export async function readPaymentTokenDecimals(): Promise<number | undefined> {
  if (paymentTokenDecimals !== undefined) return paymentTokenDecimals;
  if (!escrowContractAddress) return undefined;
  try {
    const token = await escrowChainClient.readContract({
      address: escrowContractAddress,
      abi: trustflowEscrowAbi,
      functionName: "paymentToken",
    });
    const decimals = await escrowChainClient.readContract({
      address: token,
      abi: paymentTokenAbi,
      functionName: "decimals",
    });
    paymentTokenDecimals = decimals;
    return decimals;
  } catch {
    return undefined;
  }
}

/**
 * Receipt evidence for a link request. `null` covers a pending/unknown hash and
 * an unreachable RPC; callers treat both as "not verified" and never link.
 */
export async function readEscrowCreationEvidence(input: {
  txHash: Hash;
  escrowId: bigint;
}): Promise<EscrowCreationEvidence | null> {
  if (!escrowContractAddress) return null;
  try {
    const receipt = await escrowChainClient.getTransactionReceipt({
      hash: input.txHash,
    });

    const logs = receipt.logs.filter(
      (log) =>
        log.address.toLowerCase() === escrowContractAddress!.toLowerCase(),
    );
    const created = parseEventLogs({
      abi: trustflowEscrowAbi,
      eventName: "EscrowCreated",
      logs,
    }).find((log) => log.args.escrowId === input.escrowId);

    return {
      to: receipt.to,
      status: receipt.status,
      created: created
        ? {
            escrowId: created.args.escrowId,
            client: created.args.client,
            freelancer: created.args.freelancer,
          }
        : null,
    };
  } catch {
    return null;
  }
}
