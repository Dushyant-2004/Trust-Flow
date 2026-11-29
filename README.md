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
- `/dashboard` — sample workspace overview with search and status filters
- `/escrow/[id]` — sample project, milestones, participants, and activity
- `/create-escrow` — client-side form and review preview

The dashboard data in `src/lib/sample-data.ts` is temporary and illustrative.
The create flow validates and reviews form input in the browser, but does not
save or send it.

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

All balance, project, and activity values are sample UI data. Wallet
connections are supported, but no smart contract calls or blockchain
transactions are implemented in the frontend.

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
