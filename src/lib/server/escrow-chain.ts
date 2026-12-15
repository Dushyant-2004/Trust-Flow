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
import {
  chainNotConfigured,
  classifyChainReadError,
  classifyEscrowReadError,
  classifyReceiptError,
  type ChainRead,
  type EscrowCreationEvidence,
  type OnChainEscrowTerms,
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

/** Escrow summary plus every milestone term, classified so callers can 404/503. */
export async function readEscrowTerms(
  escrowId: bigint,
): Promise<ChainRead<OnChainEscrowTerms>> {
  if (!escrowContractAddress) return chainNotConfigured();
  try {
    const escrow = await escrowChainClient.readContract({
      address: escrowContractAddress,
      abi: trustflowEscrowAbi,
      functionName: "getEscrow",
      args: [escrowId],
    });

    const count = Number(escrow.milestoneCount);
    if (!Number.isSafeInteger(count) || count < 1 || count > 20) {
      // A contract/ABI mismatch, not a user mistake: fail as unavailable.
      return classifyChainReadError(
        new Error(`Unexpected milestone count: ${escrow.milestoneCount}`),
      );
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
      ok: true,
      value: {
        client: escrow.client,
        freelancer: escrow.freelancer,
        totalAmount: escrow.totalAmount,
        milestones: milestones.map((milestone) => ({
          amount: milestone.amount,
          deadline: milestone.deadline,
        })),
      },
    };
  } catch (error) {
    return classifyEscrowReadError(error, escrowId.toString());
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

export async function readPaymentTokenDecimals(): Promise<ChainRead<number>> {
  if (paymentTokenDecimals !== undefined) {
    return { ok: true, value: paymentTokenDecimals };
  }
  if (!escrowContractAddress) return chainNotConfigured();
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
    return { ok: true, value: decimals };
  } catch (error) {
    return classifyChainReadError(error);
  }
}

/**
 * Receipt evidence for a link request. A pending hash is a 409 retry and an
 * unreachable RPC is a 503; neither can ever be mistaken for a verified escrow.
 */
export async function readEscrowCreationEvidence(input: {
  txHash: string;
  escrowId: bigint;
}): Promise<ChainRead<EscrowCreationEvidence>> {
  if (!escrowContractAddress) return chainNotConfigured();
  try {
    const receipt = await escrowChainClient.getTransactionReceipt({
      hash: input.txHash as Hash,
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
      ok: true,
      value: {
        to: receipt.to,
        status: receipt.status,
        created: created
          ? {
              escrowId: created.args.escrowId,
              client: created.args.client,
              freelancer: created.args.freelancer,
            }
          : null,
      },
    };
  } catch (error) {
    return classifyReceiptError(error);
  }
}
