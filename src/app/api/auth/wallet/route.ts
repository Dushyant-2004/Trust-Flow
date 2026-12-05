import { NextResponse } from "next/server";
import { clientIp, isRateLimited, readJsonBody } from "@/lib/server/http";
import { isWalletAddress, verifyAndClaim } from "@/lib/server/roles";
import {
  bindWalletToSession,
  getSession,
  isAuthConfigured,
} from "@/lib/server/session";
import {
  findWalletOwner,
  isDuplicateWallet,
  linkWallet,
} from "@/lib/server/users";

const NO_STORE = { "cache-control": "no-store" } as const;

/**
 * Binds a wallet to the signed-in session after checking the signature against
 * the existing one-time challenge. The role comes from the session, not the
 * request body, so the wallet is claimed for the role the user chose.
 */
export async function POST(request: Request) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { error: "Sign-in is not configured on this deployment." },
      { status: 503, headers: NO_STORE },
    );
  }

  const session = await getSession();
  if (!session) {
    return NextResponse.json(
      { error: "Verify your email before connecting a wallet." },
      { status: 401, headers: NO_STORE },
    );
  }

  const body = await readJsonBody(request, 4 * 1024);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.error },
      { status: body.status, headers: NO_STORE },
    );
  }

  const input = body.value as {
    address?: unknown;
    nonce?: unknown;
    signature?: unknown;
  };

  if (!isWalletAddress(input.address)) {
    return NextResponse.json(
      { error: "A valid wallet address is required." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (typeof input.nonce !== "string" || typeof input.signature !== "string") {
    return NextResponse.json(
      { error: "The challenge and signature are required." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (await isRateLimited("auth:wallet", clientIp(request), 30, 60)) {
    return NextResponse.json(
      { error: "Too many wallet verification attempts. Wait a minute." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
  }
  if (await isRateLimited("auth:wallet:email", session.email, 20, 3600)) {
    return NextResponse.json(
      { error: "Too many wallet verification attempts for this account. Try later." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "3600" } },
    );
  }

  const wallet = input.address.toLowerCase();

  try {
    const owner = await findWalletOwner(wallet);
    if (owner && owner._id !== session.email) {
      return NextResponse.json(
        { error: "This wallet is already linked to another verified email." },
        { status: 409, headers: NO_STORE },
      );
    }

    const result = await verifyAndClaim({
      address: input.address,
      role: session.role,
      nonce: input.nonce,
      signature: input.signature,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, ...(result.role ? { role: result.role } : {}) },
        { status: result.status, headers: NO_STORE },
      );
    }

    try {
      await linkWallet(session.email, wallet);
    } catch (error) {
      if (isDuplicateWallet(error)) {
        return NextResponse.json(
          { error: "This wallet is already linked to another verified email." },
          { status: 409, headers: NO_STORE },
        );
      }
      throw error;
    }

    await bindWalletToSession(session.id, wallet);

    return NextResponse.json(
      { ok: true, role: result.role, wallet },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Wallet verification is temporarily unavailable. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
