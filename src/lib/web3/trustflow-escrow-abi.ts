import type { Abi } from "viem";

export const trustflowEscrowAbi = [
  {
    type: "function",
    name: "createEscrow",
    stateMutability: "nonpayable",
    inputs: [
      { name: "freelancer_", type: "address" },
      { name: "projectRef_", type: "bytes32" },
      {
        name: "milestones_",
        type: "tuple[]",
        components: [
          { name: "amount", type: "uint256" },
          { name: "deadline", type: "uint64" },
        ],
      },
    ],
    outputs: [{ name: "escrowId", type: "uint256" }],
  },
  {
    type: "function",
    name: "fundEscrow",
    stateMutability: "nonpayable",
    inputs: [{ name: "escrowId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "cancelUnfundedEscrow",
    stateMutability: "nonpayable",
    inputs: [{ name: "escrowId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "submitMilestone",
    stateMutability: "nonpayable",
    inputs: [
      { name: "escrowId", type: "uint256" },
      { name: "milestoneId", type: "uint256" },
      { name: "deliverableRef_", type: "bytes32" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "approveMilestone",
    stateMutability: "nonpayable",
    inputs: [
      { name: "escrowId", type: "uint256" },
      { name: "milestoneId", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "reclaimMilestone",
    stateMutability: "nonpayable",
    inputs: [
      { name: "escrowId", type: "uint256" },
      { name: "milestoneId", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "proposeRefund",
    stateMutability: "nonpayable",
    inputs: [
      { name: "escrowId", type: "uint256" },
      { name: "milestoneId", type: "uint256" },
      { name: "reasonRef_", type: "bytes32" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "confirmRefund",
    stateMutability: "nonpayable",
    inputs: [
      { name: "escrowId", type: "uint256" },
      { name: "milestoneId", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "cancelRefundProposal",
    stateMutability: "nonpayable",
    inputs: [
      { name: "escrowId", type: "uint256" },
      { name: "milestoneId", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "expireRefundProposal",
    stateMutability: "nonpayable",
    inputs: [
      { name: "escrowId", type: "uint256" },
      { name: "milestoneId", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "getEscrow",
    stateMutability: "view",
    inputs: [{ name: "escrowId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "client", type: "address" },
          { name: "freelancer", type: "address" },
          { name: "totalAmount", type: "uint256" },
          { name: "fundedAmount", type: "uint256" },
          { name: "releasedAmount", type: "uint256" },
          { name: "refundedAmount", type: "uint256" },
          { name: "milestoneCount", type: "uint256" },
          { name: "unresolvedMilestones", type: "uint256" },
          { name: "paidMilestones", type: "uint256" },
          { name: "projectRef", type: "bytes32" },
          { name: "status", type: "uint8" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "getMilestone",
    stateMutability: "view",
    inputs: [
      { name: "escrowId", type: "uint256" },
      { name: "milestoneId", type: "uint256" },
    ],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "amount", type: "uint256" },
          { name: "deadline", type: "uint64" },
          { name: "deliverableRef", type: "bytes32" },
          { name: "refundProposer", type: "address" },
          { name: "status", type: "uint8" },
          { name: "statusBeforeRefund", type: "uint8" },
          { name: "refundProposedAt", type: "uint64" },
          { name: "reasonRef", type: "bytes32" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "nextEscrowId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "paymentToken",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "event",
    name: "EscrowCreated",
    anonymous: false,
    inputs: [
      { name: "escrowId", type: "uint256", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "freelancer", type: "address", indexed: true },
      { name: "totalAmount", type: "uint256", indexed: false },
      { name: "projectRef", type: "bytes32", indexed: false },
      { name: "milestoneCount", type: "uint256", indexed: false },
    ],
  },
] as const satisfies Abi;

/** Escrow events, used by the dashboard for payment receipts and activity. */
export const trustflowEventAbi = [
  {
    type: "event",
    name: "EscrowFunded",
    inputs: [
      { name: "escrowId", type: "uint256", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "token", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "MilestoneSubmitted",
    inputs: [
      { name: "escrowId", type: "uint256", indexed: true },
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "deliverableRef", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "MilestoneApproved",
    inputs: [
      { name: "escrowId", type: "uint256", indexed: true },
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "MilestonePaid",
    inputs: [
      { name: "escrowId", type: "uint256", indexed: true },
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "freelancer", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "RefundProposed",
    inputs: [
      { name: "escrowId", type: "uint256", indexed: true },
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "proposer", type: "address", indexed: true },
      { name: "reasonRef", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "RefundProposalCancelled",
    inputs: [
      { name: "escrowId", type: "uint256", indexed: true },
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "proposer", type: "address", indexed: true },
      { name: "reasonRef", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "RefundProposalExpired",
    inputs: [
      { name: "escrowId", type: "uint256", indexed: true },
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "proposer", type: "address", indexed: true },
      { name: "reasonRef", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "MilestoneRefunded",
    inputs: [
      { name: "escrowId", type: "uint256", indexed: true },
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "reasonRef", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "EscrowCompleted",
    inputs: [{ name: "escrowId", type: "uint256", indexed: true }],
  },
  {
    type: "event",
    name: "EscrowCancelled",
    inputs: [{ name: "escrowId", type: "uint256", indexed: true }],
  },
] as const satisfies Abi;

export const paymentTokenAbi = [
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
  {
    type: "function",
    name: "symbol",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const satisfies Abi;
