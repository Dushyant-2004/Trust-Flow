import { randomBytes } from "node:crypto";
import { getAddress, isAddress, verifyMessage } from "viem";
import { getDb } from "@/lib/server/mongo";

export const ROLES = ["client", "freelancer"] as const;
export type DbRole = (typeof ROLES)[number];

const CHALLENGE_TTL_MS = 5 * 60_000;
const MESSAGE_TITLE = "TRUSTFLOW wallet role claim";

export function isRole(value: unknown): value is DbRole {
  return value === "client" || value === "freelancer";
}

export function isWalletAddress(value: unknown): value is string {
  return typeof value === "string" && isAddress(value);
}

type ChallengeDoc = {
  _id: string;
  address: string;
  role: DbRole;
  message: string;
  expiresAt: Date;
};

type ClaimDoc = { _id: string; role: DbRole; claimedAt: Date };

/**
 * Canonical message. The server stores this exact string with the nonce and
 * verifies the signature against it, so the client cannot change the wording.
 */
function buildMessage(address: string, role: DbRole, nonce: string, issuedAt: string) {
  return [
    MESSAGE_TITLE,
    "",
    `Wallet: ${address}`,
    `Role: ${role}`,
    `Nonce: ${nonce}`,
    `Issued: ${issuedAt}`,
    "",
    "Signing costs no gas and cannot move funds. It only proves you own this wallet.",
  ].join("\n");
}

export async function createChallenge(rawAddress: string, role: DbRole) {
  const address = getAddress(rawAddress);
  const nonce = randomBytes(16).toString("hex");
  const message = buildMessage(address, role, nonce, new Date().toISOString());
  const db = await getDb();

  await db.collection<ChallengeDoc>("role_nonces").insertOne({
    _id: nonce,
    address: address.toLowerCase(),
    role,
    message,
    expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
  });

  return { nonce, message };
}

export async function readClaimedRole(rawAddress: string): Promise<DbRole | null> {
  const db = await getDb();
  const doc = await db
    .collection<ClaimDoc>("role_claims")
    .findOne({ _id: rawAddress.toLowerCase() }, { projection: { role: 1 } });
  return doc && isRole(doc.role) ? doc.role : null;
}

export type ClaimResult =
  | { ok: true; role: DbRole; created: boolean }
  | { ok: false; status: number; error: string; role?: DbRole };

/**
 * Verifies a signed challenge, burns it, and locks the wallet to `role`.
 *
 * The wallet can only ever hold one role. A second wallet cannot be claimed for
 * the other side, which is the product rule the dashboards rely on. The role is
 * still only a view preference: on-chain permissions come from the escrow.
 */
export async function verifyAndClaim(input: {
  address: string;
  role: DbRole;
  nonce: string;
  signature: string;
}): Promise<ClaimResult> {
  const { address, role, nonce, signature } = input;

  if (!/^[0-9a-f]{32}$/.test(nonce)) {
    return { ok: false, status: 400, error: "Invalid challenge. Request a new one." };
  }
  if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) {
    return { ok: false, status: 400, error: "The signature is malformed." };
  }

  const db = await getDb();
  const challenge = await db
    .collection<ChallengeDoc>("role_nonces")
    .findOne({ _id: nonce });

  if (!challenge) {
    return { ok: false, status: 400, error: "This challenge expired. Request a new one." };
  }
  if (challenge.expiresAt.getTime() < Date.now()) {
    await db.collection<ChallengeDoc>("role_nonces").deleteOne({ _id: nonce });
    return { ok: false, status: 400, error: "This challenge expired. Request a new one." };
  }
  if (challenge.address !== address.toLowerCase() || challenge.role !== role) {
    return { ok: false, status: 400, error: "This challenge was issued for another wallet or role." };
  }

  let valid = false;
  try {
    valid = await verifyMessage({
      address: getAddress(address),
      message: challenge.message,
      signature: signature as `0x${string}`,
    });
  } catch {
    valid = false;
  }
  if (!valid) {
    return { ok: false, status: 401, error: "That signature does not match this wallet." };
  }

  // Single use: whoever deletes the nonce wins, so a captured signature cannot
  // be replayed even from another tab or device.
  const consumed = await db.collection<ChallengeDoc>("role_nonces").deleteOne({ _id: nonce });
  if (consumed.deletedCount !== 1) {
    return { ok: false, status: 409, error: "This challenge was already used. Request a new one." };
  }

  const _id = address.toLowerCase();
  try {
    await db.collection<ClaimDoc>("role_claims").insertOne({ _id, role, claimedAt: new Date() });
    return { ok: true, role, created: true };
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const existing = await readClaimedRole(address);
    if (existing === role) return { ok: true, role, created: false };
    if (existing) {
      return {
        ok: false,
        status: 409,
        role: existing,
        error: `This wallet is already registered as a ${existing}.`,
      };
    }
    return { ok: false, status: 409, error: "This wallet was just claimed. Try again." };
  }
}

function isDuplicateKey(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}
