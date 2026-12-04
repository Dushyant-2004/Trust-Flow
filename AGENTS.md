<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# TRUSTFLOW — project guide for coding agents

This file is the entry point for any AI agent working in this repository. Read it
before changing code, then read the specific files you plan to touch.

## 1. What this project is

TRUSTFLOW is a milestone-based escrow prototype for clients and freelancers. It
has two halves:

- A **Next.js web app** for connecting MetaMask, creating agreements, funding
  them, submitting deliverables, approving milestones, and browsing escrows.
- A **Solidity escrow contract** (`contracts/src/TrustflowEscrow.sol`) that holds
  one fixed ERC-20 token and enforces the milestone rules.

The landing page is illustrative sample content. The dashboard, create, and
detail routes read from and write to an **Arbitrum Sepolia** deployment when one
is configured. This is a **testnet MVP**, not a production payment product.
Never use real funds.

Key constraints to keep in mind:

- The contract stores only hashes/references (`bytes32 projectRef`,
  `bytes32 deliverableRef`), amounts, deadlines, statuses, and addresses. It does
  **not** store project titles, descriptions, or milestone names. The UI hashes
  a canonical brief before sending it, keeps the readable brief in browser
  storage, and shares it through a URL fragment. Escrow detail verifies any
  displayed brief against `projectRef` with `src/lib/escrow-metadata.ts`.
- The payment token is **immutable per deployment**. Users never choose a token.
- The app reads escrows by sequentially scanning IDs from `nextEscrowId`; there
  is no indexer or pagination. Keep that limitation in mind before "optimizing".
- Escrow event history is requested in 90k-block windows from the deployment
  block, because public Arbitrum Sepolia RPCs cap `eth_getLogs` at 100k blocks.
- Refund flows are exposed in the escrow detail UI: propose, confirm, cancel,
  and clear an expired proposal.

## 2. Stack and versions

| Area | Technology |
| --- | --- |
| Framework | Next.js `16.4.6` (App Router, Cache Components + Partial Prefetching enabled) |
| UI runtime | React `19.3`, React DOM `19.3` |
| Language | TypeScript 5, `strict: true` |
| Styling | Tailwind CSS `4.3.3` (CSS-first config, no `tailwind.config`), `tw-animate-css` |
| Components | shadcn-style components (`components.json`, style `base-nova`), built on `@base-ui/react` |
| Icons | `lucide-react` |
| Animation | `framer-motion` (`AnimatePresence`, `motion`) |
| Data fetching | `@tanstack/react-query` via wagmi |
| Web3 | `wagmi` v3, `viem` v2 |
| Contracts | Solidity `0.8.28`, Foundry, OpenZeppelin `SafeERC20` + `ReentrancyGuard` |
| Linting | ESLint 9 flat config with `eslint-config-next` core-web-vitals + TypeScript |

Installed Next.js is newer than most training data: when in doubt, consult the
bundled docs under `node_modules/next/dist/docs/` rather than relying on memory.

## 3. Commands

Run from the repository root unless noted:

```powershell
npm install          # install app dependencies
npm run dev          # start Next.js dev server at http://localhost:3000
npm run build        # production build
npm run start        # serve the production build
npm run lint         # ESLint
npm run test:metadata # refund-reason hashing/signature checks (node:test)

cd contracts
npm install          # install contract tooling (OpenZeppelin + local Forge)
npm run build        # forge build
npm test             # forge test
npm run deploy:dry-run           # simulate deployment; no signer needed
npm run deploy:sepolia:write-env # broadcast + write address to root .env.local
```

Deployment requires `contracts/.env` with a funded testnet signer
(`PRIVATE_KEY` or `FOUNDRY_ACCOUNT`). The runner validates chain `421614` and the
payment token before broadcasting. Never put a mainnet key in `contracts/.env`.

There is no general frontend unit-test runner configured. Treat `npm run lint`,
`npx tsc --noEmit`, and `npm run build` as the required verification for app
changes, plus `npm run test:metadata` for refund-reason helpers. Do not claim a
change works on-chain without a configured contract and a wallet.

## 4. Architecture map

