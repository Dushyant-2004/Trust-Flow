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
- Paid milestones cannot be refunded. Deadlines do not automatically release
  payments or trigger refunds.
- All-refunded escrows become cancelled. Otherwise, an escrow becomes complete
  when every milestone has been paid or refunded.
- The project and deliverable references are hashes or off-chain identifiers;
  the contract does not store project documents.

The configured token must be a trusted, non-rebasing ERC-20. Funding rejects
fee-on-transfer behavior. Direct token transfers to the contract are not
accounted as escrow deposits and cannot be withdrawn.

## Commands

From this directory:

```powershell
npm install
npm run build
npm test
```

With Foundry installed globally, use `forge build` and `forge test`.
