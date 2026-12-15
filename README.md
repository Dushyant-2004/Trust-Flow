# TRUSTFLOW

**Milestone escrow for clients and freelancers — an Arbitrum Sepolia prototype.**

TRUSTFLOW is a testnet MVP for independent work. A client funds a project up
front in test USDC; the freelancer submits milestones; the escrow contract pays
out or refunds each milestone according to rules that neither side can bend
unilaterally.

> [!WARNING]
> This is a demonstration and development environment. It targets **Arbitrum
> Sepolia (chain ID `421614`)** with test tokens only. Never fund it with real
> money, and never reuse a mainnet key.

The landing page is illustrative. Wallet, escrow, profile, and messaging
features connect to the configured testnet deployment only when the required
environment variables are set.

---

## Contents

| # | Section |
| --- | --- |
| 1 | [What TRUSTFLOW does](#1-what-trustflow-does) |
| 2 | [At a glance](#2-at-a-glance) |
| 3 | [Feature map](#3-feature-map) |
| 4 | [Escrow lifecycle](#4-escrow-lifecycle) |
| 5 | [Profiles and identity](#5-profiles-and-identity) |
| 6 | [Messaging and deal flow](#6-messaging-and-deal-flow) |
| 7 | [Tech stack](#7-tech-stack) |
| 8 | [Getting started](#8-getting-started) |
| 9 | [Configuration](#9-configuration) |
| 10 | [Routes](#10-routes) |
| 11 | [Smart contract](#11-smart-contract) |
| 12 | [Repository map](#12-repository-map) |
| 13 | [Tests and checks](#13-tests-and-checks) |
| 14 | [Data model](#14-data-model) |
| 15 | [Deliberate limits](#15-deliberate-limits) |
| 16 | [Further reading](#16-further-reading) |

---

## 1. What TRUSTFLOW does

One escrow = one client, one freelancer, one fixed payment token, and 1–20
milestones. The chain stores amounts, deadlines, statuses, addresses, and
`bytes32` references to off-chain documents; it never stores project titles,
descriptions, or milestone names.

The web app hashes a canonical project brief before creating the escrow, keeps
the readable brief off-chain, and verifies any displayed brief against the
on-chain `projectRef`. Refund reasons follow the same pattern: the hash goes
on-chain and the readable explanation is stored by the app with participant-only
access. Deliverable references are hashed on-chain too, but the work itself is
shared outside TRUSTFLOW.

The contract is the source of truth for money. The app adds the product layer
around it: sign-in, public profiles, discovery, chat, and deal negotiation.

---

## 2. At a glance

### Current testnet deployment

| Item | Value |
| --- | --- |
| Network | Arbitrum Sepolia |
| Chain ID | `421614` |
| Escrow contract | [`0x7f7999fB3219dF6b97B9ee2E79F618a6F95B532A`](https://sepolia.arbiscan.io/address/0x7f7999fB3219dF6b97B9ee2E79F618a6F95B532A) |
| Deploy block | `334888779` |
| Payment token | Test USDC (fixed at deployment) |

Escrow IDs start at `1` on each new contract. The address and deploy block are
resolved as a pair: a known deployment supplies its own block, and a configured
block that contradicts the address is reported instead of scanned.

### Repository layout

| Path | Contents |
| --- | --- |
| `src/app/` | Next.js App Router pages and API route handlers |
| `src/components/` | UI, workspace shells, escrow, profile, and messaging components |
| `src/lib/` | Shared validation, server data access, and Web3 hooks |
| `contracts/` | Foundry project for `TrustflowEscrow.sol` |

---

## 3. Feature map

### For clients

- Create an escrow with 1–20 milestones and a complete funding flow.
- Review, approve, and pay submitted milestones atomically.
- Reclaim a milestone when no work was submitted by its deadline.
- Propose, confirm, cancel, or clear mutual refunds.
- Track escrows, pending approvals, transactions, and refunds in the dashboard.
- Discover freelancers, open a chat request, and negotiate a deal.
- Publish a public client profile that becomes the identity on requests and
  conversations.

### For freelancers

- See every escrow that names the connected wallet as the freelancer.
- Submit a milestone with a deliverable reference hash.
- Track pending payments and released USDC with explorer receipts.
- Accept or reject chat requests and negotiate deal terms.
- Publish a freelancer profile and appear in the client directory.

### Shared product surfaces

| Surface | What it does |
| --- | --- |
| Sign-in | Email code, Google, or wallet signature; optional server features |
| Wallet roles | Gasless signature claim locks a wallet to client or freelancer use |
| Project briefs | Hash-verified readable briefs stored off-chain and shared by link |
| Refund reasons | Private, participant-authenticated explanations tied to a proposal |
| Messaging | Direct chat with accepted request pairs and deal negotiation |
| Escrow hand-off | Agreed terms prefill `/create-escrow`; the escrow is linked back to the thread |

The client workspace is gated on a public profile: a signed-in client without
one is redirected to onboarding, so every request and deal has an identity to
show. Freelancer profiles remain optional.

---

## 4. Escrow lifecycle

1. **Create** — the client enters the freelancer, total, and milestone schedule.
   The brief is hashed and only `projectRef` goes on-chain.
2. **Fund** — the client approves test USDC and funds the full amount in one
   transaction before the earliest milestone deadline. Fee-on-transfer tokens
   are rejected.
3. **Submit** — the freelancer submits a deliverable reference by that
   milestone's deadline.
4. **Approve or reclaim** — the client approves a submitted milestone to release
   its exact amount, or reclaims a milestone whose deadline passed with no
   submission.
5. **Settle** — the escrow becomes `Completed` when every milestone is paid or
   refunded, and `Cancelled` when every milestone is refunded.

Deadlines do not auto-release or auto-refund anything. A submission must be
made on time, but approval may happen late.

### Mutual refunds

Either participant can propose a refund on an unpaid milestone. The proposal
carries a non-zero reason reference; the counterparty confirms it, or the
proposer cancels it. A proposal older than seven days can be cleared. A paid
milestone cannot be refunded.

---

## 5. Profiles and identity

Accounts can carry a public profile for each side of the marketplace.

| | Client profile | Freelancer profile |
| --- | --- | --- |
| Storage | `client_profiles` | `freelancer_profiles` |
| Identity key | Verified session email | Verified session email |
| Username | Required, unique case-insensitively | Required, unique case-insensitively |
| Visible page | `/clients/[username]` (public) | `/dashboard/freelancers/[username]` (signed-in clients) |
| Required to use workspace | Yes, when backend storage is configured | No |

A client profile stores full name, username, professional title, bio, optional
avatar, company, industry, location, website, and LinkedIn. Usernames keep the
capitalization they were entered with but are compared and looked up
case-insensitively.

Public profile reads return only the public fields; email, account data, and
timestamps never leave the server. The profile pages use the session directly,
so they cannot prerender; the public page resolves from the username alone.

When a profile is saved, the stored identity snapshot on existing chat requests
and conversations is refreshed, so both sides always see the current name,
username, and avatar. Requests created before profiles existed fall back to a
generic client label.

Wallet roles are an application rule: a signature claim records whether a
wallet is used as a client or freelancer. It is gasless, does not move funds,
and does not replace on-chain access control.

---

## 6. Messaging and deal flow

1. A client opens a freelancer's directory page and sends a chat request with a
   title, description, and opening message.
2. The freelancer accepts or rejects it. Only one pending request per client,
   freelancer, and project title is allowed.
3. Accepting creates a conversation. Messages are private to the pair, with
   read tracking and three-second polling for new messages.
4. Either side can propose or counter deal terms: title, description, budget,
   project deadline, and 1–20 milestones. Every change creates a new version and
   invalidates earlier confirmations.
5. The deal is agreed only when both sides confirm the same current version.
6. The client creates the escrow from the agreed terms. The resulting escrow ID
   and transaction hash are linked back to the conversation, and the deal moves
   from `negotiating` to `agreed` to `escrowed`.

Deal amounts are canonical six-decimal USDC strings and are compared in integer
micro-units, so milestone totals must match the budget exactly.

---

## 7. Tech stack

| Area | Technology |
| --- | --- |
| Framework | Next.js `16.4.6` (App Router, Cache Components, Partial Prefetching) |
| UI | React `19.3`, Tailwind CSS `4.3.3`, shadcn-style components on `@base-ui/react` |
| Icons / motion | `lucide-react`, `framer-motion` |
| Language | TypeScript 5 (`strict: true`) |
| Web3 | wagmi v3, viem v2, MetaMask (injected connector) |
| Server data | MongoDB via the official driver; Node route handlers only |
| Auth | Email one-time codes, Google OAuth, wallet signature sessions |
| Contracts | Solidity `0.8.28`, Foundry, OpenZeppelin `SafeERC20` + `ReentrancyGuard` |
| Linting | ESLint 9 flat config with `eslint-config-next` |

The app is dark-only and uses design tokens defined in `src/app/globals.css`.
There is no JavaScript Tailwind configuration file.

---

## 8. Getting started

### Requirements

- Node.js `20.9` or newer (an active LTS release is recommended)
- npm
- MetaMask
- Arbitrum Sepolia ETH for gas
- Test USDC for funding
- Foundry tooling for contract work (`contracts/` installs it locally)

### Run the app

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The app boots without server-only variables, but on-chain actions need a valid
escrow address, a deploy block, and MetaMask on Arbitrum Sepolia. Sign-in,
profiles, briefs, messaging, and refund explanations need MongoDB; refund
proposals stay blocked while their explanations cannot be stored or revealed.

### Production build

```powershell
npm run build
npm run start
```

Environment values are read at build and dev time. Restart the server after
editing `.env.local`.

---

## 9. Configuration

Public browser values use the `NEXT_PUBLIC_` prefix. Never place private keys,
seed phrases, or RPC URLs containing keys in them.

### Public environment

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL` | Optional RPC endpoint; viem's public endpoint is used when empty |
| `NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS` | Deployed escrow contract address; required for on-chain actions |
| `NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK` | Block where the contract was deployed; starts the event scan |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Optional Google OAuth web client ID; the Google button hides when empty |

### Server-only environment

Read by route handlers, never bundled into browser JavaScript.

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string |
| `MONGODB_DB` | Database name; case-sensitive, defaults to `trustflow` |
| `AUTH_SECRET` | 32+ character random value for session cookies and hashed codes |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | SMTP delivery settings for email codes |
| `SMTP_USER`, `SMTP_PASS` | SMTP credentials (use an app password) |
| `AUTH_EMAIL_FROM` | `From` header for verification emails |
| `TRUSTFLOW_TRUSTED_PROXY_HOPS` | Optional count of proxies that sanitize `X-Forwarded-For`; unset means no header is trusted |

Generate an auth secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`TRUSTFLOW_TRUSTED_PROXY_HOPS` is the only input to IP rate limiting. A Web
`Request` has no socket peer, so the app cannot see a client address on its own.
Set it only when every request passes through that many proxies that append the
peer address to `X-Forwarded-For` (for example `1` for a single nginx or cloud
load balancer). The app cannot verify proxy authenticity, so confirm the live
proxy rewrites the header before setting it. A chain with any extra entry, blank
value, port or invalid address is rejected. Leave it unset when the server is
reachable directly: every request then shares one rate-limit bucket, which keeps
limits unbypassable instead of trusting a header any client can forge.

Google sign-in and email codes are optional server features. MongoDB is also
optional, but it backs readable briefs, wallet role claims, profiles, messaging,
and refund explanations; features that need it stay unavailable without it.

---

## 10. Routes

### Pages

| Route | Purpose |
| --- | --- |
| `/` | Landing page and illustrative preview |
| `/signin` | Email, Google, and wallet sign-in |
| `/dashboard` | Client overview; catch-all sections for projects, approvals, transactions, refunds, settings, and help |
| `/dashboard/freelancers` | Freelancer directory |
| `/dashboard/freelancers/[username]` | Freelancer profile for signed-in clients |
| `/dashboard/freelancers/[username]/invite` | Send a chat request |
| `/dashboard/messages` | Client conversations |
| `/dashboard/messages/[id]` | Client conversation thread and deal room |
| `/client/profile` | Client profile management |
| `/client/profile/create` | Client onboarding |
| `/client/profile/edit` | Edit the client profile |
| `/clients/[username]` | Public client profile |
| `/freelancer` | Freelancer overview; catch-all workspace sections |
| `/freelancer/projects` | Freelancer escrows |
| `/freelancer/requests` | Chat requests awaiting a response |
| `/freelancer/messages` | Freelancer conversations |
| `/freelancer/messages/[id]` | Freelancer conversation thread and deal room |
| `/freelancer/profile` | Freelancer profile management |
| `/create-escrow` | Escrow creation and funding |
| `/escrow/[id]` | Escrow detail and participant actions |

### API handlers

| Route | Purpose |
| --- | --- |
| `/api/auth/*` | Session, logout, email code send/verify, Google, and wallet sign-in |
| `/api/briefs/[projectRef]` | Publish and read a hash-verified project brief |
| `/api/roles/*` | Wallet role challenge, claim, and lookup |
| `/api/client/profile` | Read and update the signed-in client profile |
| `/api/freelancer/profile` | Read and update the signed-in freelancer profile |
| `/api/chat-requests` | Create and list chat requests |
| `/api/chat-requests/[id]` | Accept or reject a pending request |
| `/api/conversations/[id]/messages` | Read and post messages |
| `/api/conversations/[id]/deal` | Read and propose deal terms |
| `/api/conversations/[id]/deal/confirm` | Confirm the current deal version |
| `/api/conversations/[id]/escrow` | Link a created escrow to the deal |
| `/api/refunds/[escrowId]/[milestoneId]` | Store a refund explanation |
| `/api/refunds/[escrowId]/[milestoneId]/reveal` | Reveal it to a participant |

---

## 11. Smart contract

The Foundry project lives in [`contracts/`](./contracts). The implementation is
[`contracts/src/TrustflowEscrow.sol`](./contracts/src/TrustflowEscrow.sol).

```powershell
cd contracts
npm install
npm run build
npm test
```

### Rules enforced on-chain

- 1–20 milestones per escrow.
- Every milestone amount is positive and the amounts sum exactly to the total.
- Deadlines are in the future and in non-decreasing order.
- The freelancer address must differ from the client.
- Full funding happens before the earliest deadline.
- Fee-on-transfer tokens are rejected.
- Only the freelancer submits a milestone; only the client approves it.
- Approval transfers that milestone's exact amount atomically.
- Submissions must be made by the milestone deadline; late approval is allowed.
- Paid milestones cannot be refunded.
- Refund proposals require a non-zero `reasonRef`.
- An escrow completes when every milestone is paid or refunded, and cancels when
  every milestone is refunded.

### Statuses

| Escrow | Milestone |
| --- | --- |
| `Created (0)` | `Pending (0)` |
| `Active (1)` | `Submitted (1)` |
| `Completed (2)` | `RefundProposed (2)` |
| `Cancelled (3)` | `Paid (3)` |
| | `Refunded (4)` |

### Deploy

```powershell
cd contracts
npm install
Copy-Item .env.example .env
npm run deploy:dry-run
npm run deploy:sepolia:write-env
```

Configure `PRIVATE_KEY` or `FOUNDRY_ACCOUNT` in `contracts/.env`. The runner
validates chain `421614`, the payment token, and the signer before broadcasting,
then writes the contract address to the root `.env.local`. Never use a mainnet
key or seed phrase.

Redeploy steps, the legacy deployment, and its escrows are documented in
[`DEPLOYMENT.md`](./DEPLOYMENT.md) and
[`contracts/README.md`](./contracts/README.md).

---

## 12. Repository map

```text
src/
  app/
    api/                 Auth, briefs, roles, profiles, chat, deals, refunds
    client/profile/      Client onboarding, view, and edit
    clients/[username]/  Public client profile
    dashboard/           Client workspace, directory, and messages
    freelancer/          Freelancer workspace, requests, messages, profile
    create-escrow/       Escrow creation
    escrow/[id]/         Escrow detail and actions
  components/
    auth/                Sign-in and session guards
    dashboard/           Workspace views and activity
    escrow/              Create form and on-chain detail/actions
    landing/             Marketing page and preview
    layout/              Site and dashboard shells
    messaging/           Requests, conversation room, deal editor
    profile/             Profile cards and forms
    ui/                  Shared buttons, badges, banners
    wallet/, web3/       Wallet controls and transaction feedback
  lib/
    auth/                Session and sign-in helpers
    server/              Mongo access, gates, identity, messaging, refunds
    web3/                wagmi config, ABI, reads/writes, formatting, events
    *-profile.ts         Shared profile validation and types
    messaging.ts         Deal, request, and message model
    escrow-metadata.ts   Brief hashing and share links
    refund-metadata.ts   Refund reason normalization and signatures

contracts/
  src/                   Solidity escrow implementation
  test/                  Foundry tests
  script/                Deployment script
  scripts/               Cross-platform deployment runner
```

---

## 13. Tests and checks

Frontend and shared-logic checks run from the repository root:

```powershell
npm run lint
npx tsc --noEmit
npm run build
npm run test:metadata
npm run test:predicates
npm run test:auth
npm run test:profile
npm run test:client-profile
npm run test:messaging
npm run test:client-ip
```

| Script | Covers |
| --- | --- |
| `test:metadata` | Refund reason hashing and signature checks |
| `test:predicates` | Escrow funding, reclaim, refund, and deploy-block predicates |
| `test:auth` | Email code and session helpers |
| `test:profile` | Freelancer profile validation |
| `test:client-profile` | Client profile validation, public projections, and links |
| `test:messaging` | Chat request, deal, and message validation |
| `test:client-ip` | Rate-limit client identity and `X-Forwarded-For` spoofing |

Contract checks run inside `contracts/`:

```powershell
cd contracts
npm test
```

On-chain behavior is only verified against a configured deployment and a funded
wallet; unit tests alone do not prove a transaction works.

---

## 14. Data model

MongoDB is optional. When configured, it stores off-chain context that the
contract deliberately does not:

| Collection | Contents |
| --- | --- |
| `briefs` | Readable project briefs keyed by `projectRef` |
| `client_profiles` | Client identity keyed by verified email; unique `usernameLower` |
| `freelancer_profiles` | Freelancer identity keyed by verified email; unique `usernameLower` |
| `chat_requests` | Request title, description, opening message, and status |
| `conversations` | Participant pair, deal state, and linked escrow |
| `messages` | Thread messages and read markers |
| `refund_reasons` | Private refund explanations keyed by escrow and milestone |
| `users`, `sessions`, `email_otps` | Accounts, session records, and login codes |
| `role_claims`, `role_nonces` | Wallet role registrations and signed challenges |
| `rate_limits` | Request throttling windows |

Expiring collections carry TTL indexes. Briefs, profiles, messages, and refund
explanations are written only through the app's API routes.

---

## 15. Deliberate limits

These are known MVP choices, not accidental omissions:

- **Sequential escrow discovery.** The app reads IDs from `nextEscrowId`; there is
  no indexer or pagination. Add indexing when volume justifies it.
- **90,000-block event windows.** Public Arbitrum Sepolia RPCs cap log queries,
  so history is fetched in windows from the deployment block.
- **One token per deployment.** The payment token is immutable; users never pick
  a token per escrow.
- **No automatic settlement.** Deadlines never release or refund funds by
  themselves.
- **Off-chain product layer.** Briefs, profiles, messages, and refund reasons
  depend on MongoDB and app-level authorization. Direct contract calls bypass
  those safeguards.
- **Mutual refunds only.** There is no arbitrator, dispute resolution, or legal
  enforcement.
- **Testnet only.** The contract is an escrow primitive for demonstration, not a
  production payment system.

---

## 16. Further reading

| Document | Covers |
| --- | --- |
| [`AGENTS.md`](./AGENTS.md) | Conventions and architecture guidance for coding agents |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Redeploy checklist and legacy deployment history |
| [`contracts/README.md`](./contracts/README.md) | Contract rules and deployment notes |
| [`DEMO.md`](./DEMO.md) | Demo script |
| [`PITCH.md`](./PITCH.md) | Product framing |
| [`.env.example`](./.env.example) | Every supported environment variable |

---

## License

No license file is currently included with this repository.