```text
src/
  app/
    layout.tsx                 Root layout, fonts, global dark theme
    providers.tsx              "use client" Wagmi + React Query providers
    page.tsx                   Landing route
    dashboard/[[...section]]/page.tsx  Client workspace routes (overview, projects, approvals, transactions, refunds, settings, help)
    freelancer/[[...section]]/page.tsx  Freelancer workspace routes
    create-escrow/page.tsx     Create route
    escrow/[id]/page.tsx       Detail route (async params, Suspense fallback)
    api/briefs/[projectRef]/route.ts  Brief publish/read (hash-verified)
    api/roles/challenge/route.ts      Wallet role challenge
    api/roles/claim/route.ts          Signature-verified role claim
    api/roles/[address]/route.ts      Role lookup
    api/refunds/[escrowId]/[milestoneId]/route.ts  Store a refund explanation
    api/refunds/[escrowId]/[milestoneId]/reveal/route.ts  Reveal it to a participant
    globals.css                Tailwind v4 theme tokens + surface utilities
  components/
    dashboard/                 On-chain overview, search, filters
    escrow/                    create form, sample detail, on-chain detail/actions
    landing/                   Marketing page and preview
    layout/                    Site and dashboard shells
    motion/                    Reveal animations
    ui/                        Buttons, badges, preview banner
    wallet/                    MetaMask connect/disconnect/network UI
    web3/                      Transaction feedback
  lib/
    sample-data.ts             (removed — landing preview data now inline)
    utils.ts                   Re-exports `cn` from the `cn` package
    escrow-metadata.ts         Project brief hashing, local storage, share links
    refund-metadata.ts         Refund reason normalization, hash, signature auth
    server/
      mongo.ts                 Mongo client, DB resolution, TTL indexes
      http.ts                  IP, size-limited body reader, Mongo rate limiter
      briefs.ts                Brief collection access
      roles.ts                 Wallet role challenge/claim verification
      refund-reasons.ts        Refund explanation storage + on-chain membership
    web3/
      role-claims.ts           Client calls for role lookup/challenge/claim
      refund-reason-client.ts  Client calls to publish/reveal refund explanations
      config.ts                wagmi config: Arbitrum Sepolia + injected MetaMask
      trustflow-escrow-abi.ts  Escrow + ERC-20 ABIs
      trustflow-contract-config.ts  Env address validation, explorer URLs
      use-trustflow-wallet.ts  Connect/disconnect/switch-chain wrapper
      use-trustflow-contract.ts  Reads + writes for escrow and token
      escrow-format.ts         Status labels, amount/hash/date formatting
      escrow-events.ts         Extract new escrow ID from receipt logs
      transaction-errors.ts    Map wallet/revert errors to friendly messages
      wallet-utils.ts          Short address, network names, wallet errors

contracts/
  src/TrustflowEscrow.sol      The escrow implementation
  test/TrustflowEscrow.t.sol   Foundry tests
  script/Deploy.s.sol          Foundry deployment script
  scripts/deploy.mjs           Cross-platform deploy runner + safety checks
  foundry.toml                 Solc 0.8.28, optimizer, remappings
  README.md                    Contract rules and deployment notes
```

Routes:

| Route | Kind | Notes |
| --- | --- | --- |
| `/` | Static/illustrative | Sample agreement; not wallet- or chain-connected |
| `/dashboard` | Client, on-chain | Lists escrows involving the connected wallet |
| `/create-escrow` | Client, on-chain | Two-step form: edit → review → create transaction |
| `/escrow/[id]` | Client, on-chain | Reads escrow + milestones; exposes participant actions |

## 5. How a transaction flows

1. `Providers` wraps the app in `WagmiProvider` + `QueryClientProvider`.
2. Components call hooks from `src/lib/web3/use-trustflow-contract.ts`.
3. `useTrustflowTransactions()` guards every write: contract configured, wallet
   connected, chain is Arbitrum Sepolia. It tracks hash, wallet pending,
   confirmation, revert, and a mapped error message.
4. Reads use `useReadContract` / `useReadContracts`. A `zeroAddress` placeholder
   (`trustflowReadAddress`) keeps hook calls unconditional while reads are
   disabled with `query.enabled`.
5. After confirmation, the UI refetches escrow, milestone, balance, or allowance
   queries as needed.

Important env vars (public browser config only):

```text
NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS=0x...      # required for on-chain actions
NEXT_PUBLIC_TRUSTFLOW_DEPLOY_BLOCK=             # deployment block for event scans
NEXT_PUBLIC_ARBITRUM_SEPOLIA_RPC_URL=           # optional custom RPC
```

These are read at build/dev time. Restart the dev server after changing
`.env.local`. Never put private keys or seed phrases in `NEXT_PUBLIC_*` values.
Files are `.env.local` at the root and `.env` under `contracts/`; both are
git-ignored. See `DEPLOYMENT.md` for the redeploy checklist and the legacy
address/block.

## 6. Domain rules (must match the contract)

When changing validation, copy, or types, preserve these rules:

- 1–20 milestones per escrow (`MAX_MILESTONES = 20`).
- Every milestone amount is greater than zero and milestone amounts sum exactly
  to the project total.
- Deadlines must be in the future and in chronological (non-decreasing) order.
- The freelancer must differ from the client.
- The client funds the full amount in one transaction before the **earliest**
  milestone deadline; fee-on-transfer tokens are rejected.
- Only the freelancer submits a milestone; only the client approves it.
- Approval transfers that milestone's exact amount atomically.
- Submissions must happen by the milestone deadline. Late approval is still
  allowed; deadlines do not auto-release or auto-refund.
