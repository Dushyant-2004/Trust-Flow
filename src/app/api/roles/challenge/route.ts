import { NextResponse } from "next/server";
import { clientIp, isRateLimited } from "@/lib/server/http";
import { isBackendConfigured } from "@/lib/server/mongo";
import { createChallenge, isRole, isWalletAddress } from "@/lib/server/roles";

const NO_STORE = { "cache-control": "no-store" } as const;

/**
 * Issues a one-time, five-minute challenge for a wallet to sign. The client
 * never supplies the message; signing it only proves wallet ownership.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get("address") ?? "";
  const role = searchParams.get("role");

  if (!isWalletAddress(address)) {
    return NextResponse.json(
      { error: "A valid wallet address is required." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!isRole(role)) {
    return NextResponse.json(
      { error: "Role must be client or freelancer." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (await isRateLimited("roles:challenge", clientIp(request), 30, 60)) {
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
    const challenge = await createChallenge(address, role);
    return NextResponse.json(challenge, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "Wallet verification is temporarily unavailable. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
