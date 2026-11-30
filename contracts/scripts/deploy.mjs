#!/usr/bin/env node
/**
 * TRUSTFLOW deployment runner.
 *
 * Loads contracts/.env, validates the target network and payment token, then
 * invokes `forge script script/Deploy.s.sol:Deploy`. Cross-platform (Windows,
 * macOS, Linux) and safe to run without broadcasting for a dry run.
 *
 * Usage:
 *   npm run deploy:sepolia              # broadcast and optionally verify
 *   npm run deploy:dry-run              # simulate only, no signer needed
 *   npm run deploy:sepolia:write-env
 *   npm run deploy:sepolia -- --no-verify   (use cmd /c on PowerShell)
 */

import { spawnSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const contractsDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(contractsDir, "..");
const contractsEnvPath = path.join(contractsDir, ".env");
const rootEnvPath = path.join(repoRoot, ".env.local");
const forgeBin = path.join(
  contractsDir,
  "node_modules",
  "@foundry-rs",
  "forge",
  "bin.mjs",
);

const CHAIN_ID = 421614;
const CHAIN_NAME = "Arbitrum Sepolia";
const EXPLORER = "https://sepolia.arbiscan.io";
const DEFAULT_RPC = "https://sepolia-rollup.arbitrum.io/rpc";
const DEFAULT_TOKEN = "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d";
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
const PRIVATE_KEY_PATTERN = /^(0x)?[0-9a-fA-F]{64}$/;

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const withoutExport = line.startsWith("export ") ? line.slice(7).trim() : line;
    const separator = withoutExport.indexOf("=");
    if (separator === -1) continue;
    const key = withoutExport.slice(0, separator).trim();
    let value = withoutExport.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function fail(message) {
  throw new Error(message);
}

async function rpc(url, method, params) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new Error(`could not reach the RPC endpoint (${error.message})`);
  }
  if (!response.ok) {
    throw new Error(`the RPC endpoint returned HTTP ${response.status}`);
  }
  const payload = await response.json();
  if (payload.error) {
    throw new Error(`${method} failed: ${payload.error.message ?? "unknown RPC error"}`);
  }
  return payload.result;
}

function findBroadcastFile() {
  const root = path.join(contractsDir, "broadcast", "Deploy.s.sol");
  if (!existsSync(root)) return undefined;

  const candidates = readdirSync(root)
    .map((name) => path.join(root, name, "run-latest.json"))
    .filter((file) => existsSync(file))
    .map((file) => ({ file, modified: statSync(file).mtimeMs }))
    .sort((a, b) => b.modified - a.modified);

  return candidates[0]?.file;
}

function upsertRootEnv(address) {
  const line = `NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS=${address}`;
  const current = existsSync(rootEnvPath) ? readFileSync(rootEnvPath, "utf8") : "";
  const pattern = /^NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS=.*$/m;
  const next = pattern.test(current)
    ? current.replace(pattern, line)
    : `${current}${current && !current.endsWith("\n") ? "\n" : ""}${line}\n`;
  writeFileSync(rootEnvPath, next, "utf8");
  return rootEnvPath;
}

