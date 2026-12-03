import { NextResponse } from "next/server";
import { clientIp, isRateLimited } from "@/lib/server/http";
import { isBackendConfigured } from "@/lib/server/mongo";
import { isWalletAddress, readClaimedRole } from "@/lib/server/roles";

const NO_STORE = { "cache-control": "no-store" } as const;

type Context = { params: Promise<{ address: string }> };

/** Returns the role a wallet is locked to, or null when it is unclaimed. */
export async function GET(request: Request, { params }: Context) {
  const address = (await params).address;

  if (!isWalletAddress(address)) {
    return NextResponse.json(
      { error: "A valid wallet address is required." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (await isRateLimited("roles:read", clientIp(request), 120, 60)) {
    return NextResponse.json(
      { error: "Too many requests. Wait a minute and try again." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
  }

  if (!isBackendConfigured()) {
    return NextResponse.json(
      { error: "Wallet verification is not configured on this deployment." },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    const role = await readClaimedRole(address);
    return NextResponse.json({ role }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Wallet verification is temporarily unavailable." },
      { status: 503, headers: NO_STORE },
    );
  }
}
