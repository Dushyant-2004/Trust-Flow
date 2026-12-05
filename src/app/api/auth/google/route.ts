import { NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { clientIp, isRateLimited, readJsonBody } from "@/lib/server/http";
import { isEmail, normalizeEmail } from "@/lib/server/otp";
import { isRole } from "@/lib/server/roles";
import { createSession, isAuthConfigured } from "@/lib/server/session";
import { markEmailVerified } from "@/lib/server/users";

const NO_STORE = { "cache-control": "no-store" } as const;
const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
const GOOGLE_ISSUERS = ["accounts.google.com", "https://accounts.google.com"];

/**
 * Google Identity Services returns a signed ID token. It is verified here
 * against Google's keys, audience and issuer before the email is trusted.
 * This creates the same session as the OTP route; it is not a second auth system.
 */
export async function POST(request: Request) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { error: "Sign-in is not configured on this deployment." },
      { status: 503, headers: NO_STORE },
    );
  }

  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    return NextResponse.json(
      { error: "Google sign-in is not configured on this deployment." },
      { status: 503, headers: NO_STORE },
    );
  }

  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.error },
      { status: body.status, headers: NO_STORE },
    );
  }

  const input = body.value as { credential?: unknown; role?: unknown };
  if (typeof input.credential !== "string" || input.credential.length > 4_000) {
    return NextResponse.json(
      { error: "The Google credential is missing." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!isRole(input.role)) {
    return NextResponse.json(
      { error: "Choose a role before continuing with Google." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (await isRateLimited("auth:google", clientIp(request), 20, 60)) {
    return NextResponse.json(
      { error: "Too many Google sign-in attempts. Wait a minute." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
  }

  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(input.credential, GOOGLE_JWKS, {
      issuer: GOOGLE_ISSUERS,
      audience: clientId,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "That Google sign-in could not be verified. Try again." },
      { status: 401, headers: NO_STORE },
    );
  }

  if (payload.email_verified !== true) {
    return NextResponse.json(
      { error: "Google has not verified this email address." },
      { status: 403, headers: NO_STORE },
    );
  }
  if (!isEmail(payload.email)) {
    return NextResponse.json(
      { error: "Google did not return a usable email address." },
      { status: 400, headers: NO_STORE },
    );
  }

  const email = normalizeEmail(payload.email);

  if (await isRateLimited("auth:google:email", email, 10, 3600)) {
    return NextResponse.json(
      { error: "Too many Google sign-in attempts for this address. Try later." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "3600" } },
    );
  }

  try {
    await markEmailVerified(email, input.role);
    await createSession({ email, role: input.role });

    return NextResponse.json(
      {
        ok: true,
        session: {
          email,
          role: input.role,
          emailVerified: true,
          wallet: null,
          walletVerified: false,
        },
      },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Google sign-in is temporarily unavailable. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
