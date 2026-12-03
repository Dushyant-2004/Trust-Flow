import { NextResponse } from "next/server";
import {
  clientIp,
  hasJsonContentType,
  isRateLimited,
  readTextLimited,
} from "@/lib/server/http";
import { isBackendConfigured } from "@/lib/server/mongo";
import { isRole, isWalletAddress, verifyAndClaim } from "@/lib/server/roles";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 4 * 1024;

/**
 * Claims a wallet for one dashboard role. Requires a signature over a server
 * challenge, so nobody can bind an address they do not control.
 */
export async function POST(request: Request) {
  if (!hasJsonContentType(request)) {
    return NextResponse.json(
      { error: "Send this request as application/json." },
      { status: 415, headers: NO_STORE },
    );
  }

  if (await isRateLimited("roles:claim", clientIp(request), 15, 60)) {
    return NextResponse.json(
      { error: "Too many attempts. Wait a minute and try again." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
  }

  const body = await readTextLimited(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      { error: "The request body is too large." },
      { status: 413, headers: NO_STORE },
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    return NextResponse.json(
      { error: "The request body is not valid JSON." },
      { status: 400, headers: NO_STORE },
    );
  }

  const input = parsed as Partial<{
    address: unknown;
    role: unknown;
    nonce: unknown;
    signature: unknown;
  }>;

  if (!isWalletAddress(input.address)) {
    return NextResponse.json(
      { error: "A valid wallet address is required." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!isRole(input.role)) {
    return NextResponse.json(
      { error: "Role must be client or freelancer." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (typeof input.nonce !== "string" || typeof input.signature !== "string") {
    return NextResponse.json(
      { error: "The challenge and signature are required." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (!isBackendConfigured()) {
    return NextResponse.json(
      { error: "Wallet verification is not configured on this deployment." },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    const result = await verifyAndClaim({
      address: input.address,
      role: input.role,
      nonce: input.nonce,
      signature: input.signature,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, ...(result.role ? { role: result.role } : {}) },
        { status: result.status, headers: NO_STORE },
      );
    }

    return NextResponse.json(
      { role: result.role, created: result.created },
      { status: result.created ? 201 : 200, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Wallet verification is temporarily unavailable. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
