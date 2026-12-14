import { NextResponse } from "next/server";
import { validateClientProfile } from "@/lib/client-profile";
import { requireApiSession } from "@/lib/server/api-guard";
import { getClientProfile, saveClientProfile } from "@/lib/server/client-profiles";
import { isRateLimited, readJsonBody } from "@/lib/server/http";
import { syncClientIdentity } from "@/lib/server/messaging";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 256 * 1024;

/** The profile belongs to the signed-in client; the body never supplies identity. */
export async function GET() {
  const guard = await requireApiSession("client");
  if (guard.error) return guard.error;

  try {
    const profile = await getClientProfile(guard.session.email);
    return NextResponse.json({ profile }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "The profile could not be loaded. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}

export async function PUT(request: Request) {
  const guard = await requireApiSession("client");
  if (guard.error) return guard.error;

  if (await isRateLimited("client-profile:save", guard.session.email, 30, 60)) {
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

  const validated = validateClientProfile(body.value);
  if (!validated.ok) {
    return NextResponse.json(
      { error: "Check the highlighted fields.", errors: validated.errors },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await saveClientProfile({
      email: guard.session.email,
      profile: validated.value,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, errors: { username: result.error } },
        { status: result.status, headers: NO_STORE },
      );
    }

    // Keep the name shown in existing chat requests and threads current.
    await syncClientIdentity({
      email: guard.session.email,
      username: result.profile.username,
      fullName: result.profile.fullName,
      avatarUrl: result.profile.avatarUrl,
    }).catch(() => undefined);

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
