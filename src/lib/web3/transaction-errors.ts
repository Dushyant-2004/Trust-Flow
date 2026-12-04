const contractErrors: Record<string, string> = {
  DeadlineNotPassed: "The deadline has not passed yet.",
  DeadlinePassed: "The milestone deadline has passed.",
  IncorrectFundingAmount:
    "The token transfer amount did not match the escrow amount. This payment token may be unsupported.",
  InsufficientEscrowBalance: "The escrow does not have enough funded tokens for this action.",
  InvalidAddress: "The supplied wallet address is invalid.",
  InvalidDeadline: "Milestone deadlines must be in the future.",
  InvalidDeliverableRef: "A deliverable reference is required before a milestone can be submitted.",
  InvalidReasonRef: "A refund reason reference is required before proposing a refund.",
  InvalidEscrowId: "This escrow ID does not exist on the configured contract.",
  InvalidEscrowState: "This escrow is not in a state that allows this action.",
  InvalidFreelancer: "The freelancer must be a different address from the client.",
  InvalidMilestone: "That milestone does not exist in this escrow.",
  InvalidMilestoneAmount: "Every milestone must have an amount greater than zero.",
  InvalidMilestoneCount: "Escrows must contain between 1 and 20 milestones.",
  InvalidMilestoneOrder: "Milestone deadlines must be in chronological order.",
  InvalidMilestoneState: "This milestone is not in a state that allows this action.",
  InvalidToken: "The configured payment token address is not a contract.",
  RefundProposerCannotConfirm: "The participant who proposed the refund cannot confirm it.",
  RefundProposalNotExpired: "This refund proposal has not been open for seven days.",
  Unauthorized: "The connected wallet is not authorized to perform this action.",
};

function getErrorDetails(error: unknown) {
  const visited = new Set<object>();
  const details: string[] = [];
  let current = error;

  while (typeof current === "object" && current !== null && !visited.has(current)) {
    visited.add(current);

    if ("code" in current && current.code === 4001) {
      return { rejected: true, details };
    }

    if ("shortMessage" in current && typeof current.shortMessage === "string") {
      details.push(current.shortMessage);
    }
    if ("message" in current && typeof current.message === "string") {
      details.push(current.message);
    }

    current = "cause" in current ? current.cause : undefined;
  }

  return { rejected: false, details };
}

export function getTransactionErrorMessage(error: unknown) {
  const { rejected, details } = getErrorDetails(error);
  if (rejected) return "The wallet request was rejected. No transaction was sent.";

  const text = details.join(" ");
  if (/insufficient funds|exceeds balance|insufficient balance/i.test(text)) {
    return "Insufficient balance for this token transfer or network gas. Check your USDC and Arbitrum Sepolia ETH balances.";
  }
  if (/chain|network|wrong network/i.test(text)) {
    return "The wallet is on the wrong network. Switch to Arbitrum Sepolia and try again.";
  }
  if (/user rejected|denied transaction|request rejected/i.test(text)) {
    return "The wallet request was rejected. No transaction was sent.";
  }

  const contractError = Object.entries(contractErrors).find(([name]) =>
    text.includes(name),
  );
  if (contractError) return contractError[1];

  if (/revert|execution reverted|contract function/i.test(text)) {
    return "The contract rejected this action. Check the escrow and milestone status, token allowance, and deadline.";
  }
  if (/network|fetch failed|timeout|rpc/i.test(text)) {
    return "Could not reach Arbitrum Sepolia. Check your connection or RPC settings and retry.";
  }

  return "The transaction could not be sent. Check the wallet, network, token balance, and try again.";
}

/**
 * Viem reports a decode failure when the configured address uses an older ABI,
 * which is exactly what happens after a contract redeploy. Surface that instead
 * of a generic "could not load" message.
 */
export function getContractReadErrorMessage(error: unknown) {
  const { details } = getErrorDetails(error);
  const text = details.join(" ");
  if (
    /position .* out of bounds|abi decoding|abidecoding|could not decode|invalid data length|returned values|unexpected length/i.test(
      text,
    )
  ) {
    return "This contract was deployed with an older TRUSTFLOW interface. Redeploy the current contract, set NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS and NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK, then restart the app.";
  }
  return undefined;
}