- Refunds are mutual: either participant proposes, the other confirms, the
  proposer may cancel, and anyone may clear a proposal older than 7 days.
  `proposeRefund` requires a non-zero `reasonRef` (same `bytes32` rule as
  `deliverableRef_`) stored on the milestone and readable via `getMilestone`.
  Paid milestones cannot be refunded. `RefundProposed`,
  `RefundProposalCancelled`, `RefundProposalExpired`, and `MilestoneRefunded`
  events carry `reasonRef`; a reclaim emits a zero `reasonRef`.
- Escrow status: `Created (0)`, `Active (1)`, `Completed (2)`, `Cancelled (3)`.
  Milestone status: `Pending (0)`, `Submitted (1)`, `RefundProposed (2)`,
  `Paid (3)`, `Refunded (4)`.
- An escrow becomes `Cancelled` when every milestone is refunded, otherwise
  `Completed` when every milestone is paid or refunded.

If you add a contract custom error, also add a friendly mapping in
`src/lib/web3/transaction-errors.ts`. If you add a contract function used by the
UI, update `trustflow-escrow-abi.ts`, `use-trustflow-contract.ts`, and the
relevant component together.

## 7. Conventions

### TypeScript and React

- Use TypeScript with explicit domain types; avoid `any`.
- Prefer `type` aliases, `readonly`/`as const` where existing code does.
- Components that use hooks, wagmi, wallet state, or browser APIs need
  `"use client"` at the top. Route `page.tsx` files stay server components unless
  they need interactivity.
- In this Next.js version, dynamic route `params` is a **Promise**: `await` it
  before use (see `src/app/escrow/[id]/page.tsx`).
- Keep server/client boundaries explicit. Do not import wagmi hooks into server
  components.
- Use the `@/*` path alias instead of long relative imports.
- Guard chain-dependent UI behind `trustflowContractAddress` /
  `trustflowContractError` checks and show a clear configuration message.
- Use `BigInt` for token amounts and IDs; convert only at display boundaries.
- Fetch data through the existing hooks; do not call `fetch` or the RPC directly
  from components.

### Styling

- Tailwind CSS v4 with design tokens defined in `src/app/globals.css`; there is
  no JS Tailwind config. Use existing tokens (`bg-background`, `text-foreground`,
  etc.) and the `.surface-card`, `.surface-subtle`, `.eyebrow` utilities.
- The app is **dark-only**; do not add light-mode variants.
- Match the existing visual language: indigo/violet accents, slate text,
  translucent borders (`border-white/[0.07]`), rounded `xl`/`2xl` cards,
  `text-xs`/`text-sm` density, uppercase micro-labels.
- Use `cn` from `@/lib/utils` (re-exported from the `cn` package) for class
  composition. Do not add `clsx` or `tailwind-merge`.
- Prefer the shared `Button` from `@/components/ui/button` for actions; reuse
  components before creating new ones. Icons come from `lucide-react` and should
  be `aria-hidden` when decorative.
- Keep responsive behavior intact: mobile-first, `sm:`/`md:`/`xl:` breakpoints,
  no horizontal overflow, truncate or wrap long addresses/hashes.

### Code style

- Main app files use double quotes, semicolons, and 2-space indentation.
  shadcn-generated files (e.g. `src/components/ui/button.tsx`) use their own
  no-semicolon style — match the file you are editing rather than reformatting
  unrelated code.
- Keep functions small and name things descriptively (`isWalletPending`,
  `trustflowContractError`, `formatTokenAmount`).
- User-facing strings are plain English; use grammatically complete alert text
  in `role="alert"` regions.
- Format addresses, hashes, amounts, and timestamps with helpers in
  `src/lib/web3/escrow-format.ts` and `src/lib/web3/wallet-utils.ts`.

### Accessibility and UX

- Preserve `aria-label`, `aria-busy`, `aria-current`, `role="status"`, and
  `role="alert"` usage.
- Every icon-only control needs an accessible name.
- Loading states use skeletons or `animate-pulse` with `aria-busy`.
- Errors should say what happened and what to do next; never expose raw stack
  traces.

### Solidity

- Solidity `0.8.28`, Foundry formatting: 4-space indent, 100-column lines.
- Keep `nonReentrant` on functions that move tokens and preserve
  checks-effects-interactions.
- Use custom errors and NatSpec comments, matching the existing contract.
- Add or update Foundry tests for every contract behavior change, including
  negative/authorization cases.

## 8. Working safely

- Do not commit secrets, `.env*` files, private keys, or RPC URLs with keys.
- Do not weaken the testnet-only framing or claim the app is production-ready.
- Do not remove the `<!-- BEGIN:nextjs-agent-rules -->` block; `next dev`
  re-adds it. Commit it with your change to keep the tree clean.
- Do not "fix" the sequential escrow scan into a speculative indexer without
  discussing the trade-off; it is a documented MVP limitation.
- Treat unfamiliar files or uncommitted changes as user work. Read before you
  overwrite.
- Before finishing: run `npm run lint` (and `npm run build` for non-trivial
  changes), plus `npm test` in `contracts/` when the contract changed. Report any
  check you could not run and why.
