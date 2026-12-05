import { NextResponse } from "next/server";
import { clientIp, isRateLimited, readJsonBody } from "@/lib/server/http";
import { isEmail, normalizeEmail, verifyOtp } from "@/lib/server/otp";
import { isRole } from "@/lib/server/roles";
import { createSession, isAuthConfigured } from "@/lib/server/session";
import { markEmailVerified } from "@/lib/server/users";

const NO_STORE = { "cache-control": "no-store" } as const;

/**
 * Checks the code on the server and, only then, creates the session. This is
 * the single place an email becomes verified.
 */
export async function POST(request: Request) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { error: "Sign-in is not configured on this deployment." },
      { status: 503, headers: NO_STORE },
    );
  }

  const body = await readJsonBody(request, 2 * 1024);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.error },
      { status: body.status, headers: NO_STORE },
    );
  }

  const input = body.value as { email?: unknown; code?: unknown; role?: unknown };
  if (!isEmail(input.email)) {
    return NextResponse.json(
      { error: "Enter the email address the code was sent to." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (typeof input.code !== "string" || !/^\d{6}$/.test(input.code)) {
    return NextResponse.json(
      { error: "Enter the six-digit code." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!isRole(input.role)) {
    return NextResponse.json(
      { error: "Choose a role before verifying your email." },
      { status: 400, headers: NO_STORE },
    );
  }

  const email = normalizeEmail(input.email);

  if (await isRateLimited("auth:otp:verify:ip", clientIp(request), 30, 600)) {
    return NextResponse.json(
      { error: "Too many verification attempts. Wait a few minutes." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "600" } },
    );
  }
  if (await isRateLimited("auth:otp:verify:email", email, 10, 600)) {
    return NextResponse.json(
      { error: "Too many attempts for this address. Request a new code later." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "600" } },
    );
  }

  try {
    const result = await verifyOtp(email, input.code);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }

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
      { error: "Email verification is temporarily unavailable. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
