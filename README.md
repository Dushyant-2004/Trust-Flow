# TRUSTFLOW

TRUSTFLOW is a milestone-based escrow prototype for freelancers and clients.
It gives both parties a shared way to define project stages, track submissions,
and release payment after the client approves completed work.

The repository includes a responsive web app and an ERC-20 escrow smart
contract. The landing page uses illustrative sample content; the dashboard,
escrow creation, and escrow detail flows can read from and submit transactions
to a configured deployment on Arbitrum Sepolia. This is a testnet MVP, not a
production payment service.

> **Hackathon demo:** see [`DEMO.md`](./DEMO.md) for a 3-minute demo script,
> setup checklist, and judge talking points, plus [`PITCH.md`](./PITCH.md) for
> slide copy and Q&A prep.

## What you can do

- Connect a MetaMask wallet on Arbitrum Sepolia.
- Create an agreement by specifying a freelancer address, a total amount, and
  milestone amounts and deadlines.
- Fund a created agreement with the ERC-20 token configured by the contract.
- Submit a deliverable reference as the freelancer and approve submitted work
  as the client.
- Reclaim a milestone the freelancer never submitted before its deadline.
- Propose, confirm, cancel, or clear a mutual milestone refund.
- Read a project brief that is verified against the on-chain project reference,
  and share it with the other participant through a link.
- View agreements involving the connected wallet, search and filter them, and
  inspect milestone status and remaining locked funds.
- Compile and test the Solidity contract locally with Foundry.

The web app exposes creation, funding, milestone submission, client approval,
milestone reclaim after a missed deadline, and mutual refunds. Either participant
can propose a refund for an unpaid milestone; the other must confirm before funds
return to the client.

## Routes

| Route | Description |
| --- | --- |
| `/` | Product overview with an illustrative project preview. The sample project is not connected to a wallet or blockchain. |
| `/dashboard` | Reads agreements involving the connected wallet from the configured contract. |
| `/freelancer` | Freelancer workspace: earnings, active escrows, milestone submission, pending payments and payment history. Each sidebar item is its own URL (`/freelancer/projects`, `/freelancer/history`, …). |
| `/create-escrow` | Validates and reviews agreement details, then submits escrow creation on-chain. |
| `/escrow/[id]` | Reads an agreement and its milestones and exposes the available participant actions. |

## How an on-chain agreement works

1. The client creates an agreement with a freelancer address, project
   reference, and one or more milestone amounts and deadlines.
2. Before the earliest milestone deadline, the client approves the escrow
   contract to spend the required token amount and funds the agreement.
3. By a milestone's deadline, the freelancer submits a deliverable reference.
   The client reviews the work off-chain and explicitly approves the milestone
   to release its payment.
4. The agreement completes when all milestones are paid or refunded. If all
   milestones are refunded, its status becomes cancelled.

The contract accepts at most 20 milestones per agreement. Amounts must be
greater than zero, deadlines must be in the future and in chronological order,
and the milestone amounts must add up to the project total. The contract is
deployed with one immutable ERC-20 payment token; the token is not selected
separately for each agreement.

For refunds, either participant can propose refunding an unpaid milestone. The
proposal includes a refund reason reference; only its hash is stored on-chain
and it is readable from the milestone. The other participant must confirm
before funds return to the client. A proposal can be cancelled by its proposer
or expire after seven days; neither action moves funds.

## Important data and product limitations

- The contract stores a `bytes32` project reference, milestone amounts,
  deadlines, and statuses. It does not store human-readable project titles,
  descriptions, or milestone names. The create form hashes a canonical project
  brief before sending the reference to the contract, then keeps the readable
  brief in browser storage and offers a share link that carries it in the URL
  fragment. The escrow page verifies any displayed brief against the on-chain
  reference hash.
- Milestone submission stores only a hash of the supplied deliverable
  reference. Share the actual deliverable URLs or identifiers with the other
  participant separately.
- The dashboard currently reads escrow IDs sequentially from the contract.
  This straightforward MVP approach is not indexed or paginated and may not
  scale to a large deployment.
- The landing page's sample agreement and project figures are illustrative;
  they do not represent on-chain data.
- This checkout ships with a testnet deployment address in `.env.local`. On a
  fresh clone, run the deployment steps below (or set
  `NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS` yourself); contract actions stay
  unavailable until one is configured. Use testnet tokens only, and do not use
  this prototype to manage real funds.
- Each wallet is locked to one dashboard role (client or freelancer) after it
  signs a free, gasless message. This is a product rule for the UI, not a
  security boundary; on-chain permissions still come from the escrow record.
- Refund explanations are private off-chain text. The app asks the confirming
  participant to reveal the text and verify its hash before enabling the
  confirmation button, but the contract cannot check that step: a direct
  `confirmRefund` call skips it. Treat the review as an app safeguard.
- The on-chain `reasonRef` is `keccak256` of the normalized text with no salt.
  A guessable, low-entropy reason can be reproduced from the public hash even
  though reading the stored text requires participant authentication.
