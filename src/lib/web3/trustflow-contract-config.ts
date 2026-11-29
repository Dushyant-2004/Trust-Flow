import { getAddress, isAddress, zeroAddress } from "viem";
import type { Address, Hash } from "viem";
import { trustflowChain } from "@/lib/web3/config";

const configuredAddress = process.env.NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS?.trim();

export const trustflowContractAddress: Address | undefined =
  configuredAddress && isAddress(configuredAddress)
    ? getAddress(configuredAddress)
    : undefined;

export const trustflowContractError =
  configuredAddress && !isAddress(configuredAddress)
    ? "NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS is not a valid EVM address."
    : undefined;

export const trustflowReadAddress = trustflowContractAddress ?? zeroAddress;

export function getTransactionExplorerUrl(hash: Hash) {
  return `${trustflowChain.blockExplorers.default.url}/tx/${hash}`;
}
