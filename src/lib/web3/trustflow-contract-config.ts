import { getAddress, isAddress, zeroAddress } from "viem";
import type { Address, Hash } from "viem";
import { trustflowChain } from "@/lib/web3/config";
import { resolveDeployBlock } from "@/lib/web3/deploy-block";

const configuredAddress = process.env.NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS?.trim();

export const trustflowContractAddress: Address | undefined =
  configuredAddress && isAddress(configuredAddress)
    ? getAddress(configuredAddress)
    : undefined;

export const trustflowContractError =
  configuredAddress && !isAddress(configuredAddress)
    ? "NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS is not a valid EVM address."
    : undefined;

const deployment = resolveDeployBlock(
  trustflowContractAddress,
  process.env.NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK,
);

/**
 * Block that deployed the configured contract, or `undefined` when the pair is
 * unknown. Never guessed: a wrong start block would silently hide events.
 */
export const trustflowDeployBlock = deployment.block;

/** Operator-facing explanation when the address/block pair cannot be trusted. */
export const trustflowDeployBlockError = deployment.error;

export const trustflowReadAddress = trustflowContractAddress ?? zeroAddress;

export function getTransactionExplorerUrl(hash: Hash) {
  return `${trustflowChain.blockExplorers.default.url}/tx/${hash}`;
}
