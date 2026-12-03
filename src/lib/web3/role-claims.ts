import type { TrustflowRole } from "@/lib/web3/use-trustflow-role";

type RoleBody = { role?: unknown; error?: unknown; nonce?: unknown; message?: unknown };

async function readJson(response: Response): Promise<RoleBody> {
  try {
    return (await response.json()) as RoleBody;
  } catch {
    return {};
  }
}

function errorMessage(body: RoleBody, fallback: string) {
  return typeof body.error === "string" && body.error ? body.error : fallback;
}

export function isTrustflowRole(value: unknown): value is TrustflowRole {
  return value === "client" || value === "freelancer";
}

/** The role this wallet is locked to, or null when it has not claimed one. */
export async function fetchClaimedRole(address: string): Promise<TrustflowRole | null> {
  const response = await fetch(`/api/roles/${encodeURIComponent(address)}`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Role lookup is unavailable.");
  const body = await readJson(response);
  return isTrustflowRole(body.role) ? body.role : null;
}

export async function requestRoleChallenge(address: string, role: TrustflowRole) {
  const response = await fetch(
    `/api/roles/challenge?address=${encodeURIComponent(address)}&role=${role}`,
    { cache: "no-store" },
  );
  const body = await readJson(response);
  if (!response.ok) {
    throw new Error(errorMessage(body, "Could not start wallet verification."));
  }
  if (typeof body.nonce !== "string" || typeof body.message !== "string") {
    throw new Error("The verification challenge was malformed.");
  }
  return { nonce: body.nonce, message: body.message };
}

export type RoleClaimResult =
  | { ok: true; role: TrustflowRole }
  | { ok: false; role?: TrustflowRole; message: string };

export async function submitRoleClaim(input: {
  address: string;
  role: TrustflowRole;
  nonce: string;
  signature: string;
}): Promise<RoleClaimResult> {
  const response = await fetch("/api/roles/claim", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);

  if (response.ok) {
    return { ok: true, role: isTrustflowRole(body.role) ? body.role : input.role };
  }

  return {
    ok: false,
    ...(isTrustflowRole(body.role) ? { role: body.role } : {}),
    message: errorMessage(body, "The wallet could not be verified. Try again."),
  };
}
