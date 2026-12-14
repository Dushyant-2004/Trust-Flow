# TRUSTFLOW

<p align="center">
  <strong>Milestone escrow for clients and freelancers</strong>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> ·
  <a href="#features">Features</a> ·
  <a href="#how-it-works">How It Works</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#smart-contract">Smart Contract</a>
</p>

TRUSTFLOW is a testnet milestone-escrow prototype built for independent work.
Clients fund approved milestones in USDC, freelancers submit deliverables,
and the smart contract releases or refunds funds according to on-chain rules.

The web app is built with Next.js and React, while the escrow logic runs on
**Arbitrum Sepolia (chain 421614)**. It is a demonstration and development
environment only: never use real funds.

> [!IMPORTANT]
> The landing page contains illustrative sample content. Dashboard, escrow,
> profile, and transaction features are connected to the configured testnet
> deployment only when the required environment variables are set.

---

## Current testnet deployment

| Item | Value |
| --- | --- |
| Network | Arbitrum Sepolia |
| Chain ID | `421614` |
| Escrow contract | [`0x7f7999fB3219dF6b97B9ee2E79F618a6F95B532A`](https://sepolia.arbiscan.io/address/0x7f7999fB3219dF6b97B9ee2E79F618a6F95B532A) |
| Deploy block | `334888779` |
| Payment token | Test USDC |

The contract fixes one payment token at deployment. Users do not select a token
for individual escrows.

---

## Features

### Escrow and payments

- Create agreements with 1–20 milestones.
- Validate milestone amounts, freelancer address, and chronological deadlines.
- Fund the full project amount in a single allowance-and-funding flow.
- Submit deliverable references as the freelancer.
- Approve submitted work as the client and release that milestone immediately.
- Reclaim a milestone if work was never submitted by its deadline.
- Propose, confirm, cancel, or clear mutual refunds.

### Product experience

- Separate client and freelancer dashboards.
- Searchable and filterable escrow activity.
- Freelancer and client profile setup.
- Freelancer directory and public profile views.
- Wallet role registration and session protection.
- Direct escrow messaging for eligible participants.
- Verified project briefs and private refund explanations.

### Safety boundaries

- Project and milestone documents are off-chain; the contract stores
  `bytes32` references, amounts, deadlines, statuses, and addresses.
- Email and Google sign-in are optional server features.
- Wallet signatures are gasless and do not move funds.
- A wallet role lock is an application rule, not an on-chain access-control
  replacement.
- Refund explanations are private and participant-authenticated when server
  storage is configured.

---

## How it works

1. **Create**
   The client enters the freelancer, total amount, and milestone schedule.
   TRUSTFLOW hashes a canonical project brief and sends only the reference
   hash to the contract.

2. **Approve and fund**
   The client approves the deployed test USDC contract, then funds the full
   escrow amount before the earliest milestone deadline.

3. **Submit**
   The freelancer submits a deliverable reference by the milestone deadline.
   Late approval is still possible because deadlines do not automatically
   release or refund funds.

4. **Approve or reclaim**
   The client approves a submitted milestone to release its exact amount.
   If nothing was submitted before the deadline, the client may reclaim that
   milestone.

5. **Complete or cancel**
   An agreement becomes completed when every milestone is paid or refunded.
   It becomes cancelled when every milestone is refunded.

### Mutual refunds

Either participant may propose a refund for an unpaid milestone. The proposal
must include a non-zero reason reference. The other participant confirms the
refund, or the proposer cancels it. A stale proposal can be cleared after seven
days. Clearing or cancelling a proposal does not move funds.

---

## Quick start

### Requirements

- Node.js 22.13+ or 24+
- npm
- MetaMask
- Arbitrum Sepolia ETH for gas
- Test USDC for escrow funding
- Foundry for contract development

### Install and run

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> The app can start without server-only variables, but on-chain actions require
> a valid escrow address and MetaMask network selection.

### Production build

```powershell
npm run build
npm run start
```

### Validation

```powershell
npm run lint
npx tsc --noEmit
npm run test:metadata
npm run test:predicates
npm run test:auth
npm run test:profile
npm run test:client-profile
npm run test:messaging
```

---

## Configuration

All public browser variables use the `NEXT_PUBLIC_` prefix. Never put private
keys or seed phrases in these values.

### Web app environment

```text
# Optional. Viem's public endpoint is used when unset.
NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL=

# Escrow contract address.
NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS=0x7f7999fB3219dF6b97B9ee2E79F618a6F95B532A

# Contract deployment block. It starts the event scan.
NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK=334888779

# Optional Google sign-in client ID.
NEXT_PUBLIC_GOOGLE_CLIENT_ID=
```

Restart `npm run dev` after changing `.env.local`.

### Server-only environment

MongoDB storage supports readable briefs, wallet role claims, profiles,
messaging, and refund explanations.

```text
MONGODB_URI=mongodb+srv://...
MONGODB_DB=trustflow

# Generate a 32-byte random hex value for sessions and verification codes.
AUTH_SECRET=

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-google-app-password
AUTH_EMAIL_FROM=TRUSTFLOW <no-reply@example.com>
```

Generate an auth secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Server variables are read only by Next.js route handlers and are never bundled
into browser JavaScript.

---

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page and illustrative product preview |
| `/signin` | Email, Google, and wallet sign-in |
| `/dashboard` | Client workspace and on-chain escrow overview |
| `/dashboard/freelancers` | Freelancer discovery |
| `/dashboard/messages` | Client conversations |
| `/freelancer` | Freelancer workspace |
| `/freelancer/projects` | Freelancer escrow workspace |
| `/freelancer/requests` | Invitation and request views |
| `/freelancer/messages` | Freelancer conversations |
| `/create-escrow` | Escrow creation and funding |
| `/escrow/[id]` | Escrow details and participant actions |
| `/client/profile` | Public client profile management |
| `/freelancer/profile` | Public freelancer profile management |

---

## Smart contract

The Foundry project is in [`contracts/`](./contracts).

```powershell
cd contracts
npm install
npm run build
npm test
```

The implementation is
[`contracts/src/TrustflowEscrow.sol`](./contracts/src/TrustflowEscrow.sol).
It uses OpenZeppelin `SafeERC20` and `ReentrancyGuard`.

### Contract rules

- 1–20 milestones per escrow.
- Positive milestone amounts that sum exactly to the project total.
- Future deadlines in non-decreasing chronological order.
- Freelancer address must differ from the client.
- Full funding must occur before the earliest milestone deadline.
- Fee-on-transfer tokens are rejected.
- Only the freelancer submits deliverables.
- Only the client approves submitted milestones.
- Approval transfers the milestone amount atomically.
- Submissions must occur by the milestone deadline.
- Paid milestones cannot be refunded.
- Refund proposals require a non-zero `reasonRef`.
- An escrow can become completed or cancelled as described above.

### Deploy

Copy the contract environment template and configure a testnet signer:

```powershell
cd contracts
npm install
Copy-Item .env.example .env
npm run deploy:dry-run
npm run deploy:sepolia:write-env
```

Configure `PRIVATE_KEY` or `FOUNDRY_ACCOUNT` in `contracts/.env`. Never use a
mainnet key or seed phrase. Deployment details and redeploy procedures are in:

- [`contracts/README.md`](./contracts/README.md)
- [`DEPLOYMENT.md`](./DEPLOYMENT.md)

---

## Project structure

```text
src/
  app/
    dashboard/           Client routes and workspace pages
    freelancer/          Freelancer routes and workspace pages
    create-escrow/       Agreement creation
    escrow/[id]/         Agreement detail and actions
    api/                 Brief, role, refund, profile, and auth routes
  components/
    auth/                Sign-in and session guards
    dashboard/          Dashboard views and activity
    escrow/             Create and detail components
    profile/            Public profile editors
    wallet/             Wallet and network controls
    web3/               Transaction feedback and wallet UI
  lib/
    auth/               Session and sign-in helpers
    server/             MongoDB, authentication, and server data access
    web3/               Wagmi, contract ABI, reads, writes, and formatting

contracts/
  src/                  Solidity implementation
  test/                 Foundry tests
  script/               Deployment script
  scripts/              Deployment runner
```

---

## Data and MVP limitations

- Escrows are discovered with sequential ID reads from `nextEscrowId`; there is
  no indexer or pagination.
- Event history is requested in 90,000-block ranges because public Arbitrum
  Sepolia RPCs limit log queries.
- Readable briefs, profiles, messages, and refund explanations require server
  storage where applicable.
- Direct smart-contract calls do not run the app's product safeguards.
- The contract is a testnet escrow primitive, not a dispute-resolution,
  legal-compliance, or production payment system.

---

## License

See [`LICENSE`](./LICENSE) if a license is included with this repository.
