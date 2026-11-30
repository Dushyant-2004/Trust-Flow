# TRUSTFLOW hackathon demo guide

This is the shortest path to a convincing live demo and the story to tell while
you run it. For slide copy and judge Q&A, see [`PITCH.md`](./PITCH.md).

## 30-second pitch

> Freelancers get burned by unpaid work. Clients get burned by paying upfront.
> TRUSTFLOW puts the money in a milestone escrow on Arbitrum. The client funds
> once, the freelancer submits each deliverable, and the client explicitly
> releases that milestone's payment. Refunds need both parties. No custodian,
> no automatic releases, no surprises.

## What the demo proves

1. A client creates an on-chain agreement with milestone amounts and deadlines.
2. The client approves USDC and funds the whole escrow.
3. The freelancer submits a deliverable against a milestone.
4. The client approves it and the exact milestone amount moves to the freelancer.
5. The dashboard and escrow page reflect real Arbitrum Sepolia state.

## Before the demo (15 minutes)

1. Deploy the contract and write the address:

   ```powershell
   cd .\contracts
   npm install
   Copy-Item .env.example .env
   # add PRIVATE_KEY (testnet only) or FOUNDRY_ACCOUNT to .env
   npm run deploy:dry-run
   npm run deploy:sepolia:write-env
   ```

2. Start the app from the repo root:

   ```powershell
   npm run dev
   ```

3. Prepare two MetaMask accounts on Arbitrum Sepolia (chain ID `421614`):
   - **Client**: needs testnet ETH for gas and test USDC for funding.
   - **Freelancer**: needs testnet ETH for the submission transaction.

   Faucets: [Alchemy](https://www.alchemy.com/faucets/arbitrum-sepolia) or
   [QuickNode](https://faucet.quicknode.com/arbitrum/sepolia) for testnet ETH,
   and [Circle](https://faucet.circle.com) for test USDC.

4. Confirm the deployed contract shows on
   `https://sepolia.arbiscan.io/address/<address>` and, if `ARBISCAN_API_KEY`
   was set, that the source is verified.

5. Create one throwaway escrow before the demo so the dashboard is not empty.

## 3-minute demo script

| Time | Action | Say |
| --- | --- | --- |
| 0:00 | Landing page | “Milestone escrow for independent work, settled on Arbitrum.” |
| 0:20 | Connect client wallet | “The client keeps custody of funds until they approve work.” |
| 0:35 | `/create-escrow` | “Two milestones, two deadlines, one total. The contract enforces the math.” |
| 1:05 | Review + create | “The transaction creates the agreement; funding is a separate, explicit step.” |
| 1:20 | Copy brief link | “The readable brief travels in the link and is verified against the on-chain hash.” |
| 1:25 | Escrow detail → approve USDC → fund | “One approval, one funding transaction. Funds are locked in the contract, not with us.” |
| 1:55 | Switch to freelancer | “The freelancer sees the same agreement and submits milestone one.” |
| 2:20 | Submit deliverable | “Only a reference hash goes on-chain; the actual file stays off-chain.” |
| 2:35 | Switch back to client → approve | “Approval releases exactly that milestone’s amount. It is atomic.” |
| 2:55 | Dashboard + Arbiscan link | “Every state change is verifiable on-chain.” |
| 3:10 | Close | “Refunds are mutual, deadlines never auto-release, and this is a testnet MVP.” |

## Judge talking points

- **Non-custodial:** the escrow contract holds the token; there is no owner,
  admin withdrawal, or token switch.
- **Explicit release:** the client must approve each submitted milestone.
  Deadlines never move funds automatically.
- **Mutual refunds:** either party can propose; the other must confirm; the
  proposer can cancel; stale proposals expire after seven days.
- **Why Arbitrum:** low fees, fast confirmation, and a real USDC testnet token.
- **Verified briefs:** the readable project brief is off-chain but checked
  against the on-chain reference hash before display, so it cannot be swapped.
- **Honest scope:** testnet MVP. Production needs an audit, event indexing,
  durable metadata hosting, dispute handling, and monitoring.

## Known limitations to state up front

- The contract stores a project **hash**, not the title or description. The
  readable brief is shared by link and verified against that hash.
- Deliverables are stored as a **hash**, not the file or URL.
- Refunds are available in the UI; there is no arbitration or automatic release.
- The dashboard scans escrow IDs sequentially; it is not indexed yet.
- No security audit; testnet funds only.

Being clear about these makes the demo more credible, not less.

## Fallback if the live network misbehaves

Have these ready:

- A screen recording of the full flow.
- The Arbiscan contract page open in a tab.
- The deterministic `npm run deploy:dry-run` output.
- Screenshots of the dashboard and escrow detail.

## Submission checklist

- [ ] Contract deployed to Arbitrum Sepolia
- [ ] Contract address in `README.md` and `.env.local`
- [ ] Source verified on Arbiscan
- [ ] Demo video under 3 minutes
- [ ] README quickstart tested from a clean clone
- [ ] Screenshot of a funded escrow with one paid milestone
- [ ] Track/prize list and team details in the submission
