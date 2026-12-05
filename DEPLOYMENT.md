# Deployment and redeploy checklist

TRUSTFLOW is a testnet MVP. Every deployment in this file targets **Arbitrum
Sepolia (chain ID 421614)** and a test ERC-20. Never use real funds.

## Legacy deployment (keep for reference)

The live configuration is the current deployment
`0x7f7999fB3219dF6b97B9ee2E79F618a6F95B532A` at block `334888779`. This section
records the earlier deployment so its escrows stay inspectable. Its address and
block must always be changed together; the app resolves the pair from
`src/lib/web3/deploy-block.ts` and reports a mismatch instead of scanning the
wrong range.

| Item | Value |
| --- | --- |
| Contract | `0x7297d2e0dd3456c1a4de5c92c72867d1cdb93595` |
| Deploy block | `334440224` |
| Network | Arbitrum Sepolia (`421614`) |
| Payment token | `0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d` (test USDC) |
| Escrow #1 | Completed (milestone paid) |
| Escrow #2 | Active; milestone 1 Submitted, awaiting client approval |

Explorer:
`https://sepolia.arbiscan.io/address/0x7297d2e0dd3456c1a4de5c92c72867d1cdb93595`

Keep this block in every redeploy note. Escrow IDs restart at `1` on each new
contract, so old escrows are not visible through a new deployment's dashboard;
use the Arbiscan link above to inspect #1 and #2 after redeploying.

## Why a redeploy is required

The refund-reason change is a breaking contract interface change:

- `getMilestone` now returns an extra `reasonRef` field.
- `proposeRefund` now takes `(escrowId, milestoneId, reasonRef)`.
- `RefundProposed`, `RefundProposalCancelled`, `RefundProposalExpired`, and
  `MilestoneRefunded` include `reasonRef`.
- `reasonRef` survives confirmation, cancellation, and expiry.
- A reclaim emits `MilestoneRefunded` with a zero `reasonRef`, because a
  reclaim is not a mutual refund.

The app ABI matches the new contract. Pointing the app at the old address makes
milestone reads and refund writes fail until the redeploy is complete.

## Pre-deploy checks

Run from the repository root unless noted:

```powershell
cd contracts
npm install
npm run build
npm test
npm run deploy:dry-run
```

The dry run validates the RPC chain (`421614`) and payment token before any
transaction is broadcast. It needs no signer.

## Deploy

`contracts/.env` must contain a funded **testnet** signer (`PRIVATE_KEY` or
`FOUNDRY_ACCOUNT`). Never put a mainnet key or a seed phrase in this file.

```powershell
cd contracts
npm run deploy:sepolia:write-env
```

The runner writes only `NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS` to the root
`.env.local`. It does not write the deploy block.

Record the new address and the block containing the deployment transaction.
For a Foundry broadcast, the transaction is in
`contracts/broadcast/Deploy.s.sol/421614/run-latest.json`; get its block number
from Arbiscan or the RPC.

## Post-deploy configuration (manual, intentional)

Root `.env.local`:

```text
NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS=<new address>
NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK=<new deploy block>
NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL=<optional custom RPC>
```

`NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK` starts the event scan. The app resolves the
contract address and deployment block as a pair: known deployments (current and
legacy, listed in `src/lib/web3/deploy-block.ts`) supply their own block, an
unknown address must set this variable, and a block that contradicts a known
deployment is reported as a configuration error instead of being trusted. A
guessed block would silently hide event history. When you change the address,
change the block with it, and add each new deployment to that file.

Refund explanation storage needs the existing server variables:

```text
MONGODB_URI=mongodb+srv://...
MONGODB_DB=trustflow
```

Restart `npm run dev` after changing `.env.local`; these values are read at
build/dev time.

## Verify after redeploy

1. Open `/dashboard` with MetaMask on Arbitrum Sepolia.
2. Create and fund a small escrow with two milestones.
3. As one participant, propose a refund with an explanation. MetaMask asks for a
   gasless signature before the proposal transaction.
4. As the other participant, reload the escrow, click **Reveal explanation**,
   sign, and check the copy says the text matches the on-chain reference. Confirm
   only after it matches.
5. Check the dashboard activity feed shows the refund proposal plus its reason
   reference, and that cancel/expire events appear after those actions.
6. Confirm the refund and check the milestone amount reaches the client.

If anything fails, restore the previous address and deploy block in
`.env.local`; the old deployment is unchanged.

## MongoDB notes

Refund explanations are keyed by
`contract:escrowId:milestoneId:reasonRef`. The contract address is part of the
key, so explanations from the legacy deployment cannot appear under the new one.
There is no TTL: these are audit records, not cache entries.

## Rollback

Revert `.env.local` to:

```text
NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS=0x7297d2e0dd3456c1a4de5c92c72867d1cdb93595
NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK=334440224
```

Then restart the dev server. Rolling back keeps the legacy deployment inspectable
on Arbiscan, but the app ABI matches the new contract, so on-chain milestone
reads and refund actions against the old address may fail until you return to a
build that matches the old interface.
