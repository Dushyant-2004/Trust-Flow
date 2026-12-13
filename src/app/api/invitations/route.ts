import { NextResponse } from "next/server";
import { validateInvitationInput } from "@/lib/invitation";
import { requireApiSession } from "@/lib/server/api-guard";
import { isRateLimited, readJsonBody } from "@/lib/server/http";
import { createInvitation } from "@/lib/server/invitations";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 64 * 1024;

/** Clients send a project invitation to one freelancer profile. */
export async function POST(request: Request) {
  const guard = await requireApiSession("client");
  if (guard.error) return guard.error;

  if (await isRateLimited("invitations:create", guard.session.email, 20, 3600)) {
    return NextResponse.json(
      { error: "Too many invitations sent. Try again later." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "3600" } },
    );
  }

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.error },
      { status: body.status, headers: NO_STORE },
    );
  }

  const validated = validateInvitationInput(body.value);
  if (!validated.ok) {
    return NextResponse.json(
      { error: "Check the highlighted fields.", errors: validated.errors },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const result = await createInvitation({
      clientEmail: guard.session.email,
      clientWallet: guard.session.wallet,
      invitation: validated.value,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { invitation: result.invitation },
      { status: 201, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "The invitation could not be sent. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
