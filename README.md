# TRUSTFLOW

Responsive UI preview for TRUSTFLOW, a milestone-based smart escrow platform
for freelancers and clients.

## Requirements

- Node.js 22.13+ (22.x) or 24+; Node.js 20.19.x also meets the dependency
  engine requirements
- npm

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Available scripts

- `npm run dev` — start the development server
- `npm run build` — create a production build
- `npm run start` — serve the production build
- `npm run lint` — run ESLint

## UI routes

- `/` — product landing page
- `/dashboard` — connected wallet's on-chain escrow agreements
- `/escrow/[id]` — escrow and milestone state read from Arbitrum Sepolia
- `/create-escrow` — create an escrow agreement on-chain

The landing page remains informational. Escrow data on the dashboard and
details route is read from the configured contract; the create flow submits a
real wallet transaction and waits for its receipt before reporting success.

## Project structure

```text
src/
  app/                 App Router pages, root layout, and design tokens
  components/
    dashboard/         Workspace overview and project filtering
    escrow/            Escrow details and create/review form
    landing/           Marketing landing page
    layout/            Shared marketing and workspace shells
    motion/            Framer Motion building blocks
    ui/                Reusable shadcn/ui components and preview notices
    lib/
      web3/              Wagmi configuration, wallet hook, and utilities
      sample-data.ts     Temporary UI preview data
```

The escrow contract stores a `bytes32` project reference, milestone amounts,
deadlines, and statuses; it does not store human-readable project titles or
descriptions. Those details must be shared with the other participant outside
the app. A milestone submission stores only a hash of the supplied deliverable
reference, so share the actual URL or identifier separately.

## Wallet development

The frontend uses Wagmi and Viem with MetaMask's injected provider and the
Arbitrum Sepolia chain (chain ID `421614`). Copy `.env.example` to `.env.local`
to optionally configure `NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL`. This RPC URL is
public browser configuration; never put private keys or seed phrases in
environment variables.

To test the wallet UI:

1. Install/unlock MetaMask and select **Arbitrum Sepolia** (chain ID `421614`).
2. Obtain test ETH from a reputable Arbitrum Sepolia faucet. Never share your
   recovery phrase or private key.
3. Run `npm run dev`, open `http://localhost:3000`, then choose **Connect MetaMask**
   (or **Connect wallet** in compact navigation).
4. Approve the connection in MetaMask and check the address and network shown
   in the header.
5. Switch MetaMask to another network to check the warning and switch prompt.
   Try **Disconnect** and connect again to verify reconnection.

## Escrow frontend integration

The create, dashboard, and details routes call the deployed TRUSTFLOW escrow
contract on Arbitrum Sepolia. Before using these actions, copy `.env.example`
to `.env.local` and set `NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS` to the verified
escrow deployment address. The optional RPC URL may be set to a public
Arbitrum Sepolia endpoint. These values are public browser configuration; do
not add private keys or seed phrases.

The contract's payment token is read from the deployed escrow. Creating an
agreement calls `createEscrow`; funding first calls the token's `approve`, then
`fundEscrow`; freelancer submission calls `submitMilestone`; client approval
calls `approveMilestone`, which releases the milestone payment. Reads use
`getEscrow`, `getMilestone`, `paymentToken`, and `nextEscrowId`.

The repository does not include a deployed escrow address. Contract actions
remain disabled until the deployment address is configured. The dashboard
loads escrow IDs sequentially from the contract, which is suitable for the MVP
but should be replaced with indexed/paginated reads as the deployment grows.

## Smart contracts

The Foundry escrow MVP lives in `contracts/`. It uses a single immutable
ERC-20 payment token per deployment. On Windows, install the contract
dependencies and compile/test with the local Forge binary:

```powershell
cd .\contracts
npm install
npm run build
npm test
```

If Foundry is installed globally, the equivalent commands are `forge build`
and `forge test` from the `contracts` directory.
