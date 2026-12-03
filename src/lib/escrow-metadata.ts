import { keccak256, toBytes } from "viem";

export const ESCROW_METADATA_VERSION = 1;
const STORAGE_PREFIX = "trustflow:metadata:";
const MAX_FRAGMENT_LENGTH = 20_000;

// Field caps mirror the create form with headroom, and keep a hostile 32 KB
// document from becoming a giant render. Anything the form accepts still passes.
export const MAX_METADATA_TITLE = 200;
export const MAX_METADATA_DESCRIPTION = 5_000;
export const MAX_METADATA_MILESTONES = 20;
export const MAX_METADATA_MILESTONE_TITLE = 200;
export const MAX_METADATA_DEADLINE = 64;

export type EscrowMetadataMilestone = {
  title: string;
  deadline: string;
};

export type EscrowMetadata = {
  version: typeof ESCROW_METADATA_VERSION;
  title: string;
  description: string;
  milestones: EscrowMetadataMilestone[];
};

export type EscrowMetadataInput = {
  title: string;
  description: string;
  milestones: { title: string; deadline: string }[];
};

/**
 * Builds the exact object that is hashed into the on-chain `projectRef`.
 * Key order matters: the same builder must be used when verifying a shared brief.
 */
export function buildEscrowMetadata(
  input: EscrowMetadataInput,
): EscrowMetadata {
  return {
    version: ESCROW_METADATA_VERSION,
    title: input.title.trim(),
    description: input.description.trim(),
    milestones: input.milestones.map((milestone) => ({
      title: milestone.title.trim(),
      deadline: milestone.deadline,
    })),
  };
}

export function getMetadataProjectRef(metadata: EscrowMetadata) {
  return keccak256(toBytes(JSON.stringify(metadata)));
}

export function getMetadataSharePath(
  escrowId: bigint | string,
  metadata: EscrowMetadata,
) {
  return `/escrow/${escrowId.toString()}#brief=${encodeMetadataFragment(metadata)}`;
}

export function saveEscrowMetadata(
  projectRef: string,
  metadata: EscrowMetadata,
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      storageKey(projectRef),
      JSON.stringify(metadata),
    );
  } catch {
    // Storage may be unavailable or full. The on-chain escrow still works.
  }
}

export function loadEscrowMetadata(
  projectRef: string,
): EscrowMetadata | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(storageKey(projectRef));
    if (!raw) return undefined;
    const metadata = parseEscrowMetadata(JSON.parse(raw));
    if (
      !metadata ||
      getMetadataProjectRef(metadata) !== projectRef.toLowerCase()
    ) {
      return undefined;
    }
    return metadata;
  } catch {
    return undefined;
  }
}

/**
 * Stores the brief server-side so anyone holding the escrow link can read it.
 * The projectRef is the hash of the brief, so the server can verify it without
 * an account. Fire-and-forget: localStorage already holds the copy.
 */
export async function publishEscrowMetadata(
  projectRef: string,
  metadata: EscrowMetadata,
) {
  try {
    await fetch(`/api/briefs/${projectRef.toLowerCase()}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ metadata }),
    });
  } catch {
    // Offline or the API is down. The local copy and the share link still work.
  }
}

/** Reads a brief published by someone else, then caches it locally. */
export async function fetchEscrowMetadata(
  projectRef: string,
): Promise<EscrowMetadata | undefined> {
  try {
    const response = await fetch(`/api/briefs/${projectRef.toLowerCase()}`);
    if (!response.ok) return undefined;
    const body: unknown = await response.json();
    const metadata = parseEscrowMetadata(
      isRecord(body) ? body.metadata : undefined,
    );
    if (!metadata || getMetadataProjectRef(metadata) !== projectRef.toLowerCase()) {
      return undefined;
    }
    saveEscrowMetadata(projectRef, metadata);
    return metadata;
  } catch {
    return undefined;
  }
}

export function encodeMetadataFragment(metadata: EscrowMetadata) {
  return toBase64Url(JSON.stringify(metadata));
}

export function decodeMetadataFragment(
  fragment: string,
): EscrowMetadata | undefined {
  if (!fragment || fragment.length > MAX_FRAGMENT_LENGTH) return undefined;
  try {
    return parseEscrowMetadata(JSON.parse(fromBase64Url(fragment)));
  } catch {
    return undefined;
  }
}

function storageKey(projectRef: string) {
  return `${STORAGE_PREFIX}${projectRef.toLowerCase()}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseEscrowMetadata(value: unknown): EscrowMetadata | undefined {
  if (!isRecord(value)) return undefined;
  if (value.version !== ESCROW_METADATA_VERSION) return undefined;
  if (typeof value.title !== "string" || !value.title.trim()) return undefined;
  if (value.title.length > MAX_METADATA_TITLE) return undefined;
  if (typeof value.description !== "string") return undefined;
  if (value.description.length > MAX_METADATA_DESCRIPTION) return undefined;
  if (!Array.isArray(value.milestones)) return undefined;
  if (value.milestones.length > MAX_METADATA_MILESTONES) return undefined;

  const milestones: EscrowMetadataMilestone[] = [];
  for (const milestone of value.milestones) {
    if (!isRecord(milestone)) return undefined;
    if (typeof milestone.title !== "string" || !milestone.title.trim()) {
      return undefined;
    }
    if (milestone.title.length > MAX_METADATA_MILESTONE_TITLE) return undefined;
    if (typeof milestone.deadline !== "string") return undefined;
    if (milestone.deadline.length > MAX_METADATA_DEADLINE) return undefined;
    milestones.push({ title: milestone.title, deadline: milestone.deadline });
  }

  // Rebuild in the canonical key order used by buildEscrowMetadata so the
  // projectRef integrity check is stable.
  return {
    version: ESCROW_METADATA_VERSION,
    title: value.title,
    description: value.description,
    milestones,
  };
}

function toBase64Url(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  const padded = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) =>
    character.charCodeAt(0),
  );
  return new TextDecoder().decode(bytes);
}