- Publishing an explanation happens before proposing, so a rejected or reverted
  proposal can leave an unreferenced document in Mongo. It is inert: reads are
  keyed by the exact on-chain `reasonRef` and require participant auth. There is
  no automatic cleanup job.

## Requirements

- Node.js 22.13+ (22.x) or 24+. Node.js 20.19.x also meets the dependency
  engine requirements.
- npm
- MetaMask for wallet-connected flows
- Foundry for contract development (the contract package includes a local
  Forge binary)

## Run the web app

From the repository root, install dependencies and start the development
server:

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To create a production build and serve it locally:

```powershell
npm run build
npm run start
```

Run the linter with:

```powershell
npm run lint
```

## Configure a testnet deployment

Deploy the escrow contract first (see `contracts/README.md` for details):

```powershell
cd .\contracts
npm install
Copy-Item .env.example .env
# add PRIVATE_KEY (testnet only) or FOUNDRY_ACCOUNT to .env
npm run deploy:dry-run
npm run deploy:sepolia:write-env
```

Then start the app from the repository root with `npm run dev`.

If you deployed manually, copy `.env.example` to `.env.local` and set the escrow
address:

```text
NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS=0x...
NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK=...
```

The address and block must describe the same deployment: the block is where the
contract's event history starts, so changing one without the other can hide
escrow history. Known deployments carry their own block in
`src/lib/web3/deploy-block.ts`; an unknown address must set the variable, and a
conflicting pair is reported in the dashboard instead of being scanned.

The optional `NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL` can point to a public
Arbitrum Sepolia RPC endpoint. If unset, the app uses Viem's default public
endpoint. All three variables are public browser configuration; never put
private keys or seed phrases in them. See [DEPLOYMENT.md](./DEPLOYMENT.md) for
the redeploy checklist and the legacy deployment address.

### Server storage (optional)

Two server-only variables enable the small backend: hosting readable project
briefs by their on-chain hash, locking a wallet to one dashboard role, and
sharing refund explanations between the two escrow participants.

```text
MONGODB_URI=mongodb+srv://...
MONGODB_DB=trustflow
```

They are read only by route handlers and are never bundled into the browser.
Leave them unset and the app still runs: briefs stay in the browser, and role
locking is skipped. MongoDB creates its own TTL indexes on first request.

Server routes:

| Route | Purpose |
| --- | --- |
| `GET/POST /api/briefs/[projectRef]` | Read or publish a brief. The body must hash to `projectRef`, so it cannot be forged. |
| `GET /api/roles/[address]` | The role a wallet is locked to, or `null`. |
| `GET /api/roles/challenge` | One-time, five-minute signature challenge. |
| `POST /api/roles/claim` | Verifies the signature and locks the wallet to a role. |
| `POST /api/refunds/[escrowId]/[milestoneId]` | Stores a refund explanation for an escrow participant. The body must hash to `reasonRef`. |
| `POST /api/refunds/[escrowId]/[milestoneId]/reveal` | Reveals that explanation to a signed-in escrow participant. |

All write routes require `application/json`, are capped at 32 KB (8 KB for
refund reasons, 4 KB for role claims), and are rate limited per IP. Refund
reason reads use `POST` with a gasless wallet signature so the explanation is
never public and never cached. No CORS headers are sent, so browsers block
cross-origin calls.

The app uses MetaMask's injected wallet provider and the Arbitrum Sepolia
network (chain ID `421614`). To try the on-chain flows:

1. Deploy the escrow contract to Arbitrum Sepolia and configure its address as
   described above.
2. Connect MetaMask and select Arbitrum Sepolia.
3. Get test ETH for network transaction fees and acquire the test ERC-20 token
   configured by the escrow deployment.
4. Create an agreement. The client then approves the token allowance and
   funds the agreement in separate wallet transactions.
5. Connect as the freelancer to submit a milestone, then connect as the client
   to approve it and release payment.

Wallet transactions require confirmation in MetaMask and on the network.
Switching to a different network disables transaction actions until the wallet
returns to Arbitrum Sepolia.

## Smart contract development

The Foundry project is in `contracts/`. Its npm scripts invoke the package's
local Forge binary:

```powershell
cd .\contracts
npm install
npm run build
npm test
```

If Foundry is installed globally, run `forge build` and `forge test` from the
`contracts` directory instead.

The contract implementation is `contracts/src/TrustflowEscrow.sol`, with tests
in `contracts/test/`. It uses OpenZeppelin's `SafeERC20` and
`ReentrancyGuard`. Contract calls are not a substitute for off-chain
communication or dispute resolution between the parties.

## Project structure

```text
src/
  app/                 Next.js App Router pages, providers and API routes
  components/
    dashboard/         Client and freelancer dashboards
    escrow/            Create form and escrow details
    landing/           Marketing page, role chooser and theme switch
    layout/            Shared page shells
    ui/                Reusable interface components
    wallet/            Wallet connection and role verification
    web3/              Transaction feedback
  lib/web3/            Wagmi setup, contract ABI, reads, writes, and formatting
  lib/server/          MongoDB client, rate limiting, brief and role storage

contracts/
  src/                 Solidity escrow contract
  test/                Foundry contract tests
```
