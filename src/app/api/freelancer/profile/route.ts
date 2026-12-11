import { NextResponse } from "next/server";
import {
  isRateLimited,
  readJsonBody,
} from "@/lib/server/http";
import { isBackendConfigured } from "@/lib/server/mongo";
import { getSession, type Session } from "@/lib/server/session";
import {
  getFreelancerProfile,
  saveFreelancerProfile,
} from "@/lib/server/freelancer-profiles";
import { validateFreelancerProfile } from "@/lib/freelancer-profile";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 256 * 1024;

type VerifiedSession = Session & { wallet: string };

type Guard =
  | { session: VerifiedSession; error?: never }
  | { session?: never; error: NextResponse };

/**
 * The profile belongs to the signed-in freelancer account. Email and wallet are
 * always read from the server session; the request body cannot set either.
 */
async function requireFreelancer(): Promise<Guard> {
  if (!isBackendConfigured()) {
    return {
      error: NextResponse.json(
        { error: "Freelancer profiles are not configured on this deployment." },
        { status: 503, headers: NO_STORE },
      ),
    };
  }

  const session = await getSession();
  if (!session) {
    return {
      error: NextResponse.json(
        { error: "Sign in again to manage your profile." },
        { status: 401, headers: NO_STORE },
      ),
    };
  }
  if (session.role !== "freelancer") {
    return {
      error: NextResponse.json(
        { error: "This profile is only available to freelancer accounts." },
        { status: 403, headers: NO_STORE },
      ),
    };
  }
  if (!session.wallet || !session.walletVerifiedAt) {
    return {
      error: NextResponse.json(
        { error: "Verify your wallet before creating a profile." },
        { status: 403, headers: NO_STORE },
      ),
    };
  }

  return { session: { ...session, wallet: session.wallet } };
}

export async function GET() {
  const guard = await requireFreelancer();
  if (guard.error) return guard.error;

  try {
    const profile = await getFreelancerProfile(guard.session.email);
    return NextResponse.json({ profile }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "The profile could not be loaded. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}

export async function PUT(request: Request) {
  const guard = await requireFreelancer();
  if (guard.error) return guard.error;

  if (await isRateLimited("profile:save", guard.session.email, 30, 60)) {
    return NextResponse.json(
      { error: "Too many saves. Wait a minute and try again." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
  }

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.error },
      { status: body.status, headers: NO_STORE },
    );
  }

  const validated = validateFreelancerProfile(body.value);
  if (!validated.ok) {
    return NextResponse.json(
      { error: "Check the highlighted fields.", errors: validated.errors },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await saveFreelancerProfile({
      email: guard.session.email,
      wallet: guard.session.wallet,
      profile: validated.value,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, errors: { username: result.error } },
        { status: result.status, headers: NO_STORE },
      );
    }

    return NextResponse.json(
      { profile: result.profile },
      { status: 200, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "The profile could not be saved. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
