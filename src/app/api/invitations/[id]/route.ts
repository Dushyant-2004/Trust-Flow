import { NextResponse } from "next/server";
import { invitationActionRole, isInvitationAction } from "@/lib/invitation";
import { requireApiSession } from "@/lib/server/api-guard";
import { isRateLimited, readJsonBody } from "@/lib/server/http";
import { transitionInvitation } from "@/lib/server/invitations";

const NO_STORE = { "cache-control": "no-store" } as const;
const MAX_BODY_BYTES = 4 * 1024;

type Context = { params: Promise<{ id: string }> };

/**
 * Accept or reject as the invited freelancer, or cancel as the sending client.
 * The action names the role that may perform it; ownership is re-checked
 * against the stored invitation.
 */
export async function PATCH(request: Request, { params }: Context) {
  const guard = await requireApiSession();
  if (guard.error) return guard.error;

  if (await isRateLimited("invitations:transition", guard.session.email, 60, 60)) {
    return NextResponse.json(
      { error: "Too many updates. Wait a minute and try again." },
      { status: 429, headers: { ...NO_STORE, "retry-after": "60" } },
    );
  }

  const { id } = await params;
  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.error },
      { status: body.status, headers: NO_STORE },
    );
  }

  const action =
    typeof body.value === "object" && body.value !== null
      ? (body.value as { action?: unknown }).action
      : undefined;
  if (!isInvitationAction(action)) {
    return NextResponse.json(
      { error: "Choose accept, reject or cancel." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (invitationActionRole(action) !== guard.session.role) {
    return NextResponse.json(
      { error: "This action is not available to your account." },
      { status: 403, headers: NO_STORE },
    );
  }

  try {
    const result = await transitionInvitation({
      id,
      email: guard.session.email,
      role: guard.session.role,
      action,
    });
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      { invitation: result.invitation },
      { status: 200, headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { error: "The invitation could not be updated. Try again shortly." },
      { status: 503, headers: NO_STORE },
    );
  }
}
