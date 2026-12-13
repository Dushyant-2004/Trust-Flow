import { NextResponse } from "next/server";
import { isBackendConfigured } from "@/lib/server/mongo";
import type { DbRole } from "@/lib/server/roles";
import { getSession, type Session } from "@/lib/server/session";

const NO_STORE = { "cache-control": "no-store" } as const;

export type ApiSession = Session & { wallet: string };

type Guard =
  | { session: ApiSession; error?: never }
  | { session?: never; error: NextResponse };

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

/**
 * JSON counterpart to `requireVerifiedSession` for API routes. Identity always
 * comes from the HttpOnly session cookie; request bodies never supply it.
 */
export async function requireApiSession(role?: DbRole): Promise<Guard> {
  if (!isBackendConfigured()) {
    return { error: fail(503, "Invitations are not configured on this deployment.") };
  }

  const session = await getSession();
  if (!session) {
    return { error: fail(401, "Sign in to continue.") };
  }
  if (!session.wallet || !session.walletVerifiedAt) {
    return { error: fail(403, "Verify your wallet before continuing.") };
  }
  if (role && session.role !== role) {
    return {
      error: fail(403, `This action is only available to ${role} accounts.`),
    };
  }

  return { session: { ...session, wallet: session.wallet } };
}
