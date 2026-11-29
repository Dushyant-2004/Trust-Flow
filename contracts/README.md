# TRUSTFLOW escrow contracts

`TrustflowEscrow` is a single-token milestone escrow manager. The payment token
is fixed in the constructor; the contract has no owner, token switch, or
general-purpose withdrawal function.

## Escrow rules

- The client defines milestones whose positive amounts add up to the escrow
  total, then funds the full amount in one transaction.
- Only the freelancer can submit a milestone. Only the client can approve it;
  approval transfers that milestone's exact amount to the freelancer in the
  same transaction.
- Either participant may propose a refund for an unpaid milestone. Only the
  other participant can confirm it. The proposer can cancel the proposal.
- Funding must happen by the earliest milestone deadline, and the freelancer
  must submit each milestone by its deadline. A timely submission may still be
  approved later; deadlines do not automatically release payments or trigger
  refunds.
- If a refund proposal remains unresolved for seven days, anyone may clear it.
  The milestone returns to its prior status and no funds move.
- Paid milestones cannot be refunded.
- All-refunded escrows become cancelled. Otherwise, an escrow becomes complete
  when every milestone has been paid or refunded.
- The project and deliverable references are hashes or off-chain identifiers;
  the contract does not store project documents.

The configured token must be a trusted, non-rebasing ERC-20. Funding rejects
fee-on-transfer behavior. Direct token transfers to the contract are not
accounted as escrow deposits and cannot be withdrawn.

## Arbitrum Sepolia deployment preparation

The initial MVP is configured to use Circle USDC on Arbitrum Sepolia
(chain ID `421614`). Circle's testnet token has no monetary value. The token
address is recorded in `.env.example`; the escrow constructor receives this
address and fixes it permanently for that deployment.

Before deploying, copy `.env.example` to `.env` in this directory and verify
the RPC endpoint and token address. `.env` is ignored by Git; do not add wallet
private keys or recovery phrases to it. No deployment has been run.

The contract already uses OpenZeppelin `SafeERC20` for token transfers.

## Commands

From this directory:

```powershell
npm install
npm run build
npm test
```

With Foundry installed globally, use `forge build` and `forge test`.