function printHelp() {
  console.log(`
TRUSTFLOW deployment runner

  npm run deploy:sepolia [-- options]

Options:
  --dry-run        Simulate the deployment without broadcasting a transaction.
  --no-verify      Skip Etherscan source verification even if an API key is set.
  --verify         Require verification; needs ARBISCAN_API_KEY in contracts/.env.
  --write-env      Write the deployed address to the root .env.local.
  --skip-checks    Skip the RPC chain/token sanity checks (not recommended).
  --help           Show this message.

Contracts/.env keys:
  ARBITRUM_SEPOLIA_RPC_URL        Optional; defaults to the public RPC.
  ARBITRUM_SEPOLIA_USDC_ADDRESS   Optional; defaults to Circle USDC.
  PRIVATE_KEY                     0x-prefixed testnet deployer key (broadcast only).
  FOUNDRY_ACCOUNT                 Optional Foundry keystore account name.
  ARBISCAN_API_KEY                Optional Arbiscan key for verification.

Never use a wallet that holds real funds. This is a testnet deployment.
`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }

  const dryRun = args.includes("--dry-run");
  const skipChecks = args.includes("--skip-checks");
  const writeEnv = args.includes("--write-env");
  const forceVerify = args.includes("--verify");
  const noVerify = args.includes("--no-verify");

  loadEnvFile(contractsEnvPath);

  if (!existsSync(forgeBin)) {
    fail("Foundry is not installed in contracts/. Run `npm install` in contracts/ first.");
  }

  const rpcUrl = process.env.ARBITRUM_SEPOLIA_RPC_URL?.trim() || DEFAULT_RPC;
  const paymentToken =
    process.env.PAYMENT_TOKEN_ADDRESS?.trim() ||
    process.env.ARBITRUM_SEPOLIA_USDC_ADDRESS?.trim() ||
    DEFAULT_TOKEN;
  const privateKey = process.env.PRIVATE_KEY?.trim();
  const accountName = process.env.FOUNDRY_ACCOUNT?.trim();
  const arbiscanKey = process.env.ARBISCAN_API_KEY?.trim();

  if (!ADDRESS_PATTERN.test(paymentToken)) {
    fail("ARBITRUM_SEPOLIA_USDC_ADDRESS must be a 42-character EVM address.");
  }

  if (dryRun) {
    process.env.DRY_RUN = "true";
  } else {
    if (privateKey && !PRIVATE_KEY_PATTERN.test(privateKey)) {
      fail("PRIVATE_KEY must be a 32-byte hex key (64 hex characters, optional 0x prefix).");
    }
    if (!privateKey && !accountName) {
      fail(
        "PRIVATE_KEY or FOUNDRY_ACCOUNT is required to broadcast. Add it to contracts/.env, then retry. Use `npm run deploy:dry-run` to simulate without a signer.",
      );
    }
  }

  if (!skipChecks) {
    let chainId;
    try {
      chainId = Number(BigInt(await rpc(rpcUrl, "eth_chainId", [])));
    } catch (error) {
      fail(`RPC check failed: ${error.message}. Fix ARBITRUM_SEPOLIA_RPC_URL or use --skip-checks.`);
    }
    if (chainId !== CHAIN_ID) {
      fail(
        `the RPC points to chain ${chainId}, not ${CHAIN_NAME} (${CHAIN_ID}). Refusing to deploy.`,
      );
    }

    let code;
    try {
      code = await rpc(rpcUrl, "eth_getCode", [paymentToken, "latest"]);
    } catch (error) {
      fail(`token check failed: ${error.message}.`);
    }
    if (!code || code === "0x" || code === "0x0") {
      fail(
        `no contract exists at payment token ${paymentToken} on ${CHAIN_NAME}. Check ARBITRUM_SEPOLIA_USDC_ADDRESS.`,
      );
    }
  }

  const verify = forceVerify || (!noVerify && Boolean(arbiscanKey));
  if (forceVerify && !arbiscanKey) {
    fail("--verify requires ARBISCAN_API_KEY in contracts/.env.");
  }

  console.log(`
TRUSTFLOW deployment
  Network:       ${CHAIN_NAME} (${CHAIN_ID})
  RPC:           ${rpcUrl}
  Payment token: ${paymentToken}
  Mode:          ${dryRun ? "dry run (simulation)" : "broadcast"}
  Verify:        ${verify ? "yes" : "no"}
`);

  const forgeArgs = [
    forgeBin,
    "script",
    "script/Deploy.s.sol:Deploy",
    "--rpc-url",
    rpcUrl,
    "--non-interactive",
    "-vv",
  ];

  if (!dryRun) {
    forgeArgs.push("--broadcast");
    if (privateKey) {
      forgeArgs.push("--private-key", privateKey);
    } else {
      forgeArgs.push("--account", accountName);
    }
  }

  if (verify) {
    forgeArgs.push(
      "--verify",
      "--verifier",
      "etherscan",
      "--etherscan-api-key",
      arbiscanKey,
    );
  }

  const result = spawnSync(process.execPath, forgeArgs, {
    cwd: contractsDir,
    stdio: "inherit",
    env: { ...process.env, PAYMENT_TOKEN_ADDRESS: paymentToken },
  });

  if (result.error) {
    fail(`could not start Forge: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`Forge exited with code ${result.status}. Review the output above.`);
  }

  if (dryRun) {
    console.log(`
Dry run succeeded. No transaction was broadcast.
When you are ready, add PRIVATE_KEY (or FOUNDRY_ACCOUNT) to contracts/.env and run:
  npm run deploy:sepolia:write-env
`);
    return;
  }

  const broadcastFile = findBroadcastFile();
  if (!broadcastFile) {
    fail("the deployment succeeded but no broadcast record was found.");
  }

  const broadcast = JSON.parse(readFileSync(broadcastFile, "utf8"));
  const deployment = (broadcast.transactions ?? []).find(
    (transaction) =>
      transaction.contractName === "TrustflowEscrow" &&
      typeof transaction.contractAddress === "string" &&
      ADDRESS_PATTERN.test(transaction.contractAddress),
  );

  if (!deployment) {
    fail(
      `the broadcast record at ${broadcastFile} does not contain a TrustflowEscrow address.`,
    );
  }

  const address = deployment.contractAddress;
  console.log(`
TrustflowEscrow deployed at ${address}
Explorer: ${EXPLORER}/address/${address}

Next steps:
  1. Set NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS=${address}
     in ${path.join(repoRoot, ".env.local")}
  2. Restart the dev server: npm run dev
  3. Open /dashboard and connect MetaMask on Arbitrum Sepolia.
`);

  if (writeEnv) {
    const written = upsertRootEnv(address);
    console.log(`Wrote NEXT_PUBLIC_TRUSTFLOW_ESCROW_ADDRESS to ${written}`);
  } else {
    console.log("Tip: rerun with --write-env to update .env.local automatically.");
  }
}

main().catch((error) => {
  console.error(
    `\nDeployment stopped: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
