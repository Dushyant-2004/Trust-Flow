const knownNetworks: Record<number, string> = {
  1: "Ethereum",
  10: "Optimism",
  8453: "Base",
  42161: "Arbitrum One",
  11155111: "Sepolia",
  421614: "Arbitrum Sepolia",
};

export function shortenAddress(address: string, visibleCharacters = 4) {
  if (address.length <= visibleCharacters * 2 + 3) return address;
  return `${address.slice(0, visibleCharacters + 2)}…${address.slice(-visibleCharacters)}`;
}

export function getNetworkName(chainId: number | undefined) {
  if (chainId === undefined) return "Not connected";
  return knownNetworks[chainId] ?? `Unknown network (${chainId})`;
}

function isUserRejection(error: unknown): boolean {
  let current = error;
  const visited = new Set<object>();

  while (typeof current === "object" && current !== null && !visited.has(current)) {
    visited.add(current);

    if (
      ("code" in current && current.code === 4001) ||
      ("name" in current && current.name === "UserRejectedRequestError")
    ) {
      return true;
    }

    current = "cause" in current ? current.cause : undefined;
  }

  return false;
}

function isWalletRequestPending(error: unknown): boolean {
  let current = error;
  const visited = new Set<object>();

  while (typeof current === "object" && current !== null && !visited.has(current)) {
    visited.add(current);

    if (
      ("code" in current && String(current.code) === "-32002") ||
      ("message" in current &&
        typeof current.message === "string" &&
        /already pending/i.test(current.message))
    ) {
      return true;
    }

    current = "cause" in current ? current.cause : undefined;
  }

  return false;
}

export function getWalletErrorMessage(error: unknown) {
  if (isWalletRequestPending(error)) {
    return "A MetaMask request is already open. Finish or dismiss it in MetaMask before trying again.";
  }

  if (isUserRejection(error)) {
    return "Wallet request was declined. You can try again whenever you’re ready.";
  }

  if (error instanceof Error && /provider|metamask|connector/i.test(error.message)) {
    return "Could not access MetaMask. Make sure the extension is installed and unlocked.";
  }

  return "Wallet action failed. Check MetaMask and try again.";
}
