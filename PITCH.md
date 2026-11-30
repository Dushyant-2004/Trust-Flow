# TRUSTFLOW pitch outline

Use this as slide copy and as a Q&A cheat sheet. Keep the live demo in
[`DEMO.md`](./DEMO.md) as the centerpiece.

## One-liner

> Milestone escrow for independent work, settled on Arbitrum.

## Slide 1 — Problem

- Freelancers do the work and hope to get paid.
- Clients pay upfront and hope the work arrives.
- Traditional escrow is slow, manual, and not milestone-native.
- Cross-border payments add fees, delays, and trust gaps.

## Slide 2 — Solution

TRUSTFLOW turns one project into a sequence of verifiable milestones:

1. Client creates the agreement and defines amounts and deadlines.
2. Client funds the full amount once, into a non-custodial contract.
3. Freelancer submits each deliverable.
4. Client approves and the contract releases exactly that milestone's amount.
5. Either side can propose a refund; the other must confirm.

No custodian. No automatic release. No admin withdrawal function.

## Slide 3 — Live demo

Show, in order: create → approve USDC → fund → submit → approve → dashboard.
Point at the Arbiscan transaction at the end.

## Slide 4 — How it works

```text
Client ──createEscrow──▶ TrustflowEscrow
Client ──approve+fund──▶ TrustflowEscrow (holds USDC)
Freelancer ──submit───▶ milestone hash
Client ──approve──────▶ freelancer receives exact amount
Either ──propose──────▶ other confirms → client refunded
```

- One immutable ERC-20 per deployment (USDC on Arbitrum Sepolia).
- `SafeERC20` + `ReentrancyGuard`.
- Max 20 milestones; amounts must sum to the total; deadlines are ordered.
- Project and deliverable references are hashes, not documents.

## Slide 5 — Why Arbitrum

- Low fees make small milestones economically viable.
- Fast confirmation keeps the approval flow responsive.
- Native USDC liquidity and a mature testnet.
- EVM tooling: Solidity, Foundry, wagmi/viem.

## Slide 6 — Differentiation

| Typical escrow | TRUSTFLOW |
| --- | --- |
| Custodial or lawyer-held | Non-custodial contract |
| All-or-nothing release | Milestone-level release |
| Opaque status | On-chain status and history |
| Dispute handled off-platform | Mutual refunds with expiry |
| Admin can move funds | No owner, no withdrawal switch |

## Slide 7 — Business model (future)

- 0.5–1% protocol fee on released milestones.
- Premium workspace: templates, team roles, export, notifications.
- Dispute/arbitration marketplace for stalled milestones.
- API for agencies and DAOs that hire freelancers.

Keep this slide clearly labeled “future”; the current app charges nothing.

## Slide 8 — Roadmap

- **Now:** create, fund, submit, approve, refund; contract tests; one-command deploy.
- **Next:** durable brief hosting, event indexing, E2E tests, CI.
- **Then:** audit, mainnet pilot, fiat on-ramp, dispute resolution.

## Slide 9 — Ask

- 10 design partners (freelancers or agencies) for a testnet pilot.
- Introductions to Arbitrum ecosystem grants and audit providers.
- Feedback on the milestone and refund UX.

## Judge Q&A

**What stops the client from never approving?**
The freelancer can propose a refund, and the client cannot take the money back
unilaterally. Automatic release or arbitration is a deliberate future feature,
not a hidden behavior.

**What stops the freelancer from submitting junk?**
The client reviews before approving. The contract enforces payment mechanics, not
quality; quality is the client's explicit decision.

**Why not just use Stripe or a bank?**
Those require custody, accounts, and chargeback infrastructure. TRUSTFLOW is
global, non-custodial, and releases per milestone. It is complementary, not a
replacement for fiat rails.

**Is this production-ready?**
No. It is a testnet MVP. Mainnet needs an audit, durable metadata hosting,
indexing, monitoring, and legal review.

**What is actually on-chain?**
Client, freelancer, token, milestone amounts, deadlines, statuses, project hash,
and deliverable hash. Titles and files stay off-chain; the readable brief is
shared by link and verified against the hash.

**What happens if the token is fee-on-transfer?**
Funding rejects it atomically. The deployment fixes one trusted ERC-20.

**Can the contract owner drain funds?**
There is no owner and no withdrawal function. Funds move only through milestone
approval or mutual refund.

## Closing line

> TRUSTFLOW makes the payment terms as explicit as the work itself.
