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
  other participant can confirm it. The proposer can cancel the proposal. A
  proposal carries a non-zero `reasonRef` (a hash or off-chain identifier)
  that anyone can read from `getMilestone`.
- Funding must happen by the earliest milestone deadline, and the freelancer
  must submit each milestone by its deadline. A timely submission may still be
  approved later; deadlines do not automatically release payments or trigger
  refunds.
- If a refund proposal remains unresolved for seven days, anyone may clear it.
  The milestone returns to its prior status and no funds move.
- An escrow that is never funded can be cancelled by its client once the first
  deadline has passed. Nothing is held at that point, so the call only clears
  the dead escrow; a funded escrow cannot be cancelled this way.
- If the freelancer never submits a milestone, its client can reclaim that
  milestone's funds once the milestone deadline has passed. Work submitted on
  time cannot be reclaimed this way.
- Paid milestones cannot be refunded.
- All-refunded escrows become cancelled. Otherwise, an escrow becomes complete
  when every milestone has been paid or refunded.
- The project, deliverable, and refund-reason references are hashes or
  off-chain identifiers; the contract does not store project documents.

The configured token must be a trusted, non-rebasing ERC-20. Funding rejects
fee-on-transfer behavior. Direct token transfers to the contract are not
accounted as escrow deposits and cannot be withdrawn.

The configured token can still freeze funds outside the escrow's control. Circle
controls Circle USDC and can pause transfers or blacklist an address, and no
escrow logic can move a token that refuses to move. A blacklisted participant
blocks transfers to them until Circle lifts it, while the other participant can
still be paid.

## Deploy to Arbitrum Sepolia

The MVP is configured for Circle USDC on Arbitrum Sepolia (chain ID `421614`).
Circle's testnet token has no monetary value. The escrow constructor receives
the token address and fixes it permanently for that deployment.

The deployment runner validates the RPC chain and token contract, simulates the
deployment, and can write the resulting address into the web app's `.env.local`.

```powershell
cd .\contracts
npm install
Copy-Item .env.example .env
```

Edit `.env` and set at least one signer:

```text
PRIVATE_KEY=0x...          # testnet-only deployer key
# or
FOUNDRY_ACCOUNT=my-key     # Foundry keystore account name
```

Optional keys:

- `ARBITRUM_SEPOLIA_RPC_URL` — defaults to the public RPC in `.env.example`
- `ARBITRUM_SEPOLIA_USDC_ADDRESS` — defaults to Circle USDC
- `ARBISCAN_API_KEY` — enables automatic source verification

The deployer needs Arbitrum Sepolia ETH for gas. Public faucets include the
[Alchemy Arbitrum Sepolia faucet](https://www.alchemy.com/faucets/arbitrum-sepolia)
and the [QuickNode faucet](https://faucet.quicknode.com/arbitrum/sepolia). Get
test USDC from the [Circle faucet](https://faucet.circle.com). If the public RPC
is rate-limited, set `ARBITRUM_SEPOLIA_RPC_URL` to an Alchemy, Infura, or
QuickNode endpoint.

Simulate first (no signer or gas required):

```powershell
npm run deploy:dry-run
```

Deploy and write the address to the repository-root `.env.local`:

```powershell
npm run deploy:sepolia:write-env
```

Then restart the web app from the repository root with `npm run dev`.

Useful flags:

| Flag | Effect |
| --- | --- |
| `--dry-run` | Simulate only; no transaction is broadcast |
| `--write-env` | Upsert `NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS` in `.env.local` |
| `--no-verify` | Skip Etherscan verification |
| `--verify` | Require verification; needs `ARBISCAN_API_KEY` |
| `--skip-checks` | Skip the RPC chain/token checks (not recommended) |

PowerShell can drop arguments after `--` when calling npm scripts. Prefer the
dedicated scripts (`deploy:dry-run`, `deploy:sepolia:write-env`) or wrap the
command with `cmd /c`.

Deployment artifacts are written to `contracts/broadcast/`, which is git-ignored.
Keep the deployed address for your submission or demo notes. The escrow address
is not a secret, but `.env` (with the private key) is.

The contract already uses OpenZeppelin `SafeERC20` for token transfers.

## Commands

From this directory:

```powershell
npm install
npm run build
npm test
npm run deploy:dry-run
npm run deploy:sepolia:write-env
```

With Foundry installed globally, use `forge build`, `forge test`, and
`forge script script/Deploy.s.sol:Deploy`.
