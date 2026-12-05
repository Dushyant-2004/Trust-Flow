import { NextResponse } from "next/server";
import { getSession } from "@/lib/server/session";

const NO_STORE = { "cache-control": "no-store" } as const;

/** Sanitized session for the UI. No tokens, codes, or hashes leave the server. */
export async function GET() {
  const session = await getSession();

  if (!session) {
    return NextResponse.json({ authenticated: false }, { headers: NO_STORE });
  }

  return NextResponse.json(
    {
      authenticated: true,
      email: session.email,
      role: session.role,
      wallet: session.wallet ?? null,
      emailVerified: true,
      walletVerified: Boolean(session.wallet && session.walletVerifiedAt),
    },
    { headers: NO_STORE },
  );
}
