/**
 * Deployment block resolution for the event scan.
 *
 * Contract events can only be found from the block that deployed the contract.
 * Guessing that block can silently hide history, so the address and block are
 * resolved as a pair: a known deployment supplies its own block, an unknown
 * deployment must configure one, and a configured block that contradicts a
 * known deployment is reported instead of trusted.
 */

/**
 * Deployments this repository knows about, keyed by lowercase address.
 *
 * ponytail: only known addresses are cross-checked against a block. An unknown
 * address with a wrong block is trusted; verifying it needs a code-at-block RPC
 * lookup. Add that when third-party deployments must be validated.
 */
export const KNOWN_DEPLOYMENT_BLOCKS: Record<string, bigint> = {
  // Current Arbitrum Sepolia deployment (2026-12-04).
  "0x7f7999fb3219df6b97b9ee2e79f618a6f95b532a": BigInt(334888779),
  // Legacy deployment, kept so switching back cannot hide its history.
  "0x7297d2e0dd3456c1a4de5c92c72867d1cdb93595": BigInt(334440224),
};

export type DeployBlockResolution = {
  block?: bigint;
  error?: string;
};

export function resolveDeployBlock(
  address: string | undefined,
  configuredBlock: string | undefined,
): DeployBlockResolution {
  if (!address) return {};

  const knownBlock = KNOWN_DEPLOYMENT_BLOCKS[address.toLowerCase()];
  const rawBlock = configuredBlock?.trim();

  if (!rawBlock) {
    if (knownBlock !== undefined) return { block: knownBlock };
    return {
      error: `NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK is not set. Add the block that deployed ${address}; without it the app cannot know where this contract's event history starts.`,
    };
  }

  if (!/^\d+$/.test(rawBlock)) {
    return {
      error:
        "NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK must be a whole block number.",
    };
  }

  const block = BigInt(rawBlock);
  if (knownBlock !== undefined && block !== knownBlock) {
    return {
      error: `NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK is ${block}, but ${address} was deployed at block ${knownBlock}. Fix the block or the contract address; scanning from the wrong block can hide escrow history.`,
    };
  }

  return { block };
}
