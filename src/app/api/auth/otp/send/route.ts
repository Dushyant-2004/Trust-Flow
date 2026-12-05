import { NextResponse } from "next/server";
import { clientIp, isRateLimited, readJsonBody } from "@/lib/server/http";
import { isEmailConfigured, sendOtpEmail } from "@/lib/server/email";
import {
  deleteOtp,
  isEmail,
  issueOtp,
  normalizeEmail,
  OTP_RESEND_COOLDOWN_SECONDS,
} from "@/lib/server/otp";
import { isAuthConfigured } from "@/lib/server/session";

const NO_STORE = { "cache-control": "no-store" } as const;

/**
 * Emails a six-digit code. The code is generated and hashed on the server and
 * is never returned in the response.
 */
export async function POST(request: Request) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { error: "Sign-in is not configured on this deployment." },
      { status: 503, headers: NO_STORE },
    );
  }
  if (!isEmailConfigured()) {
    return NextResponse.json(
      { error: "Email delivery is not configured on this deployment." },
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

  const input = body.value as { email?: unknown };
  if (!isEmail(input.email)) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400, headers: NO_STORE },
    );
  }
  const email = normalizeEmail(input.email);

  if (await isRateLimited("auth:otp:ip", clientIp(request), 10, 3600)) {
    return NextResponse.json(
      { error: "Too many codes requested. Try again later." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "3600" } },
    );
  }
  if (await isRateLimited("auth:otp:email", email, 5, 3600)) {
    return NextResponse.json(
      { error: "Too many codes sent to this address. Try again later." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "3600" } },
    );
  }

  try {
    const issued = await issueOtp(email);
    if (!issued.ok) {
      return NextResponse.json(
        {
          error: `Wait ${issued.retryAfter}s before requesting another code.`,
          retryAfter: issued.retryAfter,
        },
        {
          status: 429,
          headers: { ...NO_STORE, "retry-after": String(issued.retryAfter) },
        },
      );
    }

    try {
      await sendOtpEmail(email, issued.code);
    } catch {
      // Do not leave a cooldown behind for a mail that never left.
      await deleteOtp(email);
      return NextResponse.json(
        { error: "The code could not be emailed. Try again shortly." },
        { status: 503, headers: NO_STORE },
      );
    }

    return NextResponse.json(
      { ok: true, retryAfter: OTP_RESEND_COOLDOWN_SECONDS },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "Email verification is temporarily unavailable. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
